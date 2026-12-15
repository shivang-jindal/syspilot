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

This wrapper uses Node's `os` module through a preload bridge, so it shows your real hostname, CPU model, OS release/build, RAM and uptime. It does **not** include the full Tauri native command set.

Start the dev server from a first terminal as in section 1, then in a second terminal:

```bash
cd syspilot
npm --prefix electron-app install
npm --prefix electron-app start
```

Or run a packaged Electron binary if one is available from the Releases page.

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
