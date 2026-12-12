import { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Card, Kpi, Loading, ErrorState, Select, SupportValue, formatBytes, formatRate, formatUptime } from '@/components/ui';
import type { SystemMetrics } from '@/lib/types';
import { EXPLANATIONS } from '@/lib/explanations';

type ChartDatum = {
  i: number; cpu: number; mem: number; netIn: number; netOut: number; diskIn: number; diskOut: number;
};
type ChartKey = Exclude<keyof ChartDatum, 'i'>;
type ChartSeries = { key: ChartKey; label: string; color: string };

function HistoryChart({ data, series, description, maxValue, formatValue }: {
  data: ChartDatum[];
  series: ChartSeries[];
  description: string;
  maxValue?: number;
  formatValue: (value: number) => string;
}) {
  const values = series.flatMap((line) => data.map((point) => point[line.key]));
  const ceiling = maxValue ?? Math.max(1, ...values);
  const left = 48, right = 594, top = 10, bottom = 154;
  const xAt = (index: number) => data.length <= 1 ? (left + right) / 2 : left + (index / (data.length - 1)) * (right - left);
  const yAt = (value: number) => bottom - (Math.max(0, value) / ceiling) * (bottom - top);
  const latestValues = series.map((line) => `${line.label}: ${formatValue(data.at(-1)?.[line.key] ?? 0)}`).join(', ');

  return (
    <div className="history-chart">
      <svg className="history-chart-svg" viewBox="0 0 600 176" role="img" aria-label={`${description}. Latest: ${latestValues}`}>
        <title>{description}. Latest: {latestValues}</title>
        {[0, 0.5, 1].map((fraction) => {
          const y = bottom - fraction * (bottom - top);
          return (
            <g key={fraction}>
              <line x1={left} x2={right} y1={y} y2={y} className="history-chart-grid" />
              <text x={left - 8} y={y + 4} textAnchor="end" className="history-chart-label">
                {formatValue(ceiling * fraction)}
              </text>
            </g>
          );
        })}
        {series.map((line) => (
          <polyline
            key={line.key}
            fill="none"
            stroke={line.color}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={data.map((point, index) => `${xAt(index)},${yAt(point[line.key])}`).join(' ')}
          >
            <title>{line.label}: {formatValue(data.at(-1)?.[line.key] ?? 0)}</title>
          </polyline>
        ))}
      </svg>
      <div className="history-chart-legend" aria-hidden="true">
        {series.map((line) => (
          <span key={line.key}><i style={{ backgroundColor: line.color }} />{line.label}</span>
        ))}
      </div>
    </div>
  );
}

