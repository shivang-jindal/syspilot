# Platform Compatibility Matrix — SysPilot 0.1.0

**Legend:** ✅ verified on a real machine · ⚙️ implemented in source · ⚠️ partial · ❌ absent/unsupported. No adapter is counted as verified merely because it exists.

| Capability | Windows | macOS | Linux |
|---|---|---|---|
| System information / performance | ⚙️ | ⚙️ | ⚙️ |
| Process inventory & termination | ⚙️ | ⚙️ | ⚙️ |
| Startup inventory & reversible change | ⚙️ | ⚙️ | ⚙️ |
| Service inventory & control | ⚙️ | ⚙️ | ⚙️ |
| Installed applications / uninstall | ⚙️ | ⚙️ | ⚙️ |
| Storage volumes / scan / cleanup | ⚙️ | ⚙️ | ⚙️ |
| Hardware information | ⚙️ | ⚙️ | ⚙️ |
| Network info / ping | ⚙️ | ⚙️ | ⚙️ |
| Update status | ⚙️ | ⚠️ | ⚠️ |
| Security read-only signals | ⚙️ | ⚙️ | ⚙️ |
| Privacy controls (52 documented settings) | ⚙️ | ❌ Windows-only | ❌ Windows-only |
| Native build produced | ❌ | ❌ | ❌ |
| Real-device verification | ❌ | ❌ | ❌ |
| Installer / upgrade / uninstall | ❌ | ❌ | ❌ |

## Platform gates (independent)

**Windows gate:** compile with MSVC, verify `link.exe`/SDK availability, exercise native commands (service, startup, registry, event log, winget), verify UAC path, produce MSI + NSIS installer, test upgrade and uninstall.

**macOS gate:** compile on macOS for `x86_64-apple-darwin` and `aarch64-apple-darwin`; verify launchd/system_profiler/scutil; confirm permissions; produce DMG/PKG; signing/notarisation only if credentials exist.

**Linux gate:** build on Ubuntu/Debian and Fedora; verify systemd and non-systemd capability detection; verify apt/dnf/pacman adapters; produce DEB/RPM/AppImage; check desktop integration.

All three gates are **currently closed**: builds are blocked by the host policy locally and by GitHub account verification remotely.

## Statement

No platform is advertised as complete. The matrix above describes source-level implementation only. Nothing here is a claim of verified native behaviour.
