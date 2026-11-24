import { useEffect, useState } from 'react';
import { Download, Database, Info, X } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, ErrorState, Loading, Select, Switch } from '@/components/ui';
import type { AppSettings, AuditEntry } from '@/lib/types';

export default function Settings({ version, onSettingsChanged }: {
  version: string;
  onSettingsChanged: (s: AppSettings) => void;
}) {
  const { data, error, loading, reload, setData } = useAsync(() => api.getSettings(), []);
  const audit = useAsync(() => api.getAuditLog(50), []);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dbPath, setDbPath] = useState('');

  useEffect(() => { if (data) setDbPath(data.databasePath); }, [data]);

  const patch = (partial: Partial<AppSettings>) => {
    if (!data) return;
    const next = { ...data, ...partial };
    setData(next);
    onSettingsChanged(next);
    void api.updateSettings(next).catch((e) => setMessage(e instanceof Error ? e.message : String(e)));
  };

  const backup = async () => {
    setBusy(true);
    try { const r = await api.backupDatabase(dbPath + '.backup'); setMessage(r.message); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    setBusy(true);
    try { const r = await api.restoreDatabase(dbPath + '.backup'); setMessage(r.message); await reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const reset = async () => {
    setBusy(true);
    try {
      const r = await api.resetSettings();
      setMessage(r.message);
      await reload();
      onSettingsChanged(await api.getSettings());
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const exportData = async () => {
    setBusy(true);
    try { const r = await api.exportData('syspilot-export.json'); setMessage(r.message); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const s = data!;

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Settings & Application Control</h1><p className="module-subtitle">Preferences, privacy, data and permissions</p></div><Badge tone="muted">v{version}</Badge></div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}

      <div className="grid grid-2">
        <Card title="General">
          <div className="detail-list" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center', rowGap: 'var(--space-4)' }}>
            <span>Theme</span>
            <Select label="Theme" value={s.theme} onChange={(v) => patch({ theme: v as AppSettings['theme'] })} options={[
              { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' },
            ]} />
            <span>High contrast</span><Switch checked={s.highContrast} label="High contrast" onChange={(v) => patch({ highContrast: v })} />
            <span>Notifications</span><Switch checked={s.notificationsEnabled} label="Notifications" onChange={(v) => patch({ notificationsEnabled: v })} />
            <span>Start on sign-in</span><Switch checked={s.startOnBoot} label="Start on sign-in" onChange={(v) => patch({ startOnBoot: v })} />
          </div>
        </Card>

        <Card title="Monitoring">
          <div className="detail-list" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center', rowGap: 'var(--space-4)' }}>
            <span>Refresh interval</span>
            <Select label="Refresh interval" value={String(s.refreshIntervalMs)} onChange={(v) => patch({ refreshIntervalMs: Number(v) })} options={[
              { value: '250', label: '250 ms' }, { value: '500', label: '500 ms' },
              { value: '1000', label: '1 second' }, { value: '2000', label: '2 seconds' },
              { value: '5000', label: '5 seconds' }, { value: '10000', label: '10 seconds' },
              { value: '30000', label: '30 seconds' }, { value: '60000', label: '1 minute' },
            ]} />
            <span>Pause monitoring</span><Switch checked={s.monitoringPaused} label="Pause monitoring" onChange={(v) => patch({ monitoringPaused: v })} />
          </div>
          <p className="kpi-sub" style={{ marginTop: 'var(--space-4)' }}>Only active modules poll. Pausing stops all background metric collection.</p>
        </Card>

        <Card title="Privacy">
          <div className="detail-list" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center' }}>
            <span>Anonymous diagnostics</span><Switch checked={s.privacyTelemetry} label="Anonymous diagnostics" onChange={(v) => patch({ privacyTelemetry: v })} />
          </div>
          <div className="notice" style={{ marginTop: 'var(--space-4)', marginBottom: 0 }}>SysPilot is local-first. No cloud account or paid API is required. Anonymous diagnostics are opt-in and never include personal files.</div>
        </Card>

        <Card title="Permissions & security">
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
            <Badge tone="success">Normal user privileges</Badge>
            <Badge tone="info">Native authorization for elevated actions</Badge>
            <Badge tone="muted">Local audit log enabled</Badge>
          </div>
          <p className="kpi-sub">Privileged operations are validated, authorized through the OS (UAC / Service Management / polkit), executed, and recorded. No administrator passwords are stored.</p>
        </Card>

        <Card title="Data & database">
          <div className="field"><label className="kpi-label" htmlFor="dbpath">Database location</label><input id="dbpath" type="text" value={dbPath} onChange={(e) => setDbPath(e.target.value)} style={{ width: '100%', marginTop: 6 }} /></div>
          <div className="field" style={{ marginTop: 'var(--space-4)' }}>
            <label className="kpi-label" htmlFor="gid">Google sign-in Client ID (optional)</label>
            <input id="gid" type="text" placeholder="Leave empty to disable sign-in" value={s.googleClientId ?? ''} onChange={(e) => patch({ googleClientId: e.target.value })} style={{ width: '100%', marginTop: 6 }} />
            <div className="kpi-sub" style={{ marginTop: 6 }}>Sign-in is optional. SysPilot works fully without it. Your ID is stored locally and used only to verify your Google sign-in.</div>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)', flexWrap: 'wrap' }}>
            <button className="btn" onClick={backup} disabled={busy}><Database size={14} /> Backup</button>
            <button className="btn" onClick={restore} disabled={busy}>Restore</button>
            <button className="btn" onClick={exportData} disabled={busy}><Download size={14} /> Export data</button>
            <button className="btn" onClick={reset} disabled={busy}>Restore defaults</button>
          </div>
          <p className="kpi-sub" style={{ marginTop: 'var(--space-4)' }}>The database includes integrity checking, versioned migrations and safe recovery after interrupted operations.</p>
        </Card>

        <Card title="About">
          <dl className="detail-list">
            <dt>Application</dt><dd>SysPilot</dd>
            <dt>Version</dt><dd>{version}</dd>
            <dt>License</dt><dd>See LICENSE</dd>
            <dt>Mode</dt><dd>Local single-device</dd>
          </dl>
          <div className="notice" style={{ marginTop: 'var(--space-4)', marginBottom: 0 }}><Info size={16} /> Built with Tauri 2, React, TypeScript and Rust. No mandatory cloud service.</div>
        </Card>
      </div>

      <Card title="Audit log" className="" >
        {audit.loading ? <Loading /> : audit.error ? <ErrorState message={audit.error} onRetry={audit.reload} /> : (audit.data ?? []).length === 0 ? <div className="empty">No privileged actions recorded yet.</div> : (
          <div className="table-wrap"><table className="data"><thead><tr><th>Time</th><th>Operation</th><th>Arguments</th><th>Result</th><th>Elevated</th><th>Success</th></tr></thead><tbody>
            {(audit.data as AuditEntry[]).map((a) => <tr key={a.id}>
              <td className="mono">{new Date(a.timestamp).toLocaleString()}</td>
              <td>{a.operation}</td><td className="mono">{a.arguments}</td><td>{a.result}</td>
              <td>{a.elevationUsed ? 'Yes' : 'No'}</td>
              <td><Badge tone={a.success ? 'success' : 'danger'}>{a.success ? 'Success' : 'Failed'}</Badge></td>
            </tr>)}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
