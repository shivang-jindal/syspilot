import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import App from '@/App';
import { api } from '@/lib/ipc';
import type { AppSettings, SystemInformation } from '@/lib/types';

vi.mock('@/lib/firebase', () => ({
  initAuth: (cb: (u: unknown) => void) => { cb({ uid: 'test', email: 'test@example.com', displayName: 'Test', photoURL: null }); return Promise.resolve(() => {}); },
  signInGoogle: vi.fn(),
  signOutGoogle: vi.fn(),
  currentAuthUser: () => ({ uid: 'test', email: 'test@example.com', displayName: 'Test', photoURL: null }),
}));

vi.mock('@/lib/ipc', () => ({
  api: {
    getSettings: vi.fn(), getSystemInformation: vi.fn(), getMetrics: vi.fn(), getMetricHistory: vi.fn(),
    getProcesses: vi.fn(), getStartupEntries: vi.fn(), getServices: vi.fn(), getInstalledApplications: vi.fn(),
    getStorageVolumes: vi.fn(), getHardwareInformation: vi.fn(), getNetworkInformation: vi.fn(), getUpdateStatus: vi.fn(),
    getSecurityOverview: vi.fn(), getDiagnosticEvents: vi.fn(), getAutomationTasks: vi.fn(), getAuditLog: vi.fn(), updateSettings: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue([]), refreshNotifications: vi.fn().mockResolvedValue(0),
    markNotificationRead: vi.fn(), clearNotifications: vi.fn(),
  },
}));

const settings: AppSettings = {
  theme: 'dark', refreshIntervalMs: 5000, monitoringPaused: true, notificationsEnabled: true,
  minimizeToTray: false, startOnBoot: false, highContrast: false, privacyTelemetry: false, databasePath: 'C:\\data\\syspilot.db', googleClientId: '',
};
const system: SystemInformation = {
  hostname: 'testbox', osName: 'Windows', osVersion: '11', osBuild: '26200', kernelVersion: '10.0',
  architecture: 'x86_64', platform: 'windows', cpuBrand: 'Test CPU', cpuCoresPhysical: 4, cpuCoresLogical: 8,
  cpuFrequencyMhz: { status: 'available', value: 3000 }, totalMemoryBytes: 16e9, bootTime: new Date().toISOString(), uptimeSeconds: 3600,
};

describe('Application navigation', () => {
  beforeEach(() => {
    vi.mocked(api.getSettings).mockResolvedValue(settings);
    vi.mocked(api.getSystemInformation).mockResolvedValue(system);
    vi.mocked(api.getMetricHistory).mockResolvedValue([]);
    vi.mocked(api.getMetrics).mockResolvedValue({
      timestamp: new Date().toISOString(), cpuUsagePercent: 10, perCoreUsagePercent: [], memoryUsedBytes: 1, memoryAvailableBytes: 1,
      totalMemoryBytes: 2, swapUsedBytes: { status: 'unsupported', reason: '' }, diskReadBytesPerSec: { status: 'unsupported', reason: '' },
      diskWriteBytesPerSec: { status: 'unsupported', reason: '' }, networkReceiveBytesPerSec: 0, networkTransmitBytesPerSec: 0, uptimeSeconds: 1,
    });
    for (const key of ['getProcesses', 'getStartupEntries', 'getServices', 'getInstalledApplications', 'getStorageVolumes',
      'getHardwareInformation', 'getNetworkInformation', 'getUpdateStatus', 'getSecurityOverview', 'getDiagnosticEvents', 'getAutomationTasks', 'getAuditLog'] as const) {
      vi.mocked(api[key] as ReturnType<typeof vi.fn>).mockResolvedValue(key === 'getProcesses'
        ? { items: [], total: 0, page: 1, pageSize: 25 } : key === 'getUpdateStatus'
          ? { supported: false, updates: [], pendingRestart: { status: 'unsupported', reason: '' }, lastChecked: { status: 'unsupported', reason: '' }, nativeUiAvailable: false }
          : key === 'getSecurityOverview' ? { checks: [], overallNote: '' } : []);
    }
  });

  it('renders all thirteen modules in the sidebar', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getAllByText('Command Center')[0]).toBeInTheDocument());
    const nav = screen.getByRole('navigation', { name: 'Modules' });
    for (const label of ['Health Score', 'Daily Digest', 'Processes', 'Startup', 'Services', 'Applications', 'Storage', 'Hardware', 'Network', 'Updates', 'Security', 'Privacy', 'Change Timeline', 'Snapshots', 'Space Cleaner', 'Guide & Support', 'Setup Advisor', 'Performance Budgets', 'Diagnostics', 'Automation', 'Account', 'Settings']) {
      expect(nav).toHaveTextContent(label);
    }
  });

  it('navigates to a module on click', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(screen.getAllByText('Command Center')[0]).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Processes' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Process Manager' })).toBeInTheDocument(), { timeout: 15000 });
  });

  it('toggles the theme', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(screen.getAllByText('Command Center')[0]).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Toggle theme' }));
    await waitFor(() => expect(document.documentElement.getAttribute('data-theme')).toBe('light'));
  });
});
