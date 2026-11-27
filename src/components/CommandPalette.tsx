import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft, X, Command } from 'lucide-react';
import { NAV_ITEMS } from '@/components/layout';
import { api } from '@/lib/ipc';

interface CommandItem { id: string; label: string; hint: string; run: () => void | Promise<void>; }

export default function CommandPalette({ onClose, onNavigate, onTheme, onPause }: {
  onClose: () => void;
  onNavigate: (id: string) => void;
  onTheme: () => void;
  onPause: () => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const commands = useMemo<CommandItem[]>(() => [
    ...NAV_ITEMS.map((n) => ({ id: `nav-${n.id}`, label: n.label, hint: 'Open module', run: () => onNavigate(n.id) })),
    { id: 'theme', label: 'Toggle light / dark theme', hint: 'Appearance', run: onTheme },
    { id: 'pause', label: 'Pause or resume monitoring', hint: 'Monitoring', run: onPause },
    { id: 'refresh', label: 'Refresh system information', hint: 'System', run: () => api.getSystemInformation().then(() => undefined) },
    { id: 'notifications', label: 'Open notifications', hint: 'System', run: () => window.dispatchEvent(new CustomEvent('syspilot:notifications')) },
  ], [onNavigate, onTheme, onPause]);

  const filtered = commands.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(query.toLowerCase()));
  useEffect(() => { setActive(0); }, [query]);

  const run = async (c: CommandItem) => { await c.run(); onClose(); };

  return (
    <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-label="Command palette">
        <div className="palette-input">
          <Command size={15} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or module…"
            aria-label="Command palette search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === 'Enter' && filtered[active]) { e.preventDefault(); void run(filtered[active]); }
              if (e.key === 'Escape') onClose();
            }}
          />
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={14} /></button>
        </div>
        <div className="palette-list">
          {filtered.length === 0 ? <div className="empty">No matching commands.</div> : filtered.map((c, i) => (
            <button key={c.id} className={`palette-item ${i === active ? 'active' : ''}`} onClick={() => void run(c)} onMouseEnter={() => setActive(i)}>
              <Search size={13} /><span>{c.label}</span><span className="kpi-sub">{c.hint}</span>
              {i === active && <CornerDownLeft size={12} />}
            </button>
          ))}
        </div>
        <div className="kpi-sub" style={{ padding: '8px 12px' }}>↑↓ navigate · Enter run · Esc close</div>
      </div>
    </div>
  );
}
