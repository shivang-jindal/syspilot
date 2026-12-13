//! Shared platform contract. Every OS adapter implements `OsAdapter`.
//! Optional values use `SupportState<T>` so unsupported data is never fabricated.

use serde::{Deserialize, Serialize};

use crate::error::{AppError, Result};

pub mod common;
pub mod linux;
pub mod macos;
pub mod windows;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Windows,
    MacOS,
    Linux,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum SupportState<T> {
    Available { value: T },
    Unsupported { reason: String },
    Unavailable { reason: String },
}

impl<T> SupportState<T> {
    pub fn available(value: T) -> Self {
        Self::Available { value }
    }
    pub fn unsupported(reason: impl Into<String>) -> Self {
        Self::Unsupported {
            reason: reason.into(),
        }
    }
    pub fn unavailable(reason: impl Into<String>) -> Self {
        Self::Unavailable {
            reason: reason.into(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CapabilityLevel {
    Available,
    ReadOnly,
    Privileged,
    Unsupported,
    NotDetected,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Capability {
    pub id: String,
    pub level: CapabilityLevel,
    pub description: String,
    pub requires_elevation: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityRegistry {
    pub platform: Platform,
    pub capabilities: Vec<Capability>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInformation {
    pub hostname: String,
    pub os_name: String,
    pub os_version: String,
    pub os_build: String,
    pub kernel_version: String,
    pub architecture: String,
    pub platform: Platform,
    pub cpu_brand: String,
    pub cpu_cores_physical: u32,
    pub cpu_cores_logical: u32,
    pub cpu_frequency_mhz: SupportState<u64>,
    pub total_memory_bytes: u64,
    pub boot_time: String,
    pub uptime_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub timestamp: String,
    pub cpu_usage_percent: f32,
    pub per_core_usage_percent: Vec<f32>,
    pub memory_used_bytes: u64,
    pub memory_available_bytes: u64,
    pub total_memory_bytes: u64,
    pub swap_used_bytes: SupportState<u64>,
    pub disk_read_bytes_per_sec: SupportState<u64>,
    pub disk_write_bytes_per_sec: SupportState<u64>,
    pub network_receive_bytes_per_sec: u64,
    pub network_transmit_bytes_per_sec: u64,
    pub uptime_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub pid: u32,
    pub parent_pid: SupportState<u32>,
    pub name: String,
    pub executable_path: SupportState<String>,
    pub owner: SupportState<String>,
    pub cpu_usage_percent: f32,
    pub memory_bytes: u64,
    pub status: String,
    pub is_system_critical: bool,
    pub can_terminate: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Paged<T> {
    pub items: Vec<T>,
    pub total: usize,
    pub page: usize,
    pub page_size: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupEntry {
    pub id: String,
    pub name: String,
    pub command: String,
    pub location: String,
    pub source: String,
    pub enabled: bool,
    pub scope: String,
    pub can_disable: bool,
    pub details: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceInfo {
    pub name: String,
    pub display_name: String,
    pub description: SupportState<String>,
    pub status: String,
    pub start_type: String,
    pub dependencies: SupportState<Vec<String>>,
    pub is_system_critical: bool,
    pub can_control: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApplication {
    pub id: String,
    pub name: String,
    pub version: SupportState<String>,
    pub publisher: SupportState<String>,
    pub install_location: SupportState<String>,
    pub install_date: SupportState<String>,
    pub source: String,
    pub package_identifier: SupportState<String>,
    pub update_status: String,
    pub can_uninstall: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageVolume {
    pub name: String,
    pub mount_point: String,
    pub file_system: SupportState<String>,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub is_removable: bool,
    pub is_read_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareInfo {
    pub cpu: CpuInfo,
    pub memory: MemoryInfo,
    pub storage_devices: SupportState<Vec<StorageDevice>>,
    pub gpu: SupportState<Vec<GpuInfo>>,
    pub motherboard: SupportState<MotherboardInfo>,
    pub battery: SupportState<BatteryInfo>,
    pub sensors: SupportState<Vec<SensorInfo>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub brand: String,
    pub vendor: SupportState<String>,
    pub cores_physical: u32,
    pub cores_logical: u32,
    pub max_frequency_mhz: SupportState<u64>,
    pub architecture: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub total_bytes: u64,
    pub modules: SupportState<Vec<MemoryModule>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryModule {
    pub size_bytes: u64,
    pub speed_mhz: SupportState<u64>,
    pub manufacturer: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageDevice {
    pub name: String,
    pub model: SupportState<String>,
    pub size_bytes: u64,
    pub media_type: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub name: String,
    pub vendor: SupportState<String>,
    pub memory_bytes: SupportState<u64>,
    pub driver: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MotherboardInfo {
    pub manufacturer: String,
    pub model: String,
    pub serial: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryInfo {
    pub charge_percent: u32,
    pub is_charging: bool,
    pub health_percent: SupportState<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SensorInfo {
    pub name: String,
    pub value: f32,
    pub unit: String,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInterfaceInfo {
    pub name: String,
    pub display_name: String,
    pub mac_address: SupportState<String>,
    pub addresses: Vec<String>,
    pub status: String,
    pub receive_bytes: u64,
    pub transmit_bytes: u64,
    pub receive_bytes_per_sec: u64,
    pub transmit_bytes_per_sec: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkConfiguration {
    pub interfaces: Vec<NetworkInterfaceInfo>,
    pub dns_servers: SupportState<Vec<String>>,
    pub default_gateway: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticResult {
    pub host: String,
    pub packets_transmitted: u32,
    pub packets_received: u32,
    pub packet_loss_percent: f32,
    pub avg_latency_ms: SupportState<f32>,
    pub min_latency_ms: SupportState<f32>,
    pub max_latency_ms: SupportState<f32>,
    pub reached: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BandwidthResult {
    pub download_bytes_per_sec: SupportState<u64>,
    pub upload_bytes_per_sec: SupportState<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub supported: bool,
    pub updates: Vec<SystemUpdate>,
    pub pending_restart: SupportState<bool>,
    pub last_checked: SupportState<String>,
    pub native_ui_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemUpdate {
    pub id: String,
    pub title: String,
    pub description: SupportState<String>,
    pub severity: String,
    pub installed_date: SupportState<String>,
    pub status: String,
    pub restart_required: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SecurityStatus {
    Verified,
    Warning,
    Unknown,
    Unsupported,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityCheck {
    pub id: String,
    pub label: String,
    pub status: SecurityStatus,
    pub detail: String,
    pub recommendation: SupportState<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityOverview {
    pub checks: Vec<SecurityCheck>,
    pub overall_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticEvent {
    pub id: String,
    pub timestamp: String,
    pub source: String,
    pub level: String,
    pub message: String,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutomationTask {
    pub id: String,
    pub name: String,
    pub description: String,
    pub operation: String,
    pub schedule: String,
    pub enabled: bool,
    pub last_run: SupportState<String>,
    pub last_result: SupportState<String>,
    pub requires_confirmation: bool,
}

/// The single common backend contract implemented by Windows/macOS/Linux adapters.
pub trait OsAdapter: Send + Sync {
    fn platform(&self) -> Platform;

    fn capabilities(&self) -> CapabilityRegistry {
        common::default_capabilities(self.platform())
    }

    fn system_information(&self) -> Result<SystemInformation> {
        common::system_information(self.platform())
    }

    fn performance_metrics(&self) -> Result<SystemMetrics> {
        common::performance_metrics()
    }

    fn processes(&self, page: usize, page_size: usize, search: &str) -> Result<Paged<ProcessInfo>> {
        common::processes(page, page_size, search)
    }

    fn terminate_process(&self, pid: u32, force: bool) -> Result<common::ActionOutcome> {
        common::terminate_process(pid, force)
    }

    fn startup_entries(&self) -> Result<Vec<StartupEntry>> {
        Err(AppError::Unsupported(
            "Startup inventory is not implemented on this platform".into(),
        ))
    }

    fn set_startup_enabled(&self, _id: &str, _enabled: bool) -> Result<common::ActionOutcome> {
        Err(AppError::Unsupported(
            "Startup changes are not implemented on this platform".into(),
        ))
    }

    fn restore_startup_entry(&self, _id: &str) -> Result<common::ActionOutcome> {
        Err(AppError::Unsupported(
            "Startup restore is not implemented on this platform".into(),
        ))
    }

    fn services(&self) -> Result<Vec<ServiceInfo>> {
        Err(AppError::Unsupported(
            "Service inventory is not implemented on this platform".into(),
        ))
    }

    fn control_service(&self, _name: &str, _action: &str) -> Result<common::ActionOutcome> {
        Err(AppError::Unsupported(
            "Service control is not implemented on this platform".into(),
        ))
    }

    fn installed_applications(&self) -> Result<Vec<InstalledApplication>> {
        Err(AppError::Unsupported(
            "Application inventory is not implemented on this platform".into(),
        ))
    }

    fn uninstall_application(&self, _id: &str) -> Result<common::ActionOutcome> {
        Err(AppError::Unsupported(
            "Application uninstall is not implemented on this platform".into(),
        ))
    }

    fn storage_volumes(&self) -> Result<Vec<StorageVolume>> {
        common::storage_volumes()
    }

    fn hardware_information(&self) -> Result<HardwareInfo> {
        common::hardware_information(self.platform())
    }

    fn network_information(&self) -> Result<NetworkConfiguration> {
        common::network_information()
    }

    fn ping_host(&self, host: &str, count: u32) -> Result<DiagnosticResult> {
        common::ping_host(host, count)
    }

    fn measure_bandwidth(&self) -> Result<BandwidthResult> {
        common::measure_bandwidth()
    }

    fn update_status(&self) -> Result<UpdateStatus> {
        Ok(common::unsupported_update_status())
    }

    fn open_native_update_settings(&self) -> Result<common::ActionOutcome> {
        Err(AppError::Unsupported(
            "No native update UI integration on this platform".into(),
        ))
    }

    fn security_overview(&self) -> Result<SecurityOverview> {
        Ok(common::unknown_security_overview())
    }

    fn diagnostic_events(
        &self,
        _level: Option<&str>,
        _limit: usize,
    ) -> Result<Vec<DiagnosticEvent>> {
        Ok(Vec::new())
    }
}

/// Selects the adapter for the current compile target.
pub fn current_adapter() -> Box<dyn OsAdapter> {
    #[cfg(target_os = "windows")]
    {
        Box::new(windows::WindowsAdapter)
    }
    #[cfg(target_os = "macos")]
    {
        Box::new(macos::MacOsAdapter)
    }
    #[cfg(target_os = "linux")]
    {
        Box::new(linux::LinuxAdapter)
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Box::new(linux::LinuxAdapter)
    }
}
