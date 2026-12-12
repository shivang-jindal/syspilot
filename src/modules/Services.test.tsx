import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Services from './Services';
import { api } from '@/lib/ipc';
import type { ServiceInfo, ServiceRollback } from '@/lib/types';

vi.mock('@/lib/ipc', () => ({
  api: {
    getServices: vi.fn(),
    getAuditLog: vi.fn(),
    getServiceRollback: vi.fn(),
    controlService: vi.fn(),
  },
}));

const service: ServiceInfo = {
  name: 'example-service',
  displayName: 'Example Service',
  description: { status: 'available', value: 'A test service.' },
  status: 'stopped',
  startType: 'manual',
  dependencies: { status: 'available', value: [] },
  isSystemCritical: false,
  canControl: true,
};

const saved: ServiceRollback = {
  name: service.name,
  previousStartType: 'manual',
  previousStatus: 'running',
  capturedAt: '2026-12-05T12:00:00.000Z',
};

describe('Services rollback', () => {
  beforeEach(() => {
    vi.mocked(api.getServices).mockResolvedValue([service]);
    vi.mocked(api.getAuditLog).mockResolvedValue([]);
    vi.mocked(api.getServiceRollback).mockResolvedValue(saved);
    vi.mocked(api.controlService).mockResolvedValue({
      success: true,
      message: 'Service started.',
      requiresElevation: false,
    });
  });

  it('shows the saved state and restores it through confirmed service control', async () => {
    const user = userEvent.setup();
    render(<Services globalSearch="" />);

    await waitFor(() => expect(screen.getByText('Example Service')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(await screen.findByText(/Saved before the last change:/)).toBeInTheDocument();
    expect(screen.getByText(/running, startup manual/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore previous status' }));
    const dialog = screen.getByRole('dialog', { name: 'Restore previous service status' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/Restore the last saved status for/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore status' }));
    await waitFor(() => expect(api.controlService).toHaveBeenCalledWith(service.name, 'start'));
    expect(await screen.findByText('Service started.')).toBeInTheDocument();
  });
});
