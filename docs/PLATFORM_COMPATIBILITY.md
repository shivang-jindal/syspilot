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
| Privacy controls (51 documented settings) | ⚙️ | ❌ Windows-only | ❌ Windows-only |
| Native build in CI | ✅ | ✅ | ✅ |
| Native build on this PC | ❌ host policy | n/a | n/a |
| Real-device GUI verification | ❌ | ❌ | ❌ |
| Installer produced (unsigned) | ✅ MSI + EXE | ✅ DMG + PKG | ✅ DEB + RPM + AppImage |

## Platform gates (independent)

**Windows gate:** compile with MSVC, verify `link.exe`/SDK availability, exercise native commands (service, startup, registry, event log, winget), verify UAC path, produce MSI + NSIS installer, test upgrade and uninstall.

**macOS gate:** compile on macOS for `x86_64-apple-darwin` and `aarch64-apple-darwin`; verify launchd/system_profiler/scutil; confirm permissions; produce DMG/PKG; signing/notarisation only if credentials exist.

**Linux gate:** build on Ubuntu/Debian and Fedora; verify systemd and non-systemd capability detection; verify apt/dnf/pacman adapters; produce DEB/RPM/AppImage; check desktop integration.

**Build gates:** passed in CI on all three platforms (green release run `49243940799`, commit `c50df07e`). Local build on this PC is still blocked by Application Control; no bypass was attempted.

**Device-verification gates:** still open. No interactive GUI/hardware test, UAC flow, signing/notarisation or upgrade/uninstall test has been performed.

## Statement

Platforms are reported as **built and unit-tested in CI**, not as fully verified on a real machine. The ✅ marks above mean a real installer artifact exists, not that every native command was exercised on a device.
