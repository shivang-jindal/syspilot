import { useState } from 'react';
import { Play, X, Clock, RefreshCw } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, Dialog, EmptyState, ErrorState, Loading, SupportValue, Switch } from '@/components/ui';
import type { AutomationTask } from '@/lib/types';

export default function Automation() {
  const { data, error, loading, reload } = useAsync(() => api.getAutomationTasks(), []);
  const history = useAsync(() => api.getTaskHistory(100), []);
  const [confirm, setConfirm] = useState<AutomationTask | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const toggle = async (t: AutomationTask, enabled: boolean) => {
    try { const r = await api.setTaskEnabled(t.id, enabled); setMessage(r.message); await reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
  };
  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    try { const r = await api.runTask(confirm.id); setMessage(r.message); setConfirm(null); await reload(); await history.reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Automation Center</h1><p className="module-subtitle">Safe, predefined local maintenance tasks</p></div></div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="notice">Only predefined, validated operations are available. There is no arbitrary command execution. Tasks that modify files or settings require confirmation.</div>
      {loading && !data ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : (data ?? []).length === 0 ? <EmptyState message="No automation tasks are defined." /> : (
        <div className="grid grid-2">
          {(data ?? []).map((t) => (
            <Card key={t.id} title={t.name}>
              <p className="kpi-sub" style={{ marginTop: 0 }}>{t.description}</p>
              <div className="toolbar" style={{ marginBottom: 0 }}>
                <Badge tone="muted"><Clock size={12} /> {t.schedule}</Badge>
                <Badge tone={t.enabled ? 'success' : 'muted'}>{t.enabled ? 'Enabled' : 'Disabled'}</Badge>
                <span style={{ marginLeft: 'auto' }}><Switch checked={t.enabled} label={`Toggle ${t.name}`} onChange={(v) => toggle(t, v)} /></span>
              </div>
              <dl className="detail-list" style={{ marginTop: 'var(--space-4)' }}>
                <dt>Operation</dt><dd>{t.operation}</dd>
                <dt>Last run</dt><dd><SupportValue state={t.lastRun} render={(v) => new Date(v).toLocaleString()} /></dd>
                <dt>Last result</dt><dd><SupportValue state={t.lastResult} /></dd>
                <dt>Confirmation</dt><dd>{t.requiresConfirmation ? 'Required' : 'Not required'}</dd>
              </dl>
              <div style={{ marginTop: 'var(--space-4)' }}><button className="btn sm" onClick={() => setConfirm(t)}><Play size={13} /> Run now</button></div>
            </Card>
          ))}
        </div>
      )}
      {confirm && (
        <Dialog title="Run automation task" confirmLabel="Run task" busy={busy} onClose={() => setConfirm(null)} onConfirm={run}>
          <p>Run <strong>{confirm.name}</strong> now?</p>
          <p className="kpi-sub">{confirm.description}{confirm.requiresConfirmation ? ' This operation modifies system state and requires your confirmation.' : ''}</p>
        </Dialog>
      )}
      <Card title="Task execution history" actions={<button className="btn sm" onClick={history.reload}><RefreshCw size={12} /> Refresh</button>}>
        {(history.data ?? []).length === 0 ? <EmptyState message="No tasks have been executed yet." /> : (
          <div className="table-wrap"><table className="data"><thead><tr><th>Started</th><th>Task</th><th>Result</th><th>Success</th></tr></thead><tbody>
            {(history.data ?? []).map((h) => <tr key={`${h.taskId}-${h.startedAt}`}>
              <td className="mono">{new Date(h.startedAt).toLocaleString()}</td>
              <td>{h.taskName ?? h.taskId}</td>
              <td>{h.result ?? '—'}</td>
              <td><Badge tone={h.success ? 'success' : 'danger'}>{h.success ? 'Success' : 'Failed'}</Badge></td>
            </tr>)}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
