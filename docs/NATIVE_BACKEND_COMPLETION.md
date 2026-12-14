# Native Backend Completion Report — SysPilot 0.1.0

**Date:** 5 Dec 2026, updated 14 Dec 2026 · **Method:** static inspection on the development host plus real compilation, tests and Clippy on GitHub Actions runners (see `TEST_REPORTS.md`).

## 1. Scope inspected

15 Rust source files, 5,381 lines. 59 `#[tauri::command]` functions, 59 registrations, no duplicates. SQLite schema at version 3. Three platform adapters selected by `#[cfg(target_os)]`. Unused `tokio` and `libc` declarations were removed from `Cargo.toml`.

## 2. Findings by requested category

| Category | Finding |
|---|---|
| Uncompiled code | Cannot be compiled **on this PC**: Application Control (os error 4551) blocks execution of freshly compiled build scripts. The same source **was compiled on Windows/macOS/Linux runners** in GitHub Actions, all green. |
| Unexecuted tests | 12 Rust unit tests (DB: 4, privilege: 3, scanner: 5, including the `..` path-escape regression). **12 executed and passed on each of three CI platforms**; 0 executed locally. |
| Missing dependencies | None identified from static `use` analysis. Unused `tokio`/`libc` declarations removed. |
| IPC serialization | All DTO structs carry `#[serde(rename_all = "camelCase")]`; `SupportState<T>` uses internally tagged `{status,value|reason}`. Enums align with TypeScript (`readOnly`, `notDetected`). 59 commands registered, no duplicates, 59 frontend command names and 57 preview fixtures. No mismatch found statically. |
| Permission handling | Central broker: allow-list → typed validation → capability lookup → native authorization → `ActionOutcome` → audit log. Critical processes/services protected. HKLM privacy settings are read-only. `State::clone()` risk removed; scope of `Mutex` guards is limited. |
| Error propagation | All commands return `Result<T, AppError>`; `AppError` implements `Serialize` with `kind`, `message`, `requiresElevation`. No `unwrap` in production paths outside static regex literals and poisoned-lock expectations. |
| Resource ownership | Shared state behind `Mutex`; history bounded to 500 samples; DB metrics capped at 5,000 rows; scan cancellation via `AtomicBool`; no long-lived borrowed state in commands. |
| Unsafe code | **0 `unsafe` blocks**, 0 `todo!()`, 0 `unimplemented!()`. |
| OS-specific risk | Windows: HKLM writes require elevation; registry paths are static. Linux/macOS: adapters are written but have never run; no platform was verified. |

## 3. Native capability verification (Phase 2)

**The Rust library compiles and its unit tests pass on three CI platforms.** This is not the same as verifying each of the 59 commands against a real OS: registration is still not proof of a specific native operation, and no interactive device test was performed.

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
- Recycle-bin cleanup paths are canonicalised before the containment check, so `..` components cannot smuggle a file outside the temp/log folders or the last scanned root. The regression test for this passes in CI on all three platforms.
- Rollback information is now stored for: startup entries (`startup_backups.json`), privacy settings (`privacy_backups.json`), named application snapshots, and — newly added — **service changes** (`service_rollback` table, migration 3, captured before every `service.control` action and exposed via `get_service_rollback`).
- Process termination is irreversible by nature and is confirmed explicitly; protected processes cannot be terminated.
- Cancellation is exposed for storage scans; no cancellation for already-submitted OS commands.

## 5. Remaining limits

1. Host Application Control still blocks native compilation on this PC; no bypass attempted.
2. CI on Windows/macOS/Linux now compiles, tests and builds successfully — this blocker is resolved.
3. No interactive real-device verification of each native command has been done.
4. Windows EXE/MSI are unsigned; macOS artifacts are not notarized.

## 6. Next action

Run the downloaded installer on a real machine and exercise the native modules; sign/notarize for distribution. CI evidence: green release run `49243940799`, green CI run `49243922983`.

**Status label: Compiled, formatted, linted and unit-tested green in CI on Windows/macOS/Linux; not compiled on this host because of Application Control; individual native commands not device-verified.**
