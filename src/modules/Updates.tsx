import { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, EmptyState, ErrorState, Loading, Select, SupportValue } from '@/components/ui';

const tone = (s: string) => s === 'critical' ? 'danger' : s === 'important' ? 'warning' : s === 'moderate' ? 'info' : 'muted';

export default function Updates() {
  const { data, error, loading, reload } = useAsync(() => api.getUpdateStatus(), []);
  const [severity, setSeverity] = useState('all');
  const openNative = async () => {
    try { await api.openNativeUpdateSettings(); } catch { /* surfaced by OS UI */ }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const u = data!;
  const visibleUpdates = u.updates.filter((x) => severity === 'all' || x.severity === severity);

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Update Manager</h1><p className="module-subtitle">OS version, update status and native update integration</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button></div>
      <div className="notice">SysPilot never installs updates or restarts the device automatically. All changes happen through the operating system's native update interface.</div>
      <div className="grid grid-kpi" style={{ marginBottom: 'var(--space-5)' }}>
        <Card><div className="kpi-label">Update service</div><div className="kpi-value" style={{ fontSize: 'var(--text-xl)' }}>{u.supported ? 'Detected' : 'Unsupported'}</div><div className="kpi-sub">Native OS service integration</div></Card>
        <Card><div className="kpi-label">Pending restart</div><div className="kpi-value" style={{ fontSize: 'var(--text-xl)' }}><SupportValue state={u.pendingRestart} render={(v) => v ? 'Required' : 'No'} /></div></Card>
        <Card><div className="kpi-label">Last checked</div><div className="kpi-value" style={{ fontSize: 'var(--text-lg)' }}><SupportValue state={u.lastChecked} render={(v) => new Date(v).toLocaleString()} /></div></Card>
        <Card><div className="kpi-label">Update records</div><div className="kpi-value">{u.updates.length}</div><div className="kpi-sub">{u.updates.filter((x) => x.status === 'pending').length} available · {u.updates.filter((x) => x.status === 'installed').length} installed</div></Card>
      </div>
      <Card title="Update history / available updates" actions={<button className="btn" onClick={openNative} disabled={!u.nativeUiAvailable}><ExternalLink size={14} /> Open native settings</button>}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Select label="Severity" value={severity} onChange={setSeverity} options={[
            { value: 'all', label: 'All severities' }, { value: 'critical', label: 'Critical' },
            { value: 'important', label: 'Important' }, { value: 'moderate', label: 'Moderate' },
            { value: 'low', label: 'Low' }, { value: 'unknown', label: 'Unknown' },
          ]} />
          <span className="kpi-sub">{visibleUpdates.length} shown</span>
        </div>
        {!u.supported ? <EmptyState message="This platform's update service is not supported by SysPilot." hint="Use your operating system's native update tool." /> : visibleUpdates.length === 0 ? <EmptyState message="No update records match this filter." /> : (
          <div className="table-wrap"><table className="data"><thead><tr><th>Update</th><th>Severity</th><th>Status</th><th>Installed</th><th>Restart</th></tr></thead><tbody>
            {visibleUpdates.map((up) => <tr key={up.id}>
              <td>{up.title}<div className="kpi-sub"><SupportValue state={up.description} /></div></td>
              <td><Badge tone={tone(up.severity)}>{up.severity}</Badge></td>
              <td><Badge tone={up.status === 'installed' ? 'success' : up.status === 'pending' ? 'warning' : 'muted'}>{up.status}</Badge></td>
              <td><SupportValue state={up.installedDate} render={(v) => new Date(v).toLocaleDateString()} /></td>
              <td>{up.restartRequired ? 'Yes' : 'No'}</td>
            </tr>)}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
