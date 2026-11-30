/**
 * DEV-ONLY preview fixtures. Used exclusively when the app is opened in a
 * plain browser via `npm run dev` (no Tauri IPC bridge). The shipped desktop
 * build always calls the real Rust command layer.
 */
const avail = <T,>(value: T) => ({ status: 'available', value });
const unsup = (reason: string) => ({ status: 'unsupported', reason });
const unavail = (reason: string) => ({ status: 'unavailable', reason });
const enableState = (on: boolean) => on
  ? avail('ON — privacy protection is active')
  : avail('OFF — Windows default behaviour');

const iso = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000).toISOString();

const systemInfo = {
  hostname: 'NOVA-WORKSTATION',
  osName: 'Windows 11 Pro',
  osVersion: '24H2',
  osBuild: '26100.3194',
  kernelVersion: '10.0.26100',
  architecture: 'x86_64',
  platform: 'windows',
  cpuBrand: 'AMD Ryzen 9 7950X 16-Core Processor',
  cpuCoresPhysical: 16,
  cpuCoresLogical: 32,
  cpuFrequencyMhz: avail(4500),
  totalMemoryBytes: 64 * 1024 ** 3,
  bootTime: iso(60 * 9),
  uptimeSeconds: 9 * 3600 + 642,
};

const capabilities = [
  'system.info', 'metrics.live', 'processes.list', 'processes.terminate', 'storage.volumes',
  'storage.scan', 'hardware.info', 'network.info', 'network.diagnostics', 'diagnostics.events',
  'automation.tasks', 'settings.manage', 'database.backup', 'startup.list', 'startup.modify',
  'services.list', 'services.control', 'applications.list', 'applications.uninstall',
  'security.status', 'updates.status',
].map((id) => ({
  id,
  level: /terminate|control|uninstall|modify/.test(id) ? 'privileged' : 'readOnly',
  description: id.replace('.', ' '),
  requiresElevation: /terminate|control|uninstall|modify/.test(id),
}));

const volumes = [
  { name: 'System (C:)', mountPoint: 'C:\\', fileSystem: avail('NTFS'), totalBytes: 1024 ** 3 * 1024, availableBytes: 1024 ** 3 * 286, usedBytes: 1024 ** 3 * 738, isRemovable: false, isReadOnly: false },
  { name: 'Projects (D:)', mountPoint: 'D:\\', fileSystem: avail('NTFS'), totalBytes: 1024 ** 3 * 2048, availableBytes: 1024 ** 3 * 1204, usedBytes: 1024 ** 3 * 844, isRemovable: false, isReadOnly: false },
  { name: 'Backup (E:)', mountPoint: 'E:\\', fileSystem: avail('exFAT'), totalBytes: 1024 ** 3 * 4096, availableBytes: 1024 ** 3 * 3901, usedBytes: 1024 ** 3 * 195, isRemovable: true, isReadOnly: false },
];

const processNames = [
  ['System', 4, 0.4, 120], ['svchost.exe', 1248, 1.2, 48_000_000], ['explorer.exe', 4210, 2.8, 186_000_000],
  ['chrome.exe', 8124, 8.4, 742_000_000], ['chrome.exe', 8156, 3.1, 412_000_000], ['code.exe', 9320, 5.6, 628_000_000],
  ['SysPilot.exe', 10444, 0.9, 96_000_000], [' OneDrive.exe', 3902, 0.2, 74_000_000], ['MsMpEng.exe', 2310, 1.8, 212_000_000],
  ['SearchHost.exe', 5104, 0.7, 132_000_000], ['dwm.exe', 1180, 1.4, 158_000_000], ['powershell.exe', 11220, 0.1, 42_000_000],
  ['node.exe', 12460, 2.2, 198_000_000], ['Steam.exe', 7788, 0.3, 118_000_000], ['Discord.exe', 6634, 1.1, 304_000_000],
  ['spoolsv.exe', 2680, 0.0, 18_000_000], ['fontdrvhost.exe', 902, 0.1, 9_000_000], ['audiodg.exe', 4320, 0.2, 34_000_000],
  ['taskhostw.exe', 4520, 0.1, 26_000_000], ['RuntimeBroker.exe', 6002, 0.0, 22_000_000],
  ['ApplicationFrameHost.exe', 7120, 0.1, 32_000_000], ['TextInputHost.exe', 7240, 0.2, 44_000_000],
  ['SecurityHealthService.exe', 2800, 0.0, 16_000_000], ['winget.exe', 13400, 0.4, 52_000_000],
  ['git.exe', 13820, 0.1, 28_000_000], ['cmd.exe', 14010, 0.0, 8_000_000],
] as const;

