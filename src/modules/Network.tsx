import { useState } from 'react';
import { RefreshCw, X, Activity } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, Card, EmptyState, ErrorState, Loading, Select, SupportValue, formatRate } from '@/components/ui';
import type { DiagnosticResult, BandwidthResult } from '@/lib/types';

export default function Network() {
  const { data, error, loading, reload } = useAsync(() => api.getNetworkInformation(), []);
  const [host, setHost] = useState('1.1.1.1');
  const [count, setCount] = useState(4);
  const [ping, setPing] = useState<DiagnosticResult | null>(null);
  const [pingHistory, setPingHistory] = useState<DiagnosticResult[]>([]);
  const [bandwidth, setBandwidth] = useState<BandwidthResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const runPing = async () => {
    setBusy(true); setMessage(null);
    try {
      const result = await api.pingHost(host.trim(), count);
      setPing(result);
      setPingHistory((h) => [result, ...h].slice(0, 10));
    }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const runBandwidth = async () => {
    setBusy(true); setMessage(null);
    try { setBandwidth(await api.measureBandwidth()); }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const n = data!;

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Network Manager</h1><p className="module-subtitle">Interfaces, configuration and non-invasive diagnostics</p></div><button className="btn" onClick={reload}><RefreshCw size={14} /> Refresh</button></div>
      {message && <div className="notice warning">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><X size={13} /></button></div>}
      <div className="notice">Diagnostics use standard connectivity checks only. SysPilot does not scan networks, capture traffic or collect browsing activity.</div>
      <div className="grid grid-2">
        <Card title="Interfaces">
          {n.interfaces.length === 0 ? <EmptyState message="No network interfaces detected." /> : (
            <div className="table-wrap"><table className="data"><thead><tr><th>Interface</th><th>Status</th><th>Addresses</th><th className="num">Receive</th><th className="num">Transmit</th></tr></thead><tbody>
              {n.interfaces.map((i) => <tr key={i.name}>
                <td>{i.displayName}<div className="kpi-sub mono">{i.name}</div></td>
                <td><Badge tone={i.status === 'up' ? 'success' : 'muted'}>{i.status}</Badge></td>
                <td className="mono" style={{ whiteSpace: 'normal' }}>{i.addresses.join(', ') || '—'}<div className="kpi-sub"><SupportValue state={i.macAddress} /></div></td>
                <td className="num">{formatRate(i.receiveBytesPerSec)}</td>
                <td className="num">{formatRate(i.transmitBytesPerSec)}</td>
              </tr>)}
            </tbody></table></div>
          )}
        </Card>
        <Card title="Configuration">
          <dl className="detail-list">
            <dt>DNS servers</dt><dd><SupportValue state={n.dnsServers} render={(v) => v.join(', ') || 'None'} /></dd>
            <dt>Default gateway</dt><dd><SupportValue state={n.defaultGateway} /></dd>
          </dl>
        </Card>
        <Card title="Connectivity check (ICMP ping)">
          <div className="toolbar">
            <input type="text" aria-label="Host" value={host} onChange={(e) => setHost(e.target.value)} />
            <Select label="Packet count" value={String(count)} onChange={(v) => setCount(Number(v))} options={[{ value: '2', label: '2 packets' }, { value: '4', label: '4 packets' }, { value: '10', label: '10 packets' }]} />
            <button className="btn primary" onClick={runPing} disabled={busy || !host.trim()}><Activity size={14} /> Ping</button>
          </div>
          {ping && <dl className="detail-list">
            <dt>Target</dt><dd>{ping.host}</dd>
            <dt>Reached</dt><dd>{ping.reached ? 'Yes' : 'No'}</dd>
            <dt>Packets</dt><dd>{ping.packetsReceived} / {ping.packetsTransmitted}</dd>
            <dt>Packet loss</dt><dd>{ping.packetLossPercent.toFixed(1)}%</dd>
            <dt>Avg latency</dt><dd><SupportValue state={ping.avgLatencyMs} render={(v) => `${v.toFixed(1)} ms`} /></dd>
            <dt>Min / Max</dt><dd><SupportValue state={ping.minLatencyMs} render={(v) => `${v.toFixed(1)} ms`} /> / <SupportValue state={ping.maxLatencyMs} render={(v) => `${v.toFixed(1)} ms`} /></dd>
          </dl>}
          {pingHistory.length > 0 && (
            <div style={{ marginTop: 'var(--space-4)' }}>
              <div className="card-title" style={{ marginBottom: 6 }}>Recent checks</div>
              <div className="table-wrap"><table className="data"><thead><tr><th>Host</th><th className="num">Loss</th><th className="num">Avg</th><th>Reached</th></tr></thead><tbody>
                {pingHistory.map((p, i) => <tr key={`${p.host}-${i}`}>
                  <td className="mono">{p.host}</td><td className="num">{p.packetLossPercent.toFixed(0)}%</td>
                  <td className="num"><SupportValue state={p.avgLatencyMs} render={(v) => `${v.toFixed(1)} ms`} /></td>
                  <td>{p.reached ? 'Yes' : 'No'}</td>
                </tr>)}
              </tbody></table></div>
            </div>
          )}
        </Card>
        <Card title="Bandwidth measurement">
          <p className="kpi-sub" style={{ marginTop: 0 }}>Performs a brief, standards-based throughput test against a public endpoint when available.</p>
          <button className="btn" onClick={runBandwidth} disabled={busy}><Activity size={14} /> Measure</button>
          {bandwidth && <dl className="detail-list" style={{ marginTop: 'var(--space-4)' }}>
            <dt>Download</dt><dd><SupportValue state={bandwidth.downloadBytesPerSec} render={(v) => formatRate(v)} /></dd>
            <dt>Upload</dt><dd><SupportValue state={bandwidth.uploadBytesPerSec} render={(v) => formatRate(v)} /></dd>
          </dl>}
        </Card>
      </div>
    </div>
  );
}
