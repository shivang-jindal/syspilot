import { useMemo, useState } from 'react';
import { RefreshCw, X, Lock, RotateCcw, Lightbulb, Info } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, Dialog, EmptyState, ErrorState, Loading, Select, SupportValue, Switch } from '@/components/ui';
import type { PrivacyControl } from '@/lib/types';

const recLabel = (r: PrivacyControl['recommendation']) =>
  r === 'privacyFirst' ? 'Best for privacy' : r === 'balanced' ? 'Balanced' : 'Convenience';

export default function Privacy() {
  const { data, error, loading, reload } = useAsync(() => api.getPrivacyControls(), []);
  const [category, setCategory] = useState('all');
  const [recommendation, setRecommendation] = useState('all');
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState<{ control: PrivacyControl; enable: boolean } | null>(null);
  const [preset, setPreset] = useState<'balanced' | 'privacyFirst' | null>(null);
  const [presetBusy, setPresetBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const categories = useMemo(() => [...new Set((data ?? []).map((c) => c.category))], [data]);
  const rows = (data ?? []).filter((c) =>
    (category === 'all' || c.category === category) &&
    (recommendation === 'all' || c.recommendation === recommendation) &&
    `${c.title} ${c.whatItIs}`.toLowerCase().includes(search.toLowerCase()),
  );
  const groups = categories.map((cat) => ({ cat, items: rows.filter((c) => c.category === cat) })).filter((g) => g.items.length > 0);

  const apply = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = await api.setPrivacyControl(confirm.control.id, confirm.enable);
      setMessage(r.message); setConfirm(null); await reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  // Never re-write an already-protected setting: each write overwrites the
  // saved "before" value, which would stop Restore from returning to the
  // original Windows default after a repeated preset.
  const isProtectionOn = (c: PrivacyControl) =>
    c.currentState.status === 'available' && c.currentState.value.startsWith('ON — privacy protection is active');

  const presetTargets = (data ?? []).filter((c) => !c.requiresElevation && !isProtectionOn(c) && (
    preset === 'privacyFirst' ? c.recommendation === 'privacyFirst'
      : ['privacyFirst', 'balanced'].includes(c.recommendation)
  ));

  const applyPreset = async () => {
    setPresetBusy(true);
    let done = 0;
    try {
      for (const c of presetTargets) {
        try { const r = await api.setPrivacyControl(c.id, true); if (r.success) done++; } catch { /* continue */ }
      }
      setMessage(`${done} privacy setting(s) applied. Admin-only and already-protected settings were skipped.`);
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setPreset(null);
      setPresetBusy(false);
    }
  };

  const restore = async (c: PrivacyControl) => {
    try { const r = await api.restorePrivacyControl(c.id); setMessage(r.message); await reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div>
      <div className="module-header">
        <div>
          <h1 className="module-title">Privacy Center</h1>
          <p className="module-subtitle">Plain-English controls for what Windows shares about you</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button className="btn" onClick={() => setPreset('balanced')}>Balanced preset</button>
          <button className="btn" onClick={() => setPreset('privacyFirst')}>Privacy-first preset</button>
          <button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh status</button>
        </div>
      </div>

      <div className="notice">
        <Info size={16} style={{ flex: 'none', marginTop: 2 }} />
        <div>
          These options are inspired by the categories in O&amp;O ShutUp10++, explained in everyday words.
          <strong> Every change is reversible</strong> and saved before it is applied. SysPilot never turns off
          security protection — no firewall, antivirus, encryption, SmartScreen or security updates are touched here.
          Hover over any switch for a plain-English explanation of exactly what it will do.
        </div>
      </div>

      <Card title="About O&amp;O ShutUp10++ and what these buttons do">
        <p style={{ margin: '0 0 var(--space-3)', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          ShutUp10 is a free Windows tool that turns privacy and convenience features on or off. SysPilot does not
          include that tool. Instead, it uses the same idea with its own plain-English explanations and a smaller,
          safer set of settings. Every choice is yours and can be undone.
        </p>
        <div className="explain-grid">
          <div className="explain-box on">
            <div className="explain-title">When you press ON (Privacy ON)</div>
            <div>
              Windows stops or reduces that particular data-sharing or convenience feature. For example, if you turn
              ON "Stop web search", your typed searches stay on this PC and web results disappear. If a feature stops
              working, press OFF to get it back. Nothing is deleted and no security protection is disabled.
            </div>
          </div>
          <div className="explain-box off">
            <div className="explain-title">When you press OFF (Windows normal)</div>
            <div>
              Windows goes back to its usual behaviour for that one setting — for example, web search results return.
              SysPilot saves the value it found before you changed anything, so the Restore button can always undo it.
            </div>
          </div>
        </div>
        <p className="kpi-sub" style={{ marginTop: 'var(--space-3)' }}>
          Admin-marked settings are shown but not changed here, because they affect everyone on the PC and need proper
          authorisation. Security options such as firewall, antivirus and updates are deliberately not included.
        </p>
      </Card>

      <div style={{ height: 'var(--space-4)' }} />
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}

      <div className="toolbar">
        <div className="search-box" style={{ width: 250 }}>
          <SearchIcon />
          <input type="search" placeholder="Search privacy settings…" aria-label="Search privacy settings" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select label="Category" value={category} onChange={setCategory} options={[
          { value: 'all', label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c })),
        ]} />
        <Select label="Recommendation" value={recommendation} onChange={setRecommendation} options={[
          { value: 'all', label: 'All recommendations' },
          { value: 'privacyFirst', label: 'Best for privacy' },
          { value: 'balanced', label: 'Balanced' },
          { value: 'convenience', label: 'Convenience' },
        ]} />
        <span className="kpi-sub">{rows.length} settings</span>
        <span className="legend"><i className="rec-dot privacyFirst" /> best for privacy <i className="rec-dot balanced" /> balanced <i className="rec-dot convenience" /> convenience</span>
      </div>

      {loading && !data ? <Loading label="Reading Windows privacy settings…" /> : error ? <ErrorState message={error} onRetry={reload} /> : rows.length === 0 ? (
        <EmptyState message="No privacy settings match your filters." />
      ) : (
        <div className="privacy-list">
          {groups.map((g) => (
            <section className="privacy-group" key={g.cat}>
              <h2 className="privacy-group-title">{g.cat} <span>{g.items.length}</span></h2>
              {g.items.map((c) => (
                <PrivacyRow
                  key={c.id}
                  control={c}
                  onToggle={(enable) => {
                    if (c.requiresElevation) { setMessage('This setting needs administrator rights and is read-only here.'); return; }
                    setConfirm({ control: c, enable });
                  }}
                  onRestore={() => restore(c)}
                />
              ))}
            </section>
          ))}
        </div>
      )}

      {confirm && (
        <Dialog
          title={confirm.enable ? 'Turn on this privacy protection?' : 'Return to normal Windows behaviour?'}
          confirmLabel={confirm.enable ? 'Turn ON' : 'Turn OFF'}
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={apply}
        >
          <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{confirm.control.title}</p>
          <p>{confirm.enable ? confirm.control.whenOn : confirm.control.whenOff}</p>
          <div className="explain-box" style={{ marginTop: 'var(--space-3)' }}>
            <div className="explain-title">What actually happens</div>
            <div>SysPilot saves the current value first, so you can undo this with the Restore button. Only this one setting changes. No security protection is disabled.</div>
          </div>
          <p className="kpi-sub" style={{ marginTop: 'var(--space-3)' }}>Applies to: {confirm.control.scope}.</p>
        </Dialog>
      )}

      {preset && (
        <Dialog
          title={preset === 'privacyFirst' ? 'Apply the privacy-first preset?' : 'Apply the balanced preset?'}
          confirmLabel="Apply preset"
          busy={presetBusy}
          onClose={() => setPreset(null)}
          onConfirm={applyPreset}
        >
          <p><strong>{presetTargets.length}</strong> setting(s) will be turned ON. Admin-only settings are skipped, and no security protection is touched.</p>
          <p className="kpi-sub">Every change is saved first, so the Restore button can undo it. You can fine-tune individual settings afterwards.</p>
        </Dialog>
      )}
    </div>
  );
}

function PrivacyRow({ control, onToggle, onRestore }: {
  control: PrivacyControl;
  onToggle: (enable: boolean) => void;
  onRestore: () => void;
}) {
  const [pinned, setPinned] = useState(false);
  const on = control.currentState.status === 'available' && control.currentState.value.startsWith('ON');

  return (
    <div className={`privacy-row ${pinned ? 'pinned' : ''}`}>
      <div className="privacy-row-main">
        <span className={`rec-dot ${control.recommendation}`} title={recLabel(control.recommendation)} />
        <div className="privacy-row-title">
          <div className="privacy-row-name">{control.title}</div>
        </div>
        <div className="privacy-row-flags">
          {control.requiresElevation && <Badge tone="muted"><Lock size={11} /> Admin</Badge>}
          <span className="privacy-row-state"><SupportValue state={control.currentState} /></span>
        </div>
        <button className="btn sm ghost" title="Restore the value SysPilot found" onClick={onRestore}><RotateCcw size={12} /></button>
        <div className="onoff-buttons">
          <button className={`btn sm ${on ? 'primary' : ''}`} disabled={control.requiresElevation || on} onClick={() => onToggle(true)}>ON — privacy</button>
          <button className={`btn sm ${!on ? 'primary' : ''}`} disabled={control.requiresElevation || !on} onClick={() => onToggle(false)}>OFF — default</button>
        </div>
        <div className="privacy-toggle">
          <span className="kpi-sub">Privacy ON</span>
          <Switch checked={on} label={`Privacy protection for ${control.title}`} onChange={onToggle} />
        </div>
      </div>

      <div className="privacy-row-detail">
        <div className="detail-cell">
          <div className="detail-label">WHAT THIS SETTING IS</div>
          <div className="detail-body">{control.whatItIs}</div>
        </div>
        <div className="detail-cell on">
          <div className="detail-label">IF YOU PRESS ON — PRIVACY PROTECTION</div>
          <div className="detail-body">{control.whenOn}</div>
        </div>
        <div className="detail-cell off">
          <div className="detail-label">IF YOU PRESS OFF — NORMAL WINDOWS</div>
          <div className="detail-body">{control.whenOff}</div>
        </div>
        <button className="expander" onClick={() => setPinned((v) => !v)} aria-expanded={pinned}>
          <Lightbulb size={13} /> {pinned ? 'Hide why this matters' : 'Why does this matter?'}
        </button>
        {pinned && (
          <div className="explain-detail">
            <div style={{ marginBottom: 6 }}>{control.whyItMatters}</div>
            <div className="mono" style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>
              Applies to: {control.scope} · {control.settingKey} · reversible with Restore
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SearchIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
}
