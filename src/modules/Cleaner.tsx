import { useMemo, useState } from 'react';
import { RefreshCw, Trash2, ShieldCheck, CheckSquare, Square } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, Dialog, EmptyState, ErrorState, Loading, Select, SupportValue, formatBytes } from '@/components/ui';

export default function Cleaner() {
  const junk = useAsync(() => api.getJunkFiles(), []);
  const volumes = useAsync(() => api.getStorageVolumes(), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [category, setCategory] = useState('all');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const categories = useMemo(() => [...new Set((junk.data ?? []).map((f) => f.category))], [junk.data]);
  const rows = (junk.data ?? []).filter((f) => category === 'all' || f.category === category);
  const selectedBytes = (junk.data ?? []).filter((f) => selected.includes(f.path)).reduce((s, f) => s + f.sizeBytes, 0);
  const totalBytes = (junk.data ?? []).reduce((s, f) => s + f.sizeBytes, 0);
  const freePct = (() => {
    const t = (volumes.data ?? []).reduce((s, v) => s + v.totalBytes, 0);
    const f = (volumes.data ?? []).reduce((s, v) => s + v.availableBytes, 0);
    return t ? (f / t) * 100 : 0;
  })();

  const apply = async () => {
    setBusy(true);
    try {
      const r = await api.cleanupJunkFiles(selected);
      setMessage(r.message); setSelected([]); setConfirm(false); await junk.reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Space Cleaner</h1><p className="module-subtitle">Find junk files and reclaim disk space — safely</p></div>
        <button className="btn" onClick={() => { junk.reload(); volumes.reload(); }}><RefreshCw size={14} /> Scan again</button>
      </div>
      <div className="notice"><ShieldCheck size={16} style={{ flex: 'none', marginTop: 2 }} />Only files older than 7 days in temporary folders and old application logs are listed. Nothing is deleted automatically. Cleaning sends selected files to the <strong>Recycle Bin</strong>, so you can restore them.</div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}>×</button></div>}

      <div className="grid grid-kpi" style={{ marginBottom: 'var(--space-4)' }}>
        <Card><div className="kpi-label">Junk found</div><div className="kpi-value">{formatBytes(totalBytes)}</div><div className="kpi-sub">across {(junk.data ?? []).length} file(s)</div></Card>
        <Card><div className="kpi-label">Selected</div><div className="kpi-value">{formatBytes(selectedBytes)}</div><div className="kpi-sub">{selected.length} file(s) marked</div></Card>
        <Card><div className="kpi-label">Disk space free</div><div className="kpi-value">{freePct.toFixed(0)}%</div><div className="kpi-sub">across {(volumes.data ?? []).length} volume(s)</div></Card>
      </div>

      <Card title="Disk insights">
        <div className="table-wrap"><table className="data"><thead><tr><th>Volume</th><th>File system</th><th className="num">Free</th><th className="num">Total</th><th>Removable</th></tr></thead><tbody>
          {(volumes.data ?? []).map((v) => <tr key={v.mountPoint}>
            <td>{v.name} <span className="mono">{v.mountPoint}</span></td>
            <td><SupportValue state={v.fileSystem} /></td>
            <td className="num">{formatBytes(v.availableBytes)}</td>
            <td className="num">{formatBytes(v.totalBytes)}</td>
            <td>{v.isRemovable ? 'Yes' : 'No'}</td>
          </tr>)}
        </tbody></table></div>
        <p className="kpi-sub" style={{ marginTop: 'var(--space-3)' }}>
          {freePct < 15 ? 'Free space is low. Cleaning temporary files can help, and the Storage Manager can show large files and duplicates.' : 'Free space looks healthy. SysPilot does not defragment or change your filesystem.'}
        </p>
      </Card>

      <div style={{ height: 'var(--space-4)' }} />
      <Card title="Junk files (preview)" actions={
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Select label="Category" value={category} onChange={setCategory} options={[{ value: 'all', label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c }))]} />
          <button className="btn sm" onClick={() => setSelected(rows.map((f) => f.path))}><CheckSquare size={12} /> Select all</button>
          <button className="btn sm ghost" onClick={() => setSelected([])}><Square size={12} /> Clear</button>
          <button className="btn sm danger" disabled={selected.length === 0} onClick={() => setConfirm(true)}><Trash2 size={12} /> Clean selected</button>
        </div>
      }>
        {junk.loading ? <Loading /> : junk.error ? <ErrorState message={junk.error} onRetry={junk.reload} /> : rows.length === 0 ? <EmptyState message="No junk files found in temporary/log folders." /> : (
          <div className="table-wrap"><table className="data"><thead><tr><th /><th>File</th><th>Category</th><th className="num">Size</th><th>Modified</th></tr></thead><tbody>
            {rows.slice(0, 200).map((f) => <tr key={f.path}>
              <td><input className="app-check" type="checkbox" aria-label={`Select ${f.path}`} checked={selected.includes(f.path)} onChange={(e) => setSelected(e.target.checked ? [...selected, f.path] : selected.filter((p) => p !== f.path))} /></td>
              <td className="mono">{f.path}</td>
              <td><Badge tone="muted">{f.category}</Badge></td>
              <td className="num">{formatBytes(f.sizeBytes)}</td>
              <td><SupportValue state={f.modified} /></td>
            </tr>)}
          </tbody></table></div>
        )}
      </Card>

      {confirm && (
        <Dialog title="Move selected files to the Recycle Bin?" confirmLabel="Move to Recycle Bin" danger busy={busy} onClose={() => setConfirm(false)} onConfirm={apply}>
          <p><strong>{selected.length}</strong> file(s), about <strong>{formatBytes(selectedBytes)}</strong>, will be moved to the Recycle Bin.</p>
          <p className="kpi-sub">This is reversible: open the Recycle Bin to restore anything. SysPilot validates every path and refuses anything outside temporary/log folders.</p>
        </Dialog>
      )}
    </div>
  );
}
