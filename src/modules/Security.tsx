import { ShieldCheck, ShieldAlert, HelpCircle, Ban } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Card, ErrorState, Loading, SupportValue } from '@/components/ui';
import type { SecurityStatus } from '@/lib/types';

const icon = (s: SecurityStatus) => s === 'verified' ? <ShieldCheck size={18} /> : s === 'warning' ? <ShieldAlert size={18} /> : s === 'unsupported' ? <Ban size={18} /> : <HelpCircle size={18} />;
const tone = (s: SecurityStatus) => s === 'verified' ? 'success' : s === 'warning' ? 'danger' : s === 'unsupported' ? 'muted' : 'warning';

export default function Security() {
  const { data, error, loading, reload } = useAsync(() => api.getSecurityOverview(), []);
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const o = data!;
  const counts = {
    verified: o.checks.filter((c) => c.status === 'verified').length,
    warning: o.checks.filter((c) => c.status === 'warning').length,
    unknown: o.checks.filter((c) => c.status === 'unknown').length,
    unsupported: o.checks.filter((c) => c.status === 'unsupported').length,
  };

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Security Center</h1><p className="module-subtitle">Read-only overview of available protection signals</p></div></div>
      <div className="notice">These checks are informational and use documented read-only interfaces. A device is never declared "fully secure" based on a few status checks. SysPilot cannot disable firewalls, antivirus or OS protections.</div>
      <div className="grid grid-kpi" style={{ marginBottom: 'var(--space-5)' }}>
        <Card><div className="kpi-label">Verified</div><div className="kpi-value" style={{ color: 'var(--success)' }}>{counts.verified}</div></Card>
        <Card><div className="kpi-label">Warnings</div><div className="kpi-value" style={{ color: 'var(--danger)' }}>{counts.warning}</div></Card>
        <Card><div className="kpi-label">Unknown</div><div className="kpi-value" style={{ color: 'var(--warning)' }}>{counts.unknown}</div></Card>
        <Card><div className="kpi-label">Unsupported</div><div className="kpi-value">{counts.unsupported}</div></Card>
      </div>
      <div className="grid grid-2">
        {o.checks.map((c) => (
          <Card key={c.id} title={c.label}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <span className={`badge ${tone(c.status)}`}>{icon(c.status)} {c.status}</span>
              <span style={{ color: 'var(--text-secondary)' }}>{c.detail}</span>
            </div>
            <div className="kpi-sub" style={{ marginTop: 'var(--space-3)' }}><SupportValue state={c.recommendation} render={(v) => `Recommendation: ${v}`} /></div>
          </Card>
        ))}
      </div>
      <div className="notice" style={{ marginTop: 'var(--space-4)' }}>{o.overallNote}</div>
    </div>
  );
}
