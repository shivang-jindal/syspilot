import type { ReactNode } from 'react';
import {
  Activity, Cpu, Rocket, Wrench, Package, HardDrive, CircuitBoard, Network,
  RefreshCw, ShieldCheck, FileText, Workflow, Settings, Search, Bell, Sun, Moon, Pause, Play, Eye,
  HeartPulse, History, BookOpen, Camera, Sparkles, BellRing, Trash2, UserRound,
} from 'lucide-react';
import type { AppSettings, SystemInformation } from '@/lib/types';

export interface NavEntry { id: string; label: string; icon: ReactNode; }

export const NAV_ITEMS: NavEntry[] = [
  { id: 'command', label: 'Command Center', icon: <Activity size={17} /> },
  { id: 'health', label: 'Health Score', icon: <HeartPulse size={17} /> },
  { id: 'digest', label: 'Daily Digest', icon: <FileText size={17} /> },
  { id: 'processes', label: 'Processes', icon: <Cpu size={17} /> },
  { id: 'startup', label: 'Startup', icon: <Rocket size={17} /> },
  { id: 'services', label: 'Services', icon: <Wrench size={17} /> },
  { id: 'applications', label: 'Applications', icon: <Package size={17} /> },
  { id: 'storage', label: 'Storage', icon: <HardDrive size={17} /> },
  { id: 'hardware', label: 'Hardware', icon: <CircuitBoard size={17} /> },
  { id: 'network', label: 'Network', icon: <Network size={17} /> },
  { id: 'updates', label: 'Updates', icon: <RefreshCw size={17} /> },
  { id: 'security', label: 'Security', icon: <ShieldCheck size={17} /> },
  { id: 'privacy', label: 'Privacy', icon: <Eye size={17} /> },
  { id: 'timeline', label: 'Change Timeline', icon: <History size={17} /> },
  { id: 'snapshots', label: 'Snapshots', icon: <Camera size={17} /> },
  { id: 'cleaner', label: 'Space Cleaner', icon: <Trash2 size={17} /> },
  { id: 'guide', label: 'Guide & Support', icon: <BookOpen size={17} /> },
  { id: 'advisor', label: 'Setup Advisor', icon: <Sparkles size={17} /> },
  { id: 'budgets', label: 'Performance Budgets', icon: <BellRing size={17} /> },
  { id: 'diagnostics', label: 'Diagnostics', icon: <FileText size={17} /> },
  { id: 'automation', label: 'Automation', icon: <Workflow size={17} /> },
  { id: 'account', label: 'Account', icon: <UserRound size={17} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={17} /> },
];

export function Sidebar({ active, onSelect, version }: {
  active: string; onSelect: (id: string) => void; version: string;
}) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="24" height="24" role="img" aria-label="SysPilot mark">
            <defs><path id="band" d="M32 8 L43 15 L35 29 L24 22 Z" fill="#22C55E" /></defs>
            <path d="M32 2 L59 17 V47 L32 62 L5 47 V17 Z" fill="#000000" stroke="#22C55E" stroke-width="2" />
            <use href="#band" /><use href="#band" transform="rotate(60 32 32)" />
            <use href="#band" transform="rotate(120 32 32)" /><use href="#band" transform="rotate(180 32 32)" />
            <use href="#band" transform="rotate(240 32 32)" /><use href="#band" transform="rotate(300 32 32)" />
            <circle cx="32" cy="32" r="4.5" fill="#000000" />
          </svg>
        </div>
        <div>
          <div className="brand-name">SysPilot</div>
          <div className="brand-sub">System Control Center</div>
        </div>
      </div>
      <nav className="nav" aria-label="Modules">
        <div className="nav-group-label">Monitor</div>
        {NAV_ITEMS.slice(0, 3).map((item) => (
          <NavButton key={item.id} item={item} active={active} onSelect={onSelect} />
        ))}
        <div className="nav-group-label">Manage</div>
        {NAV_ITEMS.slice(3, 10).map((item) => (
          <NavButton key={item.id} item={item} active={active} onSelect={onSelect} />
        ))}
        <div className="nav-group-label">Maintain</div>
        {NAV_ITEMS.slice(10).map((item) => (
          <NavButton key={item.id} item={item} active={active} onSelect={onSelect} />
        ))}
      </nav>
      <div className="sidebar-footer">Local-first · v{version} · No cloud account</div>
    </aside>
  );
}

function NavButton({ item, active, onSelect }: { item: NavEntry; active: string; onSelect: (id: string) => void }) {
  return (
    <button
      className={`nav-item ${active === item.id ? 'active' : ''}`}
      onClick={() => onSelect(item.id)}
      aria-current={active === item.id ? 'page' : undefined}
    >
      {item.icon}<span>{item.label}</span>
    </button>
  );
}

export function TopBar({ title, system, settings, globalSearch, onGlobalSearch, onToggleTheme, onTogglePause, onToggleNotifications, unread }: {
  title: string;
  system: SystemInformation | null;
  settings: AppSettings | null;
  globalSearch: string;
  onGlobalSearch: (v: string) => void;
  onToggleTheme: () => void;
  onTogglePause: () => void;
  onToggleNotifications: () => void;
  unread: number;
}) {
  const effectiveTheme = settings?.theme === 'system'
    ? (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : settings?.theme ?? 'dark';
  return (
    <header className="topbar">
      <span className="topbar-title">{title}</span>
      <span className="status-pill"><span className="dot" />{system ? `${system.osName} ${system.osVersion}` : 'Detecting system…'}</span>
      <div className="topbar-spacer" />
      <div className="search-box">
        <Search size={15} />
        <input type="search" placeholder="Search…" aria-label="Global search" value={globalSearch} onChange={(e) => onGlobalSearch(e.target.value)} />
      </div>
      <button className="icon-btn" onClick={onTogglePause} aria-label={settings?.monitoringPaused ? 'Resume monitoring' : 'Pause monitoring'} title={settings?.monitoringPaused ? 'Resume monitoring' : 'Pause monitoring'}>
        {settings?.monitoringPaused ? <Play size={16} /> : <Pause size={16} />}
      </button>
      <button className="icon-btn" onClick={onToggleTheme} aria-label="Toggle theme" title="Toggle theme">
        {effectiveTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <button className="icon-btn notif-bell" onClick={onToggleNotifications} aria-label="Notifications" title="Notifications">
        <Bell size={16} />{unread > 0 && <span className="notif-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <button className="icon-btn" aria-label="Settings" title="Settings" onClick={() => window.dispatchEvent(new CustomEvent('syspilot:navigate', { detail: 'settings' }))}><Settings size={16} /></button>
    </header>
  );
}
