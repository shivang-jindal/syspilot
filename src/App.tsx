import { useCallback, useEffect, useState } from 'react';
import { Sidebar, TopBar, NAV_ITEMS } from '@/components/layout';
import { api } from '@/lib/ipc';
import { Loading } from '@/components/ui';
import type { AppSettings, SystemInformation } from '@/lib/types';

import CommandCenter from '@/modules/CommandCenter';
import Health from '@/modules/Health';
import Timeline from '@/modules/Timeline';
import Snapshots from '@/modules/Snapshots';
import Guide from '@/modules/Guide';
import Cleaner from '@/modules/Cleaner';
import Digest from '@/modules/Digest';
import Advisor from '@/modules/Advisor';
import Budgets from '@/modules/Budgets';
import Processes from '@/modules/Processes';
import Startup from '@/modules/Startup';
import Services from '@/modules/Services';
import Applications from '@/modules/Applications';
import Storage from '@/modules/Storage';
import Hardware from '@/modules/Hardware';
import Network from '@/modules/Network';
import Updates from '@/modules/Updates';
import Security from '@/modules/Security';
import Privacy from '@/modules/Privacy';
import Diagnostics from '@/modules/Diagnostics';
import Automation from '@/modules/Automation';
import Settings from '@/modules/Settings';
import Account from '@/modules/Account';
import SignIn from '@/modules/SignIn';
import NotificationsPanel from '@/components/Notifications';
import CommandPalette from '@/components/CommandPalette';
import { initAuth } from '@/lib/firebase';
import type { AuthUser } from '@/lib/firebase';

const VERSION = '0.1.0';

export default function App() {
  const [active, setActive] = useState('command');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [system, setSystem] = useState<SystemInformation | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [fatal, setFatal] = useState<string | null>(null);
  // undefined = checking session, null = signed out, user = signed in.
  const [authUser, setAuthUser] = useState<AuthUser | null | undefined>(undefined);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: number; read: boolean }[]>([]);

  // Mandatory gate: nothing else is rendered until Firebase confirms a session.
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void initAuth((user) => { if (active) setAuthUser(user); }).then((u) => { unsubscribe = u; });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([api.getSettings(), api.getSystemInformation()])
      .then(([s, sys]) => { if (alive) { setSettings(s); setSystem(sys); } })
      .catch((e) => { if (alive) setFatal(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const handler = (e: Event) => setActive((e as CustomEvent<string>).detail);
    window.addEventListener('syspilot:navigate', handler);
    return () => window.removeEventListener('syspilot:navigate', handler);
  }, []);

  const applyTheme = useCallback((s: AppSettings) => {
    const theme = s.theme === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : s.theme;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-contrast', s.highContrast ? 'high' : 'normal');
  }, []);

  useEffect(() => { if (settings) applyTheme(settings); }, [settings, applyTheme]);

  // Keyboard shortcuts: Ctrl/Cmd+K focuses global search, ? opens the Guide.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === '?' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        setActive('guide');
      }
    };
    const openNotes = () => setNotificationsOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('syspilot:notifications', openNotes);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('syspilot:notifications', openNotes);
    };
  }, []);

  useEffect(() => {
    if (!authUser) return;
    let active = true;
    const refresh = async () => {
      try {
        await api.refreshNotifications();
        const list = await api.getNotifications(50);
        if (active) setNotifications(list);
      } catch { /* notifications are advisory */ }
    };
    void refresh();
    const id = window.setInterval(refresh, 60_000);
    return () => { active = false; window.clearInterval(id); };
  }, [authUser]);

  if (authUser === undefined) {
    return <div className="signin-screen"><div className="spinner" /><div className="kpi-sub">Checking your session…</div></div>;
  }
  if (authUser === null) {
    return <SignIn onSignedIn={setAuthUser} />;
  }

  if (fatal) {
    return <div className="app-shell"><div className="main"><div className="error-state" role="alert"><h2>Unable to start SysPilot</h2><p>{fatal}</p><p className="kpi-sub">This is a desktop application. Launch it with <code>npm run tauri dev</code> so the Rust command layer is available.</p></div></div></div>;
  }
  if (!settings) return <div className="app-shell"><div className="main"><Loading label="Initializing SysPilot…" /></div></div>;

  const title = NAV_ITEMS.find((n) => n.id === active)?.label ?? 'Command Center';
  const common = { globalSearch };

  const patchSettings = (partial: Partial<AppSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    void api.updateSettings(next).catch((e) => console.error('Failed to save settings', e));
  };

  const view = () => {
    switch (active) {
      case 'command': return <CommandCenter refreshIntervalMs={settings.refreshIntervalMs} paused={settings.monitoringPaused} onRefreshChange={(ms) => patchSettings({ refreshIntervalMs: ms })} />;
      case 'health': return <Health />;
      case 'digest': return <Digest />;
      case 'advisor': return <Advisor />;
      case 'budgets': return <Budgets />;
      case 'timeline': return <Timeline />;
      case 'snapshots': return <Snapshots />;
      case 'guide': return <Guide />;
      case 'cleaner': return <Cleaner />;
      case 'processes': return <Processes {...common} />;
      case 'startup': return <Startup {...common} />;
      case 'services': return <Services {...common} />;
      case 'applications': return <Applications {...common} />;
      case 'storage': return <Storage />;
      case 'hardware': return <Hardware />;
      case 'network': return <Network />;
      case 'updates': return <Updates />;
      case 'security': return <Security />;
      case 'privacy': return <Privacy />;
      case 'diagnostics': return <Diagnostics />;
      case 'automation': return <Automation />;
      case 'account': return <Account />;
      case 'settings': return <Settings version={VERSION} onSettingsChanged={(s) => { setSettings(s); applyTheme(s); }} />;
      default: return <CommandCenter refreshIntervalMs={settings.refreshIntervalMs} paused={settings.monitoringPaused} onRefreshChange={(ms) => patchSettings({ refreshIntervalMs: ms })} />;
    }
  };

  const toggleTheme = () => {
    const next = { ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' as AppSettings['theme'] };
    setSettings(next); applyTheme(next);
    void api.updateSettings(next);
  };
  const togglePause = () => {
    const next = { ...settings, monitoringPaused: !settings.monitoringPaused };
    setSettings(next);
    void api.updateSettings(next);
  };

  return (
    <div className="app-shell">
      <Sidebar active={active} onSelect={setActive} version={VERSION} />
      <div className="main">
        <TopBar
          title={title}
          system={system}
          settings={settings}
          globalSearch={globalSearch}
          onGlobalSearch={setGlobalSearch}
          onToggleTheme={toggleTheme}
          onTogglePause={togglePause}
          onToggleNotifications={() => setNotificationsOpen((v) => !v)}
          unread={notifications.filter((n) => !n.read).length}
        />
        <main className="workspace">{view()}</main>
        {notificationsOpen && <NotificationsPanel onClose={() => setNotificationsOpen(false)} />}
        {paletteOpen && (
          <CommandPalette
            onClose={() => setPaletteOpen(false)}
            onNavigate={(id) => setActive(id)}
            onTheme={toggleTheme}
            onPause={togglePause}
          />
        )}
      </div>
    </div>
  );
}
