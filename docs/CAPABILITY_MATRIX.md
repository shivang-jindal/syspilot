# OS Capability Matrix

Legend: ✅ implemented · 🔒 implemented, privileged · ⚠️ partial / read-only subset · ❌ not implemented · 🚫 unsupported by platform interface.

Statuses describe the **source implementation**, not a verified build on that OS (see [TEST_REPORTS.md](TEST_REPORTS.md)).

| Operation | Windows | macOS | Linux |
|---|---|---|---|
| System information, uptime, architecture | ✅ | ✅ | ✅ |
| CPU / RAM / network metrics | ✅ | ✅ | ✅ |
| Disk I/O rate | ✅ WMI `Win32_PerfFormattedData_PerfDisk_LogicalDisk` | 🚫 explicit unsupported state | ✅ `/proc/diskstats` delta |
| GPU information | ✅ WMI | ✅ system_profiler | ⚠️ lspci names only |
| Motherboard / battery / sensors | ✅ CIM | ⚠️ system_profiler + pmset | ✅ DMI + sysfs + sensors |
| Process inventory, CPU, memory, parent PID | ✅ | ✅ | ✅ |
| Process owner | ✅ WMI `GetOwner()` (15 s cache) | ⚠️ unavailable (UID only) | ⚠️ unavailable (UID only) |
| Terminate / force-terminate | 🔒 | 🔒 | 🔒 |
| Startup inventory | ✅ CIM + Startup folder | ✅ LaunchAgents/Daemons | ✅ XDG autostart |
| Startup enable/disable | 🔒 folder rename + current-user Run-key write (backup kept) | 🔒 user LaunchAgents via launchctl | 🔒 user .desktop rename |
| Startup restore | ✅ backed-up config | ⚠️ toggles previous state | ✅ backed-up file |
| Services inventory | ✅ Win32_Service | ✅ launchctl list | ✅ systemd (capability-detected) |
| Service start/stop/restart | 🔒 Stop/Start/Restart-Service | ⚠️ audited request + launchctl | 🔒 systemctl via polkit |
| Dependencies | ✅ WMI `Dependencies` | ❌ | ❌ |
| Service action history in UI | ✅ from audit log | ✅ from audit log | ✅ from audit log |
| Installed applications | ✅ registry uninstall keys | ✅ bundles + opt-in Homebrew | ✅ dpkg / rpm / pacman |
| winget integration | ✅ optional: detect, merge inventory, update status, uninstall | n/a | n/a |
| Uninstall | 🔒 native Apps & features UI | 🔒 move bundle to Trash / brew | 🔒 pkexec package removal |
| Storage volumes | ✅ | ✅ | ✅ |
| Folder size / large files / duplicates | ✅ | ✅ | ✅ |
| Network interfaces, traffic | ✅ | ✅ | ✅ |
| IP / DNS / gateway | ✅ PowerShell | ✅ scutil + route | ✅ /proc + resolv.conf |
| Ping / packet loss / latency | ✅ | ✅ | ✅ |
| Bandwidth measurement | ⚠️ explicit unsupported state | ⚠️ explicit unsupported state | ⚠️ explicit unsupported state |
| OS version / update history | ✅ Get-HotFix + WUA COM search (available updates) | ⚠️ last-check timestamp only | ⚠️ package-manager detection |
| Pending restart | ✅ three documented registry indicators | ❌ | ❌ |
| Native update UI | ✅ ms-settings | ✅ System Settings | 🚫 no single UI |
| Security signals | ✅ firewall/Defender/BitLocker | ✅ ALF/SIP/FileVault | ✅ ufw/firewall-cmd + ptrace_scope |
| Privacy controls (plain-English, reversible) | ✅ user settings writable, HKLM read-only | 🚫 Windows-only | 🚫 Windows-only |
| Event/diagnostic logs | ✅ Windows Event Log (redacted) | ⚠️ local app events | ⚠️ local app events |
| Automation (predefined only) | ✅ | ✅ | ✅ |
| DB backup/restore/export/integrity | ✅ | ✅ | ✅ |

## Explicit "unknown / unsupported" policy

- `SecurityStatus` has four states: `verified`, `warning`, `unknown`, `unsupported`. Unknown is never rendered as a pass.
- Bandwidth, disk I/O rates, process owner and several hardware fields use `SupportState` rather than zero-filled placeholders.
- A device is never declared "fully secure" based on a subset of checks.
