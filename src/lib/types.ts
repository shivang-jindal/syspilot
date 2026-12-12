/**
 * SysPilot shared IPC types. These mirror the Rust structs in
 * src-tauri/src/platform/mod.rs. Keep both sides in sync.
 */

/** Explicit state for data that a platform cannot provide. */
export type SupportState<T> =
  | { status: 'available'; value: T }
  | { status: 'unsupported'; reason: string }
  | { status: 'unavailable'; reason: string };

export type Platform = 'windows' | 'macos' | 'linux';
export type CapabilityLevel = 'available' | 'readOnly' | 'privileged' | 'unsupported' | 'notDetected';

export interface Capability {
  id: string;
  level: CapabilityLevel;
  description: string;
  requiresElevation: boolean;
}

export interface CapabilityRegistry {
  platform: Platform;
  capabilities: Capability[];
}

export interface SystemInformation {
  hostname: string;
  osName: string;
  osVersion: string;
  osBuild: string;
  kernelVersion: string;
  architecture: string;
  platform: Platform;
  cpuBrand: string;
  cpuCoresPhysical: number;
  cpuCoresLogical: number;
  cpuFrequencyMhz: SupportState<number>;
  totalMemoryBytes: number;
  bootTime: string;
  uptimeSeconds: number;
}

export interface SystemMetrics {
  timestamp: string;
  cpuUsagePercent: number;
  perCoreUsagePercent: number[];
  memoryUsedBytes: number;
  memoryAvailableBytes: number;
  totalMemoryBytes: number;
  swapUsedBytes: SupportState<number>;
  diskReadBytesPerSec: SupportState<number>;
  diskWriteBytesPerSec: SupportState<number>;
  networkReceiveBytesPerSec: number;
  networkTransmitBytesPerSec: number;
  uptimeSeconds: number;
}

export interface ProcessInfo {
  pid: number;
  parentPid: SupportState<number>;
  name: string;
  executablePath: SupportState<string>;
  owner: SupportState<string>;
  cpuUsagePercent: number;
  memoryBytes: number;
  status: string;
  isSystemCritical: boolean;
  canTerminate: boolean;
}

export interface StartupEntry {
  id: string;
  name: string;
  command: string;
  location: string;
  source: string;
  enabled: boolean;
  scope: 'user' | 'system';
  canDisable: boolean;
  details: SupportState<string>;
}

export interface ServiceInfo {
  name: string;
  displayName: string;
  description: SupportState<string>;
  status: 'running' | 'stopped' | 'paused' | 'unknown';
  startType: string;
  dependencies: SupportState<string[]>;
  isSystemCritical: boolean;
  canControl: boolean;
}

export interface ServiceRollback {
  name: string;
  previousStartType: string;
  previousStatus: ServiceInfo['status'];
  capturedAt: string;
}

export interface InstalledApplication {
  id: string;
  name: string;
  version: SupportState<string>;
  publisher: SupportState<string>;
  installLocation: SupportState<string>;
  installDate: SupportState<string>;
  source: string;
  packageIdentifier: SupportState<string>;
  updateStatus: 'unknown' | 'up-to-date' | 'update-available' | 'unsupported';
  canUninstall: boolean;
}

export interface StorageVolume {
  name: string;
  mountPoint: string;
  fileSystem: SupportState<string>;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  isRemovable: boolean;
  isReadOnly: boolean;
}

export interface FolderSizeResult {
  path: string;
  totalBytes: number;
  fileCount: number;
  scannedBytes: number;
  canceled: boolean;
}

export interface LargeFile {
  path: string;
  sizeBytes: number;
  modified: SupportState<string>;
}

export interface DuplicateGroup {
  hash: string;
  sizeBytes: number;
  paths: string[];
}

export interface JunkFile {
  path: string;
  sizeBytes: number;
  category: string;
  modified: SupportState<string>;
}

export interface CleanupRecommendation {
  id: string;
  title: string;
  description: string;
  paths: string[];
  potentialBytes: number;
  requiresConfirmation: boolean;
}

export interface StorageScanResult {
  folders: FolderSizeResult[];
  largeFiles: LargeFile[];
  duplicates: DuplicateGroup[];
  typeBreakdown: Array<{ category: string; bytes: number }>;
}

