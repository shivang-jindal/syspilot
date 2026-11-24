# Database Schema

Engine: SQLite (bundled via `rusqlite`). Journal mode WAL, `foreign_keys=ON`, `synchronous=NORMAL`, 5 s busy timeout. Schema version is tracked in both `database_migrations` and `PRAGMA user_version` (currently **1**).

All tables are created by migration 1 in `src-tauri/src/db/mod.rs`. Migration is idempotent and runs on every open.

| Table | Purpose | Key columns / indexes |
|---|---|---|
| `app_settings` | Serialized application preferences | `key` PK, `value`, `updated_at` |
| `monitoring_preferences` | Monitoring configuration | singleton `id=1`, refresh interval, pause, history limit |
| `device_profiles` | One row per local device | `id` PK (hostname), OS fields, first/last seen |
| `hardware_snapshots` | Versioned hardware inventories | `id` PK, `device_id` FK, captured_at, payload JSON |
| `performance_history` | Bounded high-frequency metrics | `id` PK, idx_perf_time(captured_at DESC); retention 5 000 rows |
| `installed_applications` | Last-seen software inventory | `id` PK, idx_apps_name(name) |
| `startup_inventory` | Startup entries and backup payloads | `id` PK, enabled, command, backup |
| `service_inventory` | Last-seen service states | `name` PK, status, start_type |
| `storage_scan_jobs` | Scan job lifecycle | `id` PK, root_path, state, progress |
| `storage_scan_results` | Scan result payloads | `id` PK, `job_id` FK (CASCADE), kind, payload JSON |
| `diagnostic_reports` | Exported report records | `id` PK, created_at, path |
| `scheduled_tasks` | Predefined automation tasks | `id` PK, operation (allow-listed), enabled, requires_confirmation |
| `task_execution_history` | Task run results | `id` PK, `task_id` FK (CASCADE), result, success |
| `authorized_actions` | Definitions of privileged operations | `id` PK, capability_level, requires_elevation |
| `action_audit_log` | Every privileged action attempt | `id` PK, idx_audit_time(timestamp DESC), success, elevation_used, arguments, result |
| `notification_history` | Local notification records | `id` PK, kind, read |
| `database_migrations` | Applied migration ledger | `version` PK, applied_at, description |

## Integrity, backup and recovery

- `db::integrity_check()` runs `PRAGMA integrity_check` and returns an error if the result is not `ok`.
- `db::backup()` uses `VACUUM INTO <path>` — produces a consistent, compact copy without stopping the app.
- `db::restore()` copies the candidate to a temporary file, opens it, runs the integrity check, and only then atomically renames it into place. WAL/SHM sidecars are cleared.
- `db::export_json()` exports every table (minus internal migration bookkeeping) with an `exportedAt` and `schemaVersion` header.
- Foreign keys and transactions (`ON CONFLICT DO UPDATE`) make interrupted updates recoverable.

## Retention policy

High-frequency process data is **not** persisted. Only aggregate metrics are stored, capped at 5 000 rows. Process inventories are queried live on demand. Inventory tables store only the latest observation per entity.

## Default location

`dirs::data_dir()/syspilot/syspilot.db` (e.g. `%APPDATA%\syspilot\syspilot.db` on Windows, `~/Library/Application Support/syspilot/syspilot.db` on macOS, `~/.local/share/syspilot/syspilot.db` on Linux). Configurable in Settings.
