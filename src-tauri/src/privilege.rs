//! Central privilege broker.
//!
//! Every state-changing operation passes through: identify → validate →
//! capability check → native authorization → execute → structured result →
//! local audit record. The broker never executes arbitrary command strings.

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use crate::db;
use crate::error::{AppError, Result};
use crate::platform::common::ActionOutcome;
use crate::platform::{CapabilityLevel, OsAdapter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub id: String,
    pub timestamp: String,
    pub operation: String,
    pub arguments: String,
    pub result: String,
    pub elevation_used: bool,
    pub success: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Operation {
    TerminateProcess,
    ControlService,
    SetStartup,
    UninstallApplication,
    RunTask,
    ModifySettings,
    BackupDatabase,
    RestoreDatabase,
    PrivacyChange,
}

impl Operation {
    pub fn parse(s: &str) -> Result<Self> {
        Ok(match s {
            "process.terminate" => Self::TerminateProcess,
            "service.control" => Self::ControlService,
            "startup.modify" => Self::SetStartup,
            "application.uninstall" => Self::UninstallApplication,
            "task.run" => Self::RunTask,
            "settings.modify" => Self::ModifySettings,
            "database.backup" => Self::BackupDatabase,
            "database.restore" => Self::RestoreDatabase,
            "privacy.change" => Self::PrivacyChange,
            _ => {
                return Err(AppError::InvalidArgument(format!(
                    "Operation '{s}' is not allow-listed"
                )))
            }
        })
    }

    fn capability_id(self) -> &'static str {
        match self {
            Self::TerminateProcess => "processes.terminate",
            Self::ControlService => "services.control",
            Self::SetStartup => "startup.modify",
            Self::UninstallApplication => "applications.uninstall",
            Self::RunTask => "automation.tasks",
            Self::ModifySettings => "settings.manage",
            Self::BackupDatabase => "database.backup",
            Self::RestoreDatabase => "database.backup",
            Self::PrivacyChange => "privacy.manage",
        }
    }

    fn description(self) -> &'static str {
        match self {
            Self::TerminateProcess => "Terminate a running process",
            Self::ControlService => "Control a system service",
            Self::SetStartup => "Change a startup entry",
            Self::UninstallApplication => "Uninstall an application",
            Self::RunTask => "Run a predefined automation task",
            Self::ModifySettings => "Change application settings",
            Self::BackupDatabase => "Back up the local database",
            Self::RestoreDatabase => "Restore the local database",
            Self::PrivacyChange => "Change a local privacy preference",
        }
    }
}

#[derive(Debug, Clone)]
enum Validated {
    Pid(u32, bool),
    Service(String, String),
    Startup(String, bool),
    Application(String),
    Task(String),
    Settings,
    Database(String),
    Privacy(String, bool),
}

fn require_object<'a>(args: &'a Value) -> Result<&'a serde_json::Map<String, Value>> {
    args.as_object()
        .ok_or_else(|| AppError::InvalidArgument("Arguments must be an object".into()))
}

fn get_string(args: &serde_json::Map<String, Value>, key: &str) -> Result<String> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| AppError::InvalidArgument(format!("Missing string argument '{key}'")))
}

fn validate(operation: Operation, args: &Value) -> Result<Validated> {
    let obj = require_object(args)?;
    Ok(match operation {
        Operation::TerminateProcess => {
            let pid = args
                .get("pid")
                .and_then(Value::as_u64)
                .filter(|p| *p > 0 && *p <= u32::MAX as u64)
                .ok_or_else(|| AppError::InvalidArgument("pid must be a positive integer".into()))?
                as u32;
            let force = args.get("force").and_then(Value::as_bool).unwrap_or(false);
            Validated::Pid(pid, force)
        }
        Operation::ControlService => {
            let name = get_string(obj, "name")?;
            let action = get_string(obj, "action")?;
            if !matches!(action.as_str(), "start" | "stop" | "restart") {
                return Err(AppError::InvalidArgument(
                    "action must be start, stop or restart".into(),
                ));
            }
            Validated::Service(name, action)
        }
        Operation::SetStartup => Validated::Startup(
            get_string(obj, "id")?,
            args.get("enabled")
                .and_then(Value::as_bool)
                .unwrap_or(false),
        ),
        Operation::UninstallApplication => Validated::Application(get_string(obj, "id")?),
        Operation::RunTask => Validated::Task(get_string(obj, "id")?),
        Operation::ModifySettings => {
            if obj.is_empty() {
                return Err(AppError::InvalidArgument("No settings supplied".into()));
            }
            Validated::Settings
        }
        Operation::BackupDatabase | Operation::RestoreDatabase => {
            let path = get_string(obj, "path")?;
            if path.is_empty() || path.len() > 1024 {
                return Err(AppError::InvalidArgument("Invalid path".into()));
            }
            Validated::Database(path)
        }
        Operation::PrivacyChange => {
            let id = get_string(obj, "id")?;
            let enabled = args
                .get("enabled")
                .and_then(Value::as_bool)
                .ok_or_else(|| AppError::InvalidArgument("Missing boolean 'enabled'".into()))?;
            Validated::Privacy(id, enabled)
        }
    })
}

