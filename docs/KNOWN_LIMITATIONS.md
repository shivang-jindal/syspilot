# Known Limitations

## Environment / verification
- No Rust code was compiled or tested on the development machine: Application Control blocked all available C compilers/linkers. Rust sources are review-ready but unverified.
- No installer was built for any OS. No macOS or Linux build was performed (cross-OS builds and Apple notarization require those platforms and credentials).
- No code signing or notarization; no release checksums exist.
- The frontend bundle exceeds Vite's 500 kB advisory threshold (mostly Recharts + React). Code-splitting is a future optimization.

## Functional gaps
- **winget integration** is implemented but depends on winget being installed and returning its optional JSON output format; older versions may yield no winget entries.
- **Service dependency information** is Windows-only; an in-app **service action history** view exists.
- **Cleanup recommendations** are shown as previews only; SysPilot intentionally has no delete command.
- **Bandwidth measurement** returns an explicit unsupported state rather than an invented number. Disk I/O is real on Windows and Linux; macOS reports explicit unsupported.
- **Update support** is partial: Windows HotFix history, WUA available-update search and pending-restart indicators are real; macOS last-check timestamp and Linux package-manager detection are thinner. SysPilot never installs updates.
- **Pending restart** is Windows-only.
- **Diagnostics grouping** is implemented; native log sources on macOS/Linux are not (local redacted events + Windows Event Log are used).
- **Process owner** is real on Windows (WMI); other OSes fall back to explicit unavailable states.
- **Registry-backed startup changes** are limited to the current user's Run key; system-wide entries return a permission error rather than silently elevating.

## Platform behaviour
- macOS Homebrew is read only when `SYSPILOT_ENABLE_HOMEBREW` is set — an explicit opt-in, as required.
- Linux service support depends on systemd being present; non-systemd systems receive an explicit unsupported error.
- `launchctl list` is parsed as a table; the output format can vary across macOS versions.
- Vendor-specific hardware sensors, GPU VRAM and battery health are reported as unsupported where no documented interface is available.

## Security
- No dependency audit, fuzz testing or penetration test was performed.
- Log redaction is regex-based and is not a complete data-loss-prevention system.

## Scope outside v1
- Multi-device remote administration.
- Cloud accounts, subscriptions and paid APIs.
- Firmware/BIOS modification.
- Arbitrary command execution from the UI (deliberately excluded).
