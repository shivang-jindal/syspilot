# Run SysPilot on your PC

SysPilot has three run modes. Pick the one you need.

## 1. Browser preview (easiest, no native build)

Requires Node 20+ (Node 24 recommended).

```bash
cd syspilot
npm ci
npm run dev
```

Open `http://127.0.0.1:1420/?previewAuth=1`.

`?previewAuth=1` is a **dev-only** shortcut for the browser preview. The real app requires Google sign-in. The preview shows real CPU-core count, approximate RAM, OS family and page uptime from your browser; CPU/network charts are simulated and disk I/O is reported as unsupported. A banner in the app states this.

## 2. Electron preview window (real OS specs, no privileged commands)

This wrapper reads real OS facts (hostname, CPU model, OS release/build, RAM, uptime) in the Electron main process and forwards them over a read-only preload bridge. It does **not** include the full Tauri native command set.

Development mode (loads the dev server from section 1, so keep it running):

```bash
cd syspilot
npm ci --prefix electron-app
npm --prefix electron-app start
```

Packaged mode (standalone, no dev server): the installer from the Releases page bundles the built UI and loads it from disk.

To build the installer yourself:

```bash
cd syspilot
npm ci && npm run build
npm ci --prefix electron-app
npm --prefix electron-app run dist
```

## 3. Full native desktop app (all 59 commands)

The real backend is Tauri 2 + Rust. On a machine where the Rust/MSVC toolchain is allowed:

```bash
cd syspilot
npm ci
npm run tauri dev
```

Build an installer:

```bash
npm run tauri build
```

On this particular development PC, native compilation is blocked by Application Control (`os error 4551`); no bypass was attempted. GitHub Actions builds the same source on clean Windows/macOS/Linux runners.

## Install with npm / npx (free)

Once the CLI package is published:

```bash
npx syspilot          # downloads the build for your OS from GitHub Releases and launches/unpacks it
npx syspilot --url    # prints the release page and direct download links
```

The CLI lives in `cli/`. Publish it (requires npm login plus a 2FA one-time password) with:

```bash
cd cli
npm publish
```

## Download a Windows EXE (no payment required)

Release: `https://github.com/shivang-jindal/syspilot/releases/tag/preview-49243940799`

The release is **public and free** — no account or payment is needed. It contains:
- `SysPilot.Preview.Setup.0.1.0.exe` — **Electron preview installer** (real OS specs, read-only; no privileged commands)
- `windows.tar.gz` — Tauri NSIS `SysPilot_0.1.0_x64-setup.exe` + MSI (full native backend)
- `SysPilot-Preview-win-x64.zip` — portable Electron EXE
- macOS/Linux archives and `SHA256SUMS.txt`

**PowerShell — Electron preview EXE:**
```powershell
curl.exe -L -o SysPilot-Preview-win-x64.zip https://github.com/shivang-jindal/syspilot/releases/download/preview-49243940799/SysPilot-Preview-win-x64.zip
Expand-Archive .\SysPilot-Preview-win-x64.zip -DestinationPath .\SysPilot-Preview
.\SysPilot-Preview\SysPilot-Preview.exe
```

**PowerShell — full native Tauri installer:**
```powershell
curl.exe -L -o windows.tar.gz https://github.com/shivang-jindal/syspilot/releases/download/preview-49243940799/windows.tar.gz
tar -xf windows.tar.gz
.\nsis\SysPilot_0.1.0_x64-setup.exe
```

**macOS / Linux terminal:**
```bash
curl -L -o SysPilot-Preview-win-x64.zip \
  https://github.com/shivang-jindal/syspilot/releases/download/preview-49243940799/SysPilot-Preview-win-x64.zip
```

All artifacts are **unsigned**; Windows SmartScreen and macOS Gatekeeper will warn. Verify the SHA256 value from `SHA256SUMS.txt` where provided.

## Verify the download

```powershell
Get-FileHash .\SysPilot-setup.exe -Algorithm SHA256
```
