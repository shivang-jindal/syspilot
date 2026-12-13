//! Storage scanning with safe traversal, sensitive-path exclusions,
//! cancellation and preview-only results. Nothing is ever deleted here.

use std::collections::HashMap;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::SystemTime;

use serde::Serialize;
use sha2::{Digest, Sha256};
use uuid::Uuid;
use walkdir::WalkDir;

use crate::error::{AppError, Result};
use crate::platform::SupportState;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderSizeResult {
    pub path: String,
    pub total_bytes: u64,
    pub file_count: u64,
    pub scanned_bytes: u64,
    pub canceled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeFile {
    pub path: String,
    pub size_bytes: u64,
    pub modified: SupportState<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateGroup {
    pub hash: String,
    pub size_bytes: u64,
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TypeBreakdown {
    pub category: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageScanResult {
    pub folders: Vec<FolderSizeResult>,
    pub large_files: Vec<LargeFile>,
    pub duplicates: Vec<DuplicateGroup>,
    pub type_breakdown: Vec<TypeBreakdown>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanJob {
    pub id: String,
    pub path: String,
    pub state: String,
    pub progress: f32,
    pub result: Option<StorageScanResult>,
}

#[derive(Default)]
struct Registry {
    jobs: HashMap<String, ScanJob>,
    cancel: HashMap<String, Arc<AtomicBool>>,
}

static REGISTRY: OnceLock<Mutex<Registry>> = OnceLock::new();
fn registry() -> &'static Mutex<Registry> {
    REGISTRY.get_or_init(|| Mutex::new(Registry::default()))
}

const SENSITIVE: &[&str] = &[
    "windows",
    "system32",
    "syswow64",
    "programdata",
    "appdata",
    "$recycle.bin",
    "system volume information",
    "library",
    "usr",
    "bin",
    "sbin",
    "etc",
    "proc",
    "sys",
    "dev",
    ".ssh",
    ".gnupg",
    ".aws",
    ".config",
    "keychain",
    "node_modules",
];

fn is_sensitive(path: &Path) -> bool {
    path.components().any(|c| {
        let s = c.as_os_str().to_string_lossy().to_ascii_lowercase();
        SENSITIVE.iter().any(|x| s == *x)
    })
}

fn validate_root(path: &str) -> Result<PathBuf> {
    let p = PathBuf::from(path);
    if !p.is_absolute() {
        return Err(AppError::InvalidArgument(
            "Scan path must be absolute".into(),
        ));
    }
    if !p.is_dir() {
        return Err(AppError::InvalidArgument(
            "Scan path is not a directory".into(),
        ));
    }
    if is_sensitive(&p) {
        return Err(AppError::Permission(
            "Refusing to scan a sensitive/system directory".into(),
        ));
    }
    Ok(p)
}

pub fn start_scan(path: &str, find_duplicates: bool) -> Result<String> {
    let root = validate_root(path)?;
    let id = Uuid::new_v4().to_string();
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut r = registry()
            .lock()
            .map_err(|_| AppError::Other("scan registry poisoned".into()))?;
        r.jobs.insert(
            id.clone(),
            ScanJob {
                id: id.clone(),
                path: path.to_string(),
                state: "running".into(),
                progress: 0.0,
                result: None,
            },
        );
        r.cancel.insert(id.clone(), cancel.clone());
    }

    let job_id = id.clone();
    std::thread::spawn(move || {
        let result = perform_scan(&root, &cancel, find_duplicates);
        if let Ok(mut r) = registry().lock() {
            if let Some(job) = r.jobs.get_mut(&job_id) {
                job.progress = 1.0;
                job.state = if cancel.load(Ordering::Relaxed) {
                    "canceled"
                } else {
                    "completed"
                }
                .into();
                job.result = Some(result);
            }
            r.cancel.remove(&job_id);
        }
        // Persist job metadata through the DB layer is handled by the caller.
    });
    Ok(id)
}

pub fn cancel_scan(id: &str) -> Result<()> {
    let r = registry()
        .lock()
        .map_err(|_| AppError::Other("scan registry poisoned".into()))?;
    let flag = r
        .cancel
        .get(id)
        .ok_or_else(|| AppError::InvalidArgument("Unknown or finished scan job".into()))?;
    flag.store(true, Ordering::Relaxed);
    Ok(())
}

pub fn get_job(id: &str) -> Result<Option<ScanJob>> {
    let r = registry()
        .lock()
        .map_err(|_| AppError::Other("scan registry poisoned".into()))?;
    Ok(r.jobs.get(id).cloned())
}

fn category(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "bmp" | "heic" | "tiff" => "Images",
        "mp4" | "mkv" | "avi" | "mov" | "wmv" | "flv" | "webm" => "Video",
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a" => "Audio",
        "zip" | "rar" | "7z" | "tar" | "gz" | "iso" => "Archives",
        "pdf" | "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx" | "txt" | "md" => "Documents",
        "exe" | "msi" | "dmg" | "deb" | "rpm" | "appimage" | "dll" | "so" => "Executables",
        "" => "Other",
        _ => "Other",
    }
}

fn modified_string(time: SystemTime) -> SupportState<String> {
    let d: chrono::DateTime<chrono::Utc> = time.into();
    SupportState::available(d.to_rfc3339())
}

fn hash_file(path: &Path) -> Option<String> {
    let mut file = File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 131_072];
    loop {
        let n = file.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Some(format!("{:x}", hasher.finalize()))
}

fn perform_scan(root: &Path, cancel: &AtomicBool, find_duplicates: bool) -> StorageScanResult {
    let mut total_bytes = 0u64;
    let mut file_count = 0u64;
    let mut large: Vec<LargeFile> = Vec::new();
    let mut breakdown: HashMap<&'static str, u64> = HashMap::new();
    // size -> candidate paths (only hashed when a collision exists)
    let mut by_size: HashMap<u64, Vec<PathBuf>> = HashMap::new();
    let mut entries_seen = 0u64;

    for entry in WalkDir::new(root)
        .follow_links(false) // never follow symlinks out of the tree
        .max_depth(12)
        .into_iter()
        .filter_entry(|e| {
            // The scan root itself is trusted (it was validated by
            // `validate_root`). Test runners create roots such as `.tmpXXXX`,
            // so pruning a dot-prefixed root would skip the whole tree.
            if e.depth() == 0 {
                return true;
            }
            let name = e.file_name().to_string_lossy().to_ascii_lowercase();
            !SENSITIVE.iter().any(|x| name == *x) && !name.starts_with('.')
        })
        .filter_map(|r| r.ok())
    {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let size = meta.len();
        total_bytes = total_bytes.saturating_add(size);
        file_count += 1;
        *breakdown.entry(category(path)).or_insert(0) += size;
        entries_seen += 1;

        if size >= 100 * 1024 * 1024 {
            large.push(LargeFile {
                path: path.display().to_string(),
                size_bytes: size,
                modified: meta
                    .modified()
                    .map(modified_string)
                    .unwrap_or_else(|_| SupportState::unavailable("Timestamp not available")),
            });
        }
        if find_duplicates && size >= 1024 * 1024 {
            by_size.entry(size).or_default().push(path.to_path_buf());
        }
        if entries_seen % 500 == 0 {
            if let Ok(mut r) = registry().lock() {
                if let Some(job) = r
                    .jobs
                    .values_mut()
                    .find(|j| j.path == root.display().to_string())
                {
                    job.progress = ((entries_seen % 10000) as f32 / 10000.0).min(0.99);
                }
            }
        }
    }

    let mut duplicates = Vec::new();
    if find_duplicates {
        for (size, paths) in by_size {
            if paths.len() < 2 || cancel.load(Ordering::Relaxed) {
                continue;
            }
            let mut hashed: HashMap<String, Vec<String>> = HashMap::new();
            for p in paths {
                if let Some(h) = hash_file(&p) {
                    hashed.entry(h).or_default().push(p.display().to_string());
                }
            }
            for (hash, group) in hashed {
                if group.len() > 1 {
                    duplicates.push(DuplicateGroup {
                        hash,
                        size_bytes: size,
                        paths: group,
                    });
                }
            }
        }
    }

    large.sort_by_key(|a| std::cmp::Reverse(a.size_bytes));
    large.truncate(100);
    let mut type_breakdown: Vec<TypeBreakdown> = breakdown
        .into_iter()
        .map(|(category, bytes)| TypeBreakdown {
            category: category.into(),
            bytes,
        })
        .collect();
    type_breakdown.sort_by_key(|a| std::cmp::Reverse(a.bytes));

    remember_scan_root(root);
    StorageScanResult {
        folders: vec![FolderSizeResult {
            path: root.display().to_string(),
            total_bytes,
            file_count,
            scanned_bytes: total_bytes,
            canceled: cancel.load(Ordering::Relaxed),
        }],
        large_files: large,
        duplicates,
        type_breakdown,
    }
}

pub fn format_size(bytes: u64) -> String {
    const K: f64 = 1024.0;
    let units = ["B", "KB", "MB", "GB", "TB"];
    let mut value = bytes as f64;
    let mut i = 0;
    while value >= K && i < units.len() - 1 {
        value /= K;
        i += 1;
    }
    format!("{:.1} {}", value, units[i])
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JunkFile {
    pub path: String,
    pub size_bytes: u64,
    pub category: String,
    pub modified: SupportState<String>,
}

/// Read-only preview of junk in known temporary/log locations.
pub fn junk_files() -> Vec<JunkFile> {
    let cutoff = SystemTime::now() - std::time::Duration::from_secs(7 * 86400);
    let mut bases: Vec<(PathBuf, &'static str)> = vec![(std::env::temp_dir(), "Temporary files")];
    if let Some(data) = dirs::data_dir() {
        bases.push((data.join("syspilot").join("logs"), "Old application logs"));
    }
    let mut out = Vec::new();
    for (base, category) in bases {
        if !base.is_dir() {
            continue;
        }
        for entry in WalkDir::new(base)
            .follow_links(false)
            .max_depth(4)
            .into_iter()
            .filter_map(|r| r.ok())
        {
            if out.len() >= 500 {
                break;
            }
            if !entry.file_type().is_file() {
                continue;
            }
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if meta.len() < 1024 {
                continue;
            }
            if meta.modified().map(|t| t > cutoff).unwrap_or(true) {
                continue;
            }
            out.push(JunkFile {
                path: entry.path().display().to_string(),
                size_bytes: meta.len(),
                category: category.into(),
                modified: meta
                    .modified()
                    .map(modified_string)
                    .unwrap_or_else(|_| SupportState::unavailable("Unknown")),
            });
        }
    }
    out.sort_by_key(|a| std::cmp::Reverse(a.size_bytes));
    out
}

fn send_to_recycle_bin(paths: &[String]) -> Result<(usize, u64)> {
    if paths.is_empty() {
        return Ok((0, 0));
    }
    let bytes: u64 = paths
        .iter()
        .filter_map(|p| std::fs::metadata(p).ok().map(|m| m.len()))
        .sum();
    let quoted: Vec<String> = paths
        .iter()
        .map(|p| format!("'{}'", p.replace('\'', "''")))
        .collect();
    let script = format!(
        "Add-Type -AssemblyName Microsoft.VisualBasic; @({}) | ForEach-Object {{ [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($_, 'OnlyErrorDialogs', 'SendToRecycleBin') }}; 'OK'",
        quoted.join(","),
    );
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()?;
    if out.status.success() && String::from_utf8_lossy(&out.stdout).contains("OK") {
        Ok((paths.len(), bytes))
    } else {
        Err(AppError::Other(
            String::from_utf8_lossy(&out.stderr).trim().to_string(),
        ))
    }
}

/// Canonicalises a path so `..` components cannot smuggle a file past a
/// prefix check (a lexical `starts_with` treats `Temp\\..\\..\\Windows` as
/// being inside `Temp`).
fn canonical_existing_file(path: &Path) -> Result<PathBuf> {
    let canon = std::fs::canonicalize(path).map_err(|_| {
        AppError::InvalidArgument("Only existing files that can be resolved are allowed".into())
    })?;
    if !canon.is_file() {
        return Err(AppError::InvalidArgument(
            "Only existing files are allowed".into(),
        ));
    }
    Ok(canon)
}

/// Sends validated junk files to the Recycle Bin. No permanent delete is used.
pub fn recycle_files(paths: &[String]) -> Result<(usize, u64)> {
    let temp = std::fs::canonicalize(std::env::temp_dir()).ok();
    let app_logs = dirs::data_dir()
        .map(|d| d.join("syspilot").join("logs"))
        .and_then(|d| std::fs::canonicalize(d).ok());
    let mut clean = Vec::new();
    for raw in paths {
        let p = PathBuf::from(raw);
        if !p.is_absolute() {
            return Err(AppError::InvalidArgument(
                "Only absolute file paths are allowed".into(),
            ));
        }
        let canon = canonical_existing_file(&p)?;
        let allowed = temp.as_ref().map(|t| canon.starts_with(t)).unwrap_or(false)
            || app_logs
                .as_ref()
                .map(|d| canon.starts_with(d))
                .unwrap_or(false);
        if !allowed {
            return Err(AppError::Permission(
                "Refusing to clean a file outside temporary/log folders".into(),
            ));
        }
        clean.push(canon.display().to_string());
    }
    send_to_recycle_bin(&clean)
}

/// Remembers the root of the most recent scan so duplicate cleanup can only
/// touch files that actually came from that scan.
static LAST_SCAN_ROOT: OnceLock<Mutex<Option<PathBuf>>> = OnceLock::new();

pub fn remember_scan_root(root: &Path) {
    let slot = LAST_SCAN_ROOT.get_or_init(|| Mutex::new(None));
    // Store the canonical root so the later prefix check cannot be bypassed
    // with `..` components.
    let canon = std::fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    if let Ok(mut s) = slot.lock() {
        *s = Some(canon);
    }
}

/// Moves user-selected duplicate copies to the Recycle Bin, never the kept file.
pub fn recycle_selected(paths: &[String]) -> Result<(usize, u64)> {
    let slot = LAST_SCAN_ROOT.get_or_init(|| Mutex::new(None));
    let root = slot
        .lock()
        .ok()
        .and_then(|s| s.clone())
        .ok_or_else(|| AppError::InvalidArgument("Run a storage scan first".into()))?;
    let mut clean = Vec::new();
    for raw in paths {
        let p = PathBuf::from(raw);
        if !p.is_absolute() {
            return Err(AppError::InvalidArgument(
                "Only absolute file paths are allowed".into(),
            ));
        }
        let canon = canonical_existing_file(&p)?;
        if !canon.starts_with(&root) {
            return Err(AppError::Permission(
                "Refusing to touch a file outside the scanned folder".into(),
            ));
        }
        clean.push(canon.display().to_string());
    }
    send_to_recycle_bin(&clean)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupRecommendation {
    pub id: String,
    pub title: String,
    pub description: String,
    pub paths: Vec<String>,
    pub potential_bytes: u64,
    pub requires_confirmation: bool,
}

/// Read-only preview of safe cleanup candidates. No deletion is performed.
pub fn cleanup_recommendations() -> Vec<CleanupRecommendation> {
    let mut roots = vec![std::env::temp_dir()];
    if let Some(data) = dirs::data_dir() {
        roots.push(data.join("syspilot").join("logs"));
    }
    let cutoff = SystemTime::now() - std::time::Duration::from_secs(7 * 86400);
    let mut paths = Vec::new();
    let mut total = 0u64;

    for root in roots {
        if !root.is_dir() {
            continue;
        }
        for entry in WalkDir::new(root)
            .follow_links(false)
            .max_depth(4)
            .into_iter()
            .filter_map(|r| r.ok())
        {
            if paths.len() >= 100 {
                break;
            }
            if !entry.file_type().is_file() {
                continue;
            }
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if meta.len() < 1024 * 1024 {
                continue;
            }
            if meta.modified().map(|t| t > cutoff).unwrap_or(true) {
                continue;
            }
            total = total.saturating_add(meta.len());
            paths.push(entry.path().display().to_string());
        }
    }

    vec![CleanupRecommendation {
        id: "old-temp-files".into(),
        title: "Temporary files older than 7 days".into(),
        description: "Read-only preview. SysPilot never deletes these files automatically; any cleanup must be performed by you through the operating system.".into(),
        paths,
        potential_bytes: total,
        requires_confirmation: true,
    }]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_relative_and_sensitive_paths() {
        assert!(validate_root("relative/path").is_err());
        assert!(validate_root("/usr").is_err());
        assert!(validate_root("C:\\Windows").is_err());
    }

    #[test]
    fn scans_a_directory_and_detects_large_files() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("big.bin");
        std::fs::write(&file, vec![7u8; 1024 * 1024]).unwrap();
        let cancel = AtomicBool::new(false);
        let result = perform_scan(dir.path(), &cancel, true);
        assert_eq!(result.folders[0].file_count, 1);
        assert_eq!(result.folders[0].total_bytes, 1024 * 1024);
        assert!(result.duplicates.is_empty());
    }

    #[test]
    fn detects_duplicates() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("a.bin"), vec![3u8; 1024 * 1024]).unwrap();
        std::fs::write(dir.path().join("b.bin"), vec![3u8; 1024 * 1024]).unwrap();
        let cancel = AtomicBool::new(false);
        let result = perform_scan(dir.path(), &cancel, true);
        assert_eq!(result.duplicates.len(), 1);
        assert_eq!(result.duplicates[0].paths.len(), 2);
    }

    #[test]
    fn canonicalization_blocks_dotdot_escape() {
        let base = tempfile::tempdir().unwrap();
        let inside = base.path().join("inside");
        let outside = base.path().join("outside");
        std::fs::create_dir_all(&inside).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        let secret = outside.join("secret.txt");
        std::fs::write(&secret, b"x").unwrap();
        let crafted = inside.join("..").join("outside").join("secret.txt");
        // A lexical prefix check would wrongly accept this path.
        assert!(crafted.starts_with(&inside));
        let canon = canonical_existing_file(&crafted).unwrap();
        let canon_root = std::fs::canonicalize(&inside).unwrap();
        assert!(!canon.starts_with(&canon_root));
    }

    #[test]
    fn cancellation_stops_scan() {
        let dir = tempfile::tempdir().unwrap();
        for i in 0..50 {
            std::fs::write(dir.path().join(format!("{i}.txt")), b"x").unwrap();
        }
        let cancel = AtomicBool::new(true);
        let result = perform_scan(dir.path(), &cancel, false);
        assert!(result.folders[0].canceled);
    }
}
