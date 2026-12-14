//! Cross-platform default implementations built on documented, read-only APIs.
//! Platform adapters override these where a native interface provides more detail.

use std::collections::HashMap;
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use chrono::{DateTime, Utc};
use regex::Regex;
use serde::Serialize;
use sysinfo::{Disks, Networks, System};

use super::*;
use crate::error::{AppError, Result};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionOutcome {
    pub success: bool,
    pub message: String,
    pub requires_elevation: bool,
}

impl ActionOutcome {
    pub fn ok(message: impl Into<String>) -> Self {
        Self {
            success: true,
            message: message.into(),
            requires_elevation: false,
        }
    }
    pub fn elevated(message: impl Into<String>) -> Self {
        Self {
            success: true,
            message: message.into(),
            requires_elevation: true,
        }
    }
}

fn now_iso() -> String {
    let d: DateTime<Utc> = SystemTime::now().into();
    d.to_rfc3339()
}

fn ts(secs: u64) -> String {
    let d: DateTime<Utc> = DateTime::from_timestamp(secs as i64, 0).unwrap_or_else(Utc::now);
    d.to_rfc3339()
}

/// Cached system handle. Refreshing is rate-limited so the monitor never
/// becomes a significant CPU consumer.
static SYSTEM: OnceLock<Mutex<System>> = OnceLock::new();
static LAST_REFRESH: OnceLock<Mutex<SystemTime>> = OnceLock::new();

fn refreshed_system() -> MutexGuard<'static, System> {
    let sys = SYSTEM.get_or_init(|| Mutex::new(System::new_all()));
    let last = LAST_REFRESH.get_or_init(|| Mutex::new(UNIX_EPOCH));
    let mut guard = sys.lock().expect("system lock poisoned");
    let mut last_guard = last.lock().expect("refresh lock poisoned");
    let elapsed = SystemTime::now()
        .duration_since(*last_guard)
        .unwrap_or(Duration::ZERO);
    if elapsed < Duration::from_millis(100) {
        // sysinfo computes CPU percentages from deltas between refreshes.
        std::thread::sleep(Duration::from_millis(100) - elapsed);
    }
    guard.refresh_all();
    *last_guard = SystemTime::now();
    guard
}

use std::sync::MutexGuard;

pub fn default_capabilities(platform: Platform) -> CapabilityRegistry {
    let cap = |id: &str, level: CapabilityLevel, desc: &str, elev: bool| Capability {
        id: id.into(),
        level,
        description: desc.into(),
        requires_elevation: elev,
    };
    let read = |id: &str, desc: &str| cap(id, CapabilityLevel::ReadOnly, desc, false);
    let privi = |id: &str, desc: &str| cap(id, CapabilityLevel::Privileged, desc, true);

    let mut v = vec![
        read(
            "system.info",
            "Read OS version, architecture and hardware summary",
        ),
        read(
            "metrics.live",
            "Sample CPU, memory, disk and network counters",
        ),
        read("processes.list", "Enumerate running processes"),
        privi(
            "processes.terminate",
            "Terminate or force-terminate a process",
        ),
        read(
            "storage.volumes",
            "Enumerate mounted volumes and free space",
        ),
        read(
            "storage.scan",
            "Scan folders with cancellation and safe traversal",
        ),
        read("hardware.info", "Read hardware identifiers and capacities"),
        read("network.info", "Read interface and IP configuration"),
        read(
            "network.diagnostics",
            "Run ICMP ping and bounded throughput checks",
        ),
        read("diagnostics.events", "Read local diagnostic events"),
        read("automation.tasks", "Run predefined local automation tasks"),
        cap(
            "settings.manage",
            CapabilityLevel::Available,
            "Persist local preferences",
            false,
        ),
        cap(
            "database.backup",
            CapabilityLevel::Available,
            "Back up and restore the local database",
            false,
        ),
    ];

    match platform {
        Platform::Windows => v.extend([
            read(
                "startup.list",
                "Read user folder and Run-key startup entries",
            ),
            privi("startup.modify", "Enable or disable a startup entry"),
            read("services.list", "Read Windows Service inventory"),
            privi("services.control", "Start, stop or restart a service"),
            read(
                "applications.list",
                "Read registered applications and winget",
            ),
            privi(
                "applications.uninstall",
                "Launch a native uninstaller or winget uninstall",
            ),
            read(
                "security.status",
                "Read firewall, endpoint, encryption and update signals",
            ),
            read(
                "updates.status",
                "Read Windows Update history and pending restart",
            ),
            cap(
                "privacy.manage",
                CapabilityLevel::Available,
                "Change local privacy preferences (reversible, audited)",
                false,
            ),
        ]),
        Platform::MacOS => v.extend([
            read(
                "startup.list",
                "Read Login Items, LaunchAgents and SM status",
            ),
            privi("startup.modify", "Enable or disable a login item"),
            read("services.list", "Read launchd agents and daemons"),
            privi("services.control", "Load/unload a launchd job"),
            read(
                "applications.list",
                "Read application bundles and Homebrew (when enabled)",
            ),
            privi(
                "applications.uninstall",
                "Remove an application bundle via native mechanisms",
            ),
            read(
                "security.status",
                "Read Firewall, Gatekeeper, FileVault and SIP status",
            ),
            read("updates.status", "Read softwareupdate status"),
        ]),
        Platform::Linux => v.extend([
            read("startup.list", "Read XDG autostart entries"),
            privi("startup.modify", "Enable or disable an autostart entry"),
            read("services.list", "Read systemd units (capability-detected)"),
            privi("services.control", "Control a systemd unit via polkit"),
            read(
                "applications.list",
                "Read dpkg/rpm/pacman package inventory",
            ),
            privi(
                "applications.uninstall",
                "Uninstall via the detected package manager",
            ),
            read(
                "security.status",
                "Read firewall, encryption and update signals",
            ),
            read("updates.status", "Read distribution update status"),
        ]),
    }
    CapabilityRegistry {
        platform,
        capabilities: v,
    }
}

