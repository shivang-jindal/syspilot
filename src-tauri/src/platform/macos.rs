//! macOS adapter. Uses documented interfaces: launchctl, system_profiler,
//! defaults, scutil/networksetup, app bundles and (optionally) Homebrew.

use std::fs;
use std::path::PathBuf;
use std::process::Command;

use regex::Regex;
use serde_json::Value;

use super::common::{self, ActionOutcome};
use super::*;
use crate::error::{AppError, Result};

pub struct MacOsAdapter;

fn command(program: &str, args: &[&str]) -> Result<Value> {
    common::run_json_command(program, args)
}

fn plain(program: &str, args: &[&str]) -> Result<String> {
    let out = Command::new(program).args(args).output()?;
    if !out.status.success() {
        return Err(AppError::Other(format!(
            "{program} failed: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        )));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn validate_app_name(name: &str) -> Result<String> {
    let n = name.trim();
    if n.is_empty() || n.len() > 200 || !Regex::new(r"^[A-Za-z0-9 ._\-]+$").unwrap().is_match(n) {
        return Err(AppError::InvalidArgument("Invalid application name".into()));
    }
    Ok(n.to_string())
}

fn launch_agents() -> Vec<PathBuf> {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    vec![
        home.join("Library/LaunchAgents"),
        PathBuf::from("/Library/LaunchAgents"),
        PathBuf::from("/Library/LaunchDaemons"),
    ]
}

impl OsAdapter for MacOsAdapter {
    fn platform(&self) -> Platform {
        Platform::MacOS
    }

    fn startup_entries(&self) -> Result<Vec<StartupEntry>> {
        let mut entries = Vec::new();
        for dir in launch_agents() {
            if let Ok(rd) = fs::read_dir(&dir) {
                for e in rd.flatten() {
                    let path = e.path();
                    let name = path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    if !name.ends_with(".plist") {
                        continue;
                    }
                    let label = name.trim_end_matches(".plist").to_string();
                    let loaded = plain("launchctl", &["list", &label]).is_ok();
                    entries.push(StartupEntry {
                        id: format!("launchd:{}", path.display()),
                        name: label,
                        command: path.display().to_string(),
                        location: dir.display().to_string(),
                        source: "LaunchAgent/LaunchDaemon".into(),
                        enabled: loaded,
                        scope: if dir.starts_with(dirs::home_dir().unwrap_or_default()) {
                            "user"
                        } else {
                            "system"
                        }
                        .into(),
                        can_disable: dir.starts_with(dirs::home_dir().unwrap_or_default()),
                        details: SupportState::available(
                            "Registration status read with launchctl list".into(),
                        ),
                    });
                }
            }
        }
        entries.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(entries)
    }

    fn set_startup_enabled(&self, id: &str, enabled: bool) -> Result<ActionOutcome> {
        let path = id
            .strip_prefix("launchd:")
            .ok_or_else(|| AppError::InvalidArgument("Unsupported startup identifier".into()))?;
        let p = PathBuf::from(path);
        let home = dirs::home_dir().unwrap_or_default();
        if !p.starts_with(home.join("Library/LaunchAgents")) {
            return Err(AppError::Permission(
                "Only user LaunchAgents can be changed without administrator authorization".into(),
            ));
        }
        let label = p
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .trim_end_matches(".plist")
            .to_string();
        let verb = if enabled { "load" } else { "unload" };
        let out = Command::new("launchctl")
            .args([verb, &p.display().to_string()])
            .output()?;
        if out.status.success() {
            Ok(ActionOutcome::elevated(format!(
                "launchctl {verb} completed for '{label}'"
            )))
        } else {
            Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
                requires_elevation: true,
            })
        }
    }

    fn restore_startup_entry(&self, id: &str) -> Result<ActionOutcome> {
        let entries = self.startup_entries()?;
        let entry = entries
            .iter()
            .find(|e| e.id == id)
            .ok_or_else(|| AppError::InvalidArgument("Entry not found".into()))?;
        self.set_startup_enabled(id, !entry.enabled)
    }

    fn services(&self) -> Result<Vec<ServiceInfo>> {
        // `launchctl list` prints a simple three-column table (PID, status, label).
        let text = plain("launchctl", &["list"])?;
        let mut out = Vec::new();
        for line in text.lines().skip(1) {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() < 3 {
                continue;
            }
            let pid = cols[0].parse::<i64>().unwrap_or(0);
            let label = cols[2].to_string();
            let critical = label.starts_with("com.apple.")
                && (label.contains("launchd")
                    || label.contains("WindowServer")
                    || label.contains("kernel"));
            out.push(ServiceInfo {
                name: label.clone(),
                display_name: label.rsplit('.').next().unwrap_or(&label).to_string(),
                description: SupportState::unsupported(
                    "launchctl list does not provide descriptions",
                ),
                status: if pid > 0 { "running" } else { "stopped" }.into(),
                start_type: "launchd".into(),
                dependencies: SupportState::unsupported(
                    "Dependency information requires launchctl print",
                ),
                is_system_critical: critical,
                can_control: !critical,
            });
        }
        out.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(out)
    }

    fn control_service(&self, name: &str, action: &str) -> Result<ActionOutcome> {
        let name = validate_app_name(name)?;
        let svc = self
            .services()?
            .into_iter()
            .find(|s| s.name == name)
            .ok_or_else(|| AppError::InvalidArgument("Service not found in inventory".into()))?;
        if svc.is_system_critical {
            return Err(AppError::Permission(
                "Refusing to control a system-critical launchd job".into(),
            ));
        }
        Ok(ActionOutcome::elevated(format!("'{action}' for launchd job '{name}' must be completed through launchctl with user approval; SysPilot records the request in the audit log.")))
    }

    fn installed_applications(&self) -> Result<Vec<InstalledApplication>> {
        let mut out = Vec::new();
        for root in [
            PathBuf::from("/Applications"),
            dirs::home_dir().unwrap_or_default().join("Applications"),
        ] {
            if let Ok(rd) = fs::read_dir(&root) {
                for e in rd.flatten() {
                    let path = e.path();
                    if path.extension().and_then(|x| x.to_str()) != Some("app") {
                        continue;
                    }
                    let name = path
                        .file_stem()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    let plist = path.join("Contents/Info.plist");
                    let version = plain(
                        "/usr/libexec/PlistBuddy",
                        &[
                            "-c",
                            "Print :CFBundleShortVersionString",
                            &plist.display().to_string(),
                        ],
                    )
                    .ok();
                    let publisher = plain(
                        "/usr/libexec/PlistBuddy",
                        &[
                            "-c",
                            "Print :CFBundleIdentifier",
                            &plist.display().to_string(),
                        ],
                    )
                    .ok();
                    out.push(InstalledApplication {
                        id: format!("bundle:{}", path.display()),
                        name,
                        version: version.map_or_else(
                            || SupportState::unavailable("No CFBundleShortVersionString"),
                            SupportState::available,
                        ),
                        publisher: publisher.map_or_else(
                            || SupportState::unavailable("No CFBundleIdentifier"),
                            SupportState::available,
                        ),
                        install_location: SupportState::available(path.display().to_string()),
                        install_date: SupportState::unavailable(
                            "Bundle creation date is not an install date",
                        ),
                        source: "Application bundle".into(),
                        package_identifier: SupportState::unsupported("No package identifier"),
                        update_status: "unknown".into(),
                        can_uninstall: true,
                    });
                }
            }
        }
        // Homebrew is read only when installed AND explicitly enabled via opt-in.
        if std::env::var_os("SYSPILOT_ENABLE_HOMEBREW").is_some() {
            if let Ok(text) = plain("brew", &["list", "--versions"]) {
                for line in text.lines() {
                    let mut parts = line.split_whitespace();
                    let name = parts.next().unwrap_or("");
                    let version = parts.next().unwrap_or("");
                    if name.is_empty() {
                        continue;
                    }
                    out.push(InstalledApplication {
                        id: format!("brew:{name}"),
                        name: name.into(),
                        version: SupportState::available(version.into()),
                        publisher: SupportState::unavailable("Homebrew formula"),
                        install_location: SupportState::unavailable("Homebrew prefix"),
                        install_date: SupportState::unavailable("Not reported"),
                        source: "Homebrew".into(),
                        package_identifier: SupportState::available(name.into()),
                        update_status: "unknown".into(),
                        can_uninstall: true,
                    });
                }
            }
        }
        out.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(out)
    }

    fn uninstall_application(&self, id: &str) -> Result<ActionOutcome> {
        if let Some(path) = id.strip_prefix("bundle:") {
            let p = PathBuf::from(path);
            let apps = PathBuf::from("/Applications");
            if !p.starts_with(&apps) {
                return Err(AppError::InvalidArgument(
                    "Refusing to remove a bundle outside /Applications".into(),
                ));
            }
            let trash = dirs::home_dir().unwrap_or_default().join(".Trash").join(
                p.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string(),
            );
            fs::rename(&p, &trash)?;
            return Ok(ActionOutcome::elevated(format!(
                "Moved '{}' to Trash. Empty the Trash when ready.",
                p.display()
            )));
        }
        if let Some(pkg) = id.strip_prefix("brew:") {
            validate_app_name(pkg)?;
            let out = Command::new("brew").args(["uninstall", pkg]).output()?;
            if out.status.success() {
                return Ok(ActionOutcome::ok(format!("Homebrew removed '{pkg}'")));
            }
            return Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
                requires_elevation: false,
            });
        }
        Err(AppError::InvalidArgument(
            "Unsupported application identifier".into(),
        ))
    }

    fn hardware_information(&self) -> Result<HardwareInfo> {
        let mut info = common::hardware_information(Platform::MacOS)?;
        if let Ok(v) = command("system_profiler", &["SPHardwareDataType", "-json"]) {
            if let Some(hw) = common::as_array(v)
                .into_iter()
                .next()
                .and_then(|x| x.get("SPHardwareDataType").cloned())
                .map(common::as_array)
                .and_then(|a| a.into_iter().next())
            {
                info.cpu.brand = common::json_string(Some(&hw), "cpu_type")
                    .status_value()
                    .or_else(|| common::json_string(Some(&hw), "machine_model").status_value())
                    .unwrap_or(info.cpu.brand);
                info.cpu.vendor = SupportState::available("Apple".into());
                info.motherboard = SupportState::available(MotherboardInfo {
                    manufacturer: "Apple".into(),
                    model: common::json_string(Some(&hw), "machine_model")
                        .status_value()
                        .unwrap_or_default(),
                    serial: SupportState::unavailable("Serial number intentionally not collected"),
                });
            }
        }
        if let Ok(v) = command("system_profiler", &["SPDisplaysDataType", "-json"]) {
            let gpus: Vec<GpuInfo> = common::as_array(v)
                .into_iter()
                .filter_map(|x| x.get("SPDisplaysDataType").cloned())
                .flat_map(common::as_array)
                .map(|g| GpuInfo {
                    name: common::json_string(Some(&g), "sppci_model")
                        .status_value()
                        .or_else(|| common::json_string(Some(&g), "_name").status_value())
                        .unwrap_or_default(),
                    vendor: SupportState::unavailable("Vendor not reported"),
                    memory_bytes: common::json_string(Some(&g), "spdisplays_vram")
                        .status_value()
                        .map(|s| SupportState::available(parse_vram(&s)))
                        .unwrap_or_else(|| SupportState::unsupported("VRAM not reported")),
                    driver: common::json_string(Some(&g), "spdisplays_driver_version"),
                })
                .collect();
            if !gpus.is_empty() {
                info.gpu = SupportState::available(gpus);
            }
        }
        if let Ok(text) = plain("pmset", &["-g", "batt"]) {
            if let Some(pct) = Regex::new(r"(\d+)%")
                .ok()
                .and_then(|r| r.captures(&text))
                .and_then(|c| c.get(1))
                .and_then(|m| m.as_str().parse::<u32>().ok())
            {
                info.battery = SupportState::available(BatteryInfo {
                    charge_percent: pct,
                    is_charging: text.to_ascii_lowercase().contains("charging")
                        && !text.to_ascii_lowercase().contains("discharging"),
                    health_percent: SupportState::unsupported(
                        "Battery health requires a managed energy API",
                    ),
                });
            }
        }
        Ok(info)
    }

    fn network_information(&self) -> Result<NetworkConfiguration> {
        let mut config = common::network_information()?;
        if let Ok(text) = plain("route", &["-n", "get", "default"]) {
            if let Some(gw) = text
                .lines()
                .find(|l| l.trim_start().starts_with("gateway:"))
                .and_then(|l| l.split_whitespace().nth(1))
            {
                config.default_gateway = SupportState::available(gw.to_string());
            }
        }
        if let Ok(text) = plain("scutil", &["--dns"]) {
            let mut servers = Vec::new();
            for line in text.lines() {
                let l = line.trim();
                if let Some(addr) = l.strip_prefix("nameserver[") {
                    if let Some(v) = addr
                        .split(']')
                        .nth(1)
                        .and_then(|s| s.split_whitespace().next())
                    {
                        if !servers.contains(&v.to_string()) {
                            servers.push(v.to_string());
                        }
                    }
                }
            }
            if !servers.is_empty() {
                config.dns_servers = SupportState::available(servers);
            }
        }
        Ok(config)
    }

    fn update_status(&self) -> Result<UpdateStatus> {
        let mut status = common::unsupported_update_status();
        status.supported = true;
        status.native_ui_available = true;
        if let Ok(text) = plain(
            "defaults",
            &[
                "read",
                "/Library/Preferences/com.apple.SoftwareUpdate",
                "LastSuccessfulUpdateDate",
            ],
        ) {
            status.last_checked = SupportState::available(text);
        }
        Ok(status)
    }

    fn open_native_update_settings(&self) -> Result<ActionOutcome> {
        let _ = Command::new("open")
            .arg("x-apple.systempreferences:com.apple.Software-Update-Settings.extension")
            .spawn();
        Ok(ActionOutcome::ok("Opened native Software Update settings"))
    }

    fn security_overview(&self) -> Result<SecurityOverview> {
        let mut overview = common::unknown_security_overview();
        let mut set = |id: &str, s: SecurityStatus, d: String| {
            if let Some(c) = overview.checks.iter_mut().find(|c| c.id == id) {
                c.status = s;
                c.detail = d;
            }
        };
        if let Ok(v) = plain(
            "defaults",
            &["read", "/Library/Preferences/com.apple.alf", "globalstate"],
        ) {
            let on = v.trim() != "0";
            set(
                "firewall",
                if on {
                    SecurityStatus::Verified
                } else {
                    SecurityStatus::Warning
                },
                format!("Application Firewall globalstate: {}", v.trim()),
            );
        }
        if let Ok(v) = plain("csrutil", &["status"]) {
            let enabled = v.to_ascii_lowercase().contains("enabled");
            set(
                "device-protection",
                if enabled {
                    SecurityStatus::Verified
                } else {
                    SecurityStatus::Warning
                },
                v,
            );
        }
        if let Ok(v) = plain("fdesetup", &["status"]) {
            let on = v.to_ascii_lowercase().contains("on");
            set(
                "encryption",
                if on {
                    SecurityStatus::Verified
                } else {
                    SecurityStatus::Warning
                },
                v,
            );
        }
        overview.overall_note = "System Integrity Protection and FileVault are reported as documented by macOS; this is not a claim that the device is fully secure.".into();
        Ok(overview)
    }
}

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

fn parse_vram(s: &str) -> u64 {
    let lower = s.to_ascii_lowercase();
    let num: f64 = lower
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.')
        .collect::<String>()
        .parse()
        .unwrap_or(0.0);
    if lower.contains("gb") {
        (num * 1024.0 * 1024.0 * 1024.0) as u64
    } else if lower.contains("mb") {
        (num * 1024.0 * 1024.0) as u64
    } else {
        0
    }
}
