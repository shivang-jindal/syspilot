//! Named local snapshots of reversible SysPilot settings, with explicit restore.
//! Snapshots never contain files, process data or personal documents.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db;
use crate::error::{AppError, Result};
use crate::platform::common::ActionOutcome;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub settings: serde_json::Value,
    pub privacy: Vec<serde_json::Value>,
    pub startup: Vec<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotInfo {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub size_bytes: u64,
    pub item_count: usize,
}

fn dir() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("syspilot")
        .join("snapshots")
}

fn path(id: &str) -> Result<PathBuf> {
    if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
    {
        return Err(AppError::InvalidArgument("Invalid snapshot id".into()));
    }
    Ok(dir().join(format!("{id}.json")))
}

fn load(p: &Path) -> Result<Snapshot> {
    let text = fs::read_to_string(p)?;
    Ok(serde_json::from_str(&text)?)
}

pub fn create(name: &str, settings: &serde_json::Value) -> Result<SnapshotInfo> {
    let name = name.trim();
    if name.is_empty() || name.len() > 120 {
        return Err(AppError::InvalidArgument(
            "Snapshot name must be 1–120 characters".into(),
        ));
    }
    let adapter = crate::platform::current_adapter();
    let privacy_values: Vec<serde_json::Value> = if cfg!(target_os = "windows") {
        serde_json::to_value(crate::privacy_controls::list())?
            .as_array()
            .cloned()
            .unwrap_or_default()
    } else {
        Vec::new()
    };
    let startup_values: Vec<serde_json::Value> =
        serde_json::to_value(adapter.startup_entries().unwrap_or_default())?
            .as_array()
            .cloned()
            .unwrap_or_default();

    let snapshot = Snapshot {
        id: Uuid::new_v4().to_string(),
        name: name.to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
        settings: settings.clone(),
        privacy: privacy_values,
        startup: startup_values,
    };
    fs::create_dir_all(dir())?;
    let p = path(&snapshot.id)?;
    fs::write(&p, serde_json::to_string_pretty(&snapshot)?)?;
    Ok(SnapshotInfo {
        id: snapshot.id.clone(),
        name: snapshot.name.clone(),
        created_at: snapshot.created_at.clone(),
        size_bytes: fs::metadata(&p).map(|m| m.len()).unwrap_or(0),
        item_count: snapshot.privacy.len() + snapshot.startup.len() + 1,
    })
}

pub fn list() -> Result<Vec<SnapshotInfo>> {
    let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(dir()) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            if let Ok(s) = load(&p) {
                out.push(SnapshotInfo {
                    id: s.id,
                    name: s.name,
                    created_at: s.created_at,
                    size_bytes: fs::metadata(&p).map(|m| m.len()).unwrap_or(0),
                    item_count: s.privacy.len() + s.startup.len() + 1,
                });
            }
        }
    }
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(out)
}

pub fn restore(id: &str) -> Result<ActionOutcome> {
    let snapshot = load(&path(id)?)?;

    // 1. App settings (validated shape, persisted to SQLite).
    if let Ok(value) =
        serde_json::from_value::<crate::state::AppSettings>(snapshot.settings.clone())
    {
        let conn = rusqlite::Connection::open(db::default_path())?;
        value.save(&conn)?;
    }

    // 2. Privacy controls (only user-level, reversible operations).
    #[cfg(target_os = "windows")]
    for item in &snapshot.privacy {
        let pid = item
            .get("id")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("");
        let state = item
            .get("currentState")
            .and_then(|s| s.get("value"))
            .and_then(serde_json::Value::as_str)
            .unwrap_or("");
        let admin = item
            .get("requiresElevation")
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(false);
        if pid.is_empty() || admin {
            continue;
        }
        let enabled = state.starts_with("ON");
        let _ = crate::privacy_controls::set(pid, enabled);
    }

    // 3. Startup entries: only re-enable/disable, never delete.
    let adapter = crate::platform::current_adapter();
    for item in &snapshot.startup {
        let id = item
            .get("id")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("");
        let enabled = item
            .get("enabled")
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(false);
        if id.is_empty() {
            continue;
        }
        let _ = adapter.set_startup_enabled(id, enabled);
    }

    Ok(ActionOutcome::elevated(format!(
        "Snapshot '{}' restored: settings, {} privacy control(s) and {} startup entry(s)",
        snapshot.name,
        snapshot.privacy.len(),
        snapshot.startup.len()
    )))
}

pub fn delete(id: &str) -> Result<ActionOutcome> {
    let p = path(id)?;
    if !p.exists() {
        return Err(AppError::InvalidArgument("Snapshot not found".into()));
    }
    fs::remove_file(p)?;
    Ok(ActionOutcome::ok("Snapshot deleted"))
}
