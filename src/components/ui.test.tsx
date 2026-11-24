import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SupportValue, Kpi, Dialog, formatBytes, formatUptime, formatRate } from './ui';

describe('SupportValue', () => {
  it('renders available data with a custom formatter', () => {
    render(<SupportStateFixture />);
    expect(screen.getByTestId('v')).toHaveTextContent('42 MB');
  });

  it('renders an explicit unsupported state instead of fake data', () => {
    render(<SupportValue state={{ status: 'unsupported', reason: 'not on this OS' }} />);
    expect(screen.getByTitle('not on this OS')).toHaveTextContent('Unsupported');
  });

  it('renders an explicit unavailable state', () => {
    render(<SupportValue state={{ status: 'unavailable', reason: 'permission denied' }} />);
    expect(screen.getByTitle('permission denied')).toHaveTextContent('Unavailable');
  });
});

function SupportStateFixture() {
  return <span data-testid="v"><SupportValue state={{ status: 'available', value: 42 }} render={(v) => `${v} MB`} /></span>;
}

describe('formatters', () => {
  it('formats bytes with correct units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });
  it('formats rates', () => expect(formatRate(1024)).toBe('1.0 KB/s'));
  it('formats uptime', () => expect(formatUptime(90061)).toBe('1d 1h 1m 1s'));
});

describe('Kpi', () => {
  it('clamps the progress bar to 0..100', () => {
    const { container } = render(<Kpi label="CPU" value="50%" percent={150} />);
    expect(container.querySelector('.bar-fill')).toHaveStyle({ width: '100%' });
  });
});

describe('Dialog', () => {
  it('calls confirm and close handlers', async () => {
    const onConfirm = vi.fn(); const onClose = vi.fn();
    const { getByRole } = render(<Dialog title="Confirm action" onConfirm={onConfirm} onClose={onClose}>Body</Dialog>);
    getByRole('button', { name: 'Confirm' }).click();
    getByRole('button', { name: 'Cancel' }).click();
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
