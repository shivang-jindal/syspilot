# SysPilot

A local-first, cross-platform operating system management suite. One desktop control center for inspecting, monitoring and managing Windows, macOS and Linux systems.

> **Status: Phase 1–6 implemented. CI is green on Windows/macOS/Linux (12/12 Rust tests, frontend tests, build, Clippy).** Installers are built as unsigned preview artifacts. See [Test Reports](docs/TEST_REPORTS.md) and [Release Status](docs/RELEASE_PLAN.md). **Run it:** [docs/RUN_LOCALLY.md](docs/RUN_LOCALLY.md).

## Design principles

- **Local-first and private.** Google sign-in is required to open the app. SysPilot does not run a cloud backend or sync system data; settings, history and the local database stay on this device. Google receives the sign-in request, and optional diagnostics remain opt-in. No subscription or paid API is required.
- **Honest data.** Missing capabilities are reported as `unsupported` / `unavailable`, never fabricated.
- **Safe by default.** No destructive file operation without an explicit preview and confirmation. No arbitrary command execution from the UI.
- **Least privilege.** The app runs as a normal user. Elevated operations go through a central privilege broker and native OS authorization (UAC / Service Management / polkit).
- **Controlled boundary.** The webview has no direct filesystem/shell/network access; all OS interaction goes through typed Rust commands.

## Architecture at a glance

```
React 18 + TypeScript + Vite  ──(typed IPC)──▶  Tauri 2 / Rust command layer
                                                   │
                                    ┌──────────────┼───────────────┐
                                    ▼              ▼               ▼
                              WindowsAdapter  MacOsAdapter   LinuxAdapter
                                    └──────── shared OsAdapter contract ────────┘
                                                   │
                                     SQLite (migrations, audit, history)
```

Full details: [Architecture](docs/ARCHITECTURE.md) · [Capability Matrix](docs/CAPABILITY_MATRIX.md) · [Database Schema](docs/DATABASE_SCHEMA.md) · [Security](docs/SECURITY.md).

## Repository layout

```
syspilot/
├── src/                  React/TypeScript frontend (13 modules, design system, tests)
├── src-tauri/            Rust backend (adapters, commands, DB, privilege broker, scanner)
├── docs/                 Architecture, capability matrix, schema, security, test reports
└── .github/workflows/    CI and per-OS release builds
```

## Quick start (development)

Prerequisites: Node 18+, Rust 1.77+, Tauri 2 system prerequisites for your OS, and a WebView2 runtime on Windows.

```bash
npm install
npm run tauri dev
```

Frontend-only checks (no Rust required):

```bash
npm test          # Vitest component / interaction / navigation tests
npm run build     # TypeScript check + production Vite bundle
```

Running `npm run dev` alone opens a browser shell that cannot reach the Rust command layer; use `npm run tauri dev` for the real desktop app.

## Modules

Command Center · Processes · Startup · Services · Applications · Storage · Hardware · Network · Updates · Security · **Privacy** · Diagnostics · Automation · Settings.

The Privacy Center explains, in plain language, what each Windows privacy setting does and exactly what happens when you turn it on or off. See [Privacy Controls](docs/PRIVACY_CONTROLS.md).

## Documentation

- [Installation & uninstallation](docs/INSTALLATION.md)
- [Publishing for free (GitHub Actions + Releases)](docs/PUBLISHING.md)
- [Developer guide](docs/DEVELOPER.md)
- [Feature completion matrix](docs/FEATURE_MATRIX.md)
- [OS capability matrix](docs/CAPABILITY_MATRIX.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [Security architecture & assessment](docs/SECURITY.md)
- [Test reports](docs/TEST_REPORTS.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Release notes](docs/RELEASE_NOTES.md)

## License

See [LICENSE](LICENSE).