pub fn system_information(platform: Platform) -> Result<SystemInformation> {
    let sys = refreshed_system();
    let cpus = sys.cpus();
    let brand = cpus
        .first()
        .map(|c| c.brand().to_string())
        .unwrap_or_else(|| "Unknown CPU".into());
    let freq = cpus.first().map(|c| c.frequency()).unwrap_or(0);
    let logical = cpus.len() as u32;
    let physical = sys.physical_core_count().unwrap_or(logical as usize) as u32;
    let host = sysinfo::System::host_name().unwrap_or_else(|| "unknown".into());
    let os_version = sysinfo::System::os_version().unwrap_or_default();
    let kernel = sysinfo::System::kernel_version().unwrap_or_default();
    let os_name = match platform {
        Platform::Windows => "Windows".to_string(),
        Platform::MacOS => "macOS".to_string(),
        Platform::Linux => std::fs::read_to_string("/etc/os-release")
            .ok()
            .and_then(|s| {
                s.lines().find(|l| l.starts_with("PRETTY_NAME=")).map(|l| {
                    l.trim_start_matches("PRETTY_NAME=")
                        .trim_matches('"')
                        .to_string()
                })
            })
            .unwrap_or_else(|| "Linux".into()),
    };
    Ok(SystemInformation {
        hostname: host,
        os_name,
        os_version: os_version.clone(),
        os_build: os_version,
        kernel_version: kernel,
        architecture: std::env::consts::ARCH.to_string(),
        platform,
        cpu_brand: brand,
        cpu_cores_physical: physical,
        cpu_cores_logical: logical,
        cpu_frequency_mhz: SupportState::available(freq),
        total_memory_bytes: sys.total_memory(),
        boot_time: ts(sysinfo::System::boot_time()),
        uptime_seconds: sysinfo::System::uptime(),
    })
}

/// Network byte-rate sampler. Stores cumulative counters between samples.
#[derive(Default)]
struct NetSampler {
    rx_total: u64,
    tx_total: u64,
    at: Option<SystemTime>,
}

static NET_SAMPLER: OnceLock<Mutex<NetSampler>> = OnceLock::new();

