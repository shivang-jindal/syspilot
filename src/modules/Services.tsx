import { useState } from 'react';
import { Search, RefreshCw, X, Play, Square, RotateCw } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, Dialog, EmptyState, ErrorState, Loading, Select, SupportValue } from '@/components/ui';
import type { ServiceInfo } from '@/lib/types';

const statusTone = (s: ServiceInfo['status']) => s === 'running' ? 'success' : s === 'stopped' ? 'muted' : 'warning';

export default function Services({ globalSearch }: { globalSearch: string }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [startFilter, setStartFilter] = useState('all');
  const [detail, setDetail] = useState<ServiceInfo | null>(null);
  const [confirm, setConfirm] = useState<{ svc: ServiceInfo; action: 'start' | 'stop' | 'restart' | 'restore' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { data, error, loading, reload } = useAsync(() => api.getServices(), []);
  const history = useAsync(() => api.getAuditLog(100), []);
  const rollback = useAsync(
    () => detail ? api.getServiceRollback(detail.name) : Promise.resolve(null),
    [detail?.name],
  );
  const q = (search || globalSearch).toLowerCase();
  const rows = (data ?? []).filter((s) =>
    `${s.name} ${s.displayName} ${s.description.status === 'available' ? s.description.value : ''}`.toLowerCase().includes(q) &&
    (filter === 'all' || (filter === 'running' ? s.status === 'running' : s.status !== 'running')) &&
    (startFilter === 'all' || s.startType.toLowerCase().includes(startFilter)),
  );
  const runningCount = (data ?? []).filter((s) => s.status === 'running').length;
  const criticalCount = (data ?? []).filter((s) => s.isSystemCritical).length;

  const apply = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      let action: 'start' | 'stop' | 'restart';
      if (confirm.action === 'restore') {
        const saved = await api.getServiceRollback(confirm.svc.name);
        if (!saved || (saved.previousStatus !== 'running' && saved.previousStatus !== 'stopped')) {
          throw new Error('The saved service status is unavailable, so it cannot be restored automatically.');
        }
        action = saved.previousStatus === 'running' ? 'start' : 'stop';
      } else {
        action = confirm.action;
      }
      const r = await api.controlService(confirm.svc.name, action);
      setMessage(r.message);
      setConfirm(null);
      if (confirm.action === 'restore') setDetail(null);
      await Promise.all([reload(), history.reload()]);
    }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Services Manager</h1><p className="module-subtitle">Native service inventory and authorized controls</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="notice">System-critical services are protected. Elevated actions are routed through the platform's native authorization and recorded in the audit log.</div>
      <div className="toolbar">
        <div className="search-box" style={{ width: 260 }}><Search size={15} /><input type="search" placeholder="Search services…" aria-label="Search services" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select label="Filter by status" value={filter} onChange={setFilter} options={[
          { value: 'all', label: 'All states' }, { value: 'running', label: 'Running' }, { value: 'stopped', label: 'Stopped' },
        ]} />
        <Select label="Startup type" value={startFilter} onChange={setStartFilter} options={[
          { value: 'all', label: 'All startup types' }, { value: 'automatic', label: 'Automatic' },
          { value: 'manual', label: 'Manual' }, { value: 'disabled', label: 'Disabled' },
        ]} />
        <span className="kpi-sub">{rows.length} services · {runningCount} running · {criticalCount} protected</span>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState message="No services match your filter." /> : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Name</th><th>Display name</th><th>Status</th><th>Startup</th><th>Description</th><th /></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.name}>
                  <td className="mono">{s.name} {s.isSystemCritical && <Badge tone="muted">critical</Badge>}</td>
                  <td>{s.displayName}</td>
                  <td><Badge tone={statusTone(s.status)}>{s.status}</Badge></td>
                  <td>{s.startType}</td>
                  <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}><SupportValue state={s.description} /></td>
                  <td><div className="row-actions">
                    <button className="btn sm ghost" onClick={() => setDetail(s)}>Details</button>
                    <button className="btn sm" title="Start" disabled={!s.canControl || s.status === 'running'} onClick={() => setConfirm({ svc: s, action: 'start' })}><Play size={12} /></button>
                    <button className="btn sm" title="Stop" disabled={!s.canControl || s.status !== 'running'} onClick={() => setConfirm({ svc: s, action: 'stop' })}><Square size={12} /></button>
                    <button className="btn sm" title="Restart" disabled={!s.canControl || s.status !== 'running'} onClick={() => setConfirm({ svc: s, action: 'restart' })}><RotateCw size={12} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && (
        <Dialog title={`Service — ${detail.displayName}`} confirmLabel="Close" onConfirm={() => setDetail(null)} onClose={() => setDetail(null)}>
          <dl className="detail-list">
            <dt>Name</dt><dd>{detail.name}</dd>
            <dt>Status</dt><dd>{detail.status}</dd>
            <dt>Startup</dt><dd>{detail.startType}</dd>
            <dt>Description</dt><dd><SupportValue state={detail.description} /></dd>
            <dt>Dependencies</dt><dd><SupportValue state={detail.dependencies} render={(d) => d.join(', ') || 'None'} /></dd>
            <dt>System critical</dt><dd>{String(detail.isSystemCritical)}</dd>
            <dt>Can control</dt><dd>{String(detail.canControl)}</dd>
          </dl>
          <div className="notice" style={{ marginTop: 14 }}>
            {rollback.loading ? 'Checking saved service state…' : rollback.data ? (
              <>
                <strong>Saved before the last change:</strong> {rollback.data.previousStatus}, startup {rollback.data.previousStartType}.
                <div className="kpi-sub">Captured {new Date(rollback.data.capturedAt).toLocaleString()}. Restoring uses the existing authorized and audited service control.</div>
                {detail.canControl && rollback.data.previousStatus !== detail.status &&
                  (rollback.data.previousStatus === 'running' || rollback.data.previousStatus === 'stopped') && (
                  <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setConfirm({ svc: detail, action: 'restore' })}>
                    Restore previous status
                  </button>
                )}
              </>
            ) : 'No saved service state is available.'}
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={confirm.action === 'restore' ? 'Restore previous service status' : `${confirm.action} service`}
          confirmLabel={confirm.action === 'restore' ? 'Restore status' : confirm.action}
          danger={confirm.action === 'stop' || confirm.action === 'restart'}
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={apply}
        >
          <p>{confirm.action === 'restore' ? 'Restore the last saved status for' : confirm.action.charAt(0).toUpperCase() + confirm.action.slice(1)} <strong>{confirm.svc.displayName}</strong>?</p>
          <p className="kpi-sub">This action requires authorization and is recorded in the local audit log.</p>
        </Dialog>
      )}
      <Card title="Service action history" actions={<button className="btn sm" onClick={history.reload}><RefreshCw size={12} /> Refresh</button>}>
        {(history.data ?? []).filter((a) => a.operation === 'service.control').length === 0 ? (
          <EmptyState message="No service actions recorded yet." />
        ) : (
          <div className="table-wrap"><table className="data"><thead><tr><th>Time</th><th>Arguments</th><th>Result</th><th>Elevated</th><th>Success</th></tr></thead><tbody>
            {(history.data ?? []).filter((a) => a.operation === 'service.control').map((a) => (
              <tr key={a.id}>
                <td className="mono">{new Date(a.timestamp).toLocaleString()}</td>
                <td className="mono">{a.arguments}</td>
                <td>{a.result}</td>
                <td>{a.elevationUsed ? 'Yes' : 'No'}</td>
                <td><Badge tone={a.success ? 'success' : 'danger'}>{a.success ? 'Success' : 'Failed'}</Badge></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
