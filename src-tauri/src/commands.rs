//! Typed IPC command layer. The frontend can only reach OS functionality here.

use std::fs;
use std::path::PathBuf;

use rusqlite::OptionalExtension;
use serde_json::{json, Value};
use tauri::State;

use crate::db;
use crate::error::{AppError, Result};
use crate::platform::common::ActionOutcome;
use crate::platform::{self, DiagnosticEvent, OsAdapter};
use crate::privacy_controls;
use crate::privilege;
use crate::scanner;
use crate::state::{log_event, AppSettings, AppState};

fn with_db<T>(state: &AppState, f: impl FnOnce(&rusqlite::Connection) -> Result<T>) -> Result<T> {
    let conn = state
        .db
        .lock()
        .map_err(|_| AppError::Other("database lock poisoned".into()))?;
    f(&conn)
}

#[tauri::command(async)]
pub fn get_system_information(state: State<'_, AppState>) -> Result<Value> {
    let adapter = platform::current_adapter();
    let info = adapter.system_information()?;
    with_db(&state, |conn| {
        conn.execute(
            "INSERT INTO device_profiles (id, hostname, os_name, os_version, architecture, first_seen, last_seen)
             VALUES (?1,?2,?3,?4,?5,?6,?6)
             ON CONFLICT(id) DO UPDATE SET last_seen = excluded.last_seen",
            rusqlite::params![info.hostname, info.hostname, info.os_name, info.os_version,
                info.architecture, chrono::Utc::now().to_rfc3339()],
        )?;
        Ok(())
    })?;
    serde_json::to_value(info).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_capabilities() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.capabilities()).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_performance_metrics(state: State<'_, AppState>) -> Result<Value> {
    let adapter = platform::current_adapter();
    let metrics = adapter.performance_metrics()?;
    if let Ok(mut h) = state.history.lock() {
        h.push_back(metrics.clone());
        while h.len() > 500 {
            h.pop_front();
        }
    }
    let _ = with_db(&state, |conn| db::record_metric(conn, &metrics));
    serde_json::to_value(metrics).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_metric_history(state: State<'_, AppState>, limit: usize) -> Result<Value> {
    let h = state
        .history
        .lock()
        .map_err(|_| AppError::Other("history lock poisoned".into()))?;
    let take = limit.min(500);
    let items: Vec<_> = h.iter().rev().take(take).collect();
    serde_json::to_value(items).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_processes(page: usize, page_size: usize, search: String) -> Result<Value> {
    let page = page.max(1);
    let page_size = page_size.clamp(5, 200);
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.processes(page, page_size, &search)?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn terminate_process(
    state: State<'_, AppState>,
    pid: u32,
    force: bool,
) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "pid": pid, "force": force });
    let result = with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "process.terminate", &args)
    });
    log_event(
        &state,
        "info",
        "syspilot",
        "process",
        &format!("Terminate request for PID {pid}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn get_startup_entries(state: State<'_, AppState>) -> Result<Value> {
    let adapter = platform::current_adapter();
    let entries = adapter.startup_entries()?;
    let _ = with_db(&state, |conn| {
        for e in &entries {
            conn.execute(
                "INSERT INTO startup_inventory (id, name, source, enabled, command, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6)
                 ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, command=excluded.command, updated_at=excluded.updated_at",
                rusqlite::params![e.id, e.name, e.source, e.enabled as i32, e.command, chrono::Utc::now().to_rfc3339()],
            )?;
        }
        Ok(())
    });
    serde_json::to_value(entries).map_err(Into::into)
}

#[tauri::command(async)]
pub fn set_startup_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "id": id, "enabled": enabled });
    let result = with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "startup.modify", &args)
    });
    log_event(
        &state,
        "info",
        "syspilot",
        "startup",
        &format!("Startup change for {id}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn restore_startup_entry(id: String) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    adapter.restore_startup_entry(&id)
}

#[tauri::command(async)]
pub fn get_services(state: State<'_, AppState>) -> Result<Value> {
    let adapter = platform::current_adapter();
    let services = adapter.services()?;
    let _ = with_db(&state, |conn| {
        for s in &services {
            conn.execute(
                "INSERT INTO service_inventory (name, display_name, status, start_type, last_seen)
                 VALUES (?1,?2,?3,?4,?5) ON CONFLICT(name) DO UPDATE SET
                 status=excluded.status, start_type=excluded.start_type, last_seen=excluded.last_seen",
                rusqlite::params![s.name, s.display_name, s.status, s.start_type, chrono::Utc::now().to_rfc3339()],
            )?;
        }
        Ok(())
    });
    serde_json::to_value(services).map_err(Into::into)
}

#[tauri::command(async)]
pub fn control_service(
    state: State<'_, AppState>,
    name: String,
    action: String,
) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "name": name.clone(), "action": action });
    // Capture the exact state before any service change so it can be restored.
    if let Ok(services) = adapter.services() {
        if let Some(svc) = services.iter().find(|s| s.name.eq_ignore_ascii_case(&name)) {
            let start_type = svc.start_type.clone();
            let status = svc.status.clone();
            let captured = chrono::Utc::now().to_rfc3339();
            let _ = with_db(&state, |conn| {
                conn.execute(
                    "INSERT INTO service_rollback (name, previous_start_type, previous_status, captured_at)
                     VALUES (?1,?2,?3,?4) ON CONFLICT(name) DO UPDATE SET
                     previous_start_type=excluded.previous_start_type, previous_status=excluded.previous_status,
                     captured_at=excluded.captured_at",
                    rusqlite::params![name, start_type, status, captured],
                )?;
                Ok(())
            });
        }
    }
    let result = with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "service.control", &args)
    });
    log_event(
        &state,
        "info",
        "syspilot",
        "service",
        &format!("Service {action} {name}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn get_service_rollback(state: State<'_, AppState>, name: String) -> Result<Option<Value>> {
    with_db(&state, |conn| {
        let mut stmt = conn.prepare(
            "SELECT name,previous_start_type,previous_status,captured_at FROM service_rollback WHERE name=?1",
        )?;
        let row = stmt.query_row(rusqlite::params![name], |r| {
            std::result::Result::<Value, rusqlite::Error>::Ok(json!({
                "name": r.get::<_, String>(0)?,
                "previousStartType": r.get::<_, String>(1)?,
                "previousStatus": r.get::<_, String>(2)?,
                "capturedAt": r.get::<_, String>(3)?,
            }))
        });
        row.optional().map_err(AppError::from)
    })
}

#[tauri::command(async)]
pub fn get_installed_applications(state: State<'_, AppState>) -> Result<Value> {
    let adapter = platform::current_adapter();
    let apps = adapter.installed_applications()?;
    let _ = with_db(&state, |conn| {
        for a in &apps {
            conn.execute(
                "INSERT INTO installed_applications (id, name, version, publisher, source, last_seen)
                 VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET
                 name=excluded.name, version=excluded.version, publisher=excluded.publisher, last_seen=excluded.last_seen",
                rusqlite::params![a.id, a.name, state_value(&a.version), state_value(&a.publisher), a.source, chrono::Utc::now().to_rfc3339()],
            )?;
        }
        Ok(())
    });
    serde_json::to_value(apps).map_err(Into::into)
}

#[tauri::command(async)]
pub fn uninstall_application(state: State<'_, AppState>, id: String) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "id": id });
    let result = with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "application.uninstall", &args)
    });
    log_event(
        &state,
        "info",
        "syspilot",
        "application",
        &format!("Uninstall {id}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn get_storage_volumes() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.storage_volumes()?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn start_storage_scan(
    state: State<'_, AppState>,
    path: String,
    options: Value,
) -> Result<String> {
    let duplicates = options
        .get("duplicates")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let id = scanner::start_scan(&path, duplicates)?;
    let _ = with_db(&state, |conn| {
        conn.execute(
            "INSERT INTO storage_scan_jobs (id, root_path, state, progress, created_at) VALUES (?1,?2,'running',0,?3)",
            rusqlite::params![id, path, chrono::Utc::now().to_rfc3339()],
        )?;
        Ok(())
    });
    Ok(id)
}

#[tauri::command(async)]
pub fn get_storage_scan_result(job_id: String) -> Result<Option<Value>> {
    match scanner::get_job(&job_id)? {
        Some(job) if job.result.is_some() => serde_json::to_value(job.result)
            .map(Some)
            .map_err(Into::into),
        // Still running: signal "not ready" rather than returning a mismatched shape.
        _ => Ok(None),
    }
}

#[tauri::command(async)]
pub fn cancel_storage_scan(job_id: String) -> Result<ActionOutcome> {
    scanner::cancel_scan(&job_id)?;
    Ok(ActionOutcome::ok("Cancellation requested"))
}

#[tauri::command(async)]
pub fn get_junk_files() -> Result<Value> {
    serde_json::to_value(scanner::junk_files()).map_err(Into::into)
}

#[tauri::command(async)]
pub fn cleanup_junk_files(state: State<'_, AppState>, paths: Vec<String>) -> Result<ActionOutcome> {
    if paths.is_empty() {
        return Err(AppError::InvalidArgument("No files selected".into()));
    }
    if paths.len() > 500 {
        return Err(AppError::InvalidArgument("Too many files selected".into()));
    }
    let (count, bytes) = scanner::recycle_files(&paths)?;
    let msg = format!(
        "Moved {count} file(s) ({}) to the Recycle Bin. You can restore them from there.",
        scanner::format_size(bytes)
    );
    log_event(&state, "info", "syspilot", "cleanup", &msg);
    Ok(ActionOutcome::ok(msg))
}

#[tauri::command(async)]
pub fn get_cleanup_recommendations() -> Result<Value> {
    serde_json::to_value(scanner::cleanup_recommendations()).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_hardware_information() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.hardware_information()?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_network_information() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.network_information()?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn ping_host(host: String, count: u32) -> Result<Value> {
    let adapter = platform::current_adapter();
    let result = adapter.ping_host(&host, count)?;
    serde_json::to_value(result).map_err(Into::into)
}

#[tauri::command(async)]
pub fn measure_bandwidth() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.measure_bandwidth()?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn get_update_status() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.update_status()?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn open_native_update_settings() -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    adapter.open_native_update_settings()
}

#[tauri::command(async)]
pub fn get_security_overview() -> Result<Value> {
    let adapter = platform::current_adapter();
    serde_json::to_value(adapter.security_overview()?).map_err(Into::into)
}

fn collect_events(state: &AppState, level: Option<&str>, limit: usize) -> Vec<DiagnosticEvent> {
    let mut events: Vec<DiagnosticEvent> = Vec::new();
    let path = state
        .event_log
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    if path.exists() {
        if let Ok(text) = fs::read_to_string(&path) {
            for line in text.lines().rev() {
                if let Ok(e) = serde_json::from_str::<DiagnosticEvent>(line) {
                    events.push(e);
                }
            }
        }
    }
    let adapter = platform::current_adapter();
    events.extend(
        adapter
            .diagnostic_events(level, limit * 2)
            .unwrap_or_default(),
    );
    events
}

#[tauri::command(async)]
pub fn get_diagnostic_events(
    state: State<'_, AppState>,
    level: Option<String>,
    limit: usize,
) -> Result<Value> {
    let mut events = collect_events(&state, level.as_deref(), limit);
    let allowed = level.as_deref().unwrap_or("all");
    events.retain(|e| allowed == "all" || e.level.eq_ignore_ascii_case(allowed));
    events.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    events.truncate(limit.min(1000));
    serde_json::to_value(events).map_err(Into::into)
}

#[tauri::command(async)]
pub fn export_diagnostic_report(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let dest = PathBuf::from(&path);
    if dest.is_absolute() {
        return Err(AppError::InvalidArgument(
            "Use a relative report filename".into(),
        ));
    }
    let events = collect_events(&state, None, 200);
    let report = json!({
        "generatedAt": chrono::Utc::now().to_rfc3339(),
        "note": "Contains event metadata only. Sensitive values are redacted.",
        "events": events,
    });
    let out = dirs::document_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(dest);
    fs::write(&out, serde_json::to_string_pretty(&report)?)?;
    with_db(&state, |conn| {
        conn.execute(
            "INSERT INTO diagnostic_reports (id, created_at, title, path) VALUES (?1,?2,?3,?4)",
            rusqlite::params![
                uuid::Uuid::new_v4().to_string(),
                chrono::Utc::now().to_rfc3339(),
                "Diagnostic report",
                out.display().to_string()
            ],
        )?;
        Ok(())
    })?;
    Ok(ActionOutcome::ok(format!(
        "Report written to {}",
        out.display()
    )))
}

#[tauri::command(async)]
pub fn get_automation_tasks(state: State<'_, AppState>) -> Result<Value> {
    let conn = state
        .db
        .lock()
        .map_err(|_| AppError::Other("database lock poisoned".into()))?;
    let mut stmt = conn.prepare("SELECT id,name,description,operation,schedule,enabled,requires_confirmation FROM scheduled_tasks ORDER BY name")?;
    let rows = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?, "name": r.get::<_, String>(1)?,
                "description": r.get::<_, String>(2)?, "operation": r.get::<_, String>(3)?,
                "schedule": r.get::<_, String>(4)?, "enabled": r.get::<_, i64>(5)? != 0,
                "lastRun": null, "lastResult": null,
                "requiresConfirmation": r.get::<_, i64>(6)? != 0,
            }))
        })?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    serde_json::to_value(rows).map_err(Into::into)
}

