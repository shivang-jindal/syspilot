import { Card, ErrorState, Loading, SupportValue, formatBytes } from '@/components/ui';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';

export default function Hardware() {
  const { data, error, loading, reload } = useAsync(() => api.getHardwareInformation(), []);
  if (loading) return <Loading label="Reading hardware information…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const h = data!;

  return (
    <div>
      <div className="module-header"><div><h1 className="module-title">Hardware Manager</h1><p className="module-subtitle">Physical components and firmware-identifying information</p></div></div>
      <div className="grid grid-2">
        <Card title="Processor">
          <dl className="detail-list">
            <dt>Brand</dt><dd>{h.cpu.brand}</dd>
            <dt>Vendor</dt><dd><SupportValue state={h.cpu.vendor} /></dd>
            <dt>Architecture</dt><dd>{h.cpu.architecture}</dd>
            <dt>Cores (P / L)</dt><dd>{h.cpu.coresPhysical} / {h.cpu.coresLogical}</dd>
            <dt>Max frequency</dt><dd><SupportValue state={h.cpu.maxFrequencyMhz} render={(v) => `${v} MHz`} /></dd>
          </dl>
        </Card>
        <Card title="Memory">
          <dl className="detail-list">
            <dt>Total capacity</dt><dd>{formatBytes(h.memory.totalBytes)}</dd>
            <dt>Modules</dt><dd><SupportValue state={h.memory.modules} render={(mods) => mods.map((m) => `${formatBytes(m.sizeBytes)}${m.speedMhz.status === 'available' ? ` @ ${m.speedMhz.value} MHz` : ''}`).join(', ')} /></dd>
          </dl>
        </Card>
        <Card title="Storage devices">
          <SupportValue state={h.storageDevices} render={(devices) => (
            <div className="table-wrap"><table className="data"><thead><tr><th>Device</th><th>Model</th><th className="num">Size</th><th>Media</th></tr></thead><tbody>
              {devices.map((d) => <tr key={d.name}><td className="mono">{d.name}</td><td><SupportValue state={d.model} /></td><td className="num">{formatBytes(d.sizeBytes)}</td><td><SupportValue state={d.mediaType} /></td></tr>)}
            </tbody></table></div>
          )} />
        </Card>
        <Card title="Graphics">
          <SupportValue state={h.gpu} render={(gpus) => (
            <div className="table-wrap"><table className="data"><thead><tr><th>GPU</th><th>Vendor</th><th>Memory</th><th>Driver</th></tr></thead><tbody>
              {gpus.map((g) => <tr key={g.name}><td>{g.name}</td><td><SupportValue state={g.vendor} /></td><td><SupportValue state={g.memoryBytes} render={(v) => formatBytes(v)} /></td><td><SupportValue state={g.driver} /></td></tr>)}
            </tbody></table></div>
          )} />
        </Card>
        <Card title="Motherboard">
          <SupportValue state={h.motherboard} render={(mb) => (
            <dl className="detail-list"><dt>Manufacturer</dt><dd>{mb.manufacturer}</dd><dt>Model</dt><dd>{mb.model}</dd><dt>Serial</dt><dd><SupportValue state={mb.serial} /></dd></dl>
          )} />
        </Card>
        <Card title="Battery">
          <SupportValue state={h.battery} render={(b) => (
            <dl className="detail-list"><dt>Charge</dt><dd>{b.chargePercent}%</dd><dt>State</dt><dd>{b.isCharging ? 'Charging' : 'Discharging'}</dd><dt>Health</dt><dd><SupportValue state={b.healthPercent} render={(v) => `${v}%`} /></dd></dl>
          )} />
        </Card>
        <Card title="Sensors">
          <SupportValue state={h.sensors} render={(sensors) => (
            <div className="table-wrap"><table className="data"><thead><tr><th>Sensor</th><th>Kind</th><th className="num">Value</th></tr></thead><tbody>
              {sensors.map((s) => <tr key={s.name}><td>{s.name}</td><td>{s.kind}</td><td className="num">{s.value.toFixed(1)} {s.unit}</td></tr>)}
            </tbody></table></div>
          )} />
        </Card>
      </div>
      <div className="notice" style={{ marginTop: 'var(--space-4)' }}>SysPilot does not claim health measurements that the operating system does not expose, and never performs firmware or BIOS modifications.</div>
    </div>
  );
}
