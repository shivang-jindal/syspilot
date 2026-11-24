# SysPilot Architecture

## 1. Boundaries

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | React 18, TypeScript, Vite, CSS variables | Rendering, interaction, accessibility, theme |
| IPC | `@tauri-apps/api/core::invoke` | Typed, named commands only |
| Command layer | Rust (`src-tauri/src/commands.rs`) | Input validation, adapter dispatch, audit hooks |
| Privilege broker | Rust (`privilege.rs`) | Allow-list → validate → capability → authorize → execute → audit |
| Platform adapters | `OsAdapter` trait + Windows/macOS/Linux impls | All OS interaction |
| Persistence | SQLite via `rusqlite` (bundled) | Settings, history, inventory, audit, jobs |
| Scanner | `scanner.rs` | Safe, cancelable folder analysis |

The webview is granted only Tauri `core:default`. There is no filesystem, shell, dialog, HTTP or OS plugin permission granted to frontend JavaScript. This is enforced by `src-tauri/capabilities/default.json`.

## 2. Shared contract

`OsAdapter` (`src-tauri/src/platform/mod.rs`) defines the common interface. Cross-platform defaults live in `platform/common.rs` and are built on `sysinfo` 0.30. Each platform adapter overrides only the methods where a documented native interface provides richer data.

```text
OsAdapter
├─ system_information / performance_metrics / processes
├─ terminate_process
├─ startup_entries / set_startup_enabled / restore_startup_entry
├─ services / control_service
├─ installed_applications / uninstall_application
├─ storage_volumes / hardware_information
├─ network_information / ping_host / measure_bandwidth
├─ update_status / open_native_update_settings
├─ security_overview / diagnostic_events
└─ capabilities → CapabilityRegistry
```

Every optional value is a `SupportState<T>`:

```rust
enum SupportState<T> { Available{value}, Unsupported{reason}, Unavailable{reason} }
```

It serializes to `{ "status": "available", "value": ... }` (or `unsupported`/`unavailable` with a `reason`), and the frontend renders explicit "Unsupported" / "Unavailable" states via `SupportValue`. No fabricated metrics.

## 3. Capability registry

`CapabilityRegistry` reports each operation as `Available`, `ReadOnly`, `Privileged`, `Unsupported` or `NotDetected`. The privilege broker consults it before executing anything stateful. See [CAPABILITY_MATRIX.md](CAPABILITY_MATRIX.md).

## 4. Privilege flow

```text
IPC command (e.g. control_service)
   → privilege::execute(operation, arguments)
       1. Operation::parse            (allow-list)
       2. validate(...)               (typed, bounded arguments)
       3. capability_level(...)        (platform registry)
       4. adapter.<operation>()        (native OS authorization happens here)
       5. ActionOutcome { success, message, requires_elevation }
       6. db::audit(...)               (local audit log)
```

The main binary declares `asInvoker` behaviour on Windows (no manifest requesting elevation). Administrator rights are requested only at the moment a privileged operation runs. No administrator passwords are stored.

## 5. Monitoring & resource use

- One cached `sysinfo::System` handle with a 100 ms minimum refresh interval (`common::refreshed_system`).
- Frontend polling is configurable (500 ms–600 s) and pausable; only the active module polls.
- A 500-sample in-memory ring buffer feeds the charts; SQLite keeps at most 5 000 metric rows.
- Long scans run on a dedicated thread with an `AtomicBool` cancellation flag; no blocking of the UI thread.
- Inventory tables use `INSERT ... ON CONFLICT DO UPDATE` and indexes on frequently queried columns.

## 6. Storage safety

`scanner.rs` enforces:

- Absolute paths only; sensitive/system roots refused (`SENSITIVE` denylist).
- WalkDir with `follow_links(false)` and a depth cap of 12.
- Hidden directories skipped.
- Cancellation checked on every entry and during hashing.
- Results are previews only: there is no delete function in the scanner or in any command.

## 7. Persistence

17 tables with a versioned migration (`database_migrations` + `PRAGMA user_version`), WAL journaling, foreign keys, `VACUUM INTO` backups, backup validation before restore, `PRAGMA integrity_check`, and JSON export. See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## 8. Process / data flow diagrams

### Read path (Command Center)

```text
CommandCenter.tsx → api.getMetrics() → invoke("get_performance_metrics")
  → commands::get_performance_metrics → adapter.performance_metrics()
  → sysinfo::System + Networks sampler → SystemMetrics (JSON)
  → frontend chart + history ring buffer + SQLite performance_history
```

### Write path (stop a service)

```text
Services.tsx → confirm dialog → api.controlService(name,"stop")
  → commands::control_service → privilege::execute("service.control", args)
  → Operation::parse → validate → capability check
  → WindowsAdapter::control_service → PowerShell Stop-Service (native authorization)
  → ActionOutcome → action_audit_log → UI message
```

## 9. Packaging pipeline (intended)

Separate CI runners per OS build signed/notarized artifacts and publish checksums. **No installer in this repository is currently signed or notarized.** See [INSTALLATION.md](INSTALLATION.md) and workflow files.
