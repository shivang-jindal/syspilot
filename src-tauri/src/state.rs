use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use crate::db;
use crate::platform::SystemMetrics;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub refresh_interval_ms: u64,
    pub monitoring_paused: bool,
    pub notifications_enabled: bool,
    pub minimize_to_tray: bool,
    pub start_on_boot: bool,
    pub high_contrast: bool,
    pub privacy_telemetry: bool,
    pub database_path: String,
    pub google_client_id: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "dark".into(),
            refresh_interval_ms: 2000,
            monitoring_paused: false,
            notifications_enabled: true,
            minimize_to_tray: true,
            start_on_boot: false,
            high_contrast: false,
            privacy_telemetry: false,
            database_path: db::default_path().to_string_lossy().to_string(),
            google_client_id: String::new(),
        }
    }
}

impl AppSettings {
    pub fn load(conn: &Connection) -> Self {
        let mut s = Self::default();
        if let Ok(Some(v)) = db::get_setting(conn, "settings") {
            if let Ok(parsed) = serde_json::from_str::<AppSettings>(&v) {
                s = parsed;
            }
        }
        s
    }

    pub fn save(&self, conn: &Connection) -> crate::error::Result<()> {
        db::set_setting(conn, "settings", &serde_json::to_string(self)?)
    }
}

pub struct AppState {
    pub db: Mutex<Connection>,
    pub settings: Mutex<AppSettings>,
    pub history: Mutex<VecDeque<SystemMetrics>>,
    pub event_log: Mutex<PathBuf>,
}

impl AppState {
    pub fn new() -> crate::error::Result<Self> {
        let path = db::default_path();
        let conn = db::open(&path)?;
        let settings = AppSettings::load(&conn);
        let event_log = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("syspilot")
            .join("events.jsonl");
        Ok(Self {
            db: Mutex::new(conn),
            settings: Mutex::new(settings),
            history: Mutex::new(VecDeque::with_capacity(500)),
            event_log: Mutex::new(event_log),
        })
    }
}

pub fn log_event(state: &AppState, level: &str, source: &str, category: &str, message: &str) {
    let entry = serde_json::json!({
        "id": uuid::Uuid::new_v4().to_string(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
        "source": source, "level": level, "category": category,
        "message": redact(message),
    });
    if let Ok(path) = state.event_log.lock() {
        use std::io::Write;
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path.as_path())
        {
            let _ = writeln!(f, "{}", entry);
        }
    }
}

/// Strip likely secrets from free-form event messages before persisting them.
pub fn redact(input: &str) -> String {
    let email = regex::Regex::new(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}").unwrap();
    let token = regex::Regex::new(r"(?i)(token|password|secret|api[_-]?key)\s*[:=]\s*\S+").unwrap();
    let path = regex::Regex::new(r"(?i)([A-Za-z]:\\Users\\[^\\\s]+|/Users/[^/\s]+|/home/[^/\s]+)")
        .unwrap();
    let s = email.replace_all(input, "[email]");
    let s = token.replace_all(&s, "[redacted]");
    let s = path.replace_all(&s, "[user-path]");
    s.chars().take(1000).collect()
}
