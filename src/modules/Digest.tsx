import { useMemo } from 'react';
import { RefreshCw, Sparkles, Cpu, HardDrive, ShieldAlert, RefreshCcw, Activity } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Card, ErrorState, Loading, formatBytes, formatUptime } from '@/components/ui';

export default function Digest() {
  const load = async () => {
    const [sys, metrics, procs, volumes, updates, security, audit] = await Promise.all([
      api.getSystemInformation(), api.getMetrics(), api.getProcesses(1, 5, ''),
      api.getStorageVolumes(), api.getUpdateStatus(), api.getSecurityOverview(), api.getAuditLog(50),
    ]);
    return { sys, metrics, procs, volumes, updates, security, audit };
  };
  const { data, error, loading, reload } = useAsync(load, []);

  const lines = useMemo(() => {
    if (!data) return [];
    const out: Array<{ icon: typeof Cpu; title: string; text: string }> = [];
    const m = data.metrics;
    const memPct = m.totalMemoryBytes ? (m.memoryUsedBytes / m.totalMemoryBytes) * 100 : 0;
    const freePct = (() => {
      const t = data.volumes.reduce((s, v) => s + v.totalBytes, 0);
      const f = data.volumes.reduce((s, v) => s + v.availableBytes, 0);
      return t ? (f / t) * 100 : 0;
    })();
    const pending = data.updates.updates.filter((u) => u.status === 'pending').length;
    const restart = data.updates.pendingRestart.status === 'available' && data.updates.pendingRestart.value;
    const warnings = data.security.checks.filter((c) => c.status === 'warning').length;
    const top = data.procs.items.slice(0, 3).map((p) => p.name).join(', ');

    out.push({ icon: Activity, title: 'Right now', text: `${data.sys.hostname} has been on for ${formatUptime(data.sys.uptimeSeconds)}. The processor is ${m.cpuUsagePercent.toFixed(0)}% busy and ${memPct.toFixed(0)}% of memory is in use.` });
    out.push({ icon: Cpu, title: 'Busiest apps', text: top ? `The most active processes are ${top}. That is normal during work, but worth checking if your PC feels slow.` : 'No processes were reported.' });
    out.push({ icon: HardDrive, title: 'Storage', text: `${freePct.toFixed(0)}% of your drive space is free. ${freePct < 15 ? 'That is getting low — consider reviewing large files.' : 'That is a healthy amount.'}` });
    out.push({ icon: RefreshCcw, title: 'Updates', text: restart ? `A restart is waiting and ${pending} update(s) are still to install. SysPilot will never restart your device for you.` : pending ? `${pending} update(s) are waiting. Nothing has been installed automatically.` : 'No pending updates were found.' });
    out.push({ icon: ShieldAlert, title: 'Security signals', text: warnings ? `${warnings} security signal(s) show a warning. Open Security Center to read what each one means.` : 'No security warnings were reported in the available checks.' });
    out.push({ icon: Sparkles, title: 'Recent changes', text: `SysPilot recorded ${data.audit.length} management action(s) recently, ${data.audit.filter((a) => !a.success).length} of which failed. See Change Timeline for details.` });
    return out;
  }, [data]);

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Daily Digest</h1><p className="module-subtitle">A short, human-readable briefing about this computer</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      <div className="notice"><Sparkles size={16} style={{ flex: 'none', marginTop: 2 }} />This digest is written locally from real readings. It never sends anything anywhere and never guesses a value it cannot read.</div>
      {loading ? <Loading label="Writing your digest…" /> : error ? <ErrorState message={error} onRetry={reload} /> : (
        <Card>
          <div className="kpi-label" style={{ marginBottom: 'var(--space-4)' }}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div>
          <div className="digest">
            {lines.map((l) => {
              const Icon = l.icon;
              return <div className="digest-row" key={l.title}>
                <div className="digest-icon"><Icon size={16} /></div>
                <div><div className="digest-title">{l.title}</div><div className="digest-text">{l.text}</div></div>
              </div>;
            })}
          </div>
          <p className="kpi-sub" style={{ marginTop: 'var(--space-5)' }}>Generated from live data on this device. {data ? `${formatBytes(data.metrics.memoryUsedBytes)} memory used.` : ''}</p>
        </Card>
      )}
    </div>
  );
}
