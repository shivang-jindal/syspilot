//! Local SQLite persistence with versioned migrations, integrity checking,
//! retention limits, backup/restore and JSON export.

use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::json;

use crate::error::{AppError, Result};

pub const SCHEMA_VERSION: i64 = 3;

pub fn default_path() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("syspilot")
        .join("syspilot.db")
}

pub fn open(path: &Path) -> Result<Connection> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA foreign_keys=ON;
         PRAGMA busy_timeout=5000;
         PRAGMA synchronous=NORMAL;",
    )?;
    migrate(&conn)?;
    Ok(conn)
}

const MIGRATION_1: &str = r#"
CREATE TABLE IF NOT EXISTS database_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monitoring_preferences (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    refresh_interval_ms INTEGER NOT NULL DEFAULT 2000,
    monitoring_paused INTEGER NOT NULL DEFAULT 0,
    history_limit INTEGER NOT NULL DEFAULT 5000,
    collect_disk_io INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS device_profiles (
    id TEXT PRIMARY KEY,
    hostname TEXT NOT NULL,
    os_name TEXT NOT NULL,
    os_version TEXT NOT NULL,
    architecture TEXT NOT NULL,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hardware_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    captured_at TEXT NOT NULL,
    payload TEXT NOT NULL,
    FOREIGN KEY (device_id) REFERENCES device_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS performance_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    captured_at TEXT NOT NULL,
    cpu_usage_percent REAL NOT NULL,
    memory_used_bytes INTEGER NOT NULL,
    memory_available_bytes INTEGER NOT NULL,
    total_memory_bytes INTEGER NOT NULL,
    net_rx_bytes_per_sec INTEGER NOT NULL,
    net_tx_bytes_per_sec INTEGER NOT NULL,
    uptime_seconds INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_perf_time ON performance_history(captured_at DESC);

CREATE TABLE IF NOT EXISTS installed_applications (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    version TEXT,
    publisher TEXT,
    source TEXT NOT NULL,
    last_seen TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_apps_name ON installed_applications(name);

CREATE TABLE IF NOT EXISTS startup_inventory (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    source TEXT NOT NULL,
    enabled INTEGER NOT NULL,
    command TEXT NOT NULL,
    backup TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_inventory (
    name TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    status TEXT NOT NULL,
    start_type TEXT NOT NULL,
    last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS storage_scan_jobs (
    id TEXT PRIMARY KEY,
    root_path TEXT NOT NULL,
    state TEXT NOT NULL,
    progress REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    finished_at TEXT
);

CREATE TABLE IF NOT EXISTS storage_scan_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    FOREIGN KEY (job_id) REFERENCES storage_scan_jobs(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_scan_job ON storage_scan_results(job_id);

CREATE TABLE IF NOT EXISTS diagnostic_reports (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    title TEXT NOT NULL,
    path TEXT
);

CREATE TABLE IF NOT EXISTS scheduled_tasks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    operation TEXT NOT NULL,
    schedule TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 0,
    requires_confirmation INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_execution_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    result TEXT,
    success INTEGER,
    FOREIGN KEY (task_id) REFERENCES scheduled_tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authorized_actions (
    id TEXT PRIMARY KEY,
    operation TEXT NOT NULL,
    description TEXT NOT NULL,
    capability_level TEXT NOT NULL,
    requires_elevation INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS action_audit_log (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    operation TEXT NOT NULL,
    arguments TEXT NOT NULL,
    result TEXT NOT NULL,
    elevation_used INTEGER NOT NULL,
    success INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_time ON action_audit_log(timestamp DESC);

CREATE TABLE IF NOT EXISTS notification_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_cleanup TEXT
);
"#;

const MIGRATION_2: &str = r#"
CREATE TABLE IF NOT EXISTS local_auth_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    provider TEXT NOT NULL,
    subject TEXT NOT NULL,
    email TEXT,
    name TEXT,
    picture_url TEXT,
    signed_in_at TEXT NOT NULL
);
"#;

const MIGRATION_3: &str = r#"
CREATE TABLE IF NOT EXISTS service_rollback (
    name TEXT PRIMARY KEY,
    previous_start_type TEXT NOT NULL,
    previous_status TEXT NOT NULL,
    captured_at TEXT NOT NULL
);
"#;

pub fn migrate(conn: &Connection) -> Result<()> {
    let version: i64 = conn
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .unwrap_or(0);
    if version < 1 {
        conn.execute_batch(MIGRATION_1)?;
        conn.execute(
            "INSERT OR REPLACE INTO database_migrations (version, applied_at, description) VALUES (?1, ?2, ?3)",
            params![1, Utc::now().to_rfc3339(), "Initial SysPilot schema"],
        )?;
        conn.pragma_update(None, "user_version", 1)?;
    }
    if version < 2 {
        conn.execute_batch(MIGRATION_2)?;
        conn.execute(
            "INSERT OR REPLACE INTO database_migrations (version, applied_at, description) VALUES (?1, ?2, ?3)",
            params![2, Utc::now().to_rfc3339(), "Optional local sign-in profile"],
        )?;
    }
    if version < 3 {
        conn.execute_batch(MIGRATION_3)?;
        conn.execute(
            "INSERT OR REPLACE INTO database_migrations (version, applied_at, description) VALUES (?1, ?2, ?3)",
            params![3, Utc::now().to_rfc3339(), "Service rollback information"],
        )?;
    }
    if version < SCHEMA_VERSION {
        conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
    }
    seed_tasks(conn)?;
    Ok(())
}

fn seed_tasks(conn: &Connection) -> Result<()> {
    let now = Utc::now().to_rfc3339();
    let tasks = [
        (
            "report-daily",
            "Daily system report",
            "Generate a local report of system health and inventory",
            "generate_report",
            "daily 09:00",
            0,
        ),
        (
            "temp-files-weekly",
            "Weekly temporary-file report",
            "List temporary files older than 7 days for review (never auto-deletes)",
            "temp_file_report",
            "weekly",
            1,
        ),
        (
            "startup-check",
            "Startup change check",
            "Record the current startup inventory for comparison",
            "startup_snapshot",
            "daily",
            0,
        ),
        (
            "update-check",
            "Update status check",
            "Read update status from the native OS service",
            "update_status_check",
            "daily",
            0,
        ),
    ];
    for (id, name, desc, op, schedule, confirm) in tasks {
        conn.execute(
            "INSERT OR IGNORE INTO scheduled_tasks (id, name, description, operation, schedule, enabled, requires_confirmation, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7)",
            params![id, name, desc, op, schedule, confirm, now],
        )?;
    }
    Ok(())
}

pub fn integrity_check(conn: &Connection) -> Result<String> {
    let result: String = conn.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    if result.eq_ignore_ascii_case("ok") {
        Ok(result)
    } else {
        Err(AppError::Other(format!(
            "Database integrity check failed: {result}"
        )))
    }
}

pub fn backup(conn: &Connection, destination: &Path) -> Result<()> {
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)?;
    }
    let dest = destination.to_string_lossy().to_string();
    conn.execute("VACUUM INTO ?1", params![dest])?;
    Ok(())
}

pub fn restore(source: &Path, destination: &Path) -> Result<()> {
    if !source.exists() {
        return Err(AppError::InvalidArgument(
            "Backup file does not exist".into(),
        ));
    }
    let tmp = destination.with_extension("restore-tmp");
    fs::copy(source, &tmp)?;
    // Validate the candidate before replacing the live database.
    let check = open(&tmp)?;
    integrity_check(&check)?;
    drop(check);
    fs::rename(&tmp, destination)?;
    let _ = fs::remove_file(destination.with_extension("db-wal"));
    let _ = fs::remove_file(destination.with_extension("db-shm"));
    Ok(())
}

pub fn export_json(conn: &Connection, destination: &Path) -> Result<()> {
    let tables = [
        "app_settings",
        "monitoring_preferences",
        "device_profiles",
        "hardware_snapshots",
        "performance_history",
        "installed_applications",
        "startup_inventory",
        "service_inventory",
        "storage_scan_jobs",
        "storage_scan_results",
        "diagnostic_reports",
        "scheduled_tasks",
        "task_execution_history",
        "authorized_actions",
        "action_audit_log",
        "notification_history",
    ];
    let mut root = serde_json::Map::new();
    root.insert("exportedAt".into(), json!(Utc::now().to_rfc3339()));
    root.insert("schemaVersion".into(), json!(SCHEMA_VERSION));
    for table in tables {
        let mut stmt = conn.prepare(&format!("SELECT * FROM {table}"))?;
        let cols: Vec<String> = stmt
            .column_names()
            .iter()
            .map(|c| c.name().to_string())
            .collect();
        let rows = stmt.query_map([], |row| {
            let mut obj = serde_json::Map::new();
            for (i, col) in cols.iter().enumerate() {
                let value: String = row
                    .get::<_, rusqlite::types::Value>(i)
                    .map(|v| match v {
                        rusqlite::types::Value::Text(s) => s,
                        rusqlite::types::Value::Null => String::new(),
                        rusqlite::types::Value::Integer(n) => n.to_string(),
                        rusqlite::types::Value::Real(n) => n.to_string(),
                        rusqlite::types::Value::Blob(b) => format!("<{} bytes>", b.len()),
                    })
                    .unwrap_or_default();
                obj.insert(col.clone(), json!(value));
            }
            Ok(serde_json::Value::Object(obj))
        })?;
        root.insert(
            table.into(),
            json!(rows.collect::<std::result::Result<Vec<_>, _>>()?),
        );
    }
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(
        destination,
        serde_json::to_string_pretty(&serde_json::Value::Object(root))?,
    )?;
    Ok(())
}

pub fn record_metric(conn: &Connection, m: &crate::platform::SystemMetrics) -> Result<()> {
    conn.execute(
        "INSERT INTO performance_history (captured_at, cpu_usage_percent, memory_used_bytes, memory_available_bytes,
         total_memory_bytes, net_rx_bytes_per_sec, net_tx_bytes_per_sec, uptime_seconds) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
        params![m.timestamp, m.cpu_usage_percent, m.memory_used_bytes, m.memory_available_bytes,
            m.total_memory_bytes, m.network_receive_bytes_per_sec, m.network_transmit_bytes_per_sec, m.uptime_seconds],
    )?;
    // Retention: never keep high-frequency data indefinitely.
    conn.execute(
        "DELETE FROM performance_history WHERE id NOT IN (SELECT id FROM performance_history ORDER BY id DESC LIMIT 5000)",
        [],
    )?;
    Ok(())
}

pub fn audit(conn: &Connection, entry: &crate::privilege::AuditEntry) -> Result<()> {
    conn.execute(
        "INSERT INTO action_audit_log (id, timestamp, operation, arguments, result, elevation_used, success)
         VALUES (?1,?2,?3,?4,?5,?6,?7)",
        params![entry.id, entry.timestamp, entry.operation, entry.arguments, entry.result,
            entry.elevation_used as i32, entry.success as i32],
    )?;
    Ok(())
}

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>> {
    Ok(conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            params![key],
            |r| r.get(0),
        )
        .optional()?)
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, Utc::now().to_rfc3339()],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schema_creates_all_required_tables() {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        let tables = [
            "app_settings",
            "monitoring_preferences",
            "device_profiles",
            "hardware_snapshots",
            "performance_history",
            "installed_applications",
            "startup_inventory",
            "service_inventory",
            "storage_scan_jobs",
            "storage_scan_results",
            "diagnostic_reports",
            "scheduled_tasks",
            "task_execution_history",
            "authorized_actions",
            "action_audit_log",
            "notification_history",
            "database_migrations",
        ];
        for t in tables {
            let n: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
                    params![t],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "missing table {t}");
        }
        assert_eq!(integrity_check(&conn).unwrap(), "ok");
    }

    #[test]
    fn migration_is_idempotent() {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        let v: i64 = conn
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(v, SCHEMA_VERSION);
    }

    #[test]
    fn settings_round_trip() {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        assert_eq!(get_setting(&conn, "theme").unwrap(), None);
        set_setting(&conn, "theme", "light").unwrap();
        assert_eq!(
            get_setting(&conn, "theme").unwrap().as_deref(),
            Some("light")
        );
    }

    #[test]
    fn backup_creates_valid_database() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src.db");
        let dst = dir.path().join("backup.db");
        let conn = open(&src).unwrap();
        set_setting(&conn, "theme", "dark").unwrap();
        backup(&conn, &dst).unwrap();
        let restored = open(&dst).unwrap();
        assert_eq!(
            get_setting(&restored, "theme").unwrap().as_deref(),
            Some("dark")
        );
    }
}