const processes = processNames.map(([name, pid, cpu, mem], i) => ({
  pid,
  parentPid: i < 2 ? unavail('Parent not reported') : avail(4 + (i % 5) * 100),
  name: String(name).trim(),
  executablePath: i === 0 ? unavail('Protected process') : avail(`C:\\Program Files\\${name}`.replace('C:\\\\Program Files\\\\', 'C:\\Program Files\\')),
  owner: avail(i < 3 ? 'SYSTEM' : i % 4 === 0 ? 'SYSTEM' : 'nova\\shiva'),
  cpuUsagePercent: cpu,
  memoryBytes: mem,
  status: 'running',
  isSystemCritical: i < 2,
  canTerminate: i >= 2,
}));

const startupEntries = [
  { id: 'folder:OneDrive', name: 'OneDrive', command: 'C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe /background', location: 'Startup folder', source: 'Startup folder', enabled: true, scope: 'user', canDisable: true, details: avail('User Startup folder') },
  { id: 'cim:Run:Steam', name: 'Steam', command: '"C:\\Program Files (x86)\\Steam\\steam.exe" -silent', location: 'HKCU Run', source: 'Run key', enabled: true, scope: 'user', canDisable: true, details: avail('Current user Run key') },
  { id: 'cim:Run:Discord', name: 'Discord', command: 'C:\\Users\\shiva\\AppData\\Local\\Discord\\Update.exe --processStart Discord.exe', location: 'HKCU Run', source: 'Run key', enabled: true, scope: 'user', canDisable: true, details: avail('Current user Run key') },
  { id: 'folder:Adobe Acrobat', name: 'Adobe Acrobat', command: 'C:\\Program Files\\Adobe\\Acrobat DC\\Acrobat.exe', location: 'Startup folder', source: 'Startup folder', enabled: false, scope: 'user', canDisable: true, details: avail('Renamed to .disabled') },
  { id: 'cim:Run:Spotify', name: 'Spotify', command: 'C:\\Users\\shiva\\AppData\\Roaming\\Spotify\\Spotify.exe /autostart', location: 'HKCU Run', source: 'Run key', enabled: false, scope: 'user', canDisable: true, details: avail('Current user Run key') },
  { id: 'cim:Run:Teams', name: 'Microsoft Teams', command: 'C:\\Users\\shiva\\AppData\\Local\\Microsoft\\Teams\\current\\Teams.exe', location: 'HKCU Run', source: 'Run key', enabled: true, scope: 'user', canDisable: true, details: avail('Current user Run key') },
];

const services = [
  ['WinDefend', 'Microsoft Defender Antivirus Service', 'running', 'Automatic', true],
  ['MpsSvc', 'Windows Defender Firewall', 'running', 'Automatic', true],
  ['BITS', 'Background Intelligent Transfer Service', 'running', 'Manual', false],
  ['wuauserv', 'Windows Update', 'running', 'Manual (Trigger Start)', true],
  ['Dnscache', 'DNS Client', 'running', 'Automatic', true],
  ['Dhcp', 'DHCP Client', 'running', 'Automatic', true],
  ['EventLog', 'Windows Event Log', 'running', 'Automatic', true],
  ['Spooler', 'Print Spooler', 'stopped', 'Automatic', false],
  ['WSearch', 'Windows Search', 'running', 'Automatic (Delayed)', false],
  ['SysMain', 'SysMain', 'running', 'Automatic', false],
  ['Schedule', 'Task Scheduler', 'running', 'Automatic', true],
  ['Themes', 'Themes', 'running', 'Automatic', false],
  ['Fax', 'Fax', 'stopped', 'Disabled', false],
  ['TrkWks', 'Distributed Link Tracking Client', 'running', 'Automatic', false],
  ['CDPUserSvc', 'Connected Devices Platform User Service', 'running', 'Automatic', false],
].map(([name, displayName, status, startType, critical]) => ({
  name: String(name), displayName: String(displayName),
  description: avail(`${displayName} — provides system functionality for Windows.`),
  status: String(status), startType: String(startType),
  dependencies: avail(name === 'wuauserv' ? ['RpcSs', 'BITS'] : []),
  isSystemCritical: Boolean(critical), canControl: !critical,
}));

