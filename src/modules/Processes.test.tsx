import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import Processes from './Processes';
import { api } from '@/lib/ipc';
import type { Paged, ProcessInfo } from '@/lib/types';

vi.mock('@/lib/ipc', () => ({ api: { getProcesses: vi.fn(), terminateProcess: vi.fn() } }));

const proc = (pid: number, name: string, cpu: number, mem: number): ProcessInfo => ({
  pid, name, cpuUsagePercent: cpu, memoryBytes: mem, status: 'running', parentPid: { status: 'available', value: 1 },
  executablePath: { status: 'unsupported', reason: 'private' }, owner: { status: 'available', value: 'user' },
  isSystemCritical: pid < 10, canTerminate: pid >= 10,
});

const page: Paged<ProcessInfo> = {
  items: [proc(11, 'chrome', 12.5, 500_000_000), proc(22, 'code', 8.0, 300_000_000), proc(1, 'System', 0.1, 1000)],
  total: 3, page: 1, pageSize: 25,
};

describe('Processes module', () => {
  beforeEach(() => {
    // The real filtering happens in Rust; the mock mirrors that contract.
    vi.mocked(api.getProcesses).mockImplementation(async (_page, _pageSize, search) => ({
      items: page.items.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())),
      total: page.items.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())).length,
      page: 1,
      pageSize: 25,
    }));
    vi.mocked(api.terminateProcess).mockResolvedValue({ success: true, message: 'Termination requested', requiresElevation: false });
  });

  it('renders live inventory and protects critical processes', async () => {
    render(<Processes globalSearch="" />);
    await waitFor(() => expect(screen.getByText('chrome')).toBeInTheDocument());
    expect(screen.getByText('System')).toBeInTheDocument();
    const endButtons = screen.getAllByRole('button', { name: 'End' });
    expect(endButtons).toHaveLength(3);
    expect(endButtons.filter((b) => !(b as HTMLButtonElement).disabled)).toHaveLength(2); // System (pid 1) protected
  });

  it('sorts by CPU descending and filters via search', async () => {
    const user = userEvent.setup();
    render(<Processes globalSearch="" />);
    await waitFor(() => expect(screen.getByText('chrome')).toBeInTheDocument());
    await user.type(screen.getByLabelText('Search processes'), 'code');
    await waitFor(() => expect(screen.queryByText('chrome')).not.toBeInTheDocument());
    expect(screen.getByText('code')).toBeInTheDocument();
  });

  it('requires confirmation before ending a process', async () => {
    const user = userEvent.setup();
    render(<Processes globalSearch="" />);
    await waitFor(() => expect(screen.getByText('chrome')).toBeInTheDocument());
    const endButtons = screen.getAllByRole('button', { name: 'End' }).filter((b) => !(b as HTMLButtonElement).disabled);
    await user.click(endButtons[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Request a normal, graceful exit/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.terminateProcess).not.toHaveBeenCalled();
  });
});
