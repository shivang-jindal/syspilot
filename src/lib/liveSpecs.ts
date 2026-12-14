/**
 * Browser-only live specifications for `npm run dev` preview mode.
 *
 * A browser cannot read a real hostname, CPU model, OS build, disk counters or
 * system-wide network traffic. Those values are explicitly reported as not
 * exposed rather than invented. Values the browser does expose (logical cores,
 * approximate RAM, platform, page uptime, JS heap) come from this machine.
 * Load percentages remain simulated and are labelled as such in the UI.
 */
import type { Platform, SupportState, SystemInformation, SystemMetrics } from './types';

const nav = typeof navigator === 'undefined' ? null : navigator;
const browserPerf = typeof performance === 'undefined' ? null : (performance as Performance & {
  memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
});

function platformFromUA(): { osName: string; osVersion: string; platform: Platform; cpuBrand: string; architecture: string } {
  const ua = nav?.userAgent ?? '';
  let osName = 'Unknown OS';
  let osVersion = 'not exposed';
  let platform: Platform = 'linux';
  if (/Windows NT 10\.0/i.test(ua)) {
    osName = 'Windows';
    osVersion = '10 / 11';
    platform = 'windows';
  } else if (/Windows/i.test(ua)) {
    osName = 'Windows';
    platform = 'windows';
  } else if (/Mac OS X/i.test(ua)) {
    osName = 'macOS';
    osVersion = (ua.match(/Mac OS X (\d+[._]\d+[._]\d+)/)?.[1] ?? 'not exposed').replace(/_/g, '.');
    platform = 'macos';
  } else if (/Android/i.test(ua)) {
    osName = 'Android';
    osVersion = ua.match(/Android ([\d.]+)/)?.[1] ?? 'not exposed';
  } else if (/Linux/i.test(ua)) {
    osName = 'Linux';
  }
  const cpuBrand = (nav as Navigator & { userAgentData?: { platform?: string } } | null)?.userAgentData?.platform
    ?? 'CPU model not exposed by browser';
  const architecture = (nav as Navigator & { userAgentData?: { architecture?: string } } | null)?.userAgentData?.architecture
    ?? 'not exposed by browser';
  return { osName, osVersion, platform, cpuBrand, architecture };
}

const base = platformFromUA();
const cores = Math.max(1, nav?.hardwareConcurrency || 1);
const deviceMemoryGb = (nav as Navigator & { deviceMemory?: number } | null)?.deviceMemory;
const totalMemoryBytes = Math.round((deviceMemoryGb ?? 0) * 1024 ** 3);
const memorySupported: SupportState<number> = deviceMemoryGb
  ? { status: 'available', value: totalMemoryBytes }
  : { status: 'unsupported', reason: 'Browser does not expose installed RAM' };

const bootEstimate = new Date(Date.now() - (browserPerf?.now() ?? 0)).toISOString();

export const liveSystemInfo: SystemInformation = {
  hostname: 'This browser (hostname hidden)',
  osName: base.osName,
  osVersion: base.osVersion,
  osBuild: 'not exposed by browser',
  kernelVersion: 'not exposed by browser',
  architecture: base.architecture,
  platform: base.platform,
  cpuBrand: base.cpuBrand,
  cpuCoresPhysical: cores,
  cpuCoresLogical: cores,
  cpuFrequencyMhz: { status: 'unsupported', reason: 'Browser does not expose CPU frequency' },
  totalMemoryBytes,
  bootTime: bootEstimate,
  uptimeSeconds: Math.round((browserPerf?.now() ?? 0) / 1000),
};

/** Simulated load, anchored to this machine's real core/memory figures. */
export function liveMetricsAt(i: number): SystemMetrics {
  const t = Date.now() - (60 - i) * 2000;
  const wave = Math.sin(i / 4.5);
  const cpu = Math.round((24 + wave * 12 + Math.sin(i / 1.7) * 5) * 10) / 10;
  // Load shape is simulated; the total is this machine's real (approximate) RAM.
  // A JS heap figure is deliberately not used as "system memory in use".
  const memoryBase = memorySupported.status === 'available' ? totalMemoryBytes : 16 * 1024 ** 3;
  const used = Math.round(memoryBase * (0.28 + wave * 0.03));
  const available = Math.max(0, memoryBase - used);
  return {
    timestamp: new Date(t).toISOString(),
    cpuUsagePercent: cpu,
    perCoreUsagePercent: Array.from({ length: cores }, (_, c) =>
      Math.max(0, Math.round((18 + Math.sin((i + c) / 4) * 14) * 10) / 10)),
    memoryUsedBytes: used,
    memoryAvailableBytes: available,
    totalMemoryBytes: memoryBase,
    swapUsedBytes: { status: 'unsupported', reason: 'Browser does not expose swap usage' },
    diskReadBytesPerSec: { status: 'unsupported', reason: 'Browser does not expose disk I/O counters' },
    diskWriteBytesPerSec: { status: 'unsupported', reason: 'Browser does not expose disk I/O counters' },
    networkReceiveBytesPerSec: Math.round(Math.max(0, (180 + Math.sin(i / 5) * 150) * 1024)),
    networkTransmitBytesPerSec: Math.round(Math.max(0, (28 + Math.cos(i / 6) * 22) * 1024)),
    uptimeSeconds: liveSystemInfo.uptimeSeconds + i * 2,
  };
}

export const previewLimitations = [
  'Real: logical CPU cores, approximate installed RAM, OS family, page uptime.',
  'Simulated: CPU/network load percentages and charts.',
  'Unavailable in browsers: hostname, CPU model/frequency, OS build, disk I/O, system-wide network counters.',
];
