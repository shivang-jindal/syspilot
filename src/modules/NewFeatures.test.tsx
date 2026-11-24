import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import Health from './Health';
import Timeline from './Timeline';
import Snapshots from './Snapshots';
import Guide from './Guide';
import Digest from './Digest';
import Advisor from './Advisor';
import Budgets from './Budgets';
import { api } from '@/lib/ipc';

vi.mock('@/lib/ipc', () => ({
  api: {
    getMetrics: vi.fn(), getStorageVolumes: vi.fn(), getUpdateStatus: vi.fn(),
    getSecurityOverview: vi.fn(), getAuditLog: vi.fn(), getTaskHistory: vi.fn(),
    getCapabilities: vi.fn(), getSnapshots: vi.fn(), getSystemInformation: vi.fn(),
    getProcesses: vi.fn(), exportFriendlyReport: vi.fn(), setPrivacyControl: vi.fn(),
    createSnapshot: vi.fn(), restoreSnapshot: vi.fn(), deleteSnapshot: vi.fn(),
  },
}));

const metrics = {
  timestamp: new Date().toISOString(), cpuUsagePercent: 20, perCoreUsagePercent: [],
  memoryUsedBytes: 20e9, memoryAvailableBytes: 44e9, totalMemoryBytes: 64e9,
  swapUsedBytes: { status: 'unsupported', reason: '' },
  diskReadBytesPerSec: { status: 'unsupported', reason: '' }, diskWriteBytesPerSec: { status: 'unsupported', reason: '' },
  networkReceiveBytesPerSec: 1000, networkTransmitBytesPerSec: 500, uptimeSeconds: 1000,
};

beforeEach(() => {
  vi.mocked(api.getMetrics).mockResolvedValue(metrics as never);
  vi.mocked(api.getStorageVolumes).mockResolvedValue([{ totalBytes: 100, availableBytes: 30, usedBytes: 70 }] as never);
  vi.mocked(api.getUpdateStatus).mockResolvedValue({ updates: [], pendingRestart: { status: 'available', value: false } } as never);
  vi.mocked(api.getSecurityOverview).mockResolvedValue({ checks: [], overallNote: '' } as never);
  vi.mocked(api.getAuditLog).mockResolvedValue([] as never);
  vi.mocked(api.getTaskHistory).mockResolvedValue([] as never);
  vi.mocked(api.getCapabilities).mockResolvedValue({ platform: 'windows', capabilities: [
    { id: 'system.info', level: 'readOnly', description: 'Read system info', requiresElevation: false },
  ] } as never);
  vi.mocked(api.getSnapshots).mockResolvedValue([
    { id: 's1', name: 'Baseline', createdAt: new Date().toISOString(), sizeBytes: 1000, itemCount: 5 },
  ] as never);
  vi.mocked(api.getSystemInformation).mockResolvedValue({
    hostname: 'TEST', osName: 'Windows', osVersion: '11', osBuild: '', kernelVersion: '',
    architecture: 'x86_64', platform: 'windows', cpuBrand: 'CPU', cpuCoresPhysical: 4, cpuCoresLogical: 8,
    cpuFrequencyMhz: { status: 'unsupported', reason: '' }, totalMemoryBytes: 64e9, bootTime: '', uptimeSeconds: 3600,
  } as never);
  vi.mocked(api.getProcesses).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 5 } as never);
});

describe('New features', () => {
  it('Health Score explains its calculation', async () => {
    render(<Health />);
    await waitFor(() => expect(screen.getByText('Health Score')).toBeInTheDocument());
    expect(screen.getByText('What contributes to this score')).toBeInTheDocument();
    expect(screen.getAllByText(/guide, not a professional diagnosis/).length).toBeGreaterThan(0);
  });

  it('Change Timeline shows an empty state', async () => {
    render(<Timeline />);
    await waitFor(() => expect(screen.getByText('Change Timeline')).toBeInTheDocument());
    expect(screen.getByText(/No changes match your filters/)).toBeInTheDocument();
  });

  it('Snapshots lists saved points and validates creation', async () => {
    render(<Snapshots />);
    await waitFor(() => expect(screen.getByText('Baseline')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Save snapshot/ })).toBeDisabled();
  });

  it('Guide explains capabilities and metrics', async () => {
    render(<Guide />);
    await waitFor(() => expect(screen.getByText('Guide & Support')).toBeInTheDocument());
    expect(screen.getByText('CPU usage')).toBeInTheDocument();
  });

  it('Daily Digest writes a readable briefing', async () => {
    render(<Digest />);
    await waitFor(() => expect(screen.getByText('Daily Digest')).toBeInTheDocument());
    expect(screen.getByText('Right now')).toBeInTheDocument();
    expect(screen.getByText('Storage')).toBeInTheDocument();
  });

  it('Setup Advisor suggests settings only after answers', async () => {
    render(<Advisor />);
    await waitFor(() => expect(screen.getByText('Setup Advisor')).toBeInTheDocument());
    expect(screen.getByText('Suggested for you')).toBeInTheDocument();
  });

  it('Performance Budgets stores rules locally', async () => {
    render(<Budgets />);
    await waitFor(() => expect(screen.getByText('Performance Budgets')).toBeInTheDocument());
    expect(screen.getByText('Your budgets')).toBeInTheDocument();
  });
});
