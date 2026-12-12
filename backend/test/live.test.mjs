import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { answer, questionWindow } from '../dist/modules/live/assistant.js';
import { evaluatePerformance } from '../dist/modules/live/diagnostics.js';
import { liveCsv, liveHtml } from '../dist/modules/live/exports.js';
import { readLivePackets } from '../dist/modules/live/packets.js';
import { makeSample } from '../dist/modules/live/service.js';
import { mergeTraffic, createTraffic, windowDashboard } from '../dist/modules/live/traffic.js';
import { listInterfaces, parseDarwinCounters, parseDarwinNeighbors, parseProbe, readCounters } from '../dist/modules/live/system.js';
import { thresholdSchema } from '../dist/engine/detectors/context.js';

const parseFixture = async (name, emit) => {
  const input = await readFile(new URL(`../test-fixtures/${name}`, import.meta.url));
  const chunks = async function* () { for (let i = 0; i < input.length; i += 13) yield input.subarray(i, i + 13); };
  await readLivePackets(chunks(), supported => assert.equal(supported, true), emit);
};
const baseTime = Date.UTC(2026, 5, 18, 14, 32, 0);
const network = {
  name: 'fixture0', type: 'Ethernet', default: true, addresses: [{ ip: '192.168.1.12', family: 'IPv4', netmask: '255.255.255.0', cidr: '192.168.1.12/24' },
    { ip: 'fe80::3', family: 'IPv6', netmask: 'ffff:ffff:ffff:ffff::', cidr: 'fe80::3/64' }],
  gateway: '192.168.1.1', dns: [], dnsScope: 'unavailable', connected: true, readAt: baseTime,
};
const config = { consent: true, interface: 'fixture0', intervalSeconds: 5, durationMinutes: 30, neighbors: true, packets: true, gatewayProbes: false, devices: [] };
const snapshot = (samples = []) => ({ session: { id: 'test', network, config, status: 'stopped', startedAt: baseTime }, samples, devices: [], flows: [], protocols: [],
  destinations: [], events: [], totals: { packets: null, wireBytes: null, rx: null, tx: null }, window: { from: baseTime, to: baseTime + 20000 }, limitations: [] });

