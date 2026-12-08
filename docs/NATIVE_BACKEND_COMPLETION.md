# Native Backend Completion Report — SysPilot 0.1.0

**Date:** 5 Dec 2026 · **Method:** static source inspection only. No build, compile, or native execution was possible on the development host.

## 1. Scope inspected

15 Rust source files, 5,381 lines. 59 `#[tauri::command]` functions, 59 registrations, no duplicates. SQLite schema at version 3. Three platform adapters selected by `#[cfg(target_os)]`. Unused `tokio` and `libc` declarations were removed from `Cargo.toml`.

## 2. Findings by requested category

| Category | Finding |
|---|---|
| Uncompiled code | **All of it.** `cargo check` cannot run: Application Control (os error 4551) blocks execution of signed-out/internally compiled build scripts. This is a host policy, not a source defect. |
| Unexecuted tests | 12 Rust unit tests written (DB: 4, privilege: 3, scanner: 5, including a `..` path-escape regression test). **0 executed.** |
| Missing dependencies | None identified from static `use` analysis. Unused `tokio`/`libc` declarations removed. |
| IPC serialization | All DTO structs carry `#[serde(rename_all = "camelCase")]`; `SupportState<T>` uses internally tagged `{status,value|reason}`. Enums align with TypeScript (`readOnly`, `notDetected`). 59 commands registered, no duplicates, 59 frontend command names and 57 preview fixtures. No mismatch found statically. |
| Permission handling | Central broker: allow-list → typed validation → capability lookup → native authorization → `ActionOutcome` → audit log. Critical processes/services protected. HKLM privacy settings are read-only. `State::clone()` risk removed; scope of `Mutex` guards is limited. |
| Error propagation | All commands return `Result<T, AppError>`; `AppError` implements `Serialize` with `kind`, `message`, `requiresElevation`. No `unwrap` in production paths outside static regex literals and poisoned-lock expectations. |
| Resource ownership | Shared state behind `Mutex`; history bounded to 500 samples; DB metrics capped at 5,000 rows; scan cancellation via `AtomicBool`; no long-lived borrowed state in commands. |
| Unsafe code | **0 `unsafe` blocks**, 0 `todo!()`, 0 `unimplemented!()`. |
| OS-specific risk | Windows: HKLM writes require elevation; registry paths are static. Linux/macOS: adapters are written but have never run; no platform was verified. |

## 3. Native capability verification (Phase 2)

**Static verification only. 0 of 59 commands have been executed against a real OS.** A command registration is not proof of operation. For each command the source shows validation, a typed result and an audit hook where stateful, but runtime confirmation requires an approved environment.

Preview fixtures in the browser are explicitly dev-only and never substitute for native verification.

The source-level IPC gate (`npm run verify:ipc`) passes with 59 frontend
command calls, 59 Rust command functions and 59 Tauri registrations. This
reduces naming/registration drift, but it remains static evidence and does not
change the count of commands executed against a real operating system.

The UI now exposes the saved prior service status and start type from
`get_service_rollback`, with a confirmation step before it requests restoration
through the existing authorized and audited service-control command. This is
frontend-tested; the Rust command and real OS restoration remain unverified
because native compilation is blocked as described above.

## 4. Safe device management improvements (Phase 3)

- Every destructive operation previews paths/sizes before confirmation: junk cleanup, duplicate cleanup, uninstall, process termination.
- Recycle-bin cleanup paths are canonicalised before the containment check, so `..` components cannot smuggle a file outside the temp/log folders or the last scanned root. A regression test is written for this (not executed on this host).
- Rollback information is now stored for: startup entries (`startup_backups.json`), privacy settings (`privacy_backups.json`), named application snapshots, and — newly added — **service changes** (`service_rollback` table, migration 3, captured before every `service.control` action and exposed via `get_service_rollback`).
- Process termination is irreversible by nature and is confirmed explicitly; protected processes cannot be terminated.
- Cancellation is exposed for storage scans; no cancellation for already-submitted OS commands.

## 5. Blockers to completion

1. Host Application Control blocks native compilation; no bypass attempted.
2. GitHub Actions cannot start on the linked account (email verification required), so the clean-runner build path is also paused.
3. No macOS or Linux host available for adapter verification.

## 6. Required next action

Verify the account email at `github.com/settings/emails`, then trigger `.github/workflows/release.yml`. Only after those runs succeed may any platform be called supported.

**Status label: Implemented but not compiled or tested (Rust).**
