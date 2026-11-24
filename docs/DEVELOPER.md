# Developer Guide

## Layout

```
src/
  App.tsx                 module router, theme application
  lib/types.ts            the IPC contract mirrored from Rust
  lib/ipc.ts              typed invoke wrappers (the only OS gateway)
  components/             design-system primitives + shell
  modules/                13 feature modules
  styles/                 design tokens + global styles
src-tauri/src/
  platform/mod.rs         OsAdapter trait + all shared types
  platform/common.rs      cross-platform sysinfo defaults
  platform/{windows,macos,linux}.rs
  commands.rs             #[tauri::command] handlers
  privilege.rs            allow-list, validation, audit
  db/mod.rs               migrations, repositories, backup/export
  scanner.rs              safe folder scanning
  state.rs                AppState, settings, log redaction
```

## Adding a command

1. Add a typed wrapper in `src/lib/ipc.ts` and a type in `src/lib/types.ts`.
2. Add a `#[tauri::command]` function in `src-tauri/src/commands.rs`.
3. Register it in `tauri::generate_handler!` in `src-tauri/src/lib.rs`.
4. If it changes system state, route it through `privilege::execute` with a new allow-listed `Operation`.
5. If it needs platform-specific behaviour, add a default method to `OsAdapter` and override in the relevant adapter(s).
6. Add tests on both sides.

## Rules

- Never call OS APIs from JavaScript; never grant extra Tauri permissions to the webview.
- Never concatenate user input into a command string. Validate against a allow-list/regex first.
- Every optional metric must use `SupportState<T>` (Rust) / support-state rendering (TS).
- Never delete files in response to a scan; expose previews and require explicit confirmation.
- Keep the capability registry in sync with new operations.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server (frontend only; no Rust IPC) |
| `npm run tauri dev` | Full desktop app with hot reload |
| `npm test` | Vitest suite |
| `npm run build` | Type check + production bundle |
| `cargo test --all-targets` (in `src-tauri`) | Rust tests |
| `npm run tauri build` | Produce installers |

## Environment used for this iteration

All dependencies were installed on the E drive:
- Node modules: `E:\Downloads\SaaS projects\More\syspilot\node_modules`, npm cache at `...\.npm-cache`.
- Rust: `CARGO_HOME=...\.toolchains\cargo`, `RUSTUP_HOME=...\.toolchains\rustup`.
- Portable MinGW: `...\.toolchains\mingw` (download blocked from executing by host policy).

Set these environment variables yourself when running Cargo in a new shell on this machine.