const applications = [
  ['Microsoft Visual Studio Code', '1.96.2', 'Microsoft Corporation', 'winget', 'update-available'],
  ['Google Chrome', '131.0.6778.205', 'Google LLC', 'winget', 'up-to-date'],
  ['Node.js', '24.20.0', 'OpenJS Foundation', 'winget', 'up-to-date'],
  ['Microsoft 365', '16.0.18329', 'Microsoft Corporation', 'Registry', 'up-to-date'],
  ['7-Zip 24.09', '24.09', 'Igor Pavlov', 'Registry', 'up-to-date'],
  ['Git', '2.55.0', 'Git SCM', 'winget', 'update-available'],
  ['Steam', '2025.12', 'Valve Corporation', 'Registry', 'unknown'],
  ['Discord', '1.0.9190', 'Discord Inc.', 'winget', 'up-to-date'],
  ['Spotify', '1.2.62', 'Spotify AB', 'winget', 'up-to-date'],
  ['NVIDIA GeForce Experience', '3.27.0.112', 'NVIDIA Corporation', 'Registry', 'unknown'],
  ['Adobe Acrobat DC', '25.001.20521', 'Adobe Inc.', 'Registry', 'update-available'],
  ['Rustup', '1.29.3', 'Rust Foundation', 'winget', 'up-to-date'],
  ['Visual Studio Build Tools 2022', '17.14.45', 'Microsoft Corporation', 'winget', 'up-to-date'],
  ['VLC media player', '3.0.21', 'VideoLAN', 'winget', 'up-to-date'],
  ['Notepad++', '8.8.1', 'Don Ho', 'Registry', 'up-to-date'],
].map(([name, version, publisher, source, status], i) => ({
  id: `${source === 'winget' ? 'winget' : 'reg'}:pkg-${i}`,
  name: String(name), version: avail(String(version)), publisher: avail(String(publisher)),
  installLocation: avail(`C:\\Program Files\\${name}`), installDate: avail(iso(60 * 24 * (i + 3))),
  source: String(source), packageIdentifier: avail(`Vendor.Package${i}`),
  updateStatus: String(status), canUninstall: true,
}));

const hardware = {
  cpu: { brand: systemInfo.cpuBrand, vendor: avail('AuthenticAMD'), coresPhysical: 16, coresLogical: 32, maxFrequencyMhz: avail(5700), architecture: 'x86_64' },
  memory: { totalBytes: 64 * 1024 ** 3, modules: avail([
    { sizeBytes: 16 * 1024 ** 3, speedMhz: avail(6000), manufacturer: avail('Corsair') },
    { sizeBytes: 16 * 1024 ** 3, speedMhz: avail(6000), manufacturer: avail('Corsair') },
    { sizeBytes: 16 * 1024 ** 3, speedMhz: avail(6000), manufacturer: avail('Corsair') },
    { sizeBytes: 16 * 1024 ** 3, speedMhz: avail(6000), manufacturer: avail('Corsair') },
  ]) },
  storageDevices: avail([
    { name: 'Disk 0', model: avail('Samsung SSD 990 PRO 1TB'), sizeBytes: 1024 ** 4, mediaType: avail('SSD') },
    { name: 'Disk 1', model: avail('WD Black SN850X 2TB'), sizeBytes: 2 * 1024 ** 4, mediaType: avail('SSD') },
  ]),
  gpu: avail([{ name: 'NVIDIA GeForce RTX 4080 SUPER', vendor: avail('NVIDIA Corporation'), memoryBytes: avail(16 * 1024 ** 3), driver: avail('32.0.15.6094') }]),
  motherboard: avail({ manufacturer: 'ASUSTeK COMPUTER INC.', model: 'ROG CROSSHAIR X670E HERO', serial: unavail('Serial intentionally not collected') }),
  battery: unsup('Desktop system has no battery'),
  sensors: avail([
    { name: 'CPU Package', value: 52.4, unit: '°C', kind: 'temperature' },
    { name: 'GPU Core', value: 44.1, unit: '°C', kind: 'temperature' },
    { name: 'System', value: 38.6, unit: '°C', kind: 'temperature' },
  ]),
};

const network = {
  interfaces: [
    { name: 'Ethernet', displayName: 'Ethernet 2', macAddress: avail('D8:3A:DD:91:4F:2C'), addresses: ['192.168.1.42'], status: 'up', receiveBytes: 84_231_442_120, transmitBytes: 12_884_120_442, receiveBytesPerSec: 184_320, transmitBytesPerSec: 24_114 },
    { name: 'Wi-Fi', displayName: 'Wi-Fi', macAddress: avail('A4:83:E7:22:10:9B'), addresses: [], status: 'down', receiveBytes: 0, transmitBytes: 0, receiveBytesPerSec: 0, transmitBytesPerSec: 0 },
    { name: 'Loopback', displayName: 'Software Loopback', macAddress: unavail('No MAC address'), addresses: ['127.0.0.1'], status: 'up', receiveBytes: 421_220, transmitBytes: 421_220, receiveBytesPerSec: 0, transmitBytesPerSec: 0 },
  ],
  dnsServers: avail(['1.1.1.1', '8.8.8.8']),
  defaultGateway: avail('192.168.1.1'),
};

const updates = {
  supported: true,
  updates: [
    { id: 'KB5034441', title: '2026-11 Cumulative Update for Windows 11 (26100.3194)', description: avail('Security and quality improvements.'), severity: 'critical', installedDate: avail(iso(60 * 72)), status: 'installed', restartRequired: true },
    { id: 'KB5034765', title: '2026-10 Cumulative Update for .NET', description: avail('Reliability improvements.'), severity: 'important', installedDate: avail(iso(60 * 240)), status: 'installed', restartRequired: false },
    { id: 'KB5067421', title: '2026-11 Security Update for Microsoft Visual C++', description: avail('Addresses a vulnerability in the C++ runtime.'), severity: 'important', installedDate: unavail('Not installed'), status: 'pending', restartRequired: false },
    { id: 'KB5068900', title: 'Servicing Stack Update 26100.3200', description: avail('Improves the servicing stack.'), severity: 'moderate', installedDate: unavail('Not installed'), status: 'pending', restartRequired: true },
  ],
  pendingRestart: avail(true),
  lastChecked: avail(iso(18)),
  nativeUiAvailable: true,
};

