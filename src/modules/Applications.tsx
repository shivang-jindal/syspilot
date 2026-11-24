import { useState } from 'react';
import { Search, RefreshCw, X } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Dialog, EmptyState, ErrorState, Loading, Select, SupportValue } from '@/components/ui';
import type { InstalledApplication } from '@/lib/types';

const updateTone = (s: InstalledApplication['updateStatus']) =>
  s === 'update-available' ? 'warning' : s === 'up-to-date' ? 'success' : 'muted';

export default function Applications({ globalSearch }: { globalSearch: string }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'name' | 'publisher'>('name');
  const [updateFilter, setUpdateFilter] = useState('all');
  const [selected, setSelected] = useState<InstalledApplication | null>(null);
  const [confirm, setConfirm] = useState<InstalledApplication | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { data, error, loading, reload } = useAsync(() => api.getInstalledApplications(), []);
  const q = (search || globalSearch).toLowerCase();
  const rows = (data ?? []).filter((a) => `${a.name} ${a.publisher.status === 'available' ? a.publisher.value : ''}`.toLowerCase().includes(q))
    .filter((a) => updateFilter === 'all' || a.updateStatus === updateFilter)
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : `${a.publisher}`.localeCompare(`${b.publisher}`));
  const updatableCount = (data ?? []).filter((a) => a.updateStatus === 'update-available').length;

  const doUninstall = async () => {
    if (!confirm) return;
    setBusy(true);
    try { const r = await api.uninstallApplication(confirm.id); setMessage(r.message); setConfirm(null); if (!r.requiresElevation) await reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Application Manager</h1><p className="module-subtitle">Installed software inventory from native package sources</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="notice">Uninstalling launches the application's native uninstaller or package manager. SysPilot never deletes application data directly.</div>
      <div className="toolbar">
        <div className="search-box" style={{ width: 260 }}><Search size={15} /><input type="search" placeholder="Search applications…" aria-label="Search applications" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select label="Sort" value={sort} onChange={(v) => setSort(v as typeof sort)} options={[{ value: 'name', label: 'Sort: Name' }, { value: 'publisher', label: 'Sort: Publisher' }]} />
        <Select label="Update status" value={updateFilter} onChange={setUpdateFilter} options={[
          { value: 'all', label: 'All update states' }, { value: 'update-available', label: 'Update available' },
          { value: 'up-to-date', label: 'Up to date' }, { value: 'unknown', label: 'Unknown' },
        ]} />
        <span className="kpi-sub">{rows.length} shown · {updatableCount} with updates</span>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState message="No applications match your search." /> : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Name</th><th>Version</th><th>Publisher</th><th>Source</th><th>Update</th><th /></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td className="mono"><SupportValue state={a.version} /></td>
                  <td><SupportValue state={a.publisher} /></td>
                  <td><Badge tone="muted">{a.source}</Badge></td>
                  <td><Badge tone={updateTone(a.updateStatus)}>{a.updateStatus.replace('-', ' ')}</Badge></td>
                  <td><div className="row-actions">
                    <button className="btn sm ghost" onClick={() => setSelected(a)}>Details</button>
                    <button className="btn sm danger" disabled={!a.canUninstall} onClick={() => setConfirm(a)}>Uninstall</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <Dialog title={selected.name} confirmLabel="Close" onConfirm={() => setSelected(null)} onClose={() => setSelected(null)}>
          <dl className="detail-list">
            <dt>Version</dt><dd><SupportValue state={selected.version} /></dd>
            <dt>Publisher</dt><dd><SupportValue state={selected.publisher} /></dd>
            <dt>Location</dt><dd><SupportValue state={selected.installLocation} /></dd>
            <dt>Installed</dt><dd><SupportValue state={selected.installDate} /></dd>
            <dt>Package ID</dt><dd><SupportValue state={selected.packageIdentifier} /></dd>
            <dt>Source</dt><dd>{selected.source}</dd>
            <dt>Update status</dt><dd>{selected.updateStatus}</dd>
          </dl>
        </Dialog>
      )}
      {confirm && (
        <Dialog title="Uninstall application" confirmLabel="Launch uninstaller" danger busy={busy} onClose={() => setConfirm(null)} onConfirm={doUninstall}>
          <p>Uninstall <strong>{confirm.name}</strong> via its native uninstaller or package manager?</p>
          <p className="kpi-sub">You will see the actual uninstaller / package manager result. Application data is not deleted by SysPilot.</p>
        </Dialog>
      )}
    </div>
  );
}
