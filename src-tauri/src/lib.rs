pub mod commands;
pub mod db;
pub mod error;
pub mod platform;
pub mod privacy_controls;
pub mod privilege;
pub mod scanner;
pub mod snapshots;
pub mod state;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if std::env::var("RUST_LOG").is_ok() {
        let _ = tracing_subscriber::fmt()
            .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
            .try_init();
    }

    let app_state = AppState::new().expect("Failed to initialize SysPilot local database");

    tauri::Builder::default()
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::get_system_information,
            commands::get_capabilities,
            commands::get_performance_metrics,
            commands::get_metric_history,
            commands::get_processes,
            commands::terminate_process,
            commands::get_startup_entries,
            commands::set_startup_enabled,
            commands::restore_startup_entry,
            commands::get_services,
            commands::get_service_rollback,
            commands::control_service,
            commands::get_installed_applications,
            commands::uninstall_application,
            commands::get_storage_volumes,
            commands::start_storage_scan,
            commands::get_storage_scan_result,
            commands::cancel_storage_scan,
            commands::get_junk_files,
            commands::cleanup_junk_files,
            commands::get_cleanup_recommendations,
            commands::get_hardware_information,
            commands::get_network_information,
            commands::ping_host,
            commands::measure_bandwidth,
            commands::get_update_status,
            commands::open_native_update_settings,
            commands::get_security_overview,
            commands::get_diagnostic_events,
            commands::export_diagnostic_report,
            commands::get_automation_tasks,
            commands::set_task_enabled,
            commands::run_task,
            commands::get_task_history,
            commands::get_settings,
            commands::update_settings,
            commands::reset_settings,
            commands::export_html_report,
            commands::export_metrics_csv,
            commands::recycle_duplicates,
            commands::get_notifications,
            commands::mark_notification_read,
            commands::clear_notifications,
            commands::refresh_notifications,
            commands::verify_google_token,
            commands::get_google_profile,
            commands::sign_out_google,
            commands::export_friendly_report,
            commands::get_snapshots,
            commands::create_snapshot,
            commands::restore_snapshot,
            commands::delete_snapshot,
            commands::get_privacy_controls,
            commands::set_privacy_control,
            commands::restore_privacy_control,
            commands::get_audit_log,
            commands::export_data,
            commands::backup_database,
            commands::restore_database,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running SysPilot");
}
