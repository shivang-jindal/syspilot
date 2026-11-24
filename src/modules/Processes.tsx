import { useState } from 'react';
import { Search, RefreshCw, X } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Checkbox, Dialog, EmptyState, ErrorState, Loading, Pagination, Select, SupportValue, formatBytes } from '@/components/ui';
import type { ProcessInfo } from '@/lib/types';

export default function Processes({ globalSearch }: { globalSearch: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'cpu' | 'memory' | 'name'>('cpu');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [selected, setSelected] = useState<ProcessInfo | null>(null);
  const [confirm, setConfirm] = useState<{ proc: ProcessInfo; force: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const pageSize = 25;
  const query = (search || globalSearch).trim();

  const { data, error, loading, reload } = useAsync(
    () => api.getProcesses(page, pageSize, query),
    [page, query],
  );

  const doTerminate = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = await api.terminateProcess(confirm.proc.pid, confirm.force);
      setMessage(r.message);
      setConfirm(null);
      await reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const multiplier = sortDir === 'desc' ? -1 : 1;
  const rows = [...(data?.items ?? [])].sort((a, b) =>
    sort === 'name' ? multiplier * a.name.localeCompare(b.name)
      : sort === 'cpu' ? multiplier * (a.cpuUsagePercent - b.cpuUsagePercent)
        : multiplier * (a.memoryBytes - b.memoryBytes),
  );
  const topMemory = [...(data?.items ?? [])].sort((a, b) => b.memoryBytes - a.memoryBytes)[0];
  const protectedCount = (data?.items ?? []).filter((p) => p.isSystemCritical).length;

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Process Manager</h1><p className="module-subtitle">Live inventory of running processes</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="toolbar">
        <div className="search-box" style={{ width: 240 }}><Search size={15} /><input type="search" placeholder="Search processes…" aria-label="Search processes" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <Select label="Sort by" value={sort} onChange={(v) => setSort(v as typeof sort)} options={[
          { value: 'cpu', label: 'Sort: CPU' }, { value: 'memory', label: 'Sort: Memory' }, { value: 'name', label: 'Sort: Name' },
        ]} />
        <button className="btn sm" onClick={() => setSortDir(sortDir === 'desc' ? 'asc' : 'desc')}>{sortDir === 'desc' ? 'Descending' : 'Ascending'}</button>
        <span className="kpi-sub">{data?.total ?? 0} processes</span>
      </div>
      <div className="summary-strip">
        <span>Top memory on this page: <strong>{topMemory ? `${topMemory.name} (${formatBytes(topMemory.memoryBytes)})` : '—'}</strong></span>
        <span>Protected on this page: <strong>{protectedCount}</strong></span>
        <span>Showing page {page} · {rows.length} rows</span>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState message="No processes match your search." /> : (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Process</th><th>PID</th><th className="num">CPU %</th><th className="num">Memory</th><th>Owner</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.pid}>
                    <td>{p.name} {p.isSystemCritical && <Badge tone="muted">system</Badge>}</td>
                    <td className="mono">{p.pid}</td>
                    <td className="num">{p.cpuUsagePercent.toFixed(1)}</td>
                    <td className="num">{formatBytes(p.memoryBytes)}</td>
                    <td><SupportValue state={p.owner} /></td>
                    <td>{p.status}</td>
                    <td><div className="row-actions">
                      <button className="btn sm ghost" onClick={() => setSelected(p)}>Details</button>
                      <button className="btn sm danger" disabled={!p.canTerminate} title={p.canTerminate ? 'End process' : 'Protected process'} onClick={() => setConfirm({ proc: p, force: false })}>End</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={setPage} />
        </>
      )}

      {selected && (
        <Dialog title={`Process details — ${selected.name}`} confirmLabel="Close" onConfirm={() => setSelected(null)} onClose={() => setSelected(null)}>
          <dl className="detail-list">
            <dt>PID</dt><dd>{selected.pid}</dd>
            <dt>Parent PID</dt><dd><SupportValue state={selected.parentPid} /></dd>
            <dt>Executable</dt><dd><SupportValue state={selected.executablePath} /></dd>
            <dt>Owner</dt><dd><SupportValue state={selected.owner} /></dd>
            <dt>CPU</dt><dd>{selected.cpuUsagePercent.toFixed(2)}%</dd>
            <dt>Memory</dt><dd>{formatBytes(selected.memoryBytes)}</dd>
            <dt>Status</dt><dd>{selected.status}</dd>
            <dt>Can terminate</dt><dd>{selected.canTerminate ? 'Yes' : 'Protected'}</dd>
          </dl>
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={confirm.force ? 'Force terminate process' : 'End process'}
          confirmLabel={confirm.force ? 'Force terminate' : 'End process'}
          danger
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={doTerminate}
        >
          <p>{confirm.force ? 'Force termination will abruptly kill' : 'Request a normal, graceful exit for'} <strong>{confirm.proc.name}</strong> (PID {confirm.proc.pid})?</p>
          <p className="kpi-sub">Normal termination is attempted first. Force should only be used when a process is unresponsive. Unsaved work may be lost.</p>
          <div className="notice" style={{ cursor: 'default' }}><Checkbox checked={confirm.force} label="Use forced termination" onChange={(v) => setConfirm({ ...confirm, force: v })} /></div>
        </Dialog>
      )}
    </div>
  );
}