test('live stream reuses bounded PCAP decoding across arbitrary chunks', async () => {
  const received = [];
  await parseFixture('normal-browsing.pcap', row => received.push(row));
  assert.equal(received.length, 17);
  assert.equal(received.reduce((total, row) => total + row.wireLength, 0), 4043);
  assert.equal(received[0].ts, baseTime);
  await assert.rejects(parseFixture('truncated.pcap', () => {}), /between records/);
});
test('passive telemetry retains directional traffic, defensible states, and rule evidence', async () => {
  const events = [];
  const collector = createTraffic(network, config, [], event => events.push(event));
  collector.refreshNetwork(baseTime);
  assert.equal([...collector.devices.values()].filter(row => row.role === 'local').length, 1);
  collector.neighbors([{ ip: '192.168.1.90', mac: '58:02:03:04:05:06', state: 'cached' }], baseTime);
  await parseFixture('normal-browsing.pcap', packet => collector.ingest(packet));
  const interval = collector.interval(baseTime, baseTime + 5000, true);
  assert.equal(interval.packets, 17);
  assert.equal(interval.bytes, 4043);
  assert.ok(interval.dnsReplies > 0);
  assert.ok(interval.dnsMs >= 0);
  assert.ok(interval.flows.some(row => row.protocol === 'TLS' && row.serviceEvidence === 'ClientHello SNI'));
  const merged = mergeTraffic([interval, { ...interval, from: interval.at, at: interval.at + 5000 }])[0];
  assert.equal(merged.bytes, 8086);
  const data = windowDashboard([], [merged], [...collector.devices.values()], baseTime, baseTime + 10000, baseTime + 10000, true, interval);
  const client = data.devices.find(row => row.role === 'local');
  assert.ok(client.sentPackets && client.receivedPackets);
  assert.equal(client.status, 'active');
  assert.equal(data.devices.find(row => row.ip === '192.168.1.90').status, 'new');
  const inactive = windowDashboard([], [], [...collector.devices.values()], baseTime, baseTime + 180000, baseTime + 180000, true);
  assert.equal(inactive.devices.find(row => row.ip === '192.168.1.90').status, 'previous');
  collector.neighbors([{ ip: '192.168.1.90', state: 'unreachable' }], baseTime + 5100);
  assert.ok(events.some(event => event.title === 'Neighbor reported unreachable'));
  await parseFixture('port-scan.pcap', packet => collector.ingest({ ...packet, ts: packet.ts + 10000 }));
  collector.checkSecurity(baseTime + 20000, thresholdSchema.parse({}));
  const alert = events.find(row => row.type === 'security' && row.title === 'Port scan pattern');
  assert.match(alert.evidence[0], /42 distinct ports/);
  assert.ok(alert.packetReferences.length && alert.flowIds.length);
});
test('read-only OS formats handle blank link addresses, IPv6 neighbors and probe outcomes', () => {
  const counters = parseDarwinCounters('Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll\nlo0 16384 <Link#1> 2 0 400 3 0 620 0\nlo0 16384 127 127.0.0.1 2 0 400 3 0 620 0', 'lo0');
  assert.deepEqual(counters, { rx: 400, tx: 620, rxPackets: 2, txPackets: 3 });
  const neighbors = parseDarwinNeighbors('? (192.0.2.3) at 8:1:2:3:f:c on test0 ifscope [ethernet]\n? (192.0.2.4) at (incomplete) on test0',
    'fe80::3%test0 08:01:02:03:0f:0c test0 2m R', 'test0');
  assert.equal(neighbors.length, 2);
  assert.equal(neighbors[1].state, 'reachable');
  const probe = parseProbe('time=18.5 ms\ntime=20.5 ms\n3 packets transmitted, 2 packets received', '192.0.2.1');
  assert.deepEqual(probe, { target: '192.0.2.1', sent: 3, replies: 2, rttMs: 19.5, jitterMs: 2 });
});
test('diagnostics preserve measured bases and explain gateway loss without asserting WAN failure', () => {
  const previous = { at: 1000, counters: { rx: 400, tx: 300 } };
  assert.deepEqual(makeSample(2000, { rx: 600, tx: 500 }, previous), { at: 2000, elapsedMs: 1000, rx: 200, tx: 200, rxPerSecond: 200, txPerSecond: 200 });
  assert.equal(makeSample(2000, { rx: 100, tx: 400 }, previous).rx, null);
  const now = { ...makeSample(2000, { rx: 600, tx: 500 }, previous), gateway: { target: '192.0.2.1', sent: 3, replies: 0, rttMs: null, jitterMs: null } };
  const [alert] = evaluatePerformance(now, []);
  assert.match(alert.title, /Gateway did not answer ICMP/);
  assert.match(alert.evidence[0], /0\/3 ICMP replies/);
  assert.match(alert.explanations[0], /filter ICMP/);
});
test('assistant and report remain grounded, escaped and offline', () => {
  const absent = answer('Which device uses the most bandwidth?', snapshot());
  assert.match(absent.text, /no observations/);
  assert.deepEqual(questionWindow('past data in the last 2 hours', baseTime, 0), { minutes: 120, end: undefined });
  assert.equal(questionWindow('Which devices yesterday?', baseTime, 0, -330).minutes, 1440);
  const data = snapshot([{ at: baseTime, elapsedMs: 0, rx: null, tx: null, rxPerSecond: null, txPerSecond: null }]);
  data.events = [{ id: 'seed', at: baseTime, title: '=SUM(A1:A6)</script>', type: 'performance', severity: 'low', evidence: ['2 of 3 replies'], description: 'Probe outcome' }];
  assert.match(answer('Why is the network slow?', data).evidence.join(' '), /2 of 3 replies/);
  assert.match(liveCsv(data, 'events'), /"\'=SUM/);
  const output = liveHtml(data);
  assert.equal(output.match(/<script\b/g).length, 1);
  assert.match(output, /connect-src 'none'/);
  assert.match(output, /\\u003c\/script/);
});
test('actual loopback transfers increase OS byte counters', { skip: !['darwin','linux'].includes(process.platform) }, async () => {
  const info = await listInterfaces();
  const loopback = info.interfaces.find(row => row.type === 'Loopback' && row.addresses.some(a => a.ip === '127.0.0.1'));
  assert.ok(loopback);
  const server = createServer((_req, res) => res.end(Buffer.alloc(256 * 1024)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const before = await readCounters(loopback.name);
    assert.ok(before);
    const response = await fetch(`http://127.0.0.1:${server.address().port}`);
    assert.equal((await response.arrayBuffer()).byteLength, 256 * 1024);
    const after = await readCounters(loopback.name);
    assert.ok(after && after.rx - before.rx >= 256 * 1024 && after.tx - before.tx >= 256 * 1024);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