const security = {
  checks: [
    { id: 'firewall', label: 'Firewall', status: 'verified', detail: '3 firewall profiles reported; all enabled', recommendation: avail('Keep all firewall profiles enabled.') },
    { id: 'endpoint', label: 'Antivirus / endpoint protection', status: 'verified', detail: 'Microsoft Defender real-time protection: True', recommendation: avail('Verify status in Windows Security.') },
    { id: 'encryption', label: 'Disk encryption', status: 'warning', detail: 'BitLocker volume(s) reported: 2 (1 unprotected)', recommendation: avail('Consider enabling BitLocker on the data volume.') },
    { id: 'updates', label: 'System updates', status: 'warning', detail: '2 updates pending, restart required', recommendation: avail('Install pending updates at a convenient time.') },
    { id: 'device-protection', label: 'Device protection', status: 'verified', detail: 'Core isolation and VBS are enabled', recommendation: unavail('No action needed') },
  ],
  overallNote: 'These signals are informational. A verified check is not a claim that the device is fully secure.',
};

const events = Array.from({ length: 22 }, (_, i) => ({
  id: `evt-${i}`,
  timestamp: iso(i * 47 + 3),
  source: ['Application Error', 'Windows Update Assistant', 'SysPilot', 'Service Control Manager', 'Disk', 'Defender'][i % 6],
  level: (['error', 'warning', 'info', 'error', 'info', 'critical'] as const)[i % 6],
  message: [
    'Faulting application chrome.exe, version 131.0.6778.205, fault module ntdll.dll.',
    'Update installation completed successfully. Restart required.',
    'Terminate request for PID 8124: ok: Graceful termination requested.',
    'The Print Spooler service entered the stopped state.',
    'A disk read error was encountered on \\Device\\HarddiskVolume2.',
    'Real-time protection detected and blocked a potentially unwanted application.',
  ][i % 6],
  category: ['application-event-log', 'updates', 'process', 'service', 'hardware', 'security'][i % 6],
}));

const tasks = [
  { id: 'report-daily', name: 'Daily system report', description: 'Generate a local report of system health and inventory', operation: 'generate_report', schedule: 'daily 09:00', enabled: true, lastRun: avail(iso(540)), lastResult: avail('Report generated'), requiresConfirmation: false },
  { id: 'temp-files-weekly', name: 'Weekly temporary-file report', description: 'List temporary files older than 7 days for review', operation: 'temp_file_report', schedule: 'weekly', enabled: true, lastRun: avail(iso(60 * 24 * 5)), lastResult: avail('128 files reviewed'), requiresConfirmation: true },
  { id: 'startup-check', name: 'Startup change check', description: 'Record the current startup inventory for comparison', operation: 'startup_snapshot', schedule: 'daily', enabled: false, lastRun: unavail('Never run'), lastResult: unavail('No result'), requiresConfirmation: false },
  { id: 'update-check', name: 'Update status check', description: 'Read update status from the native OS service', operation: 'update_status_check', schedule: 'daily', enabled: true, lastRun: avail(iso(180)), lastResult: avail('2 updates pending'), requiresConfirmation: false },
];

const audit = Array.from({ length: 12 }, (_, i) => ({
  id: `audit-${i}`, timestamp: iso(i * 83 + 12),
  operation: ['process.terminate', 'service.control', 'startup.modify', 'task.run'][i % 4],
  arguments: ['{"pid":8124,"force":false}', '{"name":"Spooler","action":"stop"}', '{"id":"cim:Run:Steam","enabled":false}', '{"id":"report-daily"}'][i % 4],
  result: 'ok: Operation completed', elevationUsed: i % 3 === 0, success: i !== 3,
}));

