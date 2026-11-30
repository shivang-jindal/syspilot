import { useMemo, useState } from 'react';
import { RefreshCw, Info, CheckCircle2, AlertTriangle, XCircle, FileText } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Card, ErrorState, Loading, formatBytes } from '@/components/ui';
import { EXPLANATIONS } from '@/lib/explanations';

type Tone = 'good' | 'warn' | 'bad';
interface Factor { id: string; label: string; weight: number; tone: Tone; detail: string; }

const points: Record<Tone, number> = { good: 1, warn: 0.6, bad: 0.2 };

export default function Health() {
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const [metrics, volumes, updates, security, audit] = await Promise.all([
      api.getMetrics(), api.getStorageVolumes(), api.getUpdateStatus(), api.getSecurityOverview(), api.getAuditLog(50),
    ]);
    return { metrics, volumes, updates, security, audit };
  };
  const { data, error, loading, reload } = useAsync(load, []);

  const result = useMemo(() => {
    if (!data) return null;
    const factors: Factor[] = [];
    const m = data.metrics;

    const memPct = m.totalMemoryBytes ? (m.memoryUsedBytes / m.totalMemoryBytes) * 100 : 0;
    factors.push({
      id: 'memory', label: 'Memory pressure', weight: 20,
      tone: memPct < 70 ? 'good' : memPct < 88 ? 'warn' : 'bad',
      detail: `${memPct.toFixed(0)}% of memory in use · ${formatBytes(m.memoryAvailableBytes)} available`,
    });

    const total = data.volumes.reduce((s, v) => s + v.totalBytes, 0);
    const free = data.volumes.reduce((s, v) => s + v.availableBytes, 0);
    const freePct = total ? (free / total) * 100 : 0;
    factors.push({
      id: 'storage', label: 'Free storage space', weight: 20,
      tone: freePct >= 20 ? 'good' : freePct >= 10 ? 'warn' : 'bad',
      detail: `${freePct.toFixed(0)}% free across ${data.volumes.length} volume(s)`,
    });

    const pending = data.updates.updates.filter((u) => u.status === 'pending').length;
    const restart = data.updates.pendingRestart.status === 'available' && data.updates.pendingRestart.value;
    factors.push({
      id: 'updates', label: 'Pending updates', weight: 20,
      tone: restart || pending > 2 ? 'bad' : pending > 0 ? 'warn' : 'good',
      detail: restart ? `Restart required · ${pending} update(s) waiting` : `${pending} update(s) waiting`,
    });

    const warnings = data.security.checks.filter((c) => c.status === 'warning').length;
    factors.push({
      id: 'security', label: 'Security warnings', weight: 20,
      tone: warnings === 0 ? 'good' : warnings <= 2 ? 'warn' : 'bad',
      detail: `${warnings} warning(s) · ${data.security.checks.filter((c) => c.status === 'verified').length} verified signal(s)`,
    });

    const failed = data.audit.filter((a) => !a.success).length;
    factors.push({
      id: 'stability', label: 'Recent action failures', weight: 10,
      tone: failed === 0 ? 'good' : failed <= 2 ? 'warn' : 'bad',
      detail: `${failed} failed action(s) in the last ${data.audit.length} records`,
    });

    factors.push({
      id: 'cpu', label: 'CPU load', weight: 10,
      tone: m.cpuUsagePercent < 70 ? 'good' : m.cpuUsagePercent < 88 ? 'warn' : 'bad',
      detail: `${m.cpuUsagePercent.toFixed(0)}% current usage`,
    });

    const weightSum = factors.reduce((s, f) => s + f.weight, 0);
    const score = Math.round(factors.reduce((s, f) => s + f.weight * points[f.tone], 0) / weightSum * 100);
    return { factors, score };
  }, [data]);

  if (loading) return <Loading label="Checking system condition…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!result) return <Loading />;

  const label = result.score >= 80 ? 'Looking good' : result.score >= 60 ? 'Needs a look' : 'Needs attention';
  const tone: Tone = result.score >= 80 ? 'good' : result.score >= 60 ? 'warn' : 'bad';
  const color = tone === 'good' ? 'var(--success)' : tone === 'warn' ? 'var(--warning)' : 'var(--danger)';

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Health Score</h1><p className="module-subtitle">A plain-language summary of your computer's condition</p></div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button className="btn" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const r = await api.exportHtmlReport('syspilot-report.html'); window.alert(r.message); }
            catch (e) { window.alert(e instanceof Error ? e.message : String(e)); }
            finally { setBusy(false); }
          }}>HTML report</button>
          <button className="btn" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const r = await api.exportFriendlyReport('syspilot-report.md'); window.alert(r.message); }
            catch (e) { window.alert(e instanceof Error ? e.message : String(e)); }
            finally { setBusy(false); }
          }}><FileText size={14} /> Export plain-English report</button>
          <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await reload(); setBusy(false); }}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      <div className="notice"><Info size={16} style={{ flex: 'none', marginTop: 2 }} />{EXPLANATIONS.health.plain} {EXPLANATIONS.health.why}</div>

      <div className="health-layout">
        <Card>
          <div className="gauge">
            <div className="gauge-inner"><div className="gauge-score" style={{ color }}>{result.score}</div><div className="kpi-sub">out of 100</div></div>
            <div className="bar-track"><div className="bar-fill" style={{ width: `${result.score}%`, background: color }} /></div>
          </div>
          <h2 style={{ textAlign: 'center', margin: 'var(--space-4) 0 4px', fontSize: 18 }}>{label}</h2>
          <p className="kpi-sub" style={{ textAlign: 'center', margin: 0 }}>Based on real data from this device — nothing invented.</p>
        </Card>

        <Card title="What contributes to this score">
          <div className="factor-list">
            {result.factors.map((f) => {
              const Icon = f.tone === 'good' ? CheckCircle2 : f.tone === 'warn' ? AlertTriangle : XCircle;
              const ic = f.tone === 'good' ? 'var(--success)' : f.tone === 'warn' ? 'var(--warning)' : 'var(--danger)';
              return (
                <div className="factor" key={f.id}>
                  <Icon size={17} style={{ color: ic, flex: 'none' }} />
                  <div style={{ flex: 1 }}>
                    <div className="factor-label">{f.label} <span className="kpi-sub">· {f.weight}% of score</span></div>
                    <div className="kpi-sub">{f.detail}</div>
                  </div>
                  <span className={`badge ${f.tone === 'good' ? 'success' : f.tone === 'warn' ? 'warning' : 'danger'}`}>{f.tone}</span>
                </div>
              );
            })}
          </div>
          <p className="kpi-sub" style={{ marginTop: 'var(--space-4)' }}>This score is a guide, not a professional diagnosis. It never changes system settings.</p>
        </Card>
      </div>
    </div>
  );
}
