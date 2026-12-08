import { useState } from 'react';
import { BookOpen, Search, CheckCircle2, Lock, Ban, HelpCircle, Eye } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { EmptyState, ErrorState, Loading } from '@/components/ui';
import { EXPLANATIONS } from '@/lib/explanations';
import { SHUTUP10_CATALOGUE } from '@/lib/shutup10Catalogue';
import type { CapabilityLevel } from '@/lib/types';

const MODULE_DOCS: Array<[string, string]> = [
  ['Command Center', 'A live snapshot of CPU, memory, network, disk activity and uptime, with charts you can pause or slow down.'],
  ['Health Score', 'A 0–100 guide built from real signals, with every contributing factor explained in plain words. It never changes settings.'],
  ['Daily Digest', 'A short written briefing about your computer today — what is busy, what needs attention and what changed.'],
  ['Processes', 'The programs currently running. You can search, sort and end a process, but protected system processes cannot be stopped.'],
  ['Startup', 'Programs configured to launch when you sign in. You can disable an entry without deleting it, and restore it later.'],
  ['Services', 'Background Windows services. Critical services are protected; any control action needs authorisation and is logged.'],
  ['Applications', 'Installed software from the native sources, with update status and native uninstall options.'],
  ['Storage', 'Drive space, large files, duplicate files and safe scan tools. Nothing is deleted automatically.'],
  ['Hardware', 'CPU, memory, storage, graphics, battery and sensor information the operating system actually provides.'],
  ['Network', 'Interfaces, addresses, DNS, ping latency and an optional bandwidth test. No traffic capture or network scanning.'],
  ['Updates', 'Update history and native update status. SysPilot never installs updates or restarts your device.'],
  ['Security', 'Read-only protection signals. Unknown means unknown — never a pass.'],
  ['Privacy', 'ShutUp10-style privacy choices with plain-language ON/OFF explanations, backups and an audit trail.'],
  ['Change Timeline', 'A local history of management actions, with dates, results and filters.'],
  ['Snapshots', 'Named rollback points for your settings, privacy choices and startup states.'],
  ['Space Cleaner', 'Safe junk-file preview and disk insight. Cleaning sends files to the Recycle Bin so it can be undone.'],
  ['Guide & Support', 'This page: plain explanations, capability status, what is stored, and what every module does.'],
  ['Setup Advisor', 'Five everyday questions that suggest privacy settings. Nothing changes until you confirm.'],
  ['Performance Budgets', 'Your own CPU, memory and network limits, with in-app warnings when they are crossed.'],
  ['Diagnostics', 'Local events and available OS event information, with filters, grouping and an exportable report.'],
  ['Automation', 'Predefined local maintenance tasks with history. No arbitrary command execution.'],
  ['Account', 'The required Google session that unlocks SysPilot. Signing out locks the workspace again.'],
  ['Settings', 'Theme, monitoring, privacy, data export/backup and application information.'],
];

const levelInfo: Record<CapabilityLevel, { label: string; tone: string; icon: typeof CheckCircle2; plain: string }> = {
  available: { label: 'Available', tone: 'success', icon: CheckCircle2, plain: 'Works on this device.' },
  readOnly: { label: 'Read-only', tone: 'info', icon: Eye, plain: 'SysPilot can look at it but will not change it.' },
  privileged: { label: 'Needs approval', tone: 'warning', icon: Lock, plain: 'Changing this needs your approval through Windows.' },
  unsupported: { label: 'Unsupported', tone: 'muted', icon: Ban, plain: 'This device or operating system does not offer it.' },
  notDetected: { label: 'Not detected', tone: 'muted', icon: HelpCircle, plain: 'SysPilot could not detect whether this is available.' },
};