const privacyControls = [
  {
    id: 'telemetry-level', category: 'Diagnostics & feedback',
    title: 'Send less diagnostic data to Microsoft',
    whatItIs: 'Windows sends reports about how the PC is used — which apps crash, how fast it runs, and what features you open. This is called diagnostic data or telemetry.',
    whyItMatters: 'That data helps Microsoft fix bugs, but it also means information about your habits leaves your computer. Sending less keeps more of your activity private.',
    whenOn: 'Windows sends only the minimum required data. You may see fewer personalized tips, and Microsoft has less information to diagnose problems specific to your PC.',
    whenOff: 'Windows uses its normal diagnostic level and sends more detail. Personalized recommendations work better.',
    recommendation: 'balanced', scope: 'Everyone on this PC', requiresElevation: true,
    currentState: unavail('Locked — needs administrator rights'), settingKey: 'HKLM\\...\\DataCollection\\ AllowTelemetry',
  },
  {
    id: 'advertising-id', category: 'Ads & personalization',
    title: 'Stop Windows from building an advertising profile for you',
    whatItIs: 'Windows gives each user a hidden advertising ID. Apps and advertisers can use it to show ads based on what you do, without using your name.',
    whyItMatters: 'It is not your name, but it can still build a picture of your interests. Turning it off makes ads less targeted.',
    whenOn: 'The advertising ID is turned off. Ads still appear, but they are less likely to be chosen based on your activity.',
    whenOff: 'Windows keeps the advertising ID so apps can personalize ads.',
    recommendation: 'privacyFirst', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\AdvertisingInfo\\ Enabled',
  },
  {
    id: 'bing-search', category: 'Search & cloud',
    title: 'Keep search results on this PC',
    whatItIs: 'When you type in the Windows search box, Windows can also show web results from Bing and the internet.',
    whyItMatters: 'Web search sends what you type to Microsoft. Keeping search local means your search terms stay on your machine.',
    whenOn: 'Search looks mainly at files and apps on your PC. Web results are not shown.',
    whenOff: 'Search includes web results and sends your search text to Microsoft to fetch them.',
    recommendation: 'balanced', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\Search\\ BingSearchEnabled',
  },
  {
    id: 'camera-access', category: 'App permissions',
    title: 'Block apps from using the camera',
    whatItIs: 'Apps can ask to use your webcam for video calls or photos.',
    whyItMatters: 'A camera is a sensitive sensor. Blocking access by default means no app can switch it on without you changing this first.',
    whenOn: 'Apps cannot use the camera. Video calls will not work until you turn this back off.',
    whenOff: 'Apps can ask for camera access (Windows still shows a permission prompt where supported).',
    recommendation: 'balanced', scope: 'This user', requiresElevation: false,
    currentState: avail('ON — privacy protection is active'), settingKey: 'HKCU\\...\\ConsentStore\\webcam\\ Value',
  },
  {
    id: 'microphone-access', category: 'App permissions',
    title: 'Block apps from using the microphone',
    whatItIs: 'Apps can ask to listen through your microphone for voice chat, recordings or voice commands.',
    whyItMatters: 'A microphone can pick up private conversations. Blocking it by default means nothing listens unless you allow it.',
    whenOn: 'Apps cannot use the microphone. Voice chat and recording will not work until you allow it again.',
    whenOff: 'Apps can ask for microphone access (Windows still shows a permission prompt where supported).',
    recommendation: 'balanced', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\ConsentStore\\microphone\\ Value',
  },
  {
    id: 'tailored-experiences', category: 'Diagnostics & feedback',
    title: 'Stop diagnostic data being used for tailored experiences',
    whatItIs: 'Windows can use diagnostic data to offer personalised tips and recommendations.',
    whyItMatters: 'Turning this off means your usage data is not used to personalise suggestions.',
    whenOn: 'Tailored experiences based on diagnostic data are disabled.',
    whenOff: 'Windows may personalise tips and suggestions using diagnostic data.',
    recommendation: 'privacyFirst', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\Privacy\\ TailoredExperimentsWithDisabled',
  },
  {
    id: 'online-speech', category: 'Search & cloud',
    title: 'Stop sending voice input to the cloud',
    whatItIs: 'Online speech recognition sends what you say to Microsoft servers so it can be understood more accurately.',
    whyItMatters: 'Voice can contain very personal information. Turning this off keeps speech processing on the device where supported.',
    whenOn: 'Cloud-based speech recognition is disabled; local speech features may still work.',
    whenOff: 'Windows may send voice input to cloud services for better recognition.',
    recommendation: 'privacyFirst', scope: 'This user', requiresElevation: false,
    currentState: avail('ON — privacy protection is active'), settingKey: 'HKCU\\...\\Privacy\\ OnlineSpeechDisabled',
  },
  {
    id: 'radios-access', category: 'App permissions',
    title: 'Block apps from controlling Wi-Fi and Bluetooth radios',
    whatItIs: 'Apps can ask to turn Wi-Fi or Bluetooth on and off.',
    whyItMatters: 'An app changing your radios can connect you to networks you did not choose. Blocking keeps control with you.',
    whenOn: 'Apps cannot change radio state automatically.',
    whenOff: 'Apps can ask to control radios where supported.',
    recommendation: 'privacyFirst', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\ConsentStore\\radios\\ Value',
  },
  {
    id: 'autoplay', category: 'Network & sharing',
    title: 'Stop AutoPlay running automatically',
    whatItIs: 'When you plug in a USB stick or disc, Windows can automatically open it or run an action.',
    whyItMatters: 'AutoPlay can launch software without asking. Turning it off means you decide what opens.',
    whenOn: 'AutoPlay no longer starts automatically; you still open drives yourself.',
    whenOff: 'Windows may automatically act when media is inserted.',
    recommendation: 'privacyFirst', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\AutoplayHandlers\\ DisableAutoplay',
  },
  {
    id: 'email-access', category: 'App permissions',
    title: 'Block apps from reading your email',
    whatItIs: 'Some apps ask to read email messages stored on this PC.',
    whyItMatters: 'Email often contains private conversations and codes. Blocking it keeps mail apps from reading it without permission.',
    whenOn: 'Apps cannot read email stored on the device. Mail apps may need you to re-allow access.',
    whenOff: 'Apps can ask to read email (Windows still shows a permission prompt where supported).',
    recommendation: 'balanced', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\ConsentStore\\email\\ Value',
  },
  {
    id: 'lockscreen-tips', category: 'Updates & recommendations',
    title: 'Stop tips and ads on the lock screen',
    whatItIs: 'Windows can show fun facts, weather and occasionally promotional content on the lock screen.',
    whyItMatters: 'It is harmless but can be distracting, and some of it is personalized. Turning it off gives you a plain lock screen.',
    whenOn: 'The lock screen stops rotating tips and promotional content.',
    whenOff: 'Windows shows its normal lock-screen tips again.',
    recommendation: 'convenience', scope: 'This user', requiresElevation: false,
    currentState: avail('ON — privacy protection is active'), settingKey: 'HKCU\\...\\ContentDeliveryManager\\ RotatingLockScreenEnabled',
  },
  {
    id: 'app-launch-history', category: 'Search & cloud',
    title: 'Stop Windows remembering which programs you open',
    whatItIs: 'Windows keeps a list of apps you use so Start menu suggestions can show your favourites.',
    whyItMatters: 'That list can reveal your habits to anyone who uses the same PC. Turning it off makes Start less personalized but more private.',
    whenOn: 'Windows stops recording app launches for Start menu suggestions.',
    whenOff: 'Start menu can show frequently used apps and recently opened items.',
    recommendation: 'privacyFirst', scope: 'This user', requiresElevation: false,
    currentState: avail('OFF — Windows default behaviour'), settingKey: 'HKCU\\...\\Explorer\\Advanced\\ Start_TrackProgs',
  },
];