fn network_rates() -> (u64, u64) {
    let sampler = NET_SAMPLER.get_or_init(|| Mutex::new(NetSampler::default()));
    let mut s = sampler.lock().expect("net sampler poisoned");
    let nets = Networks::new_with_refreshed_list();
    let mut rx = 0u64;
    let mut tx = 0u64;
    for (_, data) in &nets {
        rx = rx.saturating_add(data.total_received());
        tx = tx.saturating_add(data.total_transmitted());
    }
    let now = SystemTime::now();
    let result = match s.at {
        Some(prev) => {
            let secs = now
                .duration_since(prev)
                .unwrap_or(Duration::ZERO)
                .as_secs_f64();
            if secs > 0.0 {
                let r = rx.saturating_sub(s.rx_total);
                let t = tx.saturating_sub(s.tx_total);
                ((r as f64 / secs) as u64, (t as f64 / secs) as u64)
            } else {
                (0, 0)
            }
        }
        None => (0, 0),
    };
    s.rx_total = rx;
    s.tx_total = tx;
    s.at = Some(now);
    result
}

/// OS-specific cumulative disk byte counters. Returns `None` where no
/// documented read-only interface exists (reported honestly as unsupported).
#[cfg(target_os = "windows")]
fn read_disk_totals() -> Option<(u64, u64)> {
    // Win32_PerfFormattedData_PerfDisk_LogicalDisk exposes per-second rates
    // directly, so no delta computation is needed.
    let v = run_json_command("powershell.exe", &[
        "-NoProfile", "-NonInteractive", "-Command",
        "Get-CimInstance Win32_PerfFormattedData_PerfDisk_LogicalDisk | Where-Object { $_.Name -ne '_Total' } | Select-Object DiskReadBytesPersec,DiskWriteBytesPersec | ConvertTo-Json -Compress -Depth 2",
    ]).ok()?;
    let mut read = 0u64;
    let mut write = 0u64;
    for disk in as_array(v) {
        read = read.saturating_add(
            disk.get("DiskReadBytesPersec")
                .and_then(serde_json::Value::as_u64)
                .unwrap_or(0),
        );
        write = write.saturating_add(
            disk.get("DiskWriteBytesPersec")
                .and_then(serde_json::Value::as_u64)
                .unwrap_or(0),
        );
    }
    Some((read, write))
}

#[cfg(target_os = "linux")]
fn read_disk_totals() -> Option<(u64, u64)> {
    let text = std::fs::read_to_string("/proc/diskstats").ok()?;
    let mut read_sectors = 0u64;
    let mut write_sectors = 0u64;
    for line in text.lines() {
        let c: Vec<&str> = line.split_whitespace().collect();
        if c.len() < 10 {
            continue;
        }
        let name = c[2];
        if name.starts_with("loop") || name.starts_with("ram") || name.starts_with("dm-") {
            continue;
        }
        read_sectors = read_sectors.saturating_add(c[5].parse::<u64>().unwrap_or(0));
        write_sectors = write_sectors.saturating_add(c[9].parse::<u64>().unwrap_or(0));
    }
    Some((
        read_sectors.saturating_mul(512),
        write_sectors.saturating_mul(512),
    ))
}

#[cfg(target_os = "macos")]
fn read_disk_totals() -> Option<(u64, u64)> {
    None // No stable, non-privileged disk I/O counter on macOS.
}

/// Caches results for up to 5 seconds because the Windows CIM query is
/// comparatively expensive. Linux uses cheap /proc reads with a delta.
#[derive(Default)]
struct DiskSampler {
    // read_total/write_total are read only by the Linux /proc sampler.
    #[allow(dead_code)]
    read_total: u64,
    #[allow(dead_code)]
    write_total: u64,
    at: Option<SystemTime>,
    // cached is read only by the Windows CIM sampler.
    #[allow(dead_code)]
    cached: Option<(u64, u64)>,
}
static DISK_SAMPLER: OnceLock<Mutex<DiskSampler>> = OnceLock::new();