#[tauri::command(async)]
pub fn set_task_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<ActionOutcome> {
    with_db(&state, |conn| {
        let n = conn.execute(
            "UPDATE scheduled_tasks SET enabled=?1 WHERE id=?2",
            rusqlite::params![enabled as i32, id],
        )?;
        if n == 0 {
            return Err(AppError::InvalidArgument("Unknown task".into()));
        }
        Ok(())
    })?;
    Ok(ActionOutcome::ok(format!(
        "Task {id} {}",
        if enabled { "enabled" } else { "disabled" }
    )))
}

#[tauri::command(async)]
pub fn run_task(state: State<'_, AppState>, id: String) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "id": id });
    with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "task.run", &args)
    })
}

#[tauri::command(async)]
pub fn get_task_history(state: State<'_, AppState>, limit: usize) -> Result<Value> {
    with_db(&state, |conn| {
        let mut stmt = conn.prepare(
            "SELECT h.task_id, t.name, h.started_at, h.finished_at, h.result, h.success
             FROM task_execution_history h LEFT JOIN scheduled_tasks t ON t.id = h.task_id
             ORDER BY h.started_at DESC LIMIT ?1",
        )?;
        let rows = stmt
            .query_map([limit.min(500)], |r| {
                Ok(json!({
                    "taskId": r.get::<_, String>(0)?,
                    "taskName": r.get::<_, Option<String>>(1)?,
                    "startedAt": r.get::<_, String>(2)?,
                    "finishedAt": r.get::<_, Option<String>>(3)?,
                    "result": r.get::<_, Option<String>>(4)?,
                    "success": r.get::<_, Option<i64>>(5)?.unwrap_or(0) != 0,
                }))
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        serde_json::to_value(rows).map_err(Into::into)
    })
}

/// Exports a human-readable Markdown report — the kind of document you could
/// hand to a friend or technician, unlike a raw JSON diagnostic dump.
#[tauri::command(async)]
pub fn export_friendly_report(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let name = if path.trim().is_empty() {
        "syspilot-report.md".to_string()
    } else {
        path
    };
    let dest = PathBuf::from(&name);
    if dest.is_absolute() {
        return Err(AppError::InvalidArgument(
            "Use a relative report filename".into(),
        ));
    }
    let file = dirs::document_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(dest);

    let adapter = platform::current_adapter();
    let sys = adapter.system_information()?;
    let metrics = adapter.performance_metrics()?;
    let volumes = adapter.storage_volumes()?;
    let updates = adapter.update_status()?;
    let security = adapter.security_overview()?;
    let audit = get_audit_log(state, 50)?;
    let audit_rows: Vec<Value> = serde_json::from_value(audit).unwrap_or_default();

    let mut md = String::new();
    md.push_str("# SysPilot — Plain-English System Report\n\n");
    md.push_str(&format!(
        "Generated: {}\n\n",
        chrono::Utc::now().to_rfc3339()
    ));
    md.push_str("This report is written in everyday language. 'Unsupported' means the operating system did not provide the value — it is not zero.\n\n");
    md.push_str("## The computer\n\n");
    md.push_str(&format!(
        "- Name: {}\n- System: {} {} ({})\n- Processor: {}\n- Memory: {}\n- Architecture: {}\n\n",
        sys.hostname,
        sys.os_name,
        sys.os_version,
        sys.os_build,
        sys.cpu_brand,
        format_bytes(metrics.total_memory_bytes),
        sys.architecture
    ));
    md.push_str("## How it is running right now\n\n");
    md.push_str(&format!(
        "- Processor busy: {:.0}%\n- Memory used: {}\n- Free memory: {}\n- Uptime: {} seconds\n\n",
        metrics.cpu_usage_percent,
        format_bytes(metrics.memory_used_bytes),
        format_bytes(metrics.memory_available_bytes),
        metrics.uptime_seconds
    ));
    md.push_str("## Storage\n\n");
    for v in volumes {
        md.push_str(&format!(
            "- {}: {} free of {} ({:.0}% free)\n",
            v.mount_point,
            format_bytes(v.available_bytes),
            format_bytes(v.total_bytes),
            if v.total_bytes > 0 {
                v.available_bytes as f64 / v.total_bytes as f64 * 100.0
            } else {
                0.0
            }
        ));
    }
    md.push('\n');
    md.push_str("## Updates\n\n");
    let pending = updates
        .updates
        .iter()
        .filter(|u| u.status == "pending")
        .count();
    md.push_str(&format!(
        "- {} update(s) waiting\n- Restart required: {}\n\n",
        pending,
        match updates.pending_restart {
            platform::SupportState::Available { value } => value.to_string(),
            _ => "not detected".into(),
        }
    ));
    md.push_str("## Security signals\n\n");
    for c in security.checks {
        md.push_str(&format!(
            "- {}: {} — {}\n",
            c.label,
            match c.status {
                platform::SecurityStatus::Verified => "verified",
                platform::SecurityStatus::Warning => "warning",
                platform::SecurityStatus::Unknown => "unknown",
                platform::SecurityStatus::Unsupported => "unsupported",
            },
            c.detail
        ));
    }
    md.push_str("\nThese are hints, not a guarantee that the device is fully secure.\n\n");
    md.push_str("## Recent management actions\n\n");
    for a in audit_rows.iter().take(20) {
        md.push_str(&format!(
            "- {} — {} — {}\n",
            a.get("timestamp").and_then(Value::as_str).unwrap_or(""),
            a.get("operation").and_then(Value::as_str).unwrap_or(""),
            a.get("result").and_then(Value::as_str).unwrap_or("")
        ));
    }
    fs::write(&file, md)?;
    Ok(ActionOutcome::ok(format!(
        "Plain-English report written to {}",
        file.display()
    )))
}

fn format_bytes(bytes: u64) -> String {
    const K: f64 = 1024.0;
    let units = ["B", "KB", "MB", "GB", "TB"];
    let mut value = bytes as f64;
    let mut i = 0;
    while value >= K && i < units.len() - 1 {
        value /= K;
        i += 1;
    }
    format!("{:.1} {}", value, units[i])
}

/// Optional, local-only Google sign-in. The ID token is verified directly with
/// Google's tokeninfo endpoint. No data is sent to any SysPilot server.
/// Local notification centre backed by the existing notification_history table.
#[tauri::command(async)]
pub fn export_metrics_csv(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let name = if path.trim().is_empty() {
        "syspilot-performance.csv".into()
    } else {
        path
    };
    let dest = PathBuf::from(&name);
    if dest.is_absolute() {
        return Err(AppError::InvalidArgument("Use a relative filename".into()));
    }
    let file = dirs::document_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(dest);
    with_db(&state, |conn| {
        let mut stmt = conn.prepare("SELECT captured_at,cpu_usage_percent,memory_used_bytes,memory_available_bytes,total_memory_bytes,net_rx_bytes_per_sec,net_tx_bytes_per_sec,uptime_seconds FROM performance_history ORDER BY captured_at")?;
        let rows = stmt.query_map([], |r| {
            Ok(format!(
                "{},{},{},{},{},{},{},{}",
                r.get::<_, String>(0)?,
                r.get::<_, f64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, i64>(4)?,
                r.get::<_, i64>(5)?,
                r.get::<_, i64>(6)?,
                r.get::<_, i64>(7)?
            ))
        })?;
        let mut csv = String::from("timestamp,cpu_percent,memory_used_bytes,memory_available_bytes,total_memory_bytes,net_rx_bytes_per_sec,net_tx_bytes_per_sec,uptime_seconds\n");
        for row in rows {
            csv.push_str(&row?);
            csv.push('\n');
        }
        fs::write(&file, csv)?;
        Ok(())
    })?;
    Ok(ActionOutcome::ok(format!(
        "Performance history exported to {}",
        file.display()
    )))
}

/// A printable, shareable HTML report written in plain language.
#[tauri::command(async)]
pub fn export_html_report(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let name = if path.trim().is_empty() {
        "syspilot-report.html".into()
    } else {
        path
    };
    let dest = PathBuf::from(&name);
    if dest.is_absolute() {
        return Err(AppError::InvalidArgument("Use a relative filename".into()));
    }
    let file = dirs::document_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(dest);
    let adapter = platform::current_adapter();
    let sys = adapter.system_information()?;
    let metrics = adapter.performance_metrics()?;
    let volumes = adapter.storage_volumes()?;
    let updates = adapter.update_status()?;
    let security = adapter.security_overview()?;

    let mut rows = String::new();
    for v in &volumes {
        rows.push_str(&format!(
            "<tr><td>{}</td><td>{}</td><td>{}</td></tr>",
            v.name,
            format_bytes(v.total_bytes),
            format_bytes(v.available_bytes)
        ));
    }
    let mut checks = String::new();
    for c in &security.checks {
        let label = match c.status {
            platform::SecurityStatus::Verified => "Verified",
            platform::SecurityStatus::Warning => "Warning",
            platform::SecurityStatus::Unknown => "Unknown",
            platform::SecurityStatus::Unsupported => "Unsupported",
        };
        checks.push_str(&format!(
            "<li><strong>{}</strong> — {} — {}</li>",
            c.label, label, c.detail
        ));
    }
    let pending = updates
        .updates
        .iter()
        .filter(|u| u.status == "pending")
        .count();
    let html = format!(
        r#"<!doctype html><html><head><meta charset="utf-8"><title>SysPilot Report</title>
<style>body{{font-family:Segoe UI,system-ui,sans-serif;max-width:820px;margin:40px auto;color:#10291a;background:#f2f7f3;padding:0 20px}}
h1{{border-bottom:3px solid #22c55e;padding-bottom:10px}}h2{{margin-top:32px;color:#15803d}}
table{{border-collapse:collapse;width:100%}}td,th{{border:1px solid #cfe0d5;padding:8px;text-align:left}}
.notice{{background:#e6f0e9;padding:12px;border-left:3px solid #22c55e}}</style></head><body>
<h1>SysPilot — System Report</h1><p>Generated {} · written in plain language.</p>
<div class="notice">Unsupported means the operating system did not provide the value. It is never shown as zero.</div>
<h2>The computer</h2><ul><li>Name: {}</li><li>System: {} {} ({})</li><li>Processor: {}</li><li>Architecture: {}</li><li>Memory: {}</li><li>Uptime: {} seconds</li></ul>
<h2>Right now</h2><ul><li>CPU: {:.0}%</li><li>Memory used: {}</li><li>Memory available: {}</li></ul>
<h2>Storage</h2><table><tr><th>Volume</th><th>Total</th><th>Free</th></tr>{}</table>
<h2>Updates</h2><p>{} update(s) pending.</p><h2>Security signals</h2><ul>{}</ul>
<p>These signals are informational. No device is declared fully secure from a few checks.</p></body></html>"#,
        chrono::Utc::now().to_rfc3339(),
        sys.hostname,
        sys.os_name,
        sys.os_version,
        sys.os_build,
        sys.cpu_brand,
        sys.architecture,
        format_bytes(metrics.total_memory_bytes),
        metrics.uptime_seconds,
        metrics.cpu_usage_percent,
        format_bytes(metrics.memory_used_bytes),
        format_bytes(metrics.memory_available_bytes),
        rows,
        pending,
        checks
    );
    fs::write(&file, html)?;
    Ok(ActionOutcome::ok(format!(
        "HTML report written to {}",
        file.display()
    )))
}

#[tauri::command(async)]
pub fn recycle_duplicates(state: State<'_, AppState>, paths: Vec<String>) -> Result<ActionOutcome> {
    if paths.is_empty() {
        return Err(AppError::InvalidArgument(
            "No duplicate copies selected".into(),
        ));
    }
    if paths.len() > 500 {
        return Err(AppError::InvalidArgument("Too many files selected".into()));
    }
    let (count, bytes) = scanner::recycle_selected(&paths)?;
    let msg = format!("Moved {count} duplicate copy/copies ({}) to the Recycle Bin. The kept originals were not touched.", scanner::format_size(bytes));
    log_event(&state, "info", "syspilot", "storage", &msg);
    Ok(ActionOutcome::ok(msg))
}

#[tauri::command(async)]
pub fn get_notifications(state: State<'_, AppState>, limit: usize) -> Result<Value> {
    with_db(&state, |conn| {
        let mut stmt = conn.prepare("SELECT id,created_at,kind,title,body,read FROM notification_history ORDER BY created_at DESC LIMIT ?1")?;
        let rows = stmt
            .query_map([limit.min(200)], |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?, "createdAt": r.get::<_, String>(1)?,
                    "kind": r.get::<_, String>(2)?, "title": r.get::<_, String>(3)?,
                    "body": r.get::<_, String>(4)?, "read": r.get::<_, i64>(5)? != 0,
                }))
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        serde_json::to_value(rows).map_err(Into::into)
    })
}

#[tauri::command(async)]
pub fn mark_notification_read(state: State<'_, AppState>, id: i64) -> Result<ActionOutcome> {
    with_db(&state, |conn| {
        conn.execute(
            "UPDATE notification_history SET read=1 WHERE id=?1",
            rusqlite::params![id],
        )?;
        Ok::<(), AppError>(())
    })?;
    Ok(ActionOutcome::ok(String::from("Marked as read")))
}

#[tauri::command(async)]
pub fn clear_notifications(state: State<'_, AppState>) -> Result<ActionOutcome> {
    with_db(&state, |conn| {
        conn.execute("DELETE FROM notification_history", [])?;
        Ok::<(), AppError>(())
    })?;
    Ok(ActionOutcome::ok(String::from("Notifications cleared")))
}

/// Refreshes notifications from real, local signals. Deduplicates unread titles.
#[tauri::command(async)]
pub fn refresh_notifications(state: State<'_, AppState>) -> Result<usize> {
    if !state
        .settings
        .lock()
        .map_err(|_| AppError::Other("settings lock poisoned".into()))?
        .notifications_enabled
    {
        return Ok(0);
    }
    let adapter = platform::current_adapter();
    let updates = adapter.update_status()?;
    let security = adapter.security_overview()?;
    let volumes = adapter.storage_volumes()?;
    let metrics = adapter.performance_metrics()?;
    let failed_actions = with_db(&state, |conn| {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM (SELECT success FROM action_audit_log ORDER BY timestamp DESC LIMIT 50) WHERE success = 0", [], |r| r.get(0))?;
        Ok(count as usize)
    })?;

    let mut candidates: Vec<(&'static str, String, String)> = Vec::new();
    let pending = updates
        .updates
        .iter()
        .filter(|u| u.status == "pending")
        .count();
    let restart = matches!(
        updates.pending_restart,
        platform::SupportState::Available { value: true }
    );
    if restart {
        candidates.push((
            "warning",
            "Restart required".into(),
            "Windows has a pending restart. SysPilot will not restart the device for you.".into(),
        ));
    } else if pending > 0 {
        candidates.push((
            "info",
            "Updates waiting".into(),
            format!("{pending} update(s) are available through the native update service."),
        ));
    }
    let warnings = security
        .checks
        .iter()
        .filter(|c| c.status == platform::SecurityStatus::Warning)
        .count();
    if warnings > 0 {
        candidates.push((
            "warning",
            "Security warnings".into(),
            format!("{warnings} security signal(s) need a look in the Security Center."),
        ));
    }
    let total: u64 = volumes.iter().map(|v| v.total_bytes).sum();
    let free: u64 = volumes.iter().map(|v| v.available_bytes).sum();
    if total > 0 && free as f64 / total as f64 * 100.0 < 15.0 {
        candidates.push((
            "warning",
            "Low disk space".into(),
            "Less than 15% of drive space is free. Space Cleaner can show safe temporary files."
                .into(),
        ));
    }
    if failed_actions > 0 {
        candidates.push((
            "info",
            "Failed actions".into(),
            format!("{failed_actions} management action(s) failed recently. See Change Timeline."),
        ));
    }
    if metrics.cpu_usage_percent > 90.0 {
        candidates.push((
            "info",
            "High CPU usage".into(),
            format!(
                "The processor is at {:.0}%. Check Processes for the busiest app.",
                metrics.cpu_usage_percent
            ),
        ));
    }

    let mut created = 0usize;
    with_db(&state, |conn| {
        for (kind, title, body) in candidates {
            let exists: i64 = conn.query_row(
                "SELECT COUNT(*) FROM notification_history WHERE title=?1 AND read=0",
                rusqlite::params![title],
                |r| r.get(0),
            )?;
            if exists > 0 {
                continue;
            }
            conn.execute(
                "INSERT INTO notification_history (created_at, kind, title, body, read) VALUES (?1,?2,?3,?4,0)",
                rusqlite::params![chrono::Utc::now().to_rfc3339(), kind, title, body])?;
            created += 1;
        }
        Ok(())
    })?;
    Ok(created)
}

#[tauri::command(async)]
pub fn verify_google_token(state: State<'_, AppState>, token: String) -> Result<Value> {
    let client_id = state
        .settings
        .lock()
        .map_err(|_| AppError::Other("settings lock poisoned".into()))?
        .google_client_id
        .clone();
    if client_id.trim().is_empty() {
        return Err(AppError::InvalidArgument(
            "Google sign-in is not configured. Add your OAuth Client ID in Settings first.".into(),
        ));
    }
    if token.is_empty() || token.len() > 4096 {
        return Err(AppError::InvalidArgument("Invalid ID token".into()));
    }
    let url = format!("https://oauth2.googleapis.com/tokeninfo?id_token={token}");
    let output = std::process::Command::new("curl")
        .args(["-s", "--max-time", "10", &url])
        .output()?;
    let text = String::from_utf8_lossy(&output.stdout);
    let info: Value = serde_json::from_str(text.trim())
        .map_err(|_| AppError::Other("Google could not verify this sign-in".into()))?;
    if let Some(err) = info.get("error_description").and_then(Value::as_str) {
        return Err(AppError::Other(format!("Google sign-in failed: {err}")));
    }
    let aud = info.get("aud").and_then(Value::as_str).unwrap_or("");
    if aud != client_id {
        return Err(AppError::Permission(
            "This sign-in was issued for a different application".into(),
        ));
    }
    let exp = info
        .get("exp")
        .and_then(Value::as_str)
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0);
    let now = chrono::Utc::now().timestamp();
    if exp <= now {
        return Err(AppError::Permission(
            "This sign-in has expired. Please sign in again.".into(),
        ));
    }

    let profile = json!({
        "provider": "google",
        "subject": info.get("sub").and_then(Value::as_str).unwrap_or(""),
        "email": info.get("email").and_then(Value::as_str).unwrap_or(""),
        "name": info.get("name").and_then(Value::as_str).unwrap_or(""),
        "pictureUrl": info.get("picture").and_then(Value::as_str).unwrap_or(""),
        "signedInAt": chrono::Utc::now().to_rfc3339(),
    });
    with_db(&state, |conn| {
        conn.execute(
            "INSERT INTO local_auth_profile (id, provider, subject, email, name, picture_url, signed_in_at)
             VALUES (1, 'google', ?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET subject=excluded.subject, email=excluded.email,
                name=excluded.name, picture_url=excluded.picture_url, signed_in_at=excluded.signed_in_at",
            rusqlite::params![
                profile["subject"].as_str().unwrap_or(""), profile["email"].as_str().unwrap_or(""),
                profile["name"].as_str().unwrap_or(""), profile["pictureUrl"].as_str().unwrap_or(""),
                profile["signedInAt"].as_str().unwrap_or(""),
            ],
        )?;
        Ok(())
    })?;
    log_event(
        &state,
        "info",
        "syspilot",
        "auth",
        "Google sign-in verified locally",
    );
    Ok(profile)
}

#[tauri::command(async)]
pub fn get_google_profile(state: State<'_, AppState>) -> Result<Option<Value>> {
    with_db(&state, |conn| {
        let mut stmt = conn.prepare("SELECT provider,subject,email,name,picture_url,signed_in_at FROM local_auth_profile WHERE id=1")?;
        let row = stmt.query_row([], |r| Ok(json!({
            "provider": r.get::<_, String>(0)?, "subject": r.get::<_, String>(1)?,
            "email": r.get::<_, Option<String>>(2)?, "name": r.get::<_, Option<String>>(3)?,
            "pictureUrl": r.get::<_, Option<String>>(4)?, "signedInAt": r.get::<_, String>(5)?,
        }))).optional()?;
        Ok(row)
    })
}

#[tauri::command(async)]
pub fn sign_out_google(state: State<'_, AppState>) -> Result<ActionOutcome> {
    with_db(&state, |conn| {
        conn.execute("DELETE FROM local_auth_profile WHERE id=1", [])?;
        Ok(())
    })?;
    log_event(&state, "info", "syspilot", "auth", "Signed out");
    Ok(ActionOutcome::ok(
        "Signed out. Your local profile has been removed.",
    ))
}

#[tauri::command(async)]
pub fn get_snapshots() -> Result<Value> {
    serde_json::to_value(crate::snapshots::list()?).map_err(Into::into)
}

#[tauri::command(async)]
pub fn create_snapshot(state: State<'_, AppState>, name: String) -> Result<ActionOutcome> {
    let settings = state
        .settings
        .lock()
        .map_err(|_| AppError::Other("settings lock poisoned".into()))?
        .clone();
    let value = serde_json::to_value(settings)?;
    let info = crate::snapshots::create(&name, &value)?;
    log_event(
        &state,
        "info",
        "syspilot",
        "snapshot",
        &format!("Snapshot created: {}", info.name),
    );
    Ok(ActionOutcome::ok(format!("Snapshot '{}' saved", info.name)))
}

#[tauri::command(async)]
pub fn restore_snapshot(state: State<'_, AppState>, id: String) -> Result<ActionOutcome> {
    let result = crate::snapshots::restore(&id);
    log_event(
        &state,
        "info",
        "syspilot",
        "snapshot",
        &format!("Snapshot restore {id}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn delete_snapshot(state: State<'_, AppState>, id: String) -> Result<ActionOutcome> {
    let result = crate::snapshots::delete(&id);
    log_event(
        &state,
        "info",
        "syspilot",
        "snapshot",
        &format!("Snapshot delete {id}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn get_privacy_controls() -> Result<Value> {
    if cfg!(not(target_os = "windows")) {
        return Err(AppError::Unsupported(
            "Privacy controls are currently Windows-only".into(),
        ));
    }
    serde_json::to_value(privacy_controls::list()).map_err(Into::into)
}

#[tauri::command(async)]
pub fn set_privacy_control(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "id": id, "enabled": enabled });
    let result = with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "privacy.change", &args)
    });
    log_event(
        &state,
        "info",
        "syspilot",
        "privacy",
        &format!("Privacy setting {id}: {}", describe(&result)),
    );
    result
}

#[tauri::command(async)]
pub fn restore_privacy_control(id: String) -> Result<ActionOutcome> {
    privacy_controls::restore(&id)
}

#[tauri::command(async)]
pub fn get_settings(state: State<'_, AppState>) -> std::result::Result<AppSettings, AppError> {
    Ok(state
        .settings
        .lock()
        .map_err(|_| AppError::Other("settings lock poisoned".into()))?
        .clone())
}

#[tauri::command(async)]
pub fn update_settings(state: State<'_, AppState>, settings: AppSettings) -> Result<ActionOutcome> {
    validate_settings(&settings)?;
    with_db(&state, |conn| {
        settings.save(conn)?;
        // Keep the dedicated monitoring table in sync with user preferences.
        conn.execute(
            "INSERT INTO monitoring_preferences (id, refresh_interval_ms, monitoring_paused, history_limit, collect_disk_io)
             VALUES (1, ?1, ?2, 5000, 1)
             ON CONFLICT(id) DO UPDATE SET refresh_interval_ms = excluded.refresh_interval_ms,
                                           monitoring_paused = excluded.monitoring_paused",
            rusqlite::params![settings.refresh_interval_ms as i64, settings.monitoring_paused as i32],
        )?;
        Ok(())
    })?;
    let mut guard = state
        .settings
        .lock()
        .map_err(|_| AppError::Other("settings lock poisoned".into()))?;
    *guard = settings;
    Ok(ActionOutcome::ok("Settings saved locally"))
}

#[tauri::command(async)]
pub fn reset_settings(state: State<'_, AppState>) -> Result<ActionOutcome> {
    let defaults = AppSettings::default();
    with_db(&state, |conn| {
        defaults.save(conn)?;
        conn.execute("UPDATE monitoring_preferences SET refresh_interval_ms=?1, monitoring_paused=?2 WHERE id=1",
            rusqlite::params![defaults.refresh_interval_ms as i64, defaults.monitoring_paused as i32])?;
        Ok(())
    })?;
    let mut guard = state
        .settings
        .lock()
        .map_err(|_| AppError::Other("settings lock poisoned".into()))?;
    *guard = defaults;
    Ok(ActionOutcome::ok(
        "Application settings restored to defaults",
    ))
}

fn validate_settings(s: &AppSettings) -> Result<()> {
    if !matches!(s.theme.as_str(), "dark" | "light" | "system") {
        return Err(AppError::InvalidArgument("Invalid theme".into()));
    }
    if !(250..=600_000).contains(&s.refresh_interval_ms) {
        return Err(AppError::InvalidArgument(
            "Refresh interval must be between 250 ms and 10 minutes".into(),
        ));
    }
    if s.database_path.len() > 1024 {
        return Err(AppError::InvalidArgument("Database path too long".into()));
    }
    Ok(())
}

#[tauri::command(async)]
pub fn get_audit_log(state: State<'_, AppState>, limit: usize) -> Result<Value> {
    with_db(&state, |conn| {
        let mut stmt = conn.prepare("SELECT id,timestamp,operation,arguments,result,elevation_used,success FROM action_audit_log ORDER BY timestamp DESC LIMIT ?1")?;
        let rows = stmt
            .query_map([limit.min(500)], |r| {
                Ok(json!({
                    "id": r.get::<_, String>(0)?, "timestamp": r.get::<_, String>(1)?,
                    "operation": r.get::<_, String>(2)?, "arguments": r.get::<_, String>(3)?,
                    "result": r.get::<_, String>(4)?, "elevationUsed": r.get::<_, i64>(5)? != 0,
                    "success": r.get::<_, i64>(6)? != 0,
                }))
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        serde_json::to_value(rows).map_err(Into::into)
    })
}

#[tauri::command(async)]
pub fn export_data(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let dest = PathBuf::from(&path);
    if dest.is_absolute() {
        return Err(AppError::InvalidArgument(
            "Use a relative export filename".into(),
        ));
    }
    let out = dirs::document_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(dest);
    with_db(&state, |conn| db::export_json(conn, &out))?;
    Ok(ActionOutcome::ok(format!(
        "Exported data to {}",
        out.display()
    )))
}

#[tauri::command(async)]
pub fn backup_database(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let args = json!({ "path": path });
    with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "database.backup", &args)
    })
}

#[tauri::command(async)]
pub fn restore_database(state: State<'_, AppState>, path: String) -> Result<ActionOutcome> {
    let adapter = platform::current_adapter();
    let destination = state
        .settings
        .lock()
        .map(|s| s.database_path.clone())
        .unwrap_or_else(|_| db::default_path().to_string_lossy().to_string());
    let args = json!({ "path": path, "destination": destination });
    with_db(&state, |conn| {
        privilege::execute(conn, adapter.as_ref(), "database.restore", &args)
    })
}

fn state_value(s: &platform::SupportState<String>) -> Option<String> {
    match s {
        platform::SupportState::Available { value } => Some(value.clone()),
        _ => None,
    }
}

fn describe(r: &Result<ActionOutcome>) -> String {
    match r {
        Ok(o) => format!("{}: {}", if o.success { "ok" } else { "failed" }, o.message),
        Err(e) => format!("error: {e}"),
    }
}