const snapshots = [
  { id: 'snap-001', name: 'Before Windows update', createdAt: iso(60 * 24 * 3), sizeBytes: 18_422, itemCount: 18 },
  { id: 'snap-002', name: 'Clean install baseline', createdAt: iso(60 * 24 * 30), sizeBytes: 16_880, itemCount: 16 },
];

const defaultSettings = {
  theme: 'dark', refreshIntervalMs: 2000, monitoringPaused: false, notificationsEnabled: true,
  minimizeToTray: true, startOnBoot: false, highContrast: false, privacyTelemetry: false,
  databasePath: 'C:\\Users\\shiva\\AppData\\Roaming\\syspilot\\syspilot.db',
  googleClientId: '',
};
let settings = { ...defaultSettings };

function metricAt(i: number) {
  const t = Date.now() - (60 - i) * 2000;
  const wave = Math.sin(i / 4.5);
  return {
    timestamp: new Date(t).toISOString(),
    cpuUsagePercent: Math.round((24 + wave * 12 + Math.sin(i / 1.7) * 5) * 10) / 10,
    perCoreUsagePercent: Array.from({ length: 8 }, (_, c) => Math.max(0, Math.round((18 + Math.sin((i + c) / 4) * 14) * 10) / 10)),
    memoryUsedBytes: Math.round((28 + wave * 2) * 1024 ** 3),
    memoryAvailableBytes: Math.round((36 - wave * 2) * 1024 ** 3),
    totalMemoryBytes: 64 * 1024 ** 3,
    swapUsedBytes: avail(1.2 * 1024 ** 3),
    diskReadBytesPerSec: avail(Math.max(0, Math.round((6 + Math.sin(i / 3) * 5) * 1024 ** 2))),
    diskWriteBytesPerSec: avail(Math.max(0, Math.round((3 + Math.cos(i / 4) * 3) * 1024 ** 2))),
    networkReceiveBytesPerSec: Math.round(Math.max(0, (180 + Math.sin(i / 5) * 150) * 1024)),
    networkTransmitBytesPerSec: Math.round(Math.max(0, (28 + Math.cos(i / 6) * 22) * 1024)),
    uptimeSeconds: systemInfo.uptimeSeconds + i * 2,
  };
}

const metricHistory = Array.from({ length: 60 }, (_, i) => metricAt(i));