fn disk_io_rates() -> (SupportState<u64>, SupportState<u64>) {
    let unsupported = || {
        (
            SupportState::unsupported(
                "Disk I/O counters are not exposed by this platform's documented APIs",
            ),
            SupportState::unsupported(
                "Disk I/O counters are not exposed by this platform's documented APIs",
            ),
        )
    };
    let totals = match read_disk_totals() {
        Some(t) => t,
        None => return unsupported(),
    };
    let sampler = DISK_SAMPLER.get_or_init(|| Mutex::new(DiskSampler::default()));
    let mut s = sampler.lock().expect("disk sampler poisoned");
    let now = SystemTime::now();

    #[cfg(target_os = "windows")]
    {
        // The WMI class already returns bytes/sec; only throttle the query.
        if s.at
            .map(|prev| now.duration_since(prev).unwrap_or(Duration::ZERO) < Duration::from_secs(5))
            .unwrap_or(false)
        {
            if let Some(cached) = s.cached {
                return (
                    SupportState::available(cached.0),
                    SupportState::available(cached.1),
                );
            }
        }
        s.at = Some(now);
        s.cached = Some(totals);
        (
            SupportState::available(totals.0),
            SupportState::available(totals.1),
        )
    }

    #[cfg(not(target_os = "windows"))]
    {
        let result = match s.at {
            Some(prev) => {
                let secs = now
                    .duration_since(prev)
                    .unwrap_or(Duration::ZERO)
                    .as_secs_f64();
                if secs > 0.0 {
                    let r = totals.0.saturating_sub(s.read_total);
                    let w = totals.1.saturating_sub(s.write_total);
                    (
                        SupportState::available((r as f64 / secs) as u64),
                        SupportState::available((w as f64 / secs) as u64),
                    )
                } else {
                    (SupportState::available(0), SupportState::available(0))
                }
            }
            None => (SupportState::available(0), SupportState::available(0)),
        };
        s.read_total = totals.0;
        s.write_total = totals.1;
        s.at = Some(now);
        result
    }
}

pub fn performance_metrics() -> Result<SystemMetrics> {
    let sys = refreshed_system();
    let (rx_rate, tx_rate) = network_rates();
    let (disk_read, disk_write) = disk_io_rates();
    let swap = sys.used_swap();
    Ok(SystemMetrics {
        timestamp: now_iso(),
        cpu_usage_percent: sys.global_cpu_info().cpu_usage(),
        per_core_usage_percent: sys.cpus().iter().map(|c| c.cpu_usage()).collect(),
        memory_used_bytes: sys.used_memory(),
        memory_available_bytes: sys.available_memory(),
        total_memory_bytes: sys.total_memory(),
        swap_used_bytes: if sys.total_swap() > 0 {
            SupportState::available(swap)
        } else {
            SupportState::unsupported("No swap configured")
        },
        disk_read_bytes_per_sec: disk_read,
        disk_write_bytes_per_sec: disk_write,
        network_receive_bytes_per_sec: rx_rate,
        network_transmit_bytes_per_sec: tx_rate,
        uptime_seconds: sysinfo::System::uptime(),
    })
}

const CRITICAL_PROCESSES: &[&str] = &[
    "system",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "services.exe",
    "lsass.exe",
    "winlogon.exe",
    "svchost.exe",
    "system idle process",
    "kernel_task",
    "launchd",
    "systemd",
    "init",
    "kthreadd",
];

fn is_critical(name: &str, pid: u32) -> bool {
    let lower = name.to_ascii_lowercase();
    CRITICAL_PROCESSES.contains(&lower.as_str()) || (pid <= 4 && cfg!(target_os = "windows"))
}