export default function Guide() {
  const caps = useAsync(() => api.getCapabilities(), []);
  const [tab, setTab] = useState<'guide' | 'support' | 'ledger' | 'modules' | 'shutup10'>('guide');
  const [search, setSearch] = useState('');

  const entries = Object.entries(EXPLANATIONS).filter(([, v]) =>
    `${v.title} ${v.plain} ${v.why}`.toLowerCase().includes(search.toLowerCase()),
  );
  const capabilities = (caps.data?.capabilities ?? []).filter((c) =>
    `${c.id} ${c.description}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Guide & Support</h1><p className="module-subtitle">Plain explanations and what this device actually supports</p></div>
      </div>
      <div className="notice"><BookOpen size={16} style={{ flex: 'none', marginTop: 2 }} />SysPilot shows <strong>unsupported</strong> and <strong>unavailable</strong> states instead of invented numbers. This page tells you what everything means and what is possible here.</div>

      <div className="tabs">
        <button className={`tab ${tab === 'guide' ? 'active' : ''}`} onClick={() => setTab('guide')}>Plain-language guide</button>
        <button className={`tab ${tab === 'support' ? 'active' : ''}`} onClick={() => setTab('support')}>What this device supports</button>
        <button className={`tab ${tab === 'ledger' ? 'active' : ''}`} onClick={() => setTab('ledger')}>Data ledger</button>
        <button className={`tab ${tab === 'modules' ? 'active' : ''}`} onClick={() => setTab('modules')}>Modules</button>
        <button className={`tab ${tab === 'shutup10' ? 'active' : ''}`} onClick={() => setTab('shutup10')}>ShutUp10 catalogue</button>
      </div>

      <div className="toolbar">
        <div className="search-box" style={{ width: 300 }}><Search size={15} /><input type="search" placeholder="Search explanations…" aria-label="Search guide" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      </div>

      {tab === 'guide' ? (
        entries.length === 0 ? <EmptyState message="No explanation matches your search." /> : (
          <div className="grid grid-2">
            {entries.map(([id, e]) => (
              <div className="card" key={id}>
                <h3 style={{ margin: '0 0 var(--space-3)', fontSize: 14 }}>{e.title}</h3>
                <dl className="detail-list" style={{ gridTemplateColumns: '1fr' }}>
                  <dd style={{ fontFamily: 'inherit', whiteSpace: 'normal' }}>{e.plain}</dd>
                  <dt style={{ marginTop: 6 }}>Why it matters</dt>
                  <dd style={{ fontFamily: 'inherit', whiteSpace: 'normal' }}>{e.why}</dd>
                  <dt style={{ marginTop: 6 }}>Good sign</dt>
                  <dd style={{ fontFamily: 'inherit', whiteSpace: 'normal', color: 'var(--success)' }}>{e.good}</dd>
                  <dt style={{ marginTop: 6 }}>Warning sign</dt>
                  <dd style={{ fontFamily: 'inherit', whiteSpace: 'normal', color: 'var(--warning)' }}>{e.bad}</dd>
                </dl>
              </div>
            ))}
          </div>
        )
      ) : tab === 'shutup10' ? (
        <div>
          <div className="notice">
            These are the <strong>112 real setting identifiers</strong> extracted from the official O&amp;O ShutUp10++
            engine assembly. SysPilot implements the safe, documented subset as working toggles in the Privacy Center;
            security-weakening options (Defender, SmartScreen, UAC and update installation) are deliberately excluded.
            This catalogue is shown so nothing is hidden or invented.
          </div>
          <div className="grid grid-2">
            {Object.entries(SHUTUP10_CATALOGUE)
              .filter(([group, names]) => group.toLowerCase().includes(search.toLowerCase()) || names.some((n) => n.toLowerCase().includes(search.toLowerCase())))
              .map(([group, names]) => (
                <div className="card" key={group}>
                  <h3 style={{ margin: '0 0 var(--space-3)', fontSize: 13 }}>{group} <span className="kpi-sub">({names.length})</span></h3>
                  <div style={{ display: 'grid', gap: 3 }}>
                    {names.map((name) => <div key={name} className="mono" style={{ color: 'var(--text-secondary)' }}>{name}</div>)}
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : tab === 'modules' ? (
        <div className="grid grid-2">
          {MODULE_DOCS.filter(([title]) => title.toLowerCase().includes(search.toLowerCase())).map(([title, desc]) => (
            <div className="card" key={title}>
              <h3 style={{ margin: '0 0 var(--space-3)', fontSize: 13 }}>{title}</h3>
              <p className="kpi-sub" style={{ whiteSpace: 'normal', margin: 0 }}>{desc}</p>
            </div>
          ))}
        </div>
      ) : tab === 'ledger' ? (
        <div className="table-wrap"><table className="data"><thead><tr><th>What is stored</th><th>Why</th><th>Where</th><th>Kept for</th></tr></thead><tbody>
          <tr><td>Preferences (theme, refresh rate)</td><td>So the app opens the way you left it</td><td className="mono">SQLite · app data folder</td><td>Until changed</td></tr>
          <tr><td>Performance samples</td><td>To draw the historical charts</td><td className="mono">SQLite · capped at 5,000 rows</td><td>Bounded, never endless</td></tr>
          <tr><td>Inventory snapshots</td><td>Apps, services, startup entries</td><td className="mono">SQLite · latest observation only</td><td>Last seen</td></tr>
          <tr><td>Audit log</td><td>To show what changed and when</td><td className="mono">SQLite · local</td><td>Until cleared</td></tr>
          <tr><td>Privacy backups</td><td>So a privacy change can be undone</td><td className="mono">privacy_backups.json</td><td>Until overwritten</td></tr>
          <tr><td>Named snapshots</td><td>Your own rollback points</td><td className="mono">snapshots/*.json</td><td>Until you delete them</td></tr>
          <tr><td>Performance budgets</td><td>Your own limits</td><td className="mono">This browser profile</td><td>Until you delete them</td></tr>
        </tbody></table></div>
      ) : caps.loading ? <Loading /> : caps.error ? <ErrorState message={caps.error} onRetry={caps.reload} /> : capabilities.length === 0 ? <EmptyState message="No capabilities match your search." /> : (
        <div className="table-wrap"><table className="data"><thead><tr><th>Operation</th><th>Status</th><th>What that means</th><th>Approval</th></tr></thead><tbody>
          {capabilities.map((c) => {
            const info = levelInfo[c.level] ?? levelInfo.notDetected;
            const Icon = info.icon;
            return <tr key={c.id}>
              <td>{c.description}<div className="kpi-sub mono">{c.id}</div></td>
              <td><span className={`badge ${info.tone}`}><Icon size={11} /> {info.label}</span></td>
              <td className="kpi-sub">{info.plain}</td>
              <td>{c.requiresElevation ? 'Yes' : 'No'}</td>
            </tr>;
          })}
        </tbody></table></div>
      )}
    </div>
  );
}
