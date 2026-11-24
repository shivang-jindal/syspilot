import { useEffect, useState } from 'react';
import { RefreshCw, BellRing, CheckCircle2, Trash2, Plus } from 'lucide-react';
import { api } from '@/lib/ipc';
import { Badge, Card, Select, formatBytes } from '@/components/ui';

interface Budget { id: string; metric: 'cpu' | 'memory' | 'network'; limit: number; }
const STORAGE_KEY = 'syspilot.budgets';
const LABELS: Record<Budget['metric'], string> = { cpu: 'CPU usage', memory: 'Memory usage', network: 'Network traffic' };

function load(): Budget[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Budget[]; }
  catch { return []; }
}

export default function Budgets() {
  const [budgets, setBudgets] = useState<Budget[]>(load);
  const [metric, setMetric] = useState<Budget['metric']>('cpu');
  const [limit, setLimit] = useState(80);
  const [reading, setReading] = useState<{ cpu: number; memory: number; network: number; at: string } | null>(null);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(budgets)); }, [budgets]);

  const sample = async () => {
    const m = await api.getMetrics();
    setReading({
      cpu: m.cpuUsagePercent,
      memory: m.totalMemoryBytes ? (m.memoryUsedBytes / m.totalMemoryBytes) * 100 : 0,
      network: (m.networkReceiveBytesPerSec + m.networkTransmitBytesPerSec) / 1024 / 1024,
      at: m.timestamp,
    });
  };

  const add = () => {
    setBudgets([...budgets, { id: `${Date.now()}`, metric, limit }]);
  };

  const valueOf = (b: Budget) => reading ? reading[b.metric] : 0;
  const breached = (b: Budget) => reading ? valueOf(b) > b.limit : false;

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Performance Budgets</h1><p className="module-subtitle">Set your own limits and see when this device crosses them</p></div>
        <button className="btn" onClick={sample}><RefreshCw size={14} /> Check now</button>
      </div>
      <div className="notice"><BellRing size={16} style={{ flex: 'none', marginTop: 2 }} />Budgets are local rules stored only in this browser profile. They show an in-app warning — they do not change system settings or send notifications.</div>

      <Card title="Add a budget">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Select label="Metric" value={metric} onChange={(v) => setMetric(v as Budget['metric'])} options={[
            { value: 'cpu', label: 'CPU usage (%)' }, { value: 'memory', label: 'Memory usage (%)' }, { value: 'network', label: 'Network traffic (MB/s)' },
          ]} />
          <input type="number" aria-label="Limit" min={1} max={100000} value={limit} onChange={(e) => setLimit(Number(e.target.value))} style={{ width: 140 }} />
          <button className="btn primary" onClick={add}><Plus size={14} /> Add</button>
        </div>
      </Card>
      <div style={{ height: 'var(--space-4)' }} />

      {reading && (
        <div className="grid grid-kpi" style={{ marginBottom: 'var(--space-4)' }}>
          <Card><div className="kpi-label">CPU now</div><div className="kpi-value">{reading.cpu.toFixed(0)}%</div></Card>
          <Card><div className="kpi-label">Memory now</div><div className="kpi-value">{reading.memory.toFixed(0)}%</div></Card>
          <Card><div className="kpi-label">Network now</div><div className="kpi-value">{reading.network.toFixed(2)} MB/s</div></Card>
        </div>
      )}

      <Card title="Your budgets">
        {budgets.length === 0 ? <div className="empty">No budgets yet. Add one above.</div> : (
          <div className="factor-list">
            {budgets.map((b) => (
              <div className="factor" key={b.id}>
                {breached(b) ? <BellRing size={17} style={{ color: 'var(--danger)', flex: 'none' }} /> : <CheckCircle2 size={17} style={{ color: 'var(--success)', flex: 'none' }} />}
                <div style={{ flex: 1 }}>
                  <div className="factor-label">{LABELS[b.metric]} above {b.limit}{b.metric === 'network' ? ' MB/s' : '%'}</div>
                  <div className="kpi-sub">{reading ? `Current: ${valueOf(b).toFixed(1)}` : 'Check now to evaluate'}</div>
                </div>
                <Badge tone={breached(b) ? 'danger' : 'muted'}>{breached(b) ? 'Over limit' : 'Within limit'}</Badge>
                <button className="btn sm ghost" onClick={() => setBudgets(budgets.filter((x) => x.id !== b.id))}><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        )}
      </Card>
      {reading && <p className="kpi-sub" style={{ marginTop: 'var(--space-3)' }}>Last reading: {new Date(reading.at).toLocaleString()} · {formatBytes((reading.network || 0) * 1024 * 1024)} observed in this sample.</p>}
    </div>
  );
}
