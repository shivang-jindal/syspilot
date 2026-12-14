import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, X, ChevronDown } from 'lucide-react';
import type { SupportState } from '@/lib/types';

export function Card({ title, actions, children, className = '' }: {
  title?: string; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {title && <div className="card-header"><h3 className="card-title">{title}</h3>{actions}</div>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, sub, percent, tone = 'accent', title }: {
  label: string; value: ReactNode; sub?: ReactNode; percent?: number; title?: string;
  tone?: 'accent' | 'success' | 'warning' | 'danger';
}) {
  return (
    <div className="card" title={title}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
      {percent !== undefined && (
        <div className="bar-track"><div className={`bar-fill ${tone === 'accent' ? '' : tone}`} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} /></div>
      )}
    </div>
  );
}

/** Renders a SupportState<T> with an explicit, honest unsupported/unavailable display. */
export function SupportValue<T>({ state, render, fallback = '—' }: {
  state?: SupportState<T> | null;
  render?: (value: T) => ReactNode;
  fallback?: string;
}) {
  if (!state) return <span className="unsupported">{fallback}</span>;
  if (state.status === 'available') {
    return <>{render ? render(state.value) : String(state.value)}</>;
  }
  return (
    <span className="unsupported" title={state.reason}>
      {state.status === 'unsupported' ? 'Unsupported' : 'Unavailable'}
    </span>
  );
}

export function Badge({ tone, children }: { tone: 'success' | 'warning' | 'danger' | 'info' | 'muted'; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function EmptyState({ message, hint }: { message: string; hint?: string }) {
  return (
    <div className="empty" role="status">
      <Inbox size={28} strokeWidth={1.5} />
      <div>{message}</div>
      {hint && <div className="kpi-sub">{hint}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <AlertTriangle size={28} strokeWidth={1.5} />
      <div>{message}</div>
      {onRetry && <button className="btn sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="empty" role="status"><div className="spinner" /><div>{label}</div></div>;
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  return (
    <div>
      {label && <div className="progress-label"><span>{label}</span><span>{Math.round(value)}%</span></div>}
      <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>
    </div>
  );
}

export interface SelectOption { value: string; label: string }

/** Themed dropdown. The native select is kept for accessibility and keyboard use. */
export function Select({ value, onChange, options, label, className = '' }: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label: string;
  className?: string;
}) {
  return (
    <span className={`select-wrap ${className}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={13} aria-hidden="true" />
    </span>
  );
}

/** Themed checkbox for confirmations and options that use a native check. */
export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="checkbox-label">
      <input className="app-check" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch" aria-label={label}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="slider" />
    </label>
  );
}

export function Dialog({ title, children, confirmLabel = 'Confirm', danger, onConfirm, onClose, busy }: {
  title: string; children: ReactNode; confirmLabel?: string; danger?: boolean;
  onConfirm: () => void; onClose: () => void; busy?: boolean;
}) {
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-header"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        {children}
        <div className="dialog-actions">
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }: {
  page: number; pageSize: number; total: number; onChange: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pagination">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
      <button className="btn sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Prev</button>
      <span>Page {page} / {pages}</span>
      <button className="btn sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  );
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.max(0, Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k))));
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatRate(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [d && `${d}d`, `${h}h`, `${m}m`, `${s}s`].filter(Boolean).join(' ');
}