export default function CommandCenter({ refreshIntervalMs, paused, onRefreshChange }: {
  refreshIntervalMs: number; paused: boolean; onRefreshChange: (ms: number) => void;
}) {
  const system = useAsync(() => api.getSystemInformation(), []);
  const [history, setHistory] = useState<SystemMetrics[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState('60');
  const [units, setUnits] = useState('bytes');

  useEffect(() => {
    let active = true;
    const tick = async () => {
      try {
        const m = await api.getMetrics();
        if (!active) return;
        setHistory((h) => [...h.slice(-119), m]);
        setError(null);
      } catch (e) { if (active) setError(e instanceof Error ? e.message : String(e)); }
    };
    void tick();
    const id = window.setInterval(() => { if (!paused) void tick(); }, refreshIntervalMs);
    return () => { active = false; window.clearInterval(id); };
  }, [refreshIntervalMs, paused]);

  const latest = history[history.length - 1];
  const fmtRate = (bytes: number) => units === 'bits'
    ? `${formatBytes(bytes * 8).replace(/B$/, 'b')}/s`
    : formatRate(bytes);
  const chartData = history.slice(-Number(range)).map((m, i) => ({
    i,
    cpu: +m.cpuUsagePercent.toFixed(1),
    mem: +(m.totalMemoryBytes ? (m.memoryUsedBytes / m.totalMemoryBytes) * 100 : 0).toFixed(1),
    netIn: m.networkReceiveBytesPerSec,
    netOut: m.networkTransmitBytesPerSec,
    diskIn: m.diskReadBytesPerSec.status === 'available' ? m.diskReadBytesPerSec.value : 0,
    diskOut: m.diskWriteBytesPerSec.status === 'available' ? m.diskWriteBytesPerSec.value : 0,
  }));

  if (system.loading) return <Loading label="Reading system information…" />;
  if (system.error) return <ErrorState message={system.error} onRetry={system.reload} />;

  const s = system.data!;
  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Command Center</h1><p className="module-subtitle">Live overview of {s.hostname} · {s.cpuBrand}</p></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <span className="kpi-sub">Refresh</span>
          <Select label="Refresh interval" value={String(refreshIntervalMs)} onChange={(v) => onRefreshChange(Number(v))} options={[
            { value: '250', label: '250 ms' }, { value: '500', label: '500 ms' },
            { value: '1000', label: '1 second' }, { value: '2000', label: '2 seconds' },
            { value: '5000', label: '5 seconds' }, { value: '10000', label: '10 seconds' },
            { value: '30000', label: '30 seconds' }, { value: '60000', label: '1 minute' },
          ]} />
          <Select label="Chart range" value={range} onChange={setRange} options={[
            { value: '30', label: 'Last 30 samples' }, { value: '60', label: 'Last 60 samples' }, { value: '120', label: 'Last 120 samples' },
          ]} />
          <Select label="Speed units" value={units} onChange={setUnits} options={[
            { value: 'bytes', label: 'Bytes/s' }, { value: 'bits', label: 'Bits/s' },
          ]} />
          <button className="btn sm" title="Export performance history as CSV" onClick={async () => {
            try { const r = await api.exportMetricsCsv('syspilot-performance.csv'); window.alert(r.message); }
            catch (e) { window.alert(e instanceof Error ? e.message : String(e)); }
          }}><Download size={13} /> CSV</button>
          <button className="btn sm" title="Copy a plain-English summary of this machine" onClick={() => {
            const text = `${s.hostname} — ${s.osName} ${s.osVersion}\nCPU: ${s.cpuBrand} (${s.cpuCoresLogical} threads)\nMemory: ${s.totalMemoryBytes}\nUptime: ${formatUptime(s.uptimeSeconds)}`;
            void navigator.clipboard?.writeText(text);
          }}><Copy size={13} /> Copy summary</button>
          <span className={`badge ${paused ? 'muted' : 'success'}`}>{paused ? 'Paused' : 'Live'}</span>
        </div>
      </div>

      {error && <div className="notice warning">{error}</div>}

      <div className="grid grid-kpi" style={{ marginBottom: 'var(--space-4)' }}>
        <Kpi title={EXPLANATIONS.cpu.plain} label="CPU usage" value={latest ? `${latest.cpuUsagePercent.toFixed(1)}%` : '—'} sub={`${s.cpuCoresLogical} logical cores`} percent={latest?.cpuUsagePercent ?? 0} tone={(latest?.cpuUsagePercent ?? 0) > 85 ? 'danger' : undefined} />
        <Kpi title={EXPLANATIONS.memory.plain} label="Memory" value={latest ? formatBytes(latest.memoryUsedBytes) : '—'} sub={latest ? `${formatBytes(latest.memoryAvailableBytes)} available of ${formatBytes(latest.totalMemoryBytes)}` : '—'} percent={latest ? (latest.memoryUsedBytes / latest.totalMemoryBytes) * 100 : 0} />
        <Kpi title={EXPLANATIONS.network.plain} label="Network" value={latest ? fmtRate(latest.networkReceiveBytesPerSec + latest.networkTransmitBytesPerSec) : '—'} sub={latest ? `↓ ${fmtRate(latest.networkReceiveBytesPerSec)} · ↑ ${fmtRate(latest.networkTransmitBytesPerSec)}` : '—'} />
        <Kpi
          label="Disk I/O"
          value={latest?.diskReadBytesPerSec.status === 'available' ? formatRate(latest.diskReadBytesPerSec.value + (latest.diskWriteBytesPerSec.status === 'available' ? latest.diskWriteBytesPerSec.value : 0)) : 'Unsupported'}
          sub={latest?.diskReadBytesPerSec.status === 'available'
            ? `↓ ${formatRate(latest.diskReadBytesPerSec.value)} · ↑ ${formatRate(latest.diskWriteBytesPerSec.status === 'available' ? latest.diskWriteBytesPerSec.value : 0)}`
            : latest?.diskReadBytesPerSec.reason}
        />
        <Kpi title={EXPLANATIONS.uptime.plain} label="Uptime" value={formatUptime(s.uptimeSeconds)} sub={`Booted ${new Date(s.bootTime).toLocaleString()}`} />
      </div>

      <div className="grid grid-2">
        <Card title="CPU & memory history">
          {chartData.length === 0 ? <div className="empty">Collecting samples…</div> : (
            <div className="chart-wrap">
              <HistoryChart data={chartData} description="CPU and memory usage history" maxValue={100}
                formatValue={(value) => `${value.toFixed(0)}%`}
                series={[{ key: 'cpu', label: 'CPU', color: 'var(--accent)' }, { key: 'mem', label: 'Memory', color: '#7fd6a0' }]} />
            </div>
          )}
        </Card>
        <Card title="Network throughput">
          {chartData.length === 0 ? <div className="empty">Collecting samples…</div> : (
            <div className="chart-wrap">
              <HistoryChart data={chartData} description="Network receive and transmit throughput"
                formatValue={(value) => formatRate(value)}
                series={[{ key: 'netIn', label: 'Receive', color: 'var(--success)' }, { key: 'netOut', label: 'Transmit', color: 'var(--warning)' }]} />
            </div>
          )}
        </Card>
        <Card title="Disk I/O throughput">
          {chartData.length === 0 ? <div className="empty">Collecting samples…</div> : (
            <div className="chart-wrap">
              <HistoryChart data={chartData} description="Disk read and write throughput"
                formatValue={(value) => formatRate(value)}
                series={[{ key: 'diskIn', label: 'Read', color: '#7fd6a0' }, { key: 'diskOut', label: 'Write', color: 'var(--danger)' }]} />
            </div>
          )}
        </Card>
        <Card title="System">
          <dl className="detail-list">
            <dt>Hostname</dt><dd>{s.hostname}</dd>
            <dt>OS</dt><dd>{s.osName} {s.osVersion} ({s.osBuild})</dd>
            <dt>Kernel</dt><dd>{s.kernelVersion}</dd>
            <dt>Architecture</dt><dd>{s.architecture}</dd>
            <dt>CPU</dt><dd>{s.cpuBrand} · {s.cpuCoresPhysical}P / {s.cpuCoresLogical}L</dd>
            <dt>CPU frequency</dt><dd><SupportValue state={s.cpuFrequencyMhz} render={(v) => `${v} MHz`} /></dd>
            <dt>Total memory</dt><dd>{formatBytes(s.totalMemoryBytes)}</dd>
          </dl>
        </Card>
        <Card title="Per-core CPU load">
          {(latest?.perCoreUsagePercent ?? []).length === 0 ? <div className="empty">No per-core data from this OS.</div> : (
            <div className="core-list">
              {latest!.perCoreUsagePercent.map((c, i) => (
                <div className="core-row" key={i}>
                  <span className="kpi-sub">Core {i}</span>
                  <div className="bar-track"><div className={`bar-fill ${c > 85 ? 'danger' : c > 70 ? 'warn' : ''}`} style={{ width: `${Math.min(100, c)}%` }} /></div>
                  <span className="mono">{c.toFixed(0)}%</span>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="Current sensors & I/O">
          <dl className="detail-list">
            <dt>Disk read</dt><dd><SupportValue state={latest?.diskReadBytesPerSec} render={(v) => formatRate(v)} /></dd>
            <dt>Disk write</dt><dd><SupportValue state={latest?.diskWriteBytesPerSec} render={(v) => formatRate(v)} /></dd>
            <dt>Swap used</dt><dd><SupportValue state={latest?.swapUsedBytes} render={(v) => formatBytes(v)} /></dd>
            <dt>Cores</dt><dd>{latest?.perCoreUsagePercent.map((c) => `${c.toFixed(0)}%`).join(' · ') || '—'}</dd>
            <dt>Sample</dt><dd>{latest ? new Date(latest.timestamp).toLocaleTimeString() : '—'}</dd>
          </dl>
        </Card>
      </div>
    </div>
  );
}
