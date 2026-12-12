import { invoke } from '@tauri-apps/api/core';
import { isPreviewMode, previewCall } from './preview';
import type {
  ActionResult,
  CleanupRecommendation,
  JunkFile,
  NotificationItem,
  PrivacyControl,
  SnapshotInfo,
  GoogleProfile,
  AppSettings,
  AuditEntry,
  AutomationTask,
  CapabilityRegistry,
  DiagnosticEvent,
  DiagnosticResult,
  BandwidthResult,
  HardwareInfo,
  InstalledApplication,
  NetworkConfiguration,
  Paged,
  ProcessInfo,
  SecurityOverview,
  ServiceInfo,
  ServiceRollback,
  StartupEntry,
  StorageScanResult,
  StorageVolume,
  SystemInformation,
  SystemMetrics,
  TaskHistoryEntry,
  UpdateStatus,
} from './types';

/**
 * Single controlled entry point to the Rust command layer.
 * The frontend must never call OS APIs directly.
 */
export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  // Dev-only browser preview. A packaged Tauri build always has the IPC bridge
  // and therefore always uses the real Rust command layer.
  if (isPreviewMode()) return previewCall<T>(command, args);
  return invoke<T>(command, args);
}

export const api = {
  // System / capabilities
  getSystemInformation: () => call<SystemInformation>('get_system_information'),
  getCapabilities: () => call<CapabilityRegistry>('get_capabilities'),
  getMetrics: () => call<SystemMetrics>('get_performance_metrics'),
  getMetricHistory: (limit: number) => call<SystemMetrics[]>('get_metric_history', { limit }),

  // Processes
  getProcesses: (page: number, pageSize: number, search: string) =>
    call<Paged<ProcessInfo>>('get_processes', { page, pageSize, search }),
  terminateProcess: (pid: number, force: boolean) =>
    call<ActionResult>('terminate_process', { pid, force }),

  // Startup
  getStartupEntries: () => call<StartupEntry[]>('get_startup_entries'),
  setStartupEnabled: (id: string, enabled: boolean) =>
    call<ActionResult>('set_startup_enabled', { id, enabled }),
  restoreStartupEntry: (id: string) => call<ActionResult>('restore_startup_entry', { id }),

  // Services
  getServices: () => call<ServiceInfo[]>('get_services'),
  getServiceRollback: (name: string) => call<ServiceRollback | null>('get_service_rollback', { name }),
  controlService: (name: string, action: 'start' | 'stop' | 'restart') =>
    call<ActionResult>('control_service', { name, action }),

  // Applications
  getInstalledApplications: () => call<InstalledApplication[]>('get_installed_applications'),
  uninstallApplication: (id: string) => call<ActionResult>('uninstall_application', { id }),

  // Storage
  getStorageVolumes: () => call<StorageVolume[]>('get_storage_volumes'),
  startStorageScan: (path: string, options: { largeFiles: boolean; duplicates: boolean }) =>
    call<string>('start_storage_scan', { path, options }),
  getStorageScanResult: (jobId: string) => call<StorageScanResult | null>('get_storage_scan_result', { jobId }),
  cancelStorageScan: (jobId: string) => call<ActionResult>('cancel_storage_scan', { jobId }),
  recycleDuplicates: (paths: string[]) => call<ActionResult>('recycle_duplicates', { paths }),
  getJunkFiles: () => call<JunkFile[]>('get_junk_files'),
  cleanupJunkFiles: (paths: string[]) => call<ActionResult>('cleanup_junk_files', { paths }),
  getCleanupRecommendations: () => call<CleanupRecommendation[]>('get_cleanup_recommendations'),

  // Hardware / network
  getHardwareInformation: () => call<HardwareInfo>('get_hardware_information'),
  getNetworkInformation: () => call<NetworkConfiguration>('get_network_information'),
  pingHost: (host: string, count: number) => call<DiagnosticResult>('ping_host', { host, count }),
  measureBandwidth: () => call<BandwidthResult>('measure_bandwidth'),

  // Updates / security / diagnostics / automation
  getUpdateStatus: () => call<UpdateStatus>('get_update_status'),
  openNativeUpdateSettings: () => call<ActionResult>('open_native_update_settings'),
  getSecurityOverview: () => call<SecurityOverview>('get_security_overview'),
  getDiagnosticEvents: (level: string | null, limit: number) =>
    call<DiagnosticEvent[]>('get_diagnostic_events', { level, limit }),
  exportDiagnosticReport: (path: string) => call<ActionResult>('export_diagnostic_report', { path }),
  getAutomationTasks: () => call<AutomationTask[]>('get_automation_tasks'),
  setTaskEnabled: (id: string, enabled: boolean) =>
    call<ActionResult>('set_task_enabled', { id, enabled }),
  runTask: (id: string) => call<ActionResult>('run_task', { id }),
  getTaskHistory: (limit: number) => call<TaskHistoryEntry[]>('get_task_history', { limit }),

  // Settings / audit
  getSettings: () => call<AppSettings>('get_settings'),
  updateSettings: (settings: AppSettings) => call<ActionResult>('update_settings', { settings }),
  resetSettings: () => call<ActionResult>('reset_settings'),
  exportFriendlyReport: (path: string) => call<ActionResult>('export_friendly_report', { path }),
  getSnapshots: () => call<SnapshotInfo[]>('get_snapshots'),
  createSnapshot: (name: string) => call<ActionResult>('create_snapshot', { name }),
  restoreSnapshot: (id: string) => call<ActionResult>('restore_snapshot', { id }),
  deleteSnapshot: (id: string) => call<ActionResult>('delete_snapshot', { id }),
  exportHtmlReport: (path: string) => call<ActionResult>('export_html_report', { path }),
  exportMetricsCsv: (path: string) => call<ActionResult>('export_metrics_csv', { path }),
  getNotifications: (limit: number) => call<NotificationItem[]>('get_notifications', { limit }),
  markNotificationRead: (id: number) => call<ActionResult>('mark_notification_read', { id }),
  clearNotifications: () => call<ActionResult>('clear_notifications'),
  refreshNotifications: () => call<number>('refresh_notifications'),
  verifyGoogleToken: (token: string) => call<GoogleProfile>('verify_google_token', { token }),
  getGoogleProfile: () => call<GoogleProfile | null>('get_google_profile'),
  signOutGoogle: () => call<ActionResult>('sign_out_google'),
  getPrivacyControls: () => call<PrivacyControl[]>('get_privacy_controls'),
  setPrivacyControl: (id: string, enabled: boolean) => call<ActionResult>('set_privacy_control', { id, enabled }),
  restorePrivacyControl: (id: string) => call<ActionResult>('restore_privacy_control', { id }),
  getAuditLog: (limit: number) => call<AuditEntry[]>('get_audit_log', { limit }),
  exportData: (path: string) => call<ActionResult>('export_data', { path }),
  backupDatabase: (path: string) => call<ActionResult>('backup_database', { path }),
  restoreDatabase: (path: string) => call<ActionResult>('restore_database', { path }),
};