export interface HardwareInfo {
  cpu: {
    brand: string;
    vendor: SupportState<string>;
    coresPhysical: number;
    coresLogical: number;
    maxFrequencyMhz: SupportState<number>;
    architecture: string;
  };
  memory: {
    totalBytes: number;
    modules: SupportState<Array<{ sizeBytes: number; speedMhz: SupportState<number>; manufacturer: SupportState<string> }>>;
  };
  storageDevices: SupportState<Array<{ name: string; model: SupportState<string>; sizeBytes: number; mediaType: SupportState<string> }>>;
  gpu: SupportState<Array<{ name: string; vendor: SupportState<string>; memoryBytes: SupportState<number>; driver: SupportState<string> }>>;
  motherboard: SupportState<{ manufacturer: string; model: string; serial: SupportState<string> }>;
  battery: SupportState<{ chargePercent: number; isCharging: boolean; healthPercent: SupportState<number> }>;
  sensors: SupportState<Array<{ name: string; value: number; unit: string; kind: string }>>;
}

export interface NetworkInterface {
  name: string;
  displayName: string;
  macAddress: SupportState<string>;
  addresses: string[];
  status: 'up' | 'down' | 'unknown';
  receiveBytes: number;
  transmitBytes: number;
  receiveBytesPerSec: number;
  transmitBytesPerSec: number;
}

export interface NetworkConfiguration {
  interfaces: NetworkInterface[];
  dnsServers: SupportState<string[]>;
  defaultGateway: SupportState<string>;
}

export interface DiagnosticResult {
  host: string;
  packetsTransmitted: number;
  packetsReceived: number;
  packetLossPercent: number;
  avgLatencyMs: SupportState<number>;
  minLatencyMs: SupportState<number>;
  maxLatencyMs: SupportState<number>;
  reached: boolean;
}

export interface BandwidthResult {
  downloadBytesPerSec: SupportState<number>;
  uploadBytesPerSec: SupportState<number>;
}

export interface SystemUpdate {
  id: string;
  title: string;
  description: SupportState<string>;
  severity: 'critical' | 'important' | 'moderate' | 'low' | 'unknown';
  installedDate: SupportState<string>;
  status: 'installed' | 'pending' | 'unknown';
  restartRequired: boolean;
}

export interface UpdateStatus {
  supported: boolean;
  updates: SystemUpdate[];
  pendingRestart: SupportState<boolean>;
  lastChecked: SupportState<string>;
  nativeUiAvailable: boolean;
}

export type SecurityStatus = 'verified' | 'warning' | 'unknown' | 'unsupported';

export interface SecurityCheck {
  id: string;
  label: string;
  status: SecurityStatus;
  detail: string;
  recommendation: SupportState<string>;
}

export interface SecurityOverview {
  checks: SecurityCheck[];
  overallNote: string;
}

export interface DiagnosticEvent {
  id: string;
  timestamp: string;
  source: string;
  level: 'error' | 'warning' | 'info' | 'critical';
  message: string;
  category: string;
}

export interface AutomationTask {
  id: string;
  name: string;
  description: string;
  operation: string;
  schedule: string;
  enabled: boolean;
  lastRun: SupportState<string>;
  lastResult: SupportState<string>;
  requiresConfirmation: boolean;
}

export interface NotificationItem {
  id: number;
  createdAt: string;
  kind: 'info' | 'warning' | 'success' | 'danger';
  title: string;
  body: string;
  read: boolean;
}

export interface GoogleProfile {
  provider: string;
  subject: string;
  email: string | null;
  name: string | null;
  pictureUrl: string | null;
  signedInAt: string;
}

export interface SnapshotInfo {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
  itemCount: number;
}

export interface PrivacyControl {
  id: string;
  category: string;
  title: string;
  whatItIs: string;
  whyItMatters: string;
  whenOn: string;
  whenOff: string;
  recommendation: 'privacyFirst' | 'balanced' | 'convenience';
  scope: string;
  requiresElevation: boolean;
  currentState: SupportState<string>;
  settingKey: string;
}

export interface TaskHistoryEntry {
  taskId: string;
  taskName: string | null;
  startedAt: string;
  finishedAt: string | null;
  result: string | null;
  success: boolean;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  operation: string;
  arguments: string;
  result: string;
  elevationUsed: boolean;
  success: boolean;
}

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  refreshIntervalMs: number;
  monitoringPaused: boolean;
  notificationsEnabled: boolean;
  minimizeToTray: boolean;
  startOnBoot: boolean;
  highContrast: boolean;
  privacyTelemetry: boolean;
  databasePath: string;
  googleClientId: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ActionResult {
  success: boolean;
  message: string;
  requiresElevation: boolean;
}
