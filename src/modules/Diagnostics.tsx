import { useState } from 'react';
import { RefreshCw, Download, X, Copy } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, EmptyState, ErrorState, Loading, Select } from '@/components/ui';
import type { DiagnosticEvent } from '@/lib/types';

const tone = (l: DiagnosticEvent['level']) => l === 'critical' || l === 'error' ? 'danger' : l === 'warning' ? 'warning' : 'info';

export default function Diagnostics() {
  const [level, setLevel] = useState('all');
  const [limit, setLimit] = useState(200);
  const [window, setWindow] = useState('24h');
  const [groupBy, setGroupBy] = useState('none');
  const [sourceFilter, setSourceFilter] = useState('all');
  const { data, error, loading, reload } = useAsync(
    () => api.getDiagnosticEvents(level === 'all' ? null : level, limit),
    [level, limit],
  );
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const exportReport = async () => {
    setBusy(true);
    try {
      const path = `syspilot-diagnostic-report-${new Date().toISOString().slice(0, 10)}.json`;
      const r = await api.exportDiagnosticReport(path);
      setMessage(`${r.message} ${path}`);
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const cutoff = Date.now() - (window === '1h' ? 3600e3 : window === '24h' ? 86400e3 : window === '7d' ? 604800e3 : 30 * 86400e3);
  const rows = (data ?? []).filter((e) => new Date(e.timestamp).getTime() >= cutoff)
    .filter((e) => sourceFilter === 'all' || e.source === sourceFilter);
  const sources = [...new Set((data ?? []).map((e) => e.source))];

  const groups = (() => {
    if (groupBy === 'none') return [{ key: 'All events', items: rows }];
    const map = new Map<string, DiagnosticEvent[]>();
    for (const e of rows) {
      const key = groupBy === 'source' ? e.source : groupBy === 'category' ? e.category : e.level;
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return [...map.entries()].map(([key, items]) => ({ key, items })).sort((a, b) => b.items.length - a.items.length);
  })();

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Diagnostics Center</h1><p className="module-subtitle">Application errors and available operating-system event information</p></div>
        <button className="btn" onClick={exportReport} disabled={busy}><Download size={14} /> Export report</button></div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="notice">Logs are filtered to protect sensitive data. Passwords, tokens and private document contents are excluded; only event metadata and messages are shown.</div>
      <div className="toolbar">
        <Select label="Severity" value={level} onChange={setLevel} options={[
          { value: 'all', label: 'All severities' }, { value: 'error', label: 'Error' }, { value: 'warning', label: 'Warning' },
          { value: 'info', label: 'Info' }, { value: 'critical', label: 'Critical' },
        ]} />
        <Select label="Time window" value={window} onChange={setWindow} options={[
          { value: '1h', label: 'Last hour' }, { value: '24h', label: 'Last 24 hours' },
          { value: '7d', label: 'Last 7 days' }, { value: '30d', label: 'Last 30 days' },
        ]} />
        <Select label="Limit" value={String(limit)} onChange={(v) => setLimit(Number(v))} options={[
          { value: '100', label: '100 events' }, { value: '200', label: '200 events' }, { value: '500', label: '500 events' },
        ]} />
        <Select label="Group by" value={groupBy} onChange={setGroupBy} options={[
          { value: 'none', label: 'No grouping' }, { value: 'source', label: 'Group: source' },
          { value: 'category', label: 'Group: category' }, { value: 'level', label: 'Group: severity' },
        ]} />
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
        <span className="kpi-sub">{rows.length} events</span>
        <div className="chips">
          <button className={`chip ${sourceFilter === 'all' ? 'active' : ''}`} onClick={() => setSourceFilter('all')}>All sources</button>
          {sources.slice(0, 8).map((src) => <button key={src} className={`chip ${sourceFilter === src ? 'active' : ''}`} onClick={() => setSourceFilter(src)}>{src}</button>)}
        </div>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState message="No diagnostic events match your filters." /> : (
        <div style={{ display: 'grid', gap: 'var(--space-5)' }}>
          {groups.map((g) => (
            <div key={g.key}>
              {groupBy !== 'none' && <div className="card-header"><h3 className="card-title">{g.key} · {g.items.length}</h3></div>}
              <div className="table-wrap"><table className="data"><thead><tr><th>Time</th><th>Level</th><th>Source</th><th>Category</th><th style={{ whiteSpace: 'normal' }}>Message</th></tr></thead><tbody>
                {g.items.map((e) => <tr key={e.id}>
                  <td className="mono">{new Date(e.timestamp).toLocaleString()}</td>
                  <td><Badge tone={tone(e.level)}>{e.level}</Badge></td>
                  <td>{e.source}</td><td>{e.category}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 480 }}>
                    {e.message}
                    <button className="btn sm ghost" title="Copy this event" onClick={() => void navigator.clipboard?.writeText(`${e.timestamp} ${e.source} ${e.level}: ${e.message}`)}><Copy size={11} /></button>
                  </td>
                </tr>)}
              </tbody></table></div>
            </div>
          ))}
        </div>
      )}
      <div className="notice" style={{ marginTop: 'var(--space-4)' }}>Troubleshooting guidance is derived from event category and severity; always verify against official vendor documentation before making system changes.</div>
    </div>
  );
}