export function previewCall<T = unknown>(command: string, args: Record<string, unknown> = {}): T {
  let result: unknown;
  switch (command) {
    case 'get_system_information': result = systemInfo; break;
    case 'get_capabilities': result = { platform: 'windows', capabilities }; break;
    case 'get_performance_metrics': result = metricAt(60); break;
    case 'get_metric_history': result = metricHistory.slice(-Math.min(Number(args.limit) || 120, 120)); break;
    case 'get_processes': {
      const q = String(args.search ?? '').toLowerCase();
      const page = Number(args.page) || 1;
      const pageSize = Number(args.pageSize) || 25;
      const filtered = processes.filter((p) => p.name.toLowerCase().includes(q) || String(p.pid).includes(q));
      result = { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
      break;
    }
    case 'terminate_process': result = { success: true, message: 'Graceful termination requested (preview)', requiresElevation: false }; break;
    case 'get_startup_entries': result = startupEntries; break;
    case 'set_startup_enabled': case 'restore_startup_entry': result = { success: true, message: 'Startup configuration updated (preview)', requiresElevation: false }; break;
    case 'get_services': result = services; break;
    case 'control_service': result = { success: true, message: `Service action completed (preview): ${args.action}`, requiresElevation: true }; break;
    case 'get_installed_applications': result = applications; break;
    case 'uninstall_application': result = { success: true, message: 'Native uninstaller launched (preview)', requiresElevation: true }; break;
    case 'get_storage_volumes': result = volumes; break;
    case 'start_storage_scan': result = 'preview-job'; break;
    case 'get_storage_scan_result': result = {
      folders: [{ path: String(args.jobId ? 'D:\\Projects' : 'C:\\Users\\shiva'), totalBytes: 184_220_120_064, fileCount: 42_881, scannedBytes: 184_220_120_064, canceled: false }],
      largeFiles: [
        { path: 'D:\\Projects\\syspilot\\src-tauri\\target\\release\\syspilot.exe', sizeBytes: 18_422_012, modified: avail(iso(240)) },
        { path: 'D:\\VMs\\ubuntu-24.04-desktop-amd64.iso', sizeBytes: 5_612_431_360, modified: avail(iso(60 * 24 * 30)) },
        { path: 'D:\\Media\\4k-footage-final.mkv', sizeBytes: 2_884_120_064, modified: avail(iso(60 * 24 * 12)) },
      ],
      duplicates: [
        { hash: 'a91f...e2c4', sizeBytes: 84_221_440, paths: ['D:\\Projects\\assets\\texture-4k.png', 'E:\\Backup\\assets\\texture-4k.png'] },
      ],
      typeBreakdown: [
        { category: 'Archives', bytes: 84_120_442_880 }, { category: 'Video', bytes: 42_884_120_064 },
        { category: 'Documents', bytes: 22_104_881_920 }, { category: 'Executables', bytes: 18_442_012_000 },
        { category: 'Images', bytes: 12_664_120_064 }, { category: 'Audio', bytes: 4_004_345_120 },
      ],
    }; break;
    case 'cancel_storage_scan': result = { success: true, message: 'Cancellation requested (preview)', requiresElevation: false }; break;
    case 'get_junk_files': result = [
      { path: 'C:\\Users\\shiva\\AppData\\Local\\Temp\\npm-cache-8842.log', sizeBytes: 42_881_024, category: 'Temporary files', modified: avail(iso(60 * 24 * 12)) },
      { path: 'C:\\Users\\shiva\\AppData\\Local\\Temp\\vscode-ipc-4421.tmp', sizeBytes: 18_422_012, category: 'Temporary files', modified: avail(iso(60 * 24 * 9)) },
      { path: 'C:\\Users\\shiva\\AppData\\Roaming\\syspilot\\logs\\agent-2026-11-02.log', sizeBytes: 8_421_440, category: 'Old application logs', modified: avail(iso(60 * 24 * 21)) },
    ]; break;
    case 'cleanup_junk_files': result = { success: true, message: `Moved ${(args.paths as string[]).length} file(s) to the Recycle Bin (preview)`, requiresElevation: false }; break;
    case 'get_cleanup_recommendations': result = [{
      id: 'old-temp-files', title: 'Temporary files older than 7 days',
      description: 'Read-only preview. SysPilot never deletes files; review each path and clean it up yourself.',
      paths: ['C:\\Users\\shiva\\AppData\\Local\\Temp\\vscode-ipc-4421.sock', 'C:\\Users\\shiva\\AppData\\Local\\Temp\\npm-cache-8842.log', 'C:\\Windows\\Temp\\setuperr.log'],
      potentialBytes: 412_884_912, requiresConfirmation: true,
    }]; break;
    case 'get_hardware_information': result = hardware; break;
    case 'get_network_information': result = network; break;
    case 'ping_host': result = { host: args.host, packetsTransmitted: Number(args.count) || 4, packetsReceived: Number(args.count) || 4, packetLossPercent: 0, avgLatencyMs: avail(18.4), minLatencyMs: avail(15.2), maxLatencyMs: avail(23.8), reached: true }; break;
    case 'measure_bandwidth': result = { downloadBytesPerSec: avail(148_221_440), uploadBytesPerSec: unsup('Upload measurement requires a dedicated speed-test service') }; break;
    case 'get_update_status': result = updates; break;
    case 'open_native_update_settings': result = { success: true, message: 'Opened native Windows Update settings (preview)', requiresElevation: false }; break;
    case 'get_security_overview': result = security; break;
    case 'get_diagnostic_events': result = events.filter((e) => !args.level || args.level === 'all' || e.level === args.level).slice(0, Number(args.limit) || 200); break;
    case 'export_diagnostic_report': case 'export_data': case 'backup_database': case 'restore_database':
      result = { success: true, message: 'File operation completed (preview)', requiresElevation: false }; break;
    case 'get_automation_tasks': result = tasks; break;
    case 'set_task_enabled': case 'run_task': result = { success: true, message: 'Task operation completed (preview)', requiresElevation: false }; break;
    case 'get_task_history': result = [
      { taskId: 'report-daily', taskName: 'Daily system report', startedAt: iso(540), finishedAt: iso(539), result: 'Report generated', success: true },
      { taskId: 'update-check', taskName: 'Update status check', startedAt: iso(180), finishedAt: iso(179), result: '2 updates pending', success: true },
      { taskId: 'temp-files-weekly', taskName: 'Weekly temporary-file report', startedAt: iso(7200), finishedAt: iso(7198), result: '128 files reviewed', success: true },
    ]; break;
    case 'get_settings': result = { ...settings }; break;
    case 'update_settings': {
      settings = { ...settings, ...(args.settings as Partial<typeof settings>) };
      result = { success: true, message: 'Settings saved locally (preview)', requiresElevation: false };
      break;
    }
    case 'reset_settings': {
      settings = { ...defaultSettings };
      result = { success: true, message: 'Application settings restored to defaults (preview)', requiresElevation: false };
      break;
    }
    case 'export_friendly_report': result = { success: true, message: 'Plain-English report written to Documents (preview)', requiresElevation: false }; break;
    case 'export_html_report': result = { success: true, message: 'HTML report written (preview)', requiresElevation: false }; break;
    case 'export_metrics_csv': result = { success: true, message: 'Performance history exported (preview)', requiresElevation: false }; break;
    case 'recycle_duplicates': result = { success: true, message: 'Duplicate copies moved to Recycle Bin (preview)', requiresElevation: false }; break;
    case 'get_notifications': result = [
      { id: 1, createdAt: iso(35), kind: 'warning', title: 'Restart required', body: 'Windows has a pending restart. SysPilot will not restart the device for you.', read: false },
      { id: 2, createdAt: iso(180), kind: 'info', title: 'Updates waiting', body: '2 update(s) are available through the native update service.', read: false },
    ]; break;
    case 'refresh_notifications': result = 0; break;
    case 'mark_notification_read': case 'clear_notifications': result = { success: true, message: 'Updated (preview)', requiresElevation: false }; break;
    case 'get_google_profile': result = null; break;
    case 'verify_google_token': result = { provider: 'google', subject: 'preview-user', email: 'user@example.com', name: 'Preview User', pictureUrl: null, signedInAt: iso(0) }; break;
    case 'sign_out_google': result = { success: true, message: 'Signed out (preview)', requiresElevation: false }; break;
    case 'get_snapshots': result = snapshots; break;
    case 'create_snapshot':
      snapshots.unshift({ id: `snap-${snapshots.length + 1}`, name: String(args.name ?? 'Snapshot'), createdAt: iso(0), sizeBytes: 17_500, itemCount: 18 });
      result = { success: true, message: 'Snapshot saved (preview)', requiresElevation: false }; break;
    case 'restore_snapshot': result = { success: true, message: 'Snapshot restored (preview)', requiresElevation: false }; break;
    case 'delete_snapshot': result = { success: true, message: 'Snapshot deleted (preview)', requiresElevation: false }; break;
    case 'get_privacy_controls': result = privacyControls.map((c) => ({ ...c })); break;
    case 'set_privacy_control': {
      const id = String(args.id ?? '');
      const enabled = Boolean(args.enabled);
      const c = privacyControls.find((x) => x.id === id);
      if (c) {
        c.currentState = enableState(enabled);
      }
      result = { success: true, message: c ? `${c.title} — ${enabled ? 'privacy protection ON' : 'returned to Windows default'}` : 'Setting updated (preview)', requiresElevation: false };
      break;
    }
    case 'restore_privacy_control': {
      const c = privacyControls.find((x) => x.id === String(args.id ?? ''));
      if (c) { c.currentState = unavail('Restored to previous value'); }
      result = { success: true, message: c ? `Restored ${c.title}` : 'Setting restored (preview)', requiresElevation: false };
      break;
    }
    case 'get_audit_log': result = audit; break;
    default: throw new Error(`No preview fixture for command: ${command}`);
  }
  return result as T;
}

export function isPreviewMode(): boolean {
  return !('__TAURI_INTERNALS__' in window) && import.meta.env.DEV;
}
