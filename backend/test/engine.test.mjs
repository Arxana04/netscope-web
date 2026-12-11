import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../dist/engine/pipeline.js';
import { dns } from '../dist/engine/decoders/dns.js';
import { httpMetadata, sshBanner, tlsServerName } from '../dist/engine/decoders/application.js';
import { arp, ethernet, ipv4, ipv6 } from '../dist/engine/decoders/network.js';
import { icmp, tcp, udp } from '../dist/engine/decoders/transport.js';
import { aggregate } from '../dist/engine/aggregate/index.js';
import { thresholdSchema } from '../dist/engine/detectors/context.js';
import { trafficSpike } from '../dist/engine/detectors/trafficSpike.js';
import { suspiciousConnection } from '../dist/engine/detectors/suspiciousConnection.js';
import { tcpAnomaly } from '../dist/engine/detectors/tcpAnomaly.js';
import { hostRisk } from '../dist/engine/detectors/hostRisk.js';
import { beaconing } from '../dist/engine/detectors/beaconing.js';
import { dnsAnomaly } from '../dist/engine/detectors/dnsAnomaly.js';
import { cleartext } from '../dist/engine/detectors/cleartext.js';
import { portScan } from '../dist/engine/detectors/portScan.js';

const fixture = name => fileURLToPath(new URL(`../test-fixtures/${name}`, import.meta.url));
const golden = JSON.parse(await readFile(new URL('./overview.golden.json', import.meta.url)));
test('normal capture matches the golden overview and decoded application records', async () => {
  const data = await analyze(fixture('normal-browsing.pcap'));
  assert.deepEqual(data.stats, golden);
  assert.equal(data.dns[0].domain, 'portal.example.test');
  assert.deepEqual(data.dns[1].answers, ['203.0.113.42']);
  assert.equal(data.tls[0].value, 'portal.example.test');
  assert.equal(data.ssh[0].value, 'SSH-2.0-NetScopeFixture');
  assert.equal(data.flows.find(f => f.dstPort === 443 && f.transport === 'TCP').tcp.complete, 1);
  assert.equal(data.index.length, golden.packets);
});
test('big-endian nanosecond PCAP and PCAPNG enhanced and simple packets', async () => {
  const classic = await analyze(fixture('big-endian-nano.pcap'));
  assert.deepEqual(classic.stats, golden);
  assert.deepEqual(classic.metadata.endian, ['big']);
  assert.equal(classic.metadata.interfaces[0].resolution, 1e-9);
  const next = await analyze(fixture('normal-browsing.pcapng'));
  assert.equal(next.metadata.format, 'pcapng');
  assert.equal(next.stats.packets, golden.packets + 1);
  assert.equal(next.metadata.packetsWithoutTimestamp, 1);
  assert.equal(next.index.at(-1).ts, null);
});
test('truncated and corrupt files fail cleanly, including deterministic truncation and length mutations', async () => {
  await assert.rejects(analyze(fixture('truncated.pcap')), /Invalid or truncated/);
  await assert.rejects(analyze(fixture('corrupt.pcapng')), /Invalid or truncated/);
  const scratch = await mkdtemp(join(tmpdir(), 'netscope-fuzz-'));
  try {
    const path = join(scratch, 'mutated');
    const source = await readFile(fixture('normal-browsing.pcapng'));
    for (const size of [0, 1, 3, 4, 11, 15, 22, 27, 31, 33, 51, 91, source.length - 1]) {
      await writeFile(path, source.subarray(0, size));
      await assert.rejects(analyze(path), /truncated|Invalid/);
    }
    const huge = Buffer.from(source);
    huge.writeUInt32LE(0xfffffff0, 4);
    await writeFile(path, huge);
    await assert.rejects(analyze(path), /block length/);
    await assert.rejects(analyze(fixture('normal-browsing.pcap'), { maxPackets: 1 }), /packet limit/);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});
test('network and transport decode only bounded complete headers', () => {
  assert.equal(ethernet(Buffer.alloc(13)), undefined);
  assert.equal(ipv4(Buffer.from([0x4f, ...Buffer.alloc(19)])), undefined);
  const v6 = Buffer.alloc(48);
  v6[0] = 0x60; v6[6] = 58; v6.writeUInt16BE(8, 4); v6[23] = 1;
  assert.equal(ipv6(v6).src, '::1');
  assert.equal(ipv6(v6).dst, '::');
  assert.equal(ipv6(v6).ipProtocol, 58);
  const request = Buffer.alloc(28);
  request.set([0, 1, 8, 0, 6, 4, 0, 1]);
  request.set([192, 168, 0, 4], 14);
  assert.equal(arp(request).src, '192.168.0.4');
  assert.equal(arp(request).dstMac, undefined);
  assert.equal(tcp(Buffer.alloc(20)), undefined);
  assert.equal(udp(Buffer.alloc(8)), undefined);
  assert.equal(icmp(Buffer.alloc(3)), undefined);
  assert.deepEqual(icmp(Buffer.from([8, 0, 0, 0])), { type: 8, code: 0 });
});
test('application metadata rejects truncated structures and never keeps credentials', () => {
  assert.equal(dns(Buffer.from([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0xc0, 12, 0, 1, 0, 1])), undefined);
  assert.equal(tlsServerName(Buffer.from([22, 3, 3])), undefined);
  assert.equal(sshBanner(Buffer.from('SSH-2.0-unterminated')), undefined);
  assert.deepEqual(httpMetadata(Buffer.from('GET /secret HTTP/1.1\r\nHost: local.test\r\nAuthorization: Basic YWJj\r\n\r\n')), { host: 'local.test', basic: true });
});
test('port scan, beaconing and DNS fixture findings include measured evidence', async () => {
  for (const [file, kind, value] of [
    ['port-scan.pcap', 'portScan', /42 distinct ports/],
    ['beaconing.pcap', 'beaconing', /9 openings.*30.00s/],
    ['dns-anomaly.pcap', 'dnsAnomaly', /NXDOMAIN 14\/14/],
  ]) {
    const data = await analyze(fixture(file));
    const finding = data.findings.find(row => row.type === kind);
    assert.ok(finding, kind);
    assert.match(finding.calculation, value);
    assert.ok(finding.bytes > 0 && finding.first !== null && finding.packetIds.length > 0 && finding.flowIds.length > 0);
    assert.ok(finding.falsePositives.length);
  }
});
test('detectors are independently callable and respect configured thresholds', () => {
  const t = thresholdSchema.parse({ rarePeerMinPackets: 5, tcpIncompleteMin: 2 });
  const collector = aggregate();
  const push = (time, src, dst, srcPort, dstPort, f, seq, ack, cleartext) => {
    collector.push({ ts: time, wireLength: 64, linkType: 1, bytes: Buffer.alloc(0) },
      { src, dst, srcPort, dstPort, transport: 'TCP', protocol: 'TCP', flags: f, seq, ack, cleartext });
  };
  const local = '10.0.0.3', remote = '203.0.113.5';
  push(0, local, remote, 45000, 9444, 2, 100, 0);
  push(2, remote, local, 9444, 45000, 18, 200, 101);
  push(4, local, remote, 45000, 9444, 16, 101, 201);
  push(5, local, remote, 45000, 9444, 24, 101, 201, 'HTTP Basic authentication indicator');
  push(6, local, remote, 45000, 9444, 17, 110, 201);
  for (let i = 1; i <= 12; i++) push(i * 1000, local, '203.0.113.9', 45001 + i, 8500 + i, 2, 1, 0);
  for (let i = 0; i < 30; i++) push(14000 + i, local, remote, 45000, 9444, 16, 110, 201);
  const context = collector.finish();
  assert.equal(suspiciousConnection(context, t).length, 1);
  assert.match(cleartext(context)[0].calculation, /authentication indicator/);
  assert.match(trafficSpike(context, t)[0].calculation, /30 packets/);
  assert.equal(tcpAnomaly(context, t).length, 1);
  assert.equal(portScan(context, t).length, 0);
  const scan = portScan(context, { ...t, scanPorts: 5 });
  assert.ok(scan.length);
  assert.equal(hostRisk(context, t, [...scan, ...tcpAnomaly(context, t)]).length, 1);
  assert.equal(beaconing(context, t).length, 0);
  assert.equal(dnsAnomaly(context, t).length, 0);
});
