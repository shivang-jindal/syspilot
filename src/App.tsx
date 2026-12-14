import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Sidebar, TopBar, NAV_ITEMS } from '@/components/layout';
import { api } from '@/lib/ipc';
import { Loading } from '@/components/ui';
import type { AppSettings, SystemInformation } from '@/lib/types';

const CommandCenter = lazy(() => import('@/modules/CommandCenter'));
const Health = lazy(() => import('@/modules/Health'));
const Timeline = lazy(() => import('@/modules/Timeline'));
const Snapshots = lazy(() => import('@/modules/Snapshots'));
const Guide = lazy(() => import('@/modules/Guide'));
const Cleaner = lazy(() => import('@/modules/Cleaner'));
const Digest = lazy(() => import('@/modules/Digest'));
const Advisor = lazy(() => import('@/modules/Advisor'));
const Budgets = lazy(() => import('@/modules/Budgets'));
const Processes = lazy(() => import('@/modules/Processes'));
const Startup = lazy(() => import('@/modules/Startup'));
const Services = lazy(() => import('@/modules/Services'));
const Applications = lazy(() => import('@/modules/Applications'));
const Storage = lazy(() => import('@/modules/Storage'));
const Hardware = lazy(() => import('@/modules/Hardware'));
const Network = lazy(() => import('@/modules/Network'));
const Updates = lazy(() => import('@/modules/Updates'));
const Security = lazy(() => import('@/modules/Security'));
const Privacy = lazy(() => import('@/modules/Privacy'));
const Diagnostics = lazy(() => import('@/modules/Diagnostics'));
const Automation = lazy(() => import('@/modules/Automation'));
const Settings = lazy(() => import('@/modules/Settings'));
const Account = lazy(() => import('@/modules/Account'));
import SignIn from '@/modules/SignIn';
import NotificationsPanel from '@/components/Notifications';
import CommandPalette from '@/components/CommandPalette';
import { initAuth } from '@/lib/firebase';
import type { AuthUser } from '@/lib/firebase';
import { isPreviewMode } from '@/lib/preview';
import { previewLimitations } from '@/lib/liveSpecs';

const VERSION = '0.1.0';

export default function App() {
  const [active, setActive] = useState('command');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [system, setSystem] = useState<SystemInformation | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [fatal, setFatal] = useState<string | null>(null);
  // undefined = checking session, null = signed out, user = signed in.
  const [authUser, setAuthUser] = useState<AuthUser | null | undefined>(undefined);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: number; read: boolean }[]>([]);

  // Mandatory gate: nothing else is rendered until Firebase confirms a session.
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void initAuth((user) => { if (active) setAuthUser(user); })
      .then((u) => { unsubscribe = u; })
      .catch((e) => { if (active) setAuthError(e instanceof Error ? e.message : String(e)); });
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
    if (authError) {
      return <div className="app-shell"><div className="main"><div className="error-state" role="alert"><h2>Sign-in could not start</h2><p>{authError}</p><p className="kpi-sub">Check your internet connection and the Firebase configuration, then restart SysPilot.</p></div></div></div>;
    }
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
    // Resolve "system" to the theme actually on screen before flipping it,
    // otherwise the first click can appear to do nothing.
    const current = settings.theme === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : settings.theme;
    const next = { ...settings, theme: (current === 'dark' ? 'light' : 'dark') as AppSettings['theme'] };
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
        <main className="workspace">
          {isPreviewMode() && (
            <div className="notice warning" style={{ marginBottom: 'var(--space-4)' }}>
              <strong>Browser preview — not the native app.</strong>{' '}
              {previewLimitations.map((line) => <div key={line}>{line}</div>)}
            </div>
          )}
          <Suspense fallback={<Loading label="Loading module..." />}>
            {view()}
          </Suspense>
        </main>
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
