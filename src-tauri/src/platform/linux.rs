//! Linux adapter. Uses /proc, /sys, XDG autostart, systemd (capability-detected)
//! and the available package manager. No assumptions about distro tooling.

use std::fs;
use std::path::PathBuf;
use std::process::Command;

use regex::Regex;
use serde_json::Value;

use super::common::{self, ActionOutcome};
use super::*;
use crate::error::{AppError, Result};

pub struct LinuxAdapter;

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

fn try_plain(program: &str, args: &[&str]) -> Option<String> {
    plain(program, args).ok()
}

fn which(program: &str) -> bool {
    Command::new("sh")
        .args(["-c", &format!("command -v {}", program)])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

fn validate_token(s: &str) -> Result<String> {
    let t = s.trim();
    if t.is_empty() || t.len() > 128 || !Regex::new(r"^[A-Za-z0-9._+\-]+$").unwrap().is_match(t) {
        return Err(AppError::InvalidArgument("Invalid Linux identifier".into()));
    }
    Ok(t.to_string())
}

fn autostart_dirs() -> Vec<PathBuf> {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    let config = dirs::config_dir().unwrap_or_else(|| home.join(".config"));
    vec![
        config.join("autostart"),
        PathBuf::from("/etc/xdg/autostart"),
    ]
}

fn parse_desktop(path: &PathBuf) -> (String, String, bool) {
    let text = fs::read_to_string(path).unwrap_or_default();
    let mut name = String::new();
    let mut exec = String::new();
    let mut enabled = !text.lines().any(|l| l.starts_with("Hidden=true"));
    for line in text.lines() {
        if let Some(v) = line.strip_prefix("Name=") {
            if name.is_empty() {
                name = v.to_string();
            }
        }
        if let Some(v) = line.strip_prefix("Exec=") {
            if exec.is_empty() {
                exec = v.to_string();
            }
        }
        if line.starts_with("X-GNOME-Autostart-enabled=false") {
            enabled = false;
        }
    }
    let name = if name.is_empty() {
        path.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string()
    } else {
        name
    };
    (name, exec, enabled)
}

impl OsAdapter for LinuxAdapter {
    fn platform(&self) -> Platform {
        Platform::Linux
    }

    fn startup_entries(&self) -> Result<Vec<StartupEntry>> {
        let mut entries = Vec::new();
        for dir in autostart_dirs() {
            if let Ok(rd) = fs::read_dir(&dir) {
                for e in rd.flatten() {
                    let path = e.path();
                    let raw = path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    let disabled = raw.ends_with(".disabled");
                    if !(raw.ends_with(".desktop") || disabled) {
                        continue;
                    }
                    let (name, exec, mut enabled) = parse_desktop(&path);
                    if disabled {
                        enabled = false;
                    }
                    let user = dirs::config_dir()
                        .map(|c| dir.starts_with(c.join("autostart")))
                        .unwrap_or(false);
                    entries.push(StartupEntry {
                        id: format!("xdg:{}", path.display()),
                        name,
                        command: exec,
                        location: path.display().to_string(),
                        source: "XDG Autostart".into(),
                        enabled,
                        scope: if user { "user" } else { "system" }.into(),
                        can_disable: user,
                        details: SupportState::available(
                            "Disabled entries are renamed to .desktop.disabled, never deleted"
                                .into(),
                        ),
                    });
                }
            }
        }
        entries.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(entries)
    }

    fn set_startup_enabled(&self, id: &str, enabled: bool) -> Result<ActionOutcome> {
        let path =
            PathBuf::from(id.strip_prefix("xdg:").ok_or_else(|| {
                AppError::InvalidArgument("Unsupported startup identifier".into())
            })?);
        let user_dir = dirs::config_dir().unwrap_or_default().join("autostart");
        if !path.starts_with(&user_dir) {
            return Err(AppError::Permission(
                "Only user-level XDG autostart entries can be changed without root".into(),
            ));
        }
        // Keep a local backup before any state change.
        let backup = dirs::data_dir()
            .unwrap_or_default()
            .join("syspilot")
            .join("startup-backups");
        fs::create_dir_all(&backup)?;
        let _ = fs::copy(&path, backup.join(path.file_name().unwrap_or_default()));

        let from = if enabled {
            PathBuf::from(format!("{}.disabled", path.display()))
        } else {
            path.clone()
        };
        let to = if enabled {
            path.clone()
        } else {
            PathBuf::from(format!("{}.disabled", path.display()))
        };
        if from.exists() {
            fs::rename(&from, &to)?;
        }
        Ok(ActionOutcome::ok(format!(
            "Autostart entry '{}' {}",
            path.display(),
            if enabled { "enabled" } else { "disabled" }
        )))
    }

    fn restore_startup_entry(&self, id: &str) -> Result<ActionOutcome> {
        let backup_dir = dirs::data_dir()
            .unwrap_or_default()
            .join("syspilot")
            .join("startup-backups");
        let path = PathBuf::from(id.strip_prefix("xdg:").unwrap_or(id));
        let name = path.file_name().unwrap_or_default();
        let backup = backup_dir.join(name);
        let target = dirs::config_dir()
            .unwrap_or_default()
            .join("autostart")
            .join(name);
        if backup.exists() {
            fs::copy(&backup, &target)?;
        }
        self.set_startup_enabled(id, true)
    }

    fn services(&self) -> Result<Vec<ServiceInfo>> {
        if !which("systemctl") {
            return Err(AppError::Unsupported(
                "systemd is not available on this system".into(),
            ));
        }
        let text = plain(
            "systemctl",
            &[
                "list-units",
                "--type=service",
                "--all",
                "--no-pager",
                "--plain",
            ],
        )?;
        let mut out = Vec::new();
        for line in text.lines().skip(1) {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() < 4 {
                continue;
            }
            let name = cols[0].trim_end_matches(".service").to_string();
            let active = cols[2];
            let sub = cols[3];
            let critical = matches!(
                name.as_str(),
                "systemd-journald" | "dbus" | "systemd-udevd" | "NetworkManager" | "sshd"
            );
            out.push(ServiceInfo {
                name: name.clone(),
                display_name: name.clone(),
                description: SupportState::unavailable("Description requires systemctl show"),
                status: if active == "active" {
                    "running"
                } else if active == "failed" {
                    "unknown"
                } else {
                    "stopped"
                }
                .into(),
                start_type: if sub.contains("enabled") {
                    "enabled"
                } else {
                    "disabled/manual"
                }
                .into(),
                dependencies: SupportState::unsupported("Dependencies require systemctl show"),
                is_system_critical: critical,
                can_control: !critical,
            });
        }
        Ok(out)
    }

    fn control_service(&self, name: &str, action: &str) -> Result<ActionOutcome> {
        let name = validate_token(name)?;
        let svc = self
            .services()?
            .into_iter()
            .find(|s| s.name == name)
            .ok_or_else(|| AppError::InvalidArgument("Service not found in inventory".into()))?;
        if svc.is_system_critical {
            return Err(AppError::Permission(
                "Refusing to control a critical system service".into(),
            ));
        }
        let verb = match action {
            "start" => "start",
            "stop" => "stop",
            "restart" => "restart",
            _ => return Err(AppError::InvalidArgument("Unsupported action".into())),
        };
        let out = Command::new("systemctl")
            .args([verb, &format!("{name}.service")])
            .output()?;
        if out.status.success() {
            Ok(ActionOutcome::elevated(format!(
                "systemctl {verb} {name} succeeded"
            )))
        } else {
            Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
                requires_elevation: true,
            })
        }
    }

    fn installed_applications(&self) -> Result<Vec<InstalledApplication>> {
        let mut out = Vec::new();
        if which("dpkg-query") {
            if let Some(text) = try_plain(
                "dpkg-query",
                &[
                    "-W",
                    "-f=${Package}\\t${Version}\\t${Maintainer}\\t${Status}\\n",
                ],
            ) {
                for line in text.lines() {
                    let c: Vec<&str> = line.split('\t').collect();
                    if c.len() < 4 || !c[3].contains("install ok installed") {
                        continue;
                    }
                    out.push(InstalledApplication {
                        id: format!("apt:{}", c[0]),
                        name: c[0].into(),
                        version: SupportState::available(c[1].into()),
                        publisher: SupportState::available(c[2].into()),
                        install_location: SupportState::unsupported(
                            "dpkg does not report a single install location",
                        ),
                        install_date: SupportState::unavailable("Not reported"),
                        source: "dpkg".into(),
                        package_identifier: SupportState::available(c[0].into()),
                        update_status: "unknown".into(),
                        can_uninstall: true,
                    });
                }
            }
        } else if which("rpm") {
            if let Some(text) = try_plain(
                "rpm",
                &[
                    "-qa",
                    "--qf",
                    "%{NAME}\\t%{VERSION}-%{RELEASE}\\t%{VENDOR}\\n",
                ],
            ) {
                for line in text.lines() {
                    let c: Vec<&str> = line.split('\t').collect();
                    if c.len() < 2 {
                        continue;
                    }
                    out.push(InstalledApplication {
                        id: format!("rpm:{}", c[0]),
                        name: c[0].into(),
                        version: SupportState::available(c[1].into()),
                        publisher: if c.len() > 2 {
                            SupportState::available(c[2].into())
                        } else {
                            SupportState::unavailable("No vendor")
                        },
                        install_location: SupportState::unsupported(
                            "rpm does not report a single location",
                        ),
                        install_date: SupportState::unavailable("Not reported"),
                        source: "rpm".into(),
                        package_identifier: SupportState::available(c[0].into()),
                        update_status: "unknown".into(),
                        can_uninstall: true,
                    });
                }
            }
        } else if which("pacman") {
            if let Some(text) = try_plain("pacman", &["-Q"]) {
                for line in text.lines() {
                    let mut c = line.split_whitespace();
                    let name = c.next().unwrap_or("");
                    let version = c.next().unwrap_or("");
                    if name.is_empty() {
                        continue;
                    }
                    out.push(InstalledApplication {
                        id: format!("pacman:{name}"),
                        name: name.into(),
                        version: SupportState::available(version.into()),
                        publisher: SupportState::unavailable("Distribution repository"),
                        install_location: SupportState::unsupported(
                            "pacman does not report a single location",
                        ),
                        install_date: SupportState::unavailable("Not reported"),
                        source: "pacman".into(),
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
        let (prefix, package) = id.split_once(':').ok_or_else(|| {
            AppError::InvalidArgument("Unsupported application identifier".into())
        })?;
        let package = validate_token(package)?;
        let (program, args): (&str, Vec<String>) = match prefix {
            "apt" => (
                "pkexec",
                vec!["apt".into(), "remove".into(), "-y".into(), package.clone()],
            ),
            "rpm" => (
                "pkexec",
                vec!["dnf".into(), "remove".into(), "-y".into(), package.clone()],
            ),
            "pacman" => (
                "pkexec",
                vec![
                    "pacman".into(),
                    "-R".into(),
                    "--noconfirm".into(),
                    package.clone(),
                ],
            ),
            _ => return Err(AppError::InvalidArgument("Unknown package source".into())),
        };
        if !which(program) {
            return Ok(ActionOutcome {
                success: false,
                message: format!(
                    "'{program}' is not available; a polkit-capable desktop session is required"
                ),
                requires_elevation: true,
            });
        }
        let strs: Vec<&str> = args.iter().map(String::as_str).collect();
        let out = Command::new(program).args(&strs).output()?;
        if out.status.success() {
            Ok(ActionOutcome::elevated(format!(
                "Package manager removed '{package}'"
            )))
        } else {
            Ok(ActionOutcome {
                success: false,
                message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
                requires_elevation: true,
            })
        }
    }

    fn hardware_information(&self) -> Result<HardwareInfo> {
        let mut info = common::hardware_information(Platform::Linux)?;
        if let Some(vendor) = fs::read_to_string("/sys/class/dmi/id/sys_vendor")
            .ok()
            .filter(|s| !s.trim().is_empty())
        {
            if let Some(model) = fs::read_to_string("/sys/class/dmi/id/product_name").ok() {
                info.motherboard = SupportState::available(MotherboardInfo {
                    manufacturer: vendor.trim().into(),
                    model: model.trim().into(),
                    serial: SupportState::unavailable("Serial number intentionally not collected"),
                });
            }
        }
        if which("lspci") {
            if let Some(text) = try_plain("lspci", &["-nn"]) {
                let gpus: Vec<GpuInfo> = text
                    .lines()
                    .filter(|l| l.contains("VGA") || l.contains("3D controller"))
                    .map(|l| GpuInfo {
                        name: l
                            .split(": ")
                            .nth(1)
                            .unwrap_or(l)
                            .split('[')
                            .next()
                            .unwrap_or(l)
                            .trim()
                            .into(),
                        vendor: SupportState::unsupported("Vendor decoded by lspci -nn only"),
                        memory_bytes: SupportState::unsupported("VRAM not reported by lspci"),
                        driver: SupportState::unsupported("Driver requires sysfs inspection"),
                    })
                    .collect();
                if !gpus.is_empty() {
                    info.gpu = SupportState::available(gpus);
                }
            }
            let sensors: Vec<SensorInfo> = try_plain("sensors", &[])
                .map(|text| {
                    text.lines()
                        .filter_map(|l| {
                            let mut p = l.split_whitespace();
                            let name = p.next()?.trim_end_matches(':').to_string();
                            let val = p.next()?.trim_end_matches("°C").parse::<f32>().ok()?;
                            Some(SensorInfo {
                                name,
                                value: val,
                                unit: "°C".into(),
                                kind: "temperature".into(),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            if !sensors.is_empty() {
                info.sensors = SupportState::available(sensors);
            }
        }
        if let Ok(rd) = fs::read_dir("/sys/class/power_supply") {
            for e in rd.flatten() {
                let base = e.path();
                let capacity = base.join("capacity");
                if let Ok(pct) = fs::read_to_string(capacity) {
                    let status = fs::read_to_string(base.join("status")).unwrap_or_default();
                    info.battery = SupportState::available(BatteryInfo {
                        charge_percent: pct.trim().parse().unwrap_or(0),
                        is_charging: status.trim() == "Charging",
                        health_percent: SupportState::unsupported(
                            "Battery health is not exposed by sysfs",
                        ),
                    });
                    break;
                }
            }
        }
        Ok(info)
    }

    fn network_information(&self) -> Result<NetworkConfiguration> {
        let mut config = common::network_information()?;
        if let Ok(text) = fs::read_to_string("/etc/resolv.conf") {
            let servers: Vec<String> = text
                .lines()
                .filter_map(|l| {
                    l.strip_prefix("nameserver")
                        .map(str::trim)
                        .map(str::to_string)
                })
                .collect();
            if !servers.is_empty() {
                config.dns_servers = SupportState::available(servers);
            }
        }
        if let Ok(text) = fs::read_to_string("/proc/net/route") {
            for line in text.lines().skip(1) {
                let c: Vec<&str> = line.split_whitespace().collect();
                if c.len() > 2 && c[1] == "00000000" {
                    let hex = c[2];
                    let ip = [0usize, 2, 4, 6]
                        .iter()
                        .filter_map(|i| u8::from_str_radix(&hex[*i..*i + 2], 16).ok())
                        .map(|b| b.to_string())
                        .collect::<Vec<_>>()
                        .join(".");
                    config.default_gateway = SupportState::available(ip);
                    break;
                }
            }
        }
        if which("ip") {
            if let Some(text) = try_plain("ip", &["-4", "addr", "show"]) {
                let mut current = String::new();
                for line in text.lines() {
                    if line.chars().next().map(|c| c.is_numeric()).unwrap_or(false) {
                        current = line.split(':').nth(1).unwrap_or("").trim().to_string();
                    }
                    if let Some(addr) = line.trim().strip_prefix("inet ") {
                        let ip = addr.split_whitespace().next().unwrap_or("").to_string();
                        if let Some(iface) =
                            config.interfaces.iter_mut().find(|i| i.name == current)
                        {
                            iface.addresses.push(ip);
                            iface.status = "up".into();
                        }
                    }
                }
            }
        }
        Ok(config)
    }

    fn update_status(&self) -> Result<UpdateStatus> {
        let mut status = common::unsupported_update_status();
        status.supported = which("apt") || which("dnf") || which("pacman");
        if status.supported {
            status.last_checked = SupportState::available(chrono::Utc::now().to_rfc3339());
            status.native_ui_available = false;
        }
        Ok(status)
    }

    fn open_native_update_settings(&self) -> Result<ActionOutcome> {
        Ok(ActionOutcome {
            success: false,
            message: "Linux has no single native update UI; use your distribution's update manager"
                .into(),
            requires_elevation: false,
        })
    }

    fn security_overview(&self) -> Result<SecurityOverview> {
        let mut overview = common::unknown_security_overview();
        let mut set = |id: &str, s: SecurityStatus, d: String| {
            if let Some(c) = overview.checks.iter_mut().find(|c| c.id == id) {
                c.status = s;
                c.detail = d;
            }
        };
        if which("ufw") {
            if let Some(text) = try_plain("ufw", &["status"]) {
                let on = text.to_ascii_lowercase().starts_with("status: active");
                set(
                    "firewall",
                    if on {
                        SecurityStatus::Verified
                    } else {
                        SecurityStatus::Warning
                    },
                    text,
                );
            }
        } else if which("firewall-cmd") {
            if let Some(text) = try_plain("firewall-cmd", &["--state"]) {
                let on = text.trim() == "running";
                set(
                    "firewall",
                    if on {
                        SecurityStatus::Verified
                    } else {
                        SecurityStatus::Warning
                    },
                    text,
                );
            }
        }
        if let Ok(v) = Value::from_str(
            &fs::read_to_string("/proc/sys/kernel/yama/ptrace_scope").unwrap_or_default(),
        ) {
            let strict = v.as_i64().unwrap_or(0) >= 1;
            set(
                "device-protection",
                if strict {
                    SecurityStatus::Verified
                } else {
                    SecurityStatus::Warning
                },
                format!("ptrace_scope: {}", v),
            );
        }
        overview.overall_note = "Linux security signals vary by distribution. Unknown is not a pass; verify using your distribution's tooling.".into();
        Ok(overview)
    }
}

use std::str::FromStr;