pub fn processes(page: usize, page_size: usize, search: &str) -> Result<Paged<ProcessInfo>> {
    let sys = refreshed_system();
    let query = search.trim().to_ascii_lowercase();
    let self_pid = std::process::id();
    let mut all: Vec<ProcessInfo> = sys
        .processes()
        .iter()
        .map(|(pid, p)| {
            let name = p.name().to_string();
            let critical = is_critical(&name, pid.as_u32());
            let exe = p
                .exe()
                .map(|p| p.to_string_lossy().to_string())
                .filter(|s| !s.is_empty());
            ProcessInfo {
                pid: pid.as_u32(),
                parent_pid: match p.parent() {
                    Some(pp) => SupportState::available(pp.as_u32()),
                    None => SupportState::unavailable("Parent not reported by OS"),
                },
                name,
                executable_path: match exe {
                    Some(path) => SupportState::available(path),
                    None => {
                        SupportState::unavailable("Executable path not accessible for this process")
                    }
                },
                owner: SupportState::unavailable(
                    "Process owner requires OS-specific identity lookup",
                ),
                cpu_usage_percent: p.cpu_usage(),
                memory_bytes: p.memory(),
                status: format!("{:?}", p.status()),
                is_system_critical: critical,
                can_terminate: !critical && pid.as_u32() != self_pid,
            }
        })
        .filter(|p| {
            p.name.to_ascii_lowercase().contains(&query) || p.pid.to_string().contains(&query)
        })
        .collect();
    all.sort_by(|a, b| {
        b.cpu_usage_percent
            .partial_cmp(&a.cpu_usage_percent)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let total = all.len();
    let start = page.saturating_sub(1) * page_size;
    let items = all.into_iter().skip(start).take(page_size).collect();
    Ok(Paged {
        items,
        total,
        page,
        page_size,
    })
}

pub fn terminate_process(pid: u32, force: bool) -> Result<ActionOutcome> {
    if pid == 0 || pid == std::process::id() {
        return Err(AppError::InvalidArgument(
            "Refusing to terminate PID 0 or SysPilot itself".into(),
        ));
    }
    let sys = refreshed_system();
    let process = sys
        .process(sysinfo::Pid::from_u32(pid))
        .ok_or_else(|| AppError::InvalidArgument(format!("Process {pid} no longer exists")))?;
    let name = process.name().to_string();
    if is_critical(&name, pid) {
        return Err(AppError::Permission(format!(
            "Refusing to terminate protected system process '{name}'"
        )));
    }

    if force {
        // Arguments are validated numeric PIDs; no user-controlled command strings.
        #[cfg(target_os = "windows")]
        let output = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .output();
        #[cfg(not(target_os = "windows"))]
        let output = Command::new("kill").args(["-9", &pid.to_string()]).output();
        match output {
            Ok(o) if o.status.success() => Ok(ActionOutcome::ok(format!(
                "Force termination requested for {name} (PID {pid})"
            ))),
            Ok(o) => Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&o.stderr).trim().to_string(),
                requires_elevation: true,
            }),
            Err(e) => Err(e.into()),
        }
    } else if process.kill() {
        Ok(ActionOutcome::ok(format!(
            "Graceful termination requested for {name} (PID {pid})"
        )))
    } else {
        Ok(ActionOutcome { success: false, message: format!("The OS refused to terminate {name} (PID {pid}); elevated authorization may be required"), requires_elevation: true })
    }
}

pub fn storage_volumes() -> Result<Vec<StorageVolume>> {
    let disks = Disks::new_with_refreshed_list();
    Ok(disks
        .list()
        .iter()
        .map(|d| {
            let total = d.total_space();
            let available = d.available_space();
            StorageVolume {
                name: d.name().to_string_lossy().to_string(),
                mount_point: d.mount_point().to_string_lossy().to_string(),
                file_system: SupportState::available(d.file_system().to_string_lossy().to_string()),
                total_bytes: total,
                available_bytes: available,
                used_bytes: total.saturating_sub(available),
                is_removable: d.is_removable(),
                // sysinfo has no read-only flag; report the conservative default.
                is_read_only: false,
            }
        })
        .collect())
}

pub fn hardware_information(platform: Platform) -> Result<HardwareInfo> {
    let sys = refreshed_system();
    let cpus = sys.cpus();
    let cpu = CpuInfo {
        brand: cpus
            .first()
            .map(|c| c.brand().to_string())
            .unwrap_or_default(),
        vendor: SupportState::unsupported("CPU vendor string requires an OS-specific adapter"),
        cores_physical: sys.physical_core_count().unwrap_or(cpus.len()) as u32,
        cores_logical: cpus.len() as u32,
        max_frequency_mhz: cpus
            .first()
            .map(|c| SupportState::available(c.frequency()))
            .unwrap_or_else(|| SupportState::unsupported("Frequency not reported")),
        architecture: std::env::consts::ARCH.to_string(),
    };
    let disks = Disks::new_with_refreshed_list();
    let devices: Vec<StorageDevice> = disks
        .list()
        .iter()
        .map(|d| StorageDevice {
            name: d.name().to_string_lossy().to_string(),
            model: SupportState::unsupported("Device model requires an OS-specific adapter"),
            size_bytes: d.total_space(),
            media_type: SupportState::unsupported("Media type requires an OS-specific adapter"),
        })
        .collect();
    Ok(HardwareInfo {
        cpu,
        memory: MemoryInfo {
            total_bytes: sys.total_memory(),
            modules: SupportState::unsupported(
                "Physical memory module details require an OS-specific adapter",
            ),
        },
        storage_devices: if devices.is_empty() {
            SupportState::unavailable("No storage devices reported")
        } else {
            SupportState::available(devices)
        },
        gpu: SupportState::unsupported("GPU details require an OS-specific adapter"),
        motherboard: SupportState::unsupported(
            "Motherboard details require an OS-specific adapter",
        ),
        battery: SupportState::unsupported("Battery details require an OS-specific adapter"),
        sensors: match platform {
            Platform::Linux => {
                SupportState::unsupported("Sensors require lm-sensors to be installed and enabled")
            }
            _ => SupportState::unsupported(
                "Sensor measurements are not exposed by this platform's documented APIs",
            ),
        },
    })
}

