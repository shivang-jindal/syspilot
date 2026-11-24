# Installation & Uninstallation

> **There are currently no release artifacts.** The commands below describe the intended installation flow once CI produces signed/verified packages. Do not install anything from this repository yet.

## Prerequisites

- **Windows 10/11**: WebView2 Runtime (present on Windows 11 and recent Windows 10 builds), Visual Studio C++ Build Tools only for building from source.
- **macOS 12+**: Intel or Apple Silicon.
- **Linux**: glibc-based distribution (Ubuntu/Debian/Fedora), WebKit2GTK 4.1 runtime for AppImage/DEB/RPM.

## Building from source

```bash
git clone <repository-url> syspilot
cd syspilot/syspilot
npm install
npm run tauri build
```

The installer is written to `src-tauri/target/release/bundle/`.

## Intended install methods

| OS | Package | Install | Uninstall |
|---|---|---|---|
| Windows | MSI / NSIS `.exe` | Run installer; per-user or per-machine | Settings → Apps → SysPilot → Uninstall, or `msiexec /x` for MSI |
| Windows | Portable `.zip` (where practical) | Extract and run `SysPilot.exe` | Delete the extracted folder; user data remains in `%APPDATA%\syspilot` |
| macOS | `.dmg` | Open, drag SysPilot to Applications | Move app to Trash; remove `~/Library/Application Support/syspilot` optionally |
| macOS | `.pkg` (where appropriate) | Double-click installer | `sudo rm /usr/local/bin/syspilot` and remove the app bundle |
| Linux | `.deb` | `sudo apt install ./syspilot*.deb` | `sudo apt remove syspilot` |
| Linux | `.rpm` | `sudo dnf install ./syspilot*.rpm` | `sudo dnf remove syspilot` |
| Linux | `.AppImage` | `chmod +x SysPilot*.AppImage && ./SysPilot*.AppImage` | Delete the file; optionally install with AppImageLauncher |
| Linux | Flatpak (optional) | `flatpak install syspilot.flatpak` | `flatpak uninstall com.syspilot.desktop` |

## User data

Application data (settings, history, audit log) lives in the OS application-data directory and is **not** removed by uninstalling. To remove it fully, also delete the `syspilot` directory under:

- Windows: `%APPDATA%\syspilot`
- macOS: `~/Library/Application Support/syspilot`
- Linux: `~/.local/share/syspilot`

Back up or export data from Settings → Data & database before uninstalling.

## Google sign-in setup (required by the app, done in your Firebase project)

The app is gated behind Google sign-in. The Firebase config is already embedded in the source. In your Firebase console for `nexhigh-linux`:

1. **Authentication → Sign-in method → Google** — enable it and choose a support email.
2. **Authentication → Settings → Authorized domains** — add `localhost`, `127.0.0.1` and `tauri.localhost` (the desktop webview origin). Without these you will get "unauthorized-domain".
3. If your API key has **application restrictions**, allow the desktop/Web origin; otherwise the web key may be rejected on the desktop origin.
4. The sign-in screen appears before any module. If Firebase configuration is incomplete, the app fails early with a clear message instead of showing a broken gate.

Analytics (`G-57RP95FHDS`) is optional; if the webview blocks it, sign-in still works.

## Signing status

No build in this repository is signed or notarized. macOS Gatekeeper and Windows SmartScreen will warn until a Developer ID / code-signing certificate is used in CI.
