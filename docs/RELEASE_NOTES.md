# Release Notes

## 0.1.0 — Foundation (unreleased, no build artifacts)

### Added
- Tauri 2 + React 18 + TypeScript + Vite project skeleton.
- Design system: dark-first graphite theme, light theme, high-contrast mode, accessible controls.
- All thirteen module views wired to typed IPC commands.
- Shared `OsAdapter` contract with Windows, macOS and Linux implementations.
- `SupportState<T>` for explicit unsupported/unavailable reporting.
- Capability registry and central privilege broker with allow-listed operations, argument validation and local audit log.
- SQLite persistence: 17 tables, versioned migrations, WAL, integrity checks, `VACUUM INTO` backup, validated restore and JSON export.
- Safe, cancelable storage scanner with sensitive-path exclusions and no deletion capability.
- Redaction of secrets and personal paths in local event logs.
- Vitest suite (14 executed tests) and Rust test source (11 tests, not executed here).
- CI workflow definitions for Windows / macOS / Linux.

### Changed
- Rollup pinned to the WASM build to work around host Application Control restrictions.

### Known issues
- Rust toolchain verification blocked on the development host; see TEST_REPORTS.md.
- No built or signed installers.
- Functional gaps listed in KNOWN_LIMITATIONS.md.

### Not included
- Signing, notarization, release checksums, multi-device support.
