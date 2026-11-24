import { useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck, Search, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { EmptyState, ErrorState, Loading, Select } from '@/components/ui';

interface Event { id: string; time: string; kind: string; title: string; detail: string; success: boolean; }

const ICONS: Record<string, string> = {
  'process.terminate': 'Process', 'service.control': 'Service', 'startup.modify': 'Startup',
  'application.uninstall': 'Application', 'privacy.change': 'Privacy', 'task.run': 'Automation',
  'database.backup': 'Database', 'database.restore': 'Database',
};

export default function Timeline() {
  const load = async () => {
    const [audit, tasks] = await Promise.all([api.getAuditLog(200), api.getTaskHistory(100)]);
    const events: Event[] = [
      ...audit.map((a) => ({
        id: a.id, time: a.timestamp, kind: a.operation,
        title: ICONS[a.operation] ?? a.operation,
        detail: `${a.result}${a.elevationUsed ? ' · used administrator authorization' : ''}`,
        success: a.success,
      })),
      ...tasks.map((t) => ({
        id: `task-${t.taskId}-${t.startedAt}`, time: t.startedAt, kind: 'task.run',
        title: t.taskName ?? 'Automation task', detail: t.result ?? 'No result', success: t.success,
      })),
    ].sort((a, b) => b.time.localeCompare(a.time));
    return events;
  };
  const { data, error, loading, reload } = useAsync(load, []);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('all');

  const kinds = useMemo(() => [...new Set((data ?? []).map((e) => e.title))], [data]);
  const rows = (data ?? []).filter((e) =>
    (kind === 'all' || e.title === kind) &&
    (status === 'all' || (status === 'ok' ? e.success : !e.success)) &&
    `${e.title} ${e.detail}`.toLowerCase().includes(search.toLowerCase()),
  );
  const days = useMemo(() => {
    const map = new Map<string, Event[]>();
    for (const e of rows) {
      const d = new Date(e.time).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
      map.set(d, [...(map.get(d) ?? []), e]);
    }
    return [...map.entries()];
  }, [rows]);

  if (loading) return <Loading label="Building change timeline…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Change Timeline</h1><p className="module-subtitle">A local record of what changed on this device and when</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      <div className="notice"><ShieldCheck size={16} style={{ flex: 'none', marginTop: 2 }} />This timeline is stored locally. It shows management actions performed through SysPilot — it is not a Windows event log and never sends data anywhere.</div>

      <div className="toolbar">
        <div className="search-box" style={{ width: 240 }}><Search size={15} /><input type="search" placeholder="Search changes…" aria-label="Search changes" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select label="Change type" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All types' }, ...kinds.map((k) => ({ value: k, label: k }))]} />
        <Select label="Result" value={status} onChange={setStatus} options={[{ value: 'all', label: 'All results' }, { value: 'ok', label: 'Successful' }, { value: 'failed', label: 'Failed' }]} />
      </div>

      {rows.length === 0 ? <EmptyState message="No changes match your filters." /> : (
        <div className="timeline">
          {days.map(([day, events]) => (
            <section key={day} className="timeline-day">
              <h2 className="timeline-day-title">{day} <span>{events.length} change(s)</span></h2>
              <div className="timeline-items">
                {events.map((e) => (
                  <div className="timeline-item" key={e.id}>
                    <div className={`timeline-icon ${e.success ? 'ok' : 'fail'}`}>{e.success ? <CheckCircle2 size={14} /> : <XCircle size={14} />}</div>
                    <div className="timeline-body">
                      <div className="timeline-top"><strong>{e.title}</strong><span className="mono">{new Date(e.time).toLocaleTimeString()}</span></div>
                      <div className="kpi-sub">{e.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
