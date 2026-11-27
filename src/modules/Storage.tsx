import { useState } from 'react';
import { RefreshCw, X, Play, Square } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, Dialog, EmptyState, ErrorState, Loading, ProgressBar, Select, SupportValue, formatBytes } from '@/components/ui';
import type { StorageScanResult } from '@/lib/types';

export default function Storage() {
  const volumes = useAsync(() => api.getStorageVolumes(), []);
  const recommendations = useAsync(() => api.getCleanupRecommendations(), []);
  const [path, setPath] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [result, setResult] = useState<StorageScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [fileType, setFileType] = useState('all');
  const [selectedDuplicates, setSelectedDuplicates] = useState<string[]>([]);
  const [confirmDuplicates, setConfirmDuplicates] = useState(false);
  const [dupBusy, setDupBusy] = useState(false);

  const startScan = async () => {
    if (!path.trim()) return;
    setScanError(null); setResult(null);
    try {
      const id = await api.startStorageScan(path.trim(), { largeFiles: true, duplicates: true });
      setJobId(id);
    } catch (e) { setScanError(e instanceof Error ? e.message : String(e)); }
  };
  const poll = async () => {
    if (!jobId) return;
    try {
      const r = await api.getStorageScanResult(jobId);
      if (r) { setResult(r); setJobId(null); }
    } catch (e) { setScanError(e instanceof Error ? e.message : String(e)); setJobId(null); }
  };
  const cancel = async () => {
    if (!jobId) return;
    try { await api.cancelStorageScan(jobId); setJobId(null); }
    catch (e) { setScanError(e instanceof Error ? e.message : String(e)); }
  };

  const large = (result?.largeFiles ?? []).filter((f) => fileType === 'all' || f.path.toLowerCase().endsWith(fileType));
  const duplicates = result?.duplicates ?? [];
  const wasted = duplicates.reduce((sum, g) => sum + g.sizeBytes * Math.max(0, g.paths.length - 1), 0);

  const cleanDuplicates = async () => {
    setDupBusy(true);
    try {
      const r = await api.recycleDuplicates(selectedDuplicates);
      setScanError(r.message);
      setSelectedDuplicates([]);
      setConfirmDuplicates(false);
      setResult(null);
      setJobId(null);
    } catch (e) { setScanError(e instanceof Error ? e.message : String(e)); }
    finally { setDupBusy(false); }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Storage Manager</h1><p className="module-subtitle">Volumes, folder sizes, large files and duplicate detection</p></div>
        <button className="btn" onClick={volumes.reload}><RefreshCw size={14} /> Refresh volumes</button>
      </div>
      <div className="notice">Scans avoid system/sensitive directories and do not follow unsafe symbolic links. No file is deleted without an explicit preview and confirmation.</div>
      {volumes.loading && !volumes.data ? <Loading /> : volumes.error ? <ErrorState message={volumes.error} onRetry={volumes.reload} /> : (
        <div className="grid grid-kpi" style={{ marginBottom: 'var(--space-5)' }}>
          {(volumes.data ?? []).map((v) => {
            const usedPct = v.totalBytes ? (v.usedBytes / v.totalBytes) * 100 : 0;
            return (
              <Card key={v.mountPoint}>
                <div className="kpi-label">{v.name} · {v.mountPoint}</div>
                <div className="kpi-value" style={{ fontSize: 'var(--text-xl)' }}>{formatBytes(v.availableBytes)}</div>
                <div className="kpi-sub">free of {formatBytes(v.totalBytes)} · <SupportValue state={v.fileSystem} /></div>
                <div className="bar-track"><div className={`bar-fill ${usedPct > 90 ? 'danger' : usedPct > 75 ? 'warn' : ''}`} style={{ width: `${usedPct}%` }} /></div>
              </Card>
            );
          })}
          {(volumes.data ?? []).length === 0 && <EmptyState message="No storage volumes detected." />}
        </div>
      )}

      <Card title="Folder analysis">
        <div className="toolbar">
          <input type="text" placeholder="Folder path to analyze…" aria-label="Folder path" value={path} onChange={(e) => setPath(e.target.value)} style={{ minWidth: 320 }} />
          <button className="btn primary" onClick={startScan} disabled={!path.trim() || !!jobId}><Play size={14} /> Scan</button>
          {jobId && <button className="btn danger" onClick={cancel}><Square size={14} /> Cancel</button>}
          {jobId && <button className="btn" onClick={poll}><RefreshCw size={14} /> Check progress</button>}
        </div>
        {scanError && <div className="notice warning">{scanError}<button className="btn sm ghost" onClick={() => setScanError(null)}><X size={13} /></button></div>}
        {jobId && <ProgressBar value={15} label="Scanning (progress reported by backend)…" />}
        {result && (
          <>
            <div className="grid grid-kpi" style={{ marginTop: 'var(--space-5)' }}>
              <Card><div className="kpi-label">Folders scanned</div><div className="kpi-value">{result.folders.length}</div></Card>
              <Card><div className="kpi-label">Large files</div><div className="kpi-value">{result.largeFiles.length}</div></Card>
              <Card><div className="kpi-label">Duplicate groups</div><div className="kpi-value">{duplicates.length}</div></Card>
              <Card><div className="kpi-label">Reclaimable (duplicates)</div><div className="kpi-value">{formatBytes(wasted)}</div></Card>
            </div>
            <div className="tabs" style={{ marginTop: 'var(--space-5)' }}><span className="tab active">Results</span></div>
            <div className="toolbar">
              <Select label="Large file type" value={fileType} onChange={setFileType} options={[
                { value: 'all', label: 'All file types' }, { value: '.iso', label: 'Disk images (.iso)' },
                { value: '.mkv', label: 'Video (.mkv)' }, { value: '.mp4', label: 'Video (.mp4)' },
                { value: '.zip', label: 'Archives (.zip)' }, { value: '.exe', label: 'Executables (.exe)' },
              ]} />
              <span className="kpi-sub">{large.length} large file(s) shown</span>
            </div>
            <div className="table-wrap" style={{ marginTop: 'var(--space-3)' }}>
              <table className="data">
                <thead><tr><th>Large file</th><th className="num">Size</th></tr></thead>
                <tbody>{large.slice(0, 100).map((f) => <tr key={f.path}><td className="mono">{f.path}</td><td className="num">{formatBytes(f.sizeBytes)}</td></tr>)}</tbody>
              </table>
              {large.length === 0 && <EmptyState message="No large files found in this scan." />}
            </div>
            {duplicates.length > 0 && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <div className="toolbar">
                  <span className="kpi-sub">{duplicates.length} duplicate group(s) · {formatBytes(wasted)} reclaimable</span>
                  <button className="btn sm danger" disabled={selectedDuplicates.length === 0} onClick={() => setConfirmDuplicates(true)}>Move selected copies to Recycle Bin</button>
                </div>
                <div className="table-wrap">
                  <table className="data"><thead><tr><th>Keep</th><th>Duplicate copy</th><th className="num">Each</th><th>Copies</th></tr></thead>
                    <tbody>{duplicates.slice(0, 50).flatMap((g) => g.paths.map((p, i) => (
                      <tr key={`${g.hash}-${p}`}>
                        <td>{i === 0 ? <Badge tone="success">kept</Badge> : (
                          <input className="app-check" type="checkbox" aria-label={`Select duplicate ${p}`} checked={selectedDuplicates.includes(p)} onChange={(e) => setSelectedDuplicates(e.target.checked ? [...selectedDuplicates, p] : selectedDuplicates.filter((x) => x !== p))} />
                        )}</td>
                        <td className="mono">{p}</td>
                        <td className="num">{formatBytes(g.sizeBytes)}</td>
                        <td>{g.paths.length}</td>
                      </tr>
                    )))}</tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Card title="Cleanup recommendations (preview only)" actions={<button className="btn sm" onClick={recommendations.reload}><RefreshCw size={12} /> Refresh</button>}>
        <div className="notice">These are read-only candidates. SysPilot never deletes files; review each path and clean it up yourself through the operating system.</div>
        {(recommendations.data ?? []).map((r) => (
          <div key={r.id} style={{ marginBottom: 'var(--space-5)' }}>
            <div className="kpi-label">{r.title} · {formatBytes(r.potentialBytes)} across {r.paths.length} file(s)</div>
            <p className="kpi-sub">{r.description}</p>
            <div className="table-wrap"><table className="data"><thead><tr><th>Path</th></tr></thead><tbody>
              {r.paths.slice(0, 50).map((p) => <tr key={p}><td className="mono">{p}</td></tr>)}
            </tbody></table></div>
            {r.paths.length === 0 && <EmptyState message="No cleanup candidates found." />}
          </div>
        ))}
      </Card>

      {confirmDuplicates && (
        <Dialog
          title="Move duplicate copies to the Recycle Bin?"
          confirmLabel="Move to Recycle Bin"
          danger
          busy={dupBusy}
          onClose={() => setConfirmDuplicates(false)}
          onConfirm={cleanDuplicates}
        >
          <p><strong>{selectedDuplicates.length}</strong> duplicate copy/copies will be moved to the Recycle Bin. The first file in each group is always kept.</p>
          <p className="kpi-sub">SysPilot only accepts paths from the scan you just ran, and nothing is permanently deleted — you can restore from the Recycle Bin.</p>
        </Dialog>
      )}
    </div>
  );
}