pub fn network_information() -> Result<NetworkConfiguration> {
    let nets = Networks::new_with_refreshed_list();
    let (rx_rate, tx_rate) = network_rates();
    let mut interfaces: Vec<NetworkInterfaceInfo> = nets
        .iter()
        .map(|(name, data)| NetworkInterfaceInfo {
            name: name.clone(),
            display_name: name.clone(),
            mac_address: {
                let mac = data.mac_address().to_string();
                if mac.is_empty() {
                    SupportState::unavailable("No MAC address reported")
                } else {
                    SupportState::available(mac)
                }
            },
            addresses: Vec::new(),
            status: "unknown".into(),
            receive_bytes: data.total_received(),
            transmit_bytes: data.total_transmitted(),
            receive_bytes_per_sec: rx_rate,
            transmit_bytes_per_sec: tx_rate,
        })
        .collect();
    interfaces.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(NetworkConfiguration {
        interfaces,
        dns_servers: SupportState::unsupported("DNS configuration requires an OS-specific adapter"),
        default_gateway: SupportState::unsupported(
            "Gateway configuration requires an OS-specific adapter",
        ),
    })
}

/// Validate a host before passing it to the OS ping utility.
pub fn validate_host(host: &str) -> Result<String> {
    let h = host.trim();
    if h.is_empty() || h.len() > 253 {
        return Err(AppError::InvalidArgument(
            "Host must be 1–253 characters".into(),
        ));
    }
    if !Regex::new(r"^[A-Za-z0-9._:\-\[\]]+$").unwrap().is_match(h) {
        return Err(AppError::InvalidArgument(
            "Host contains unsupported characters".into(),
        ));
    }
    Ok(h.to_string())
}

pub fn ping_host(host: &str, count: u32) -> Result<DiagnosticResult> {
    let host = validate_host(host)?;
    let count = count.clamp(1, 10);
    #[cfg(target_os = "windows")]
    let args = vec![
        "-n".to_string(),
        count.to_string(),
        "-w".to_string(),
        "1000".to_string(),
        host.clone(),
    ];
    #[cfg(not(target_os = "windows"))]
    let args = vec![
        "-c".to_string(),
        count.to_string(),
        "-W".to_string(),
        "1".to_string(),
        host.clone(),
    ];
    let output = Command::new("ping").args(&args).output()?;
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );

    let loss = Regex::new(r"(\d+(?:\.\d+)?)%\s*(?:packet\s+loss|loss)")
        .ok()
        .and_then(|r| r.captures(&text))
        .and_then(|c| c.get(1).and_then(|m| m.as_str().parse::<f32>().ok()))
        .unwrap_or(100.0);
    let latencies: Vec<f32> = Regex::new(r"time[=<]\s*(\d+(?:\.\d+)?)\s*ms")
        .ok()
        .map(|r| {
            r.captures_iter(&text)
                .filter_map(|c| c.get(1).and_then(|m| m.as_str().parse::<f32>().ok()))
                .collect()
        })
        .unwrap_or_default();
    let avg = if latencies.is_empty() {
        None
    } else {
        Some(latencies.iter().sum::<f32>() / latencies.len() as f32)
    };
    let min = latencies
        .iter()
        .copied()
        .fold(None::<f32>, |a, b| Some(a.map_or(b, |x| x.min(b))));
    let max = latencies
        .iter()
        .copied()
        .fold(None::<f32>, |a, b| Some(a.map_or(b, |x| x.max(b))));

    Ok(DiagnosticResult {
        host,
        packets_transmitted: count,
        packets_received: ((100.0 - loss) / 100.0 * count as f32).round() as u32,
        packet_loss_percent: loss,
        avg_latency_ms: avg.map_or_else(
            || SupportState::unavailable("No replies received"),
            SupportState::available,
        ),
        min_latency_ms: min.map_or_else(
            || SupportState::unavailable("No replies received"),
            SupportState::available,
        ),
        max_latency_ms: max.map_or_else(
            || SupportState::unavailable("No replies received"),
            SupportState::available,
        ),
        reached: output.status.success() && loss < 100.0,
    })
}

