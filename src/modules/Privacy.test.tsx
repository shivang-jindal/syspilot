import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import Privacy from './Privacy';
import { api } from '@/lib/ipc';

vi.mock('@/lib/ipc', () => ({
  api: {
    getPrivacyControls: vi.fn(),
    setPrivacyControl: vi.fn(),
    restorePrivacyControl: vi.fn(),
  },
}));

const controls = [
  {
    id: 'camera-access', category: 'App permissions', title: 'Block apps from using the camera',
    whatItIs: 'Apps can ask to use your webcam for video calls or photos.',
    whyItMatters: 'A camera is a sensitive sensor.',
    whenOn: 'Apps cannot use the camera.', whenOff: 'Apps can ask for camera access.',
    recommendation: 'balanced', scope: 'This user', requiresElevation: false,
    currentState: { status: 'available', value: 'OFF — Windows default behaviour' }, settingKey: 'HKCU\\webcam',
  },
  {
    id: 'telemetry-level', category: 'Diagnostics & feedback', title: 'Send less diagnostic data to Microsoft',
    whatItIs: 'Windows sends reports about how the PC is used.',
    whyItMatters: 'Information about your habits leaves your computer.',
    whenOn: 'Only the minimum required data is sent.', whenOff: 'Windows sends more detail.',
    recommendation: 'balanced', scope: 'Everyone on this PC', requiresElevation: true,
    currentState: { status: 'unavailable', reason: 'Needs admin' }, settingKey: 'HKLM\\DataCollection',
  },
];

describe('Privacy Center', () => {
  beforeEach(() => {
    vi.mocked(api.getPrivacyControls).mockResolvedValue(controls as never);
    vi.mocked(api.setPrivacyControl).mockResolvedValue({ success: true, message: 'Saved', requiresElevation: false });
    vi.mocked(api.restorePrivacyControl).mockResolvedValue({ success: true, message: 'Restored', requiresElevation: false });
  });

  it('explains each setting in plain language', async () => {
    render(<Privacy />);
    await waitFor(() => expect(screen.getAllByText('Block apps from using the camera').length).toBeGreaterThan(0));
    expect(screen.getAllByText('Apps can ask to use your webcam for video calls or photos.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('IF YOU PRESS ON — PRIVACY PROTECTION').length).toBeGreaterThan(0);
    expect(screen.getAllByText('IF YOU PRESS OFF — NORMAL WINDOWS').length).toBeGreaterThan(0);
    expect(screen.getAllByText('WHAT THIS SETTING IS').length).toBeGreaterThan(0);
  });

  it('reveals the reason on demand', async () => {
    const user = userEvent.setup();
    render(<Privacy />);
    await waitFor(() => expect(screen.getAllByText('Why does this matter?').length).toBeGreaterThan(0));
    await user.click(screen.getAllByText('Why does this matter?')[0]);
    expect(screen.getByText('A camera is a sensitive sensor.')).toBeInTheDocument();
  });

  it('asks for confirmation before changing a setting', async () => {
    const user = userEvent.setup();
    render(<Privacy />);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /camera/i })).toBeInTheDocument());
    await user.click(screen.getByRole('checkbox', { name: /camera/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('What actually happens')).toBeInTheDocument();
    expect(api.setPrivacyControl).not.toHaveBeenCalled();
  });

  it('does not offer to silently change admin-only settings', async () => {
    render(<Privacy />);
    await waitFor(() => expect(screen.getAllByText('Send less diagnostic data to Microsoft').length).toBeGreaterThan(0));
    expect(screen.getAllByText('Admin').length).toBeGreaterThan(0);
  });
});
