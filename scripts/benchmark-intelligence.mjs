import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { readLivePackets } from '../backend/dist/modules/live/packets.js';
import { createTraffic } from '../backend/dist/modules/live/traffic.js';

const frames = [];
const fixture = await readFile(new URL('../backend/test-fixtures/normal-browsing.pcap', import.meta.url));
await readLivePackets((async function* () { yield fixture; })(), supported => {
  if (!supported) throw new Error('Unsupported fixture encapsulation');
}, packet => frames.push(packet));
const rounds = Number(process.argv[2] ?? 10000);
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 1000000) throw new Error('Use 1–1000000 rounds');
const start = frames[0].ts;
const scope = {
  name: 'fixture0', type: 'Ethernet', connected: true, default: true, readAt: start, gateway: '192.168.1.1', dns: [],
  dnsScope: 'unavailable', addresses: [{ ip: '192.168.1.12', family: 'IPv4', cidr: '192.168.1.12/24', netmask: '255.255.255.0' }],
};
const collector = createTraffic(scope, { devices: [] }, [], () => {});
collector.refreshNetwork(start);
// Local client and SSH peer in the fixture generator, plus the configured gateway.
const expected = ['192.168.1.1', '192.168.1.5', '192.168.1.12'];
const initialRss = process.memoryUsage.rss();
let peakRss = initialRss;
let packets = 0;
const totalAt = performance.now();
for (let cycle = 0; cycle < rounds; cycle++) {
  const offset = cycle * 5000;
  for (const frame of frames) collector.ingest({ ...frame, ts: frame.ts + offset });
  if ((cycle + 1) % 100 === 0 || cycle === rounds - 1) {
    packets += collector.interval(start + Math.max(0, cycle - 99) * 5000, start + offset + 5000, true).packets;
    collector.drainDevices();
    peakRss = Math.max(peakRss, process.memoryUsage.rss());
  }
}
const elapsed = performance.now() - totalAt;
const rows = [...collector.devices.values()];
const ips = new Set(rows.map(row => row.ip));
const truePositive = expected.filter(ip => ips.has(ip)).length;
console.log(JSON.stringify({
  workload: 'Repeated normal-browsing fixture, in-memory decoded records',
  rounds, inputFrames: frames.length * rounds, decodedFrames: packets,
  elapsedMs: Math.round(elapsed), decodedPerSecond: Math.round(packets / elapsed * 1000),
  initialRssBytes: initialRss, sampledPeakRssBytes: peakRss,
  fixtureInventory: { expected, actual: [...ips], precision: truePositive / Math.max(1, ips.size), coverage: truePositive / expected.length },
  deviceTypeCoverage: rows.filter(row => row.identity?.classification && row.identity.classification !== 'unknown').length / Math.max(1, rows.length),
  captureDropRate: null,
}, null, 2));
