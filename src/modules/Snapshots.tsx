import { useState } from 'react';
import { RefreshCw, Camera, RotateCcw, Trash2, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Card, Dialog, EmptyState, ErrorState, Loading, formatBytes } from '@/components/ui';
import type { SnapshotInfo } from '@/lib/types';

export default function Snapshots() {
  const { data, error, loading, reload } = useAsync(() => api.getSnapshots(), []);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ snapshot: SnapshotInfo; action: 'restore' | 'delete' } | null>(null);

  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try { const r = await api.createSnapshot(name.trim()); setMessage(r.message); setName(''); await reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const apply = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = confirm.action === 'restore'
        ? await api.restoreSnapshot(confirm.snapshot.id)
        : await api.deleteSnapshot(confirm.snapshot.id);
      setMessage(r.message); setConfirm(null); await reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">System Snapshots</h1><p className="module-subtitle">Named, local rollback points for your SysPilot settings</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      <div className="notice"><ShieldCheck size={16} style={{ flex: 'none', marginTop: 2 }} />A snapshot stores only preferences, privacy choices and startup on/off states. It never stores files, passwords or personal documents. Restoring never deletes anything.</div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}>×</button></div>}

      <Card title="Create a snapshot">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <input type="text" aria-label="Snapshot name" placeholder="For example: before Windows update" value={name} onChange={(e) => setName(e.target.value)} style={{ minWidth: 320 }} />
          <button className="btn primary" disabled={busy || !name.trim()} onClick={create}><Camera size={14} /> Save snapshot</button>
        </div>
      </Card>

      <div style={{ height: 'var(--space-4)' }} />
      <Card title="Saved snapshots">
        {loading ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : (data ?? []).length === 0 ? <EmptyState message="No snapshots yet. Save one before making bigger changes." /> : (
          <div className="table-wrap"><table className="data"><thead><tr><th>Name</th><th>Created</th><th className="num">Size</th><th className="num">Items</th><th /></tr></thead><tbody>
            {(data ?? []).map((s) => <tr key={s.id}>
              <td>{s.name}</td>
              <td>{new Date(s.createdAt).toLocaleString()}</td>
              <td className="num">{formatBytes(s.sizeBytes)}</td>
              <td className="num">{s.itemCount}</td>
              <td><div className="row-actions">
                <button className="btn sm" onClick={() => setConfirm({ snapshot: s, action: 'restore' })}><RotateCcw size={12} /> Restore</button>
                <button className="btn sm danger" onClick={() => setConfirm({ snapshot: s, action: 'delete' })}><Trash2 size={12} /> Delete</button>
              </div></td>
            </tr>)}
          </tbody></table></div>
        )}
      </Card>

      {confirm && (
        <Dialog
          title={confirm.action === 'restore' ? 'Restore this snapshot?' : 'Delete this snapshot?'}
          confirmLabel={confirm.action === 'restore' ? 'Restore' : 'Delete'}
          danger={confirm.action === 'delete'}
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={apply}
        >
          <p><strong>{confirm.snapshot.name}</strong></p>
          <p>{confirm.action === 'restore'
            ? 'Your current preferences, privacy choices and startup on/off states will be replaced with the ones in this snapshot. No files are deleted and nothing is downloaded.'
            : 'This removes the saved snapshot from this device. It does not change any system setting.'}</p>
        </Dialog>
      )}
    </div>
  );
}
