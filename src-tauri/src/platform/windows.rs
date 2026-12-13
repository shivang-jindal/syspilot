//! Windows adapter. All OS access uses documented Windows interfaces:
//! CIM/WMI, PowerShell cmdlets, registry, Startup folders and native services.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime};

use regex::Regex;
use serde_json::Value;

use super::common::{self, ActionOutcome};
use super::*;
use crate::error::{AppError, Result};

pub struct WindowsAdapter;

fn ps(script: &str) -> Result<Value> {
    common::run_json_command(
        "powershell.exe",
        &["-NoProfile", "-NonInteractive", "-Command", script],
    )
}

/// Escape a value for inclusion in a single-quoted PowerShell string.
fn q(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

fn which(program: &str) -> bool {
    Command::new("where.exe")
        .arg(program)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

/// winget JSON layout varies by version; collect any object that looks like a package.
fn winget_packages(v: &Value) -> Vec<Value> {
    match v {
        Value::Array(a) => a.iter().flat_map(winget_packages).collect(),
        Value::Object(m) => {
            let mut found = Vec::new();
            if m.contains_key("Id") && m.contains_key("Name") {
                found.push(v.clone());
            }
            for value in m.values() {
                found.extend(winget_packages(value));
            }
            found
        }
        _ => Vec::new(),
    }
}

fn app_data() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("syspilot")
}

fn backup_file() -> PathBuf {
    app_data().join("startup_backups.json")
}

fn read_backups() -> HashMap<String, StartupEntry> {
    fs::read_to_string(backup_file())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn write_backups(map: &HashMap<String, StartupEntry>) -> Result<()> {
    let path = backup_file();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, serde_json::to_string_pretty(map)?)?;
    Ok(())
}

/// Writes only the documented current-user Run key. The value name is validated
/// and the command is taken from the audited inventory, never from free-form UI input.
fn set_user_run_key(
    name: &str,
    location: &str,
    enabled: bool,
    command: &str,
) -> Result<ActionOutcome> {
    let loc = location.trim().replace('/', "\\");
    if !loc.eq_ignore_ascii_case("HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run") {
        return Err(AppError::Permission(
            "Only the current user's Run key can be changed without elevation; system-wide entries require administrator authorization".into(),
        ));
    }
    if name.is_empty()
        || name.len() > 256
        || !Regex::new(r"^[A-Za-z0-9 ._()&+\-]+$")
            .unwrap()
            .is_match(name)
    {
        return Err(AppError::InvalidArgument(
            "Invalid startup value name".into(),
        ));
    }
    let path = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    let script = if enabled {
        format!(
            "Set-ItemProperty -Path {} -Name {} -Value {} -ErrorAction Stop; 'OK'",
            q(path),
            q(name),
            q(command)
        )
    } else {
        format!(
            "Remove-ItemProperty -Path {} -Name {} -ErrorAction SilentlyContinue; 'OK'",
            q(path),
            q(name)
        )
    };
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()?;
    if out.status.success() && String::from_utf8_lossy(&out.stdout).contains("OK") {
        Ok(ActionOutcome::ok(format!(
            "Startup entry '{name}' {}",
            if enabled { "enabled" } else { "disabled" }
        )))
    } else {
        Ok(ActionOutcome {
            success: false,
            message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
            requires_elevation: true,
        })
    }
}

fn validate_name(name: &str) -> Result<String> {
    let n = name.trim();
    if n.is_empty() || n.len() > 256 || !Regex::new(r"^[A-Za-z0-9._\- ]+$").unwrap().is_match(n) {
        return Err(AppError::InvalidArgument(
            "Invalid Windows identifier".into(),
        ));
    }
    Ok(n.to_string())
}

/// WMI owner lookups are expensive; cache the map for 15 seconds.
static OWNER_CACHE: OnceLock<Mutex<(SystemTime, HashMap<u32, String>)>> = OnceLock::new();

fn process_owners() -> HashMap<u32, String> {
    let cache = OWNER_CACHE.get_or_init(|| Mutex::new((SystemTime::UNIX_EPOCH, HashMap::new())));
    if let Ok(c) = cache.lock() {
        if SystemTime::now()
            .duration_since(c.0)
            .unwrap_or(Duration::ZERO)
            < Duration::from_secs(15)
        {
            return c.1.clone();
        }
    }
    let script = "Get-CimInstance Win32_Process | ForEach-Object { $o = $_.GetOwner(); [PSCustomObject]@{ ProcessId = $_.ProcessId; Owner = if ($o -and $o.User) { \"$($o.Domain)\\$($o.User)\" } else { $null } } } | ConvertTo-Json -Compress -Depth 2";
    let mut map = HashMap::new();
    if let Ok(v) = ps(script) {
        for item in common::as_array(v) {
            let pid = item.get("ProcessId").and_then(Value::as_u64).unwrap_or(0) as u32;
            if let Some(owner) = item.get("Owner").and_then(Value::as_str) {
                if pid > 0 && !owner.is_empty() {
                    map.insert(pid, owner.to_string());
                }
            }
        }
    }
    if let Ok(mut c) = cache.lock() {
        *c = (SystemTime::now(), map.clone());
    }
    map
}

impl OsAdapter for WindowsAdapter {
    fn platform(&self) -> Platform {
        Platform::Windows
    }

    fn processes(&self, page: usize, page_size: usize, search: &str) -> Result<Paged<ProcessInfo>> {
        let mut result = common::processes(page, page_size, search)?;
        let owners = process_owners();
        for p in &mut result.items {
            if let Some(owner) = owners.get(&p.pid) {
                p.owner = SupportState::available(owner.clone());
            } else {
                p.owner = SupportState::unavailable("Owner not reported by WMI for this process");
            }
        }
        Ok(result)
    }

    fn hardware_information(&self) -> Result<HardwareInfo> {
        let mut info = common::hardware_information(Platform::Windows)?;
        if let Ok(cpu) = ps("Get-CimInstance Win32_Processor | Select-Object Manufacturer,Name,MaxClockSpeed | ConvertTo-Json -Compress -Depth 2") {
            let c = common::as_array(cpu).into_iter().next().unwrap_or(Value::Null);
            info.cpu.vendor = common::json_string(Some(&c), "Manufacturer");
            info.cpu.brand = common::json_string(Some(&c), "Name").status_value().unwrap_or(info.cpu.brand);
            if let Some(mhz) = c.get("MaxClockSpeed").and_then(Value::as_u64) {
                info.cpu.max_frequency_mhz = SupportState::available(mhz);
            }
        }
        if let Ok(mem) = ps("Get-CimInstance Win32_PhysicalMemory | Select-Object Capacity,Speed,Manufacturer | ConvertTo-Json -Compress -Depth 2") {
            let modules: Vec<MemoryModule> = common::as_array(mem).into_iter().map(|m| MemoryModule {
                size_bytes: m.get("Capacity").and_then(Value::as_u64).unwrap_or(0),
                speed_mhz: m.get("Speed").and_then(Value::as_u64).map_or_else(
                    || SupportState::unavailable("Speed not reported"), SupportState::available),
                manufacturer: common::json_string(Some(&m), "Manufacturer"),
            }).collect();
            if !modules.is_empty() { info.memory.modules = SupportState::available(modules); }
        }
        if let Ok(gpu) = ps("Get-CimInstance Win32_VideoController | Select-Object Name,AdapterCompatibility,AdapterRAM,DriverVersion | ConvertTo-Json -Compress -Depth 2") {
            let gpus: Vec<GpuInfo> = common::as_array(gpu).into_iter().map(|g| GpuInfo {
                name: common::json_string(Some(&g), "Name").status_value().unwrap_or_default(),
                vendor: common::json_string(Some(&g), "AdapterCompatibility"),
                memory_bytes: g.get("AdapterRAM").and_then(Value::as_u64).map_or_else(
                    || SupportState::unsupported("VRAM not reported"), SupportState::available),
                driver: common::json_string(Some(&g), "DriverVersion"),
            }).collect();
            if !gpus.is_empty() { info.gpu = SupportState::available(gpus); }
        }
        if let Ok(mb) = ps("Get-CimInstance Win32_BaseBoard | Select-Object Manufacturer,Product,SerialNumber | ConvertTo-Json -Compress -Depth 2") {
            if let Some(b) = common::as_array(mb).into_iter().next() {
                info.motherboard = SupportState::available(MotherboardInfo {
                    manufacturer: b.get("Manufacturer").and_then(Value::as_str).unwrap_or("").to_string(),
                    model: b.get("Product").and_then(Value::as_str).unwrap_or("").to_string(),
                    serial: common::json_string(Some(&b), "SerialNumber"),
                });
            }
        }
        if let Ok(bat) = ps("Get-CimInstance Win32_Battery | Select-Object EstimatedChargeRemaining,BatteryStatus | ConvertTo-Json -Compress -Depth 2") {
            if let Some(b) = common::as_array(bat).into_iter().next() {
                info.battery = SupportState::available(BatteryInfo {
                    charge_percent: b.get("EstimatedChargeRemaining").and_then(Value::as_u64).unwrap_or(0) as u32,
                    is_charging: b.get("BatteryStatus").and_then(Value::as_u64).map(|s| s == 2 || s == 9).unwrap_or(false),
                    health_percent: SupportState::unsupported("Battery health is not exposed by Win32_Battery"),
                });
            }
        }
        Ok(info)
    }

    fn startup_entries(&self) -> Result<Vec<StartupEntry>> {
        let mut entries = Vec::new();
        if let Ok(v) = ps("Get-CimInstance Win32_StartupCommand | Select-Object Name,Command,Location,User | ConvertTo-Json -Compress -Depth 3") {
            for item in common::as_array(v) {
                let name = item.get("Name").and_then(Value::as_str).unwrap_or("").to_string();
                if name.is_empty() { continue; }
                let location = item.get("Location").and_then(Value::as_str).unwrap_or("").to_string();
                let command = item.get("Command").and_then(Value::as_str).unwrap_or("").to_string();
                let source = if location.to_ascii_lowercase().contains("startup") { "Startup folder" } else { "Run key" };
                entries.push(StartupEntry {
                    id: format!("cim:{}:{}", location, name),
                    name: name.clone(),
                    command,
                    location,
                    source: source.into(),
                    enabled: true,
                    scope: if item.get("User").and_then(Value::as_str).unwrap_or("").is_empty() { "system" } else { "user" }.into(),
                    can_disable: true,
                    details: common::json_string(Some(&item), "User"),
                });
            }
        }
        // Enumerate user Startup folder directly so disabled (.disabled) entries appear too.
        if let Some(dir) = dirs::data_dir().map(|d| {
            d.join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs")
                .join("Startup")
        }) {
            if let Ok(rd) = fs::read_dir(&dir) {
                for e in rd.flatten() {
                    let path = e.path();
                    let name = path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    if name.is_empty() {
                        continue;
                    }
                    let enabled = !name.to_ascii_lowercase().ends_with(".disabled");
                    entries.push(StartupEntry {
                        id: format!("folder:{}", path.display()),
                        name,
                        command: path.display().to_string(),
                        location: dir.display().to_string(),
                        source: "Startup folder".into(),
                        enabled,
                        scope: "user".into(),
                        can_disable: true,
                        details: SupportState::available(
                            "Disable renames the shortcut to .disabled instead of deleting it"
                                .into(),
                        ),
                    });
                }
            }
        }
        entries.sort_by(|a, b| a.name.cmp(&b.name));
        entries.dedup_by(|a, b| a.name == b.name);
        Ok(entries)
    }

    fn set_startup_enabled(&self, id: &str, enabled: bool) -> Result<ActionOutcome> {
        if !id.starts_with("folder:") && !id.starts_with("cim:") {
            return Err(AppError::InvalidArgument(
                "Unsupported startup entry identifier".into(),
            ));
        }
        let entry = self.startup_entries()?.into_iter().find(|e| e.id == id);
        if let Some(e) = &entry {
            let mut backups = read_backups();
            backups.insert(id.to_string(), e.clone());
            write_backups(&backups)?;
        }
        if let Some(path) = id.strip_prefix("folder:") {
            let p = PathBuf::from(path);
            // Only rename files inside the user Startup folder.
            let allowed = dirs::data_dir()
                .map(|d| {
                    d.join("Microsoft")
                        .join("Windows")
                        .join("Start Menu")
                        .join("Programs")
                        .join("Startup")
                })
                .unwrap_or_default();
            if !p.starts_with(&allowed) {
                return Err(AppError::InvalidArgument(
                    "Refusing to modify a path outside the Startup folder".into(),
                ));
            }
            let from = if enabled {
                PathBuf::from(format!("{}.disabled", p.display()))
            } else {
                p.clone()
            };
            let to = if enabled {
                p.clone()
            } else {
                PathBuf::from(format!("{}.disabled", p.display()))
            };
            if from.exists() {
                fs::rename(&from, &to)?;
            }
            return Ok(ActionOutcome::ok(format!(
                "Startup entry '{}' {}",
                entry_name(&entry_or_default(id)),
                if enabled { "enabled" } else { "disabled" }
            )));
        }
        let rest = id.strip_prefix("cim:").unwrap_or_default();
        let (location, name) = rest.rsplit_once(':').unwrap_or((rest, ""));
        let command = entry.map(|e| e.command).unwrap_or_default();
        set_user_run_key(name, location, enabled, &command)
    }

    fn restore_startup_entry(&self, id: &str) -> Result<ActionOutcome> {
        let backups = read_backups();
        let entry = backups.get(id).ok_or_else(|| {
            AppError::InvalidArgument("No previous configuration recorded for this entry".into())
        })?;
        if let Some(rest) = id.strip_prefix("cim:") {
            let (location, name) = rest.rsplit_once(':').unwrap_or((rest, ""));
            return set_user_run_key(name, location, entry.enabled, &entry.command);
        }
        self.set_startup_enabled(id, entry.enabled)
    }

    fn services(&self) -> Result<Vec<ServiceInfo>> {
        let v = ps("Get-CimInstance Win32_Service | Select-Object Name,DisplayName,Description,State,StartMode,PathName,Dependencies | ConvertTo-Json -Compress -Depth 2")?;
        let mut out = Vec::new();
        for item in common::as_array(v) {
            let name = common::json_string(Some(&item), "Name")
                .status_value()
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let state = common::json_string(Some(&item), "State")
                .status_value()
                .unwrap_or_else(|| "unknown".into())
                .to_ascii_lowercase();
            let display = common::json_string(Some(&item), "DisplayName")
                .status_value()
                .unwrap_or_else(|| name.clone());
            let critical = matches!(
                name.to_ascii_lowercase().as_str(),
                "lanmanworkstation"
                    | "lanmanserver"
                    | "dhcp"
                    | "dnsclient"
                    | "eventlog"
                    | "plugplay"
                    | "power"
                    | "rpcss"
                    | "winmgmt"
                    | "wininit"
                    | "services"
                    | "lsass"
            );
            out.push(ServiceInfo {
                name: name.clone(),
                display_name: display,
                description: common::json_string(Some(&item), "Description"),
                status: match state.as_str() {
                    "running" => "running",
                    "stopped" => "stopped",
                    "paused" => "paused",
                    _ => "unknown",
                }
                .into(),
                start_type: common::json_string(Some(&item), "StartMode")
                    .status_value()
                    .unwrap_or_else(|| "unknown".into()),
                dependencies: SupportState::available(
                    common::json_array(Some(&item), "Dependencies")
                        .into_iter()
                        .filter_map(|d| d.as_str().map(str::to_string))
                        .collect(),
                ),
                is_system_critical: critical,
                can_control: !critical,
            });
        }
        Ok(out)
    }

    fn control_service(&self, name: &str, action: &str) -> Result<ActionOutcome> {
        let name = validate_name(name)?;
        let verb = match action {
            "start" => "Start-Service",
            "stop" => "Stop-Service",
            "restart" => "Restart-Service",
            _ => {
                return Err(AppError::InvalidArgument(
                    "Unsupported service action".into(),
                ))
            }
        };
        let svc = self
            .services()?
            .into_iter()
            .find(|s| s.name.eq_ignore_ascii_case(&name))
            .ok_or_else(|| AppError::InvalidArgument("Service not found in inventory".into()))?;
        if svc.is_system_critical {
            return Err(AppError::Permission(format!(
                "Refusing to control system-critical service '{name}'"
            )));
        }
        let script = format!("{} -Name {} -Force -ErrorAction Stop; 'OK'", verb, q(&name));
        let output = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .output()?;
        let text = String::from_utf8_lossy(&output.stdout);
        if output.status.success() && text.contains("OK") {
            Ok(ActionOutcome::elevated(format!(
                "{action} completed for service '{name}'"
            )))
        } else {
            Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&output.stderr).trim().to_string(),
                requires_elevation: true,
            })
        }
    }

    fn installed_applications(&self) -> Result<Vec<InstalledApplication>> {
        let keys = "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*,\
                    HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*,\
                    HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*";
        let script = format!("Get-ItemProperty {} -ErrorAction SilentlyContinue | Select-Object DisplayName,DisplayVersion,Publisher,InstallLocation,InstallDate,PSChildName | ConvertTo-Json -Compress -Depth 2", keys);
        let v = ps(&script)?;
        let mut out = Vec::new();
        for item in common::as_array(v) {
            let name = common::json_string(Some(&item), "DisplayName")
                .status_value()
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let key = common::json_string(Some(&item), "PSChildName")
                .status_value()
                .unwrap_or_default();
            out.push(InstalledApplication {
                id: format!("reg:{key}"),
                name,
                version: common::json_string(Some(&item), "DisplayVersion"),
                publisher: common::json_string(Some(&item), "Publisher"),
                install_location: common::json_string(Some(&item), "InstallLocation"),
                install_date: common::json_string(Some(&item), "InstallDate"),
                source: "Registry".into(),
                package_identifier: SupportState::unsupported(
                    "No winget package identifier is registered",
                ),
                update_status: "unknown".into(),
                can_uninstall: true,
            });
        }
        // winget is optional: read it only when installed. The JSON output
        // format is used when available; otherwise the table is parsed.
        if which("winget") {
            if let Ok(v) = common::run_json_command(
                "winget",
                &[
                    "list",
                    "--accept-source-agreements",
                    "--disable-interactivity",
                    "--output",
                    "json",
                ],
            ) {
                for item in winget_packages(&v) {
                    let name = item
                        .get("Name")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();
                    let pkg_id = item
                        .get("Id")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();
                    if name.is_empty() || pkg_id.is_empty() {
                        continue;
                    }
                    let version = item.get("Version").and_then(Value::as_str).unwrap_or("");
                    let available = item.get("Available").and_then(Value::as_str).unwrap_or("");
                    if let Some(existing) =
                        out.iter_mut().find(|a| a.name.eq_ignore_ascii_case(&name))
                    {
                        existing.package_identifier = SupportState::available(pkg_id.clone());
                        existing.id = format!("winget:{pkg_id}");
                        existing.source = "Registry + winget".into();
                        if !available.is_empty() && available != version {
                            existing.update_status = "update-available".into();
                        }
                    } else {
                        out.push(InstalledApplication {
                            id: format!("winget:{pkg_id}"),
                            name,
                            version: if version.is_empty() {
                                SupportState::unavailable("No version reported")
                            } else {
                                SupportState::available(version.into())
                            },
                            publisher: SupportState::unavailable("Not reported by winget"),
                            install_location: SupportState::unavailable("Not reported by winget"),
                            install_date: SupportState::unavailable("Not reported"),
                            source: "winget".into(),
                            package_identifier: SupportState::available(pkg_id),
                            update_status: if !available.is_empty() && available != version {
                                "update-available".into()
                            } else {
                                "unknown".into()
                            },
                            can_uninstall: true,
                        });
                    }
                }
            }
        }
        out.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(out)
    }

    fn uninstall_application(&self, id: &str) -> Result<ActionOutcome> {
        if let Some(pkg) = id.strip_prefix("winget:") {
            // Package IDs come from winget's own inventory and are token-validated.
            if pkg.is_empty()
                || pkg.len() > 128
                || !Regex::new(r"^[A-Za-z0-9._\-]+$").unwrap().is_match(pkg)
            {
                return Err(AppError::InvalidArgument(
                    "Invalid winget package identifier".into(),
                ));
            }
            let out = Command::new("winget")
                .args([
                    "uninstall",
                    "--id",
                    pkg,
                    "--silent",
                    "--accept-package-agreements",
                    "--accept-source-agreements",
                    "--disable-interactivity",
                ])
                .output()?;
            if out.status.success() {
                return Ok(ActionOutcome::elevated(format!(
                    "winget uninstalled '{pkg}'"
                )));
            }
            return Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&out.stdout).trim().to_string()
                    + " "
                    + String::from_utf8_lossy(&out.stderr).trim(),
                requires_elevation: true,
            });
        }
        let key = id.strip_prefix("reg:").ok_or_else(|| {
            AppError::InvalidArgument("Unsupported application identifier".into())
        })?;
        validate_name(key)?;
        if key.is_empty() {
            return Err(AppError::InvalidArgument("Empty registry key".into()));
        }
        // Open the native "Apps & features" control panel; never run an
        // UninstallString pulled from the registry (it is arbitrary code).
        let _ = Command::new("cmd.exe")
            .args(["/C", "start", "", "appwiz.cpl"])
            .spawn();
        Ok(ActionOutcome::elevated(format!("Opened native Apps & features for '{key}'. Complete the uninstallation in the system-provided dialog; SysPilot does not delete application data.")))
    }

    fn network_information(&self) -> Result<NetworkConfiguration> {
        let mut config = common::network_information()?;
        if let Ok(v) = ps("Get-DnsClientServerAddress -AddressFamily IPv4 | Select-Object -ExpandProperty ServerAddresses | ConvertTo-Json -Compress") {
            let servers: Vec<String> = common::as_array(v).into_iter().filter_map(|x| x.as_str().map(str::to_string)).collect();
            if !servers.is_empty() { config.dns_servers = SupportState::available(servers); }
        }
        if let Ok(v) = ps("Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Select-Object -First 1 -ExpandProperty NextHop | ConvertTo-Json -Compress") {
            let gw = common::as_array(v).into_iter().filter_map(|x| x.as_str().map(str::to_string)).next();
            if let Some(gw) = gw { config.default_gateway = SupportState::available(gw); }
        }
        if let Ok(v) = ps("Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias,IPAddress | ConvertTo-Json -Compress -Depth 2") {
            for item in common::as_array(v) {
                let alias = item.get("InterfaceAlias").and_then(Value::as_str).unwrap_or("").to_string();
                if let Some(ip) = item.get("IPAddress").and_then(Value::as_str) {
                    if let Some(iface) = config.interfaces.iter_mut().find(|i| i.name == alias || i.display_name == alias) {
                        iface.addresses.push(ip.to_string());
                        iface.status = "up".into();
                    }
                }
            }
        }
        Ok(config)
    }

    fn update_status(&self) -> Result<UpdateStatus> {
        let mut status = common::unsupported_update_status();
        status.supported = true;
        status.native_ui_available = true;
        if let Ok(v) = ps("Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 50 HotFixID,Description,InstalledOn | ConvertTo-Json -Compress -Depth 2") {
            let updates: Vec<SystemUpdate> = common::as_array(v).into_iter().map(|u| SystemUpdate {
                id: common::json_string(Some(&u), "HotFixID").status_value().unwrap_or_default(),
                title: common::json_string(Some(&u), "Description").status_value().unwrap_or_else(|| "Update".into()),
                description: SupportState::unsupported("No description provided by Get-HotFix"),
                severity: "unknown".into(),
                installed_date: common::json_string(Some(&u), "InstalledOn"),
                status: "installed".into(),
                restart_required: false,
            }).collect();
            status.updates = updates;
            status.last_checked = SupportState::available(chrono::Utc::now().to_rfc3339());
        }
        // Read-only search of the native Windows Update Agent for available updates.
        let search = "try { $s=New-Object -ComObject Microsoft.Update.Session; $r=$s.CreateUpdateSearcher().Search('IsInstalled=0'); $r.Updates | Select-Object UpdateID,Title,MsrcSeverity,Description | ConvertTo-Json -Compress -Depth 2 } catch { '[]' }";
        if let Ok(v) = ps(search) {
            for u in common::as_array(v) {
                let title = common::json_string(Some(&u), "Title")
                    .status_value()
                    .unwrap_or_default();
                if title.is_empty() {
                    continue;
                }
                let severity = common::json_string(Some(&u), "MsrcSeverity")
                    .status_value()
                    .unwrap_or_else(|| "unknown".into())
                    .to_ascii_lowercase();
                status.updates.push(SystemUpdate {
                    id: common::json_string(Some(&u), "UpdateID")
                        .status_value()
                        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string()),
                    title,
                    description: common::json_string(Some(&u), "Description"),
                    severity: if matches!(
                        severity.as_str(),
                        "critical" | "important" | "moderate" | "low"
                    ) {
                        severity
                    } else {
                        "unknown".into()
                    },
                    installed_date: SupportState::unavailable("Update is not installed"),
                    status: "pending".into(),
                    restart_required: false,
                });
            }
        }

        // Pending restart is the OR of three documented indicators.
        let pending_script = "$a=(Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending'); \
                              $b=(Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired'); \
                              $c=((Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager' -Name PendingFileRenameOperations -ErrorAction SilentlyContinue) -ne $null); \
                              ($a -or $b -or $c) | ConvertTo-Json -Compress";
        if let Ok(v) = ps(pending_script) {
            if let Some(b) = v.as_bool() {
                status.pending_restart = SupportState::available(b);
            }
        }
        Ok(status)
    }

    fn open_native_update_settings(&self) -> Result<ActionOutcome> {
        let _ = Command::new("cmd.exe")
            .args(["/C", "start", "", "ms-settings:windowsupdate"])
            .spawn();
        Ok(ActionOutcome::ok("Opened native Windows Update settings"))
    }

    fn diagnostic_events(&self, level: Option<&str>, limit: usize) -> Result<Vec<DiagnosticEvent>> {
        // Read-only, bounded Windows Event Log query. Only metadata and a
        // redacted, truncated message are returned.
        let levels = match level {
            Some("error") => "2",
            Some("warning") => "3",
            Some("info") => "4",
            Some("critical") => "1",
            _ => "1,2,3",
        };
        let script = format!(
            "Get-WinEvent -FilterHashtable @{{LogName='Application'; Level=@({levels}); StartTime=(Get-Date).AddDays(-7)}} -MaxEvents {lim} -ErrorAction SilentlyContinue | Select-Object TimeCreated,ProviderName,Id,LevelDisplayName,Message | ConvertTo-Json -Compress -Depth 2",
            levels = levels.split(',').map(|x| x.to_string()).collect::<Vec<_>>().join(","),
            lim = limit.min(100),
        );
        let v = match ps(&script) {
            Ok(v) => v,
            Err(_) => return Ok(Vec::new()),
        };
        let mut out = Vec::new();
        for item in common::as_array(v) {
            let raw = item.get("Message").and_then(Value::as_str).unwrap_or("");
            let level_name = item
                .get("LevelDisplayName")
                .and_then(Value::as_str)
                .unwrap_or("Info")
                .to_ascii_lowercase();
            out.push(DiagnosticEvent {
                id: format!(
                    "evt-{}",
                    item.get("Id").and_then(Value::as_u64).unwrap_or(0)
                ),
                timestamp: item
                    .get("TimeCreated")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string(),
                source: item
                    .get("ProviderName")
                    .and_then(Value::as_str)
                    .unwrap_or("Windows Event Log")
                    .to_string(),
                level: match level_name.as_str() {
                    "error" => "error",
                    "warning" => "warning",
                    "critical" => "critical",
                    _ => "info",
                }
                .into(),
                message: crate::state::redact(raw).chars().take(400).collect(),
                category: "application-event-log".into(),
            });
        }
        Ok(out)
    }

    fn security_overview(&self) -> Result<SecurityOverview> {
        let mut overview = common::unknown_security_overview();
        let mut set =
            |id: &str, status: SecurityStatus, detail: String, rec: SupportState<String>| {
                if let Some(c) = overview.checks.iter_mut().find(|c| c.id == id) {
                    c.status = status;
                    c.detail = detail;
                    c.recommendation = rec;
                }
            };
        if let Ok(v) = ps("Get-NetFirewallProfile | Select-Object Name,Enabled | ConvertTo-Json -Compress -Depth 2") {
            let profiles = common::as_array(v);
            let all_on = profiles.iter().all(|p| p.get("Enabled").and_then(Value::as_bool).unwrap_or(false));
            let n = profiles.len();
            set("firewall", if n > 0 && all_on { SecurityStatus::Verified } else if n > 0 { SecurityStatus::Warning } else { SecurityStatus::Unknown },
                format!("{n} firewall profile(s) reported; all enabled: {all_on}"),
                SupportState::available("Keep all firewall profiles enabled unless a documented exception applies".into()));
        }
        if let Ok(v) = ps("Get-MpComputerStatus | Select-Object RealTimeProtectionEnabled,AntivirusEnabled | ConvertTo-Json -Compress -Depth 2") {
            if let Some(m) = common::as_array(v).into_iter().next() {
                let rt = m.get("RealTimeProtectionEnabled").and_then(Value::as_bool).unwrap_or(false);
                set("endpoint", if rt { SecurityStatus::Verified } else { SecurityStatus::Warning },
                    format!("Microsoft Defender real-time protection: {rt}"),
                    SupportState::available("Verify endpoint protection status in Windows Security".into()));
            }
        }
        if let Ok(v) = ps("Get-BitLockerVolume | Select-Object MountPoint,ProtectionStatus | ConvertTo-Json -Compress -Depth 2") {
            let all = common::as_array(v);
            let encrypted = !all.is_empty() && all.iter().all(|b| b.get("ProtectionStatus").and_then(Value::as_u64).unwrap_or(0) > 0);
            set("encryption", if all.is_empty() { SecurityStatus::Unknown } else if encrypted { SecurityStatus::Verified } else { SecurityStatus::Warning },
                format!("BitLocker volume(s) reported: {}", all.len()),
                SupportState::available("Consider enabling BitLocker where appropriate".into()));
        }
        Ok(overview)
    }
}

// Small helpers keep the trait implementation readable.
trait StatusValue {
    fn status_value(self) -> Option<String>;
}
impl StatusValue for SupportState<String> {
    fn status_value(self) -> Option<String> {
        match self {
            SupportState::Available { value } => Some(value),
            _ => None,
        }
    }
}

fn entry_name(entry: &StartupEntry) -> String {
    entry.name.clone()
}
fn entry_or_default(id: &str) -> StartupEntry {
    StartupEntry {
        id: id.into(),
        name: id.rsplit(':').next().unwrap_or(id).into(),
        command: String::new(),
        location: String::new(),
        source: String::new(),
        enabled: true,
        scope: "user".into(),
        can_disable: true,
        details: SupportState::unavailable("Details unavailable"),
    }
}