/// Opt-in download throughput check using a public, documented speed endpoint.
/// Upload is reported as unsupported rather than guessed.
pub fn measure_bandwidth() -> Result<BandwidthResult> {
    #[cfg(target_os = "windows")]
    let sink = "NUL";
    #[cfg(not(target_os = "windows"))]
    let sink = "/dev/null";

    let output = Command::new("curl")
        .args([
            "-s",
            "-o",
            sink,
            "-w",
            "%{speed_download}",
            "--max-time",
            "15",
            "https://speed.cloudflare.com/__down?bytes=5000000",
        ])
        .output()?;
    let text = String::from_utf8_lossy(&output.stdout);
    let rate = text
        .trim()
        .parse::<f64>()
        .ok()
        .filter(|v| v.is_finite() && *v > 0.0)
        .map(|v| v as u64);
    Ok(BandwidthResult {
        download_bytes_per_sec: rate.map_or_else(
            || SupportState::unavailable("Bandwidth endpoint unreachable or curl unavailable"),
            SupportState::available,
        ),
        upload_bytes_per_sec: SupportState::unsupported(
            "Upload throughput requires a dedicated speed-test service",
        ),
    })
}

pub fn unsupported_update_status() -> UpdateStatus {
    UpdateStatus {
        supported: false,
        updates: Vec::new(),
        pending_restart: SupportState::unsupported(
            "Update service not integrated on this platform",
        ),
        last_checked: SupportState::unsupported("Update service not integrated on this platform"),
        native_ui_available: false,
    }
}

pub fn unknown_security_overview() -> SecurityOverview {
    let check = |id: &str, label: &str| SecurityCheck {
        id: id.into(),
        label: label.into(),
        status: SecurityStatus::Unknown,
        detail: "This signal could not be read through a documented interface".into(),
        recommendation: SupportState::unsupported("No platform adapter for this security signal"),
    };
    SecurityOverview {
        checks: vec![
            check("firewall", "Firewall"),
            check("endpoint", "Antivirus / endpoint protection"),
            check("encryption", "Disk encryption"),
            check("updates", "System updates"),
            check("device-protection", "Device protection"),
        ],
        overall_note: "An unknown status is not a pass. Verify protection using the operating system's own security tooling.".into(),
    }
}

/// Run a short, allow-listed native command and parse its JSON output.
/// `program` is always a compile-time constant chosen by the adapter.
pub fn run_json_command(program: &str, args: &[&str]) -> Result<serde_json::Value> {
    let output = Command::new(program).args(args).output()?;
    if !output.status.success() {
        return Err(AppError::Other(format!(
            "{program} exited with {}: {}",
            output.status,
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let text = stdout.trim();
    if text.is_empty() {
        return Ok(serde_json::Value::Null);
    }
    Ok(serde_json::from_str(text)?)
}

pub fn json_string(v: Option<&serde_json::Value>, key: &str) -> SupportState<String> {
    v.and_then(|x| x.get(key))
        .and_then(|x| x.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| SupportState::available(s.to_string()))
        .unwrap_or_else(|| SupportState::unavailable(format!("{key} not reported")))
}

pub fn json_array(v: Option<&serde_json::Value>, key: &str) -> Vec<serde_json::Value> {
    v.and_then(|x| x.get(key))
        .map(|x| as_array(x.clone()))
        .unwrap_or_default()
}

/// PowerShell's `ConvertTo-Json` emits a single object instead of a one-element
/// array. Normalize both shapes before parsing.
pub fn as_array(v: serde_json::Value) -> Vec<serde_json::Value> {
    match v {
        serde_json::Value::Array(a) => a,
        serde_json::Value::Null => Vec::new(),
        other => vec![other],
    }
}

#[allow(dead_code)]
pub fn ip_config_from_command() -> (SupportState<Vec<String>>, SupportState<String>) {
    // Implemented by platform adapters with the correct native command.
    (
        SupportState::unsupported("IP configuration adapter not available"),
        SupportState::unsupported("Gateway adapter not available"),
    )
}

#[allow(dead_code)]
pub fn empty_lookup() -> HashMap<String, String> {
    HashMap::new()
}
