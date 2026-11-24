import { useState } from 'react';
import { Search, RefreshCw, X } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Dialog, EmptyState, ErrorState, Loading, Select, SupportValue, Switch } from '@/components/ui';
import type { StartupEntry } from '@/lib/types';

export default function Startup({ globalSearch }: { globalSearch: string }) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [selected, setSelected] = useState<StartupEntry | null>(null);
  const [confirm, setConfirm] = useState<{ entry: StartupEntry; enabled: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { data, error, loading, reload } = useAsync(() => api.getStartupEntries(), []);
  const q = (search || globalSearch).toLowerCase();
  const rows = (data ?? []).filter((e) => `${e.name} ${e.command} ${e.source}`.toLowerCase().includes(q))
    .filter((e) => sourceFilter === 'all' || e.source === sourceFilter)
    .filter((e) => stateFilter === 'all' || (stateFilter === 'enabled' ? e.enabled : !e.enabled));

  const applyChange = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = await api.setStartupEnabled(confirm.entry.id, confirm.enabled);
      setMessage(r.message); setConfirm(null); await reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const restore = async (entry: StartupEntry) => {
    try { const r = await api.restoreStartupEntry(entry.id); setMessage(r.message); await reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Startup Manager</h1><p className="module-subtitle">Applications configured to launch at sign-in</p></div>
        <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button>
      </div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="notice">Entries are never silently deleted. Disabling records the previous configuration so it can be restored.</div>
      <div className="toolbar">
        <div className="search-box" style={{ width: 260 }}><Search size={15} /><input type="search" placeholder="Search startup entries…" aria-label="Search startup entries" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select label="Source" value={sourceFilter} onChange={setSourceFilter} options={[
          { value: 'all', label: 'All sources' }, { value: 'Run key', label: 'Run key' },
          { value: 'Startup folder', label: 'Startup folder' }, { value: 'XDG Autostart', label: 'XDG Autostart' },
          { value: 'LaunchAgent/LaunchDaemon', label: 'Launch agents' },
        ]} />
        <Select label="State" value={stateFilter} onChange={setStateFilter} options={[
          { value: 'all', label: 'All states' }, { value: 'enabled', label: 'Enabled' }, { value: 'disabled', label: 'Disabled' },
        ]} />
        <span className="kpi-sub">{rows.length} entries</span>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState message="No startup entries found." /> : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Name</th><th>Source</th><th>Scope</th><th>Command</th><th>Enabled</th><th /></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{e.name}</td>
                  <td><Badge tone="muted">{e.source}</Badge></td>
                  <td>{e.scope}</td>
                  <td className="mono" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.command}</td>
                  <td>
                    {e.canDisable
                      ? <Switch checked={e.enabled} label={`Toggle ${e.name}`} onChange={(v) => setConfirm({ entry: e, enabled: v })} />
                      : <Badge tone="muted">{e.enabled ? 'Enabled' : 'Disabled'}</Badge>}
                  </td>
                  <td><div className="row-actions">
                    <button className="btn sm ghost" onClick={() => setSelected(e)}>Details</button>
                    {!e.enabled && <button className="btn sm" onClick={() => restore(e)}>Restore</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <Dialog title={`Startup entry — ${selected.name}`} confirmLabel="Close" onConfirm={() => setSelected(null)} onClose={() => setSelected(null)}>
          <dl className="detail-list">
            <dt>Location</dt><dd>{selected.location}</dd>
            <dt>Source</dt><dd>{selected.source}</dd>
            <dt>Scope</dt><dd>{selected.scope}</dd>
            <dt>Command</dt><dd>{selected.command}</dd>
            <dt>Enabled</dt><dd>{String(selected.enabled)}</dd>
            <dt>Can disable</dt><dd>{String(selected.canDisable)}</dd>
            <dt>Details</dt><dd><SupportValue state={selected.details} /></dd>
          </dl>
        </Dialog>
      )}
      {confirm && (
        <Dialog title={confirm.enabled ? 'Enable startup entry' : 'Disable startup entry'} confirmLabel={confirm.enabled ? 'Enable' : 'Disable'} busy={busy} onClose={() => setConfirm(null)} onConfirm={applyChange}>
          <p>{confirm.enabled ? 'Enable' : 'Disable'} <strong>{confirm.entry.name}</strong> at sign-in?</p>
          <p className="kpi-sub">The previous configuration is recorded and can be restored from this page.</p>
        </Dialog>
      )}
    </div>
  );
}