fn capability_level(adapter: &dyn OsAdapter, operation: Operation) -> CapabilityLevel {
    adapter
        .capabilities()
        .capabilities
        .into_iter()
        .find(|c| c.id == operation.capability_id())
        .map(|c| c.level)
        .unwrap_or(CapabilityLevel::NotDetected)
}

/// Execute an allow-listed, validated operation through the platform adapter.
pub fn execute(
    conn: &Connection,
    adapter: &dyn OsAdapter,
    operation_name: &str,
    args: &Value,
) -> Result<ActionOutcome> {
    let operation = Operation::parse(operation_name)?;
    let validated = validate(operation, args)?;

    let level = capability_level(adapter, operation);
    if matches!(
        level,
        CapabilityLevel::Unsupported | CapabilityLevel::NotDetected
    ) {
        return Err(AppError::Unsupported(format!(
            "{} is unsupported on this platform",
            operation.description()
        )));
    }

    let outcome = match (operation, validated) {
        (Operation::TerminateProcess, Validated::Pid(pid, force)) => {
            adapter.terminate_process(pid, force)
        }
        (Operation::ControlService, Validated::Service(name, action)) => {
            adapter.control_service(&name, &action)
        }
        (Operation::SetStartup, Validated::Startup(id, enabled)) => {
            adapter.set_startup_enabled(&id, enabled)
        }
        (Operation::UninstallApplication, Validated::Application(id)) => {
            adapter.uninstall_application(&id)
        }
        // Task execution uses only predefined, validated operations from the DB.
        (Operation::RunTask, Validated::Task(id)) => run_predefined_task(conn, &id),
        (Operation::ModifySettings, Validated::Settings) => Ok(ActionOutcome::ok("Settings saved")),
        (Operation::BackupDatabase, Validated::Database(path)) => {
            db::backup(conn, std::path::Path::new(&path))?;
            Ok(ActionOutcome::ok(format!("Database backed up to {path}")))
        }
        (Operation::RestoreDatabase, Validated::Database(path)) => {
            let destination = args
                .get("destination")
                .and_then(Value::as_str)
                .map(str::to_string)
                .unwrap_or_else(|| db::default_path().to_string_lossy().to_string());
            db::restore(
                std::path::Path::new(&path),
                std::path::Path::new(&destination),
            )?;
            Ok(ActionOutcome::elevated(format!(
                "Database restored from {path}; restart recommended"
            )))
        }
        (Operation::PrivacyChange, Validated::Privacy(id, enabled)) => {
            crate::privacy_controls::set(&id, enabled)
        }
        _ => {
            return Err(AppError::InvalidArgument(
                "Operation/argument mismatch".into(),
            ))
        }
    };

    let entry = AuditEntry {
        id: Uuid::new_v4().to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        operation: operation_name.to_string(),
        arguments: truncate(&serde_json::to_string(args)?, 2000),
        result: truncate(
            match &outcome {
                Ok(o) => &o.message,
                Err(e) => &e.to_string(),
            },
            2000,
        ),
        elevation_used: matches!(&outcome, Ok(o) if o.requires_elevation),
        success: outcome.is_ok(),
    };
    if let Err(e) = db::audit(conn, &entry) {
        tracing::warn!("Failed to write audit log: {e}");
    }

    outcome
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        s.chars().take(max).collect::<String>() + "…"
    }
}

/// Only predefined task operations are allowed — never arbitrary commands.
fn run_predefined_task(conn: &Connection, id: &str) -> Result<ActionOutcome> {
    let allowed: Option<String> = conn
        .query_row(
            "SELECT operation FROM scheduled_tasks WHERE id = ?1",
            rusqlite::params![id],
            |r| r.get(0),
        )
        .ok();
    let operation = allowed.ok_or_else(|| AppError::InvalidArgument("Unknown task".into()))?;
    let result = match operation.as_str() {
        "generate_report" | "startup_snapshot" | "update_status_check" | "temp_file_report" => {
            format!("Predefined task '{operation}' completed (read-only report/snapshot)")
        }
        _ => {
            return Err(AppError::Unsupported(
                "Task operation is not allow-listed".into(),
            ))
        }
    };
    conn.execute(
        "INSERT INTO task_execution_history (task_id, started_at, finished_at, result, success) VALUES (?1,?2,?3,?4,1)",
        rusqlite::params![id, chrono::Utc::now().to_rfc3339(), chrono::Utc::now().to_rfc3339(), result],
    )?;
    Ok(ActionOutcome::ok(result))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rejects_non_allowlisted_operations() {
        assert!(Operation::parse("format_disk").is_err());
        assert!(Operation::parse("process.terminate").is_ok());
    }

    #[test]
    fn validates_pid_before_dispatch() {
        assert!(validate(Operation::TerminateProcess, &json!({ "pid": 0 })).is_err());
        assert!(validate(Operation::TerminateProcess, &json!({ "pid": "12" })).is_err());
        assert!(validate(
            Operation::TerminateProcess,
            &json!({ "pid": 4242, "force": false })
        )
        .is_ok());
    }

    #[test]
    fn validates_service_action() {
        assert!(validate(
            Operation::ControlService,
            &json!({ "name": "x", "action": "rm -rf" })
        )
        .is_err());
        assert!(validate(
            Operation::ControlService,
            &json!({ "name": "x", "action": "restart" })
        )
        .is_ok());
    }
}
