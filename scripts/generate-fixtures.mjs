import { mkdir, writeFile } from 'node:fs/promises';
const directory = new URL('../backend/test-fixtures/', import.meta.url);
await mkdir(directory, { recursive: true });
const start = Date.UTC(2026, 5, 18, 14, 32, 0);
const ip = (value) => Buffer.from(value.split('.').map(Number));
const mac = (value) => Buffer.from([2, 138, ...ip(value)]);
const local = (n) => `192.168.1.${n}`;
const resolver = local(1);
const publicHosts = ['203.0.113.42', '198.51.100.21', '192.0.2.14', '203.0.113.91', '198.51.100.53', '192.0.2.80'];
const packet = (at, src, dst, transport, bytes) => {
  const header = Buffer.alloc(34);
  mac(dst).copy(header);
  mac(src).copy(header, 6);
  header.writeUInt16BE(0x0800, 12);
  header[14] = 0x45;
  header.writeUInt16BE(bytes.length + 20, 16);
  header[22] = 64;
  header[23] = transport;
  ip(src).copy(header, 26);
  ip(dst).copy(header, 30);
  return { ts: start + at, bytes: Buffer.concat([header, bytes]) };
};
function tcp(at, src, dst, sport, dport, flag, seq, ack, body = Buffer.alloc(0)) {
  const header = Buffer.alloc(20);
  header.writeUInt16BE(sport, 0);
  header.writeUInt16BE(dport, 2);
  header.writeUInt32BE(seq, 4);
  header.writeUInt32BE(ack, 8);
  header.set([0x50, flag, 0xff, 0xff], 12);
  return packet(at, src, dst, 6, Buffer.concat([header, body]));
}
function udp(at, src, dst, sport, dport, body) {
  const header = Buffer.alloc(8);
  header.writeUInt16BE(sport, 0);
  header.writeUInt16BE(dport, 2);
  header.writeUInt16BE(body.length + 8, 4);
  return packet(at, src, dst, 17, Buffer.concat([header, body]));
}
function dns(at, client, port, domain, answer, nxdomain = false) {
  const labels = Buffer.concat([...domain.split('.').map(label => Buffer.concat([Buffer.from([label.length]), Buffer.from(label)])), Buffer.from([0, 0, 1, 0, 1])]);
  const head = Buffer.from([0x72, 0x52, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
  const query = udp(at, client, resolver, port, 53, Buffer.concat([head, labels]));
  head[2] = 0x81;
  head[3] = nxdomain ? 0x83 : 0x80;
  head[7] = answer ? 1 : 0;
  const rr = answer ? Buffer.concat([Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 40, 0, 4]), ip(answer)]) : Buffer.alloc(0);
  return [query, udp(at + 12, resolver, client, 53, port, Buffer.concat([head, labels, rr]))];
}
const u16 = value => Buffer.from([value >> 8, value & 255]);
function hello(host) {
  const name = Buffer.from(host);
  const list = Buffer.concat([u16(name.length + 3), Buffer.from([0]), u16(name.length), name]);
  const extension = Buffer.concat([Buffer.from([0, 0]), u16(list.length), list]);
  const content = Buffer.concat([Buffer.from([3, 3]), Buffer.alloc(32), Buffer.from([0, 0, 2, 0xc0, 0x2f, 1, 0]), u16(extension.length), extension]);
  return Buffer.concat([Buffer.from([22, 3, 3]), u16(content.length + 4), Buffer.from([1, 0]), u16(content.length), content]);
}
function session(at, src, dst, sport, dport, body, extra = 0) {
  const packets = [
    tcp(at, src, dst, sport, dport, 2, 100, 0),
    tcp(at + 7, dst, src, dport, sport, 18, 400, 101),
    tcp(at + 9, src, dst, sport, dport, 16, 101, 401),
    tcp(at + 19, src, dst, sport, dport, 24, 101, 401, body),
  ];
  let seq = 401;
  for (let j = 0; j < extra; j++) {
    const response = Buffer.alloc(440 + ((j * 271 + sport) % 990), 3);
    packets.push(tcp(at + 24 + j * 14, dst, src, dport, sport, 24, seq, 101 + body.length, response));
    seq += response.length;
  }
  packets.push(tcp(at + 30 + extra * 14, src, dst, sport, dport, 17, 101 + body.length, seq));
  return packets;
}

const browsing = [
  ...dns(0, local(12), 49001, 'portal.example.test', publicHosts[0]),
  ...session(100, local(12), publicHosts[0], 50101, 443, hello('portal.example.test'), 3),
  ...session(900, local(12), local(5), 50102, 22, Buffer.from('SSH-2.0-NetScopeFixture\r\n')),
  packet(2100, local(12), local(5), 1, Buffer.from([8, 0, 0, 0, 0, 1, 0, 1])),
  udp(3200, local(12), publicHosts[1], 50700, 443, Buffer.alloc(32)),
];
const scan = Array.from({ length: 42 }, (_, i) => tcp(i * 170, local(24), publicHosts[0], 58000 + i, 8000 + i, 2, 100, 0));
const beacon = Array.from({ length: 9 }, (_, i) => session(i * 30000, local(18), publicHosts[1], 56000 + i, 443, hello('sync.example.test'))).flat();
const dnsAnomaly = Array.from({ length: 14 }, (_, i) => dns(i * 1000, local(33), 59000 + i, `q7r3vj0ysz1xmf49kpd8nb2wge6tha${i}.telemetry.test`, undefined, true)).flat();

let state = 82123;
function random() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 2 ** 32;
}
const demo = [];
const domains = ['portal', 'assets', 'docs', 'updates', 'cache', 'api'].map(name => `${name}.example.test`);
let sourcePort = 10000;
for (let i = 0; i < 1350; i++) {
  const amplitude = 0.28 + 0.37 * Math.sin(i / 91) ** 2 + 0.27 * Math.sin(i / 46 + 0.9) ** 2;
  if (random() > amplitude) continue;
  const at = i * 1000 + Math.floor(random() * 630);
  const client = local(random() < 0.65 ? [104, 12, 18, 24, 33][Math.floor(random() * 5)] : 110 + Math.floor(random() * 17));
  const host = Math.floor(random() * publicHosts.length);
  demo.push(...session(at, client, publicHosts[host], sourcePort++, 443, hello(domains[host]), 3 + Math.floor(random() * 13)));
  if (i % 2 === 0) demo.push(...dns(at + 143, client, sourcePort++, domains[host], publicHosts[host]));
  if (i % 3 === 0) demo.push(udp(at + 409, client, publicHosts[(host + 2) % publicHosts.length], sourcePort++, 443, Buffer.alloc(1024)));
  if (i % 16 === 0) demo.push(packet(at + 518, client, resolver, 1, Buffer.from([8, 0, 0, 0, 0, 0, 0, 1])));
}
const offset = (rows, at) => rows.map(p => ({ ...p, ts: p.ts + at }));
demo.push(...offset(browsing, 0), ...offset(scan, 874000), ...offset(beacon, 475000), ...offset(dnsAnomaly, 1114000));
demo.push(...session(677000, local(104), publicHosts[5], 57001, 80, Buffer.from('GET /health HTTP/1.1\r\nHost: status.example.test\r\n\r\n'), 8));
demo.push(...session(1204000, local(12), publicHosts[5], 57002, 9444, hello('lab.example.test'), 13));
for (let i = 0; i < 9; i++) demo.push(...session(318000 + i * 2, local(104), publicHosts[2], 57010 + i, 443, hello('docs.example.test'), 21));

function pcap(rows, little = true, nano = false) {
  const h = Buffer.alloc(24);
  const writer = (b, n, offset) => little ? b.writeUInt32LE(n, offset) : b.writeUInt32BE(n, offset);
  writer(h, nano ? 0xa1b23c4d : 0xa1b2c3d4, 0);
  little ? h.set([2, 0, 4, 0], 4) : h.set([0, 2, 0, 4], 4);
  writer(h, 65535, 16);
  writer(h, 1, 20);
  return Buffer.concat([h, ...[...rows].sort((a, b) => a.ts - b.ts).flatMap(p => {
    const header = Buffer.alloc(16);
    writer(header, Math.floor(p.ts / 1000), 0);
    writer(header, (p.ts % 1000) * (nano ? 1000000 : 1000), 4);
    writer(header, p.bytes.length, 8);
    writer(header, p.bytes.length, 12);
    return [header, p.bytes];
  })]);
}
function pcapng(rows) {
  function block(type, payload) {
    const data = Buffer.alloc(12 + payload.length);
    data.writeUInt32LE(type, 0);
    data.writeUInt32LE(data.length, 4);
    payload.copy(data, 8);
    data.writeUInt32LE(data.length, data.length - 4);
    return data;
  }
  const section = Buffer.alloc(16);
  section.writeUInt32LE(0x1a2b3c4d);
  section.writeUInt16LE(1, 4);
  section.writeBigInt64LE(-1n, 8);
  const interfaceData = Buffer.from([1, 0, 0, 0, 255, 255, 0, 0, 9, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, 0]);
  const packets = rows.map(p => {
    const payload = Buffer.alloc(20 + Math.ceil(p.bytes.length / 4) * 4);
    payload.writeUInt32LE(Number(BigInt(p.ts * 1000) >> 32n), 4);
    payload.writeUInt32LE(Number(BigInt(p.ts * 1000) & 0xffffffffn), 8);
    payload.writeUInt32LE(p.bytes.length, 12);
    payload.writeUInt32LE(p.bytes.length, 16);
    p.bytes.copy(payload, 20);
    return block(6, payload);
  });
  const sample = rows.at(-1).bytes;
  const simple = Buffer.alloc(4 + Math.ceil(sample.length / 4) * 4);
  simple.writeUInt32LE(sample.length);
  sample.copy(simple, 4);
  return Buffer.concat([block(0x0a0d0d0a, section), block(1, interfaceData), ...packets, block(3, simple)]);
}

const fixtures = {
  'office-network.pcap': pcap(demo), 'normal-browsing.pcap': pcap(browsing), 'normal-browsing.pcapng': pcapng(browsing),
  'big-endian-nano.pcap': pcap(browsing, false, true), 'port-scan.pcap': pcap(scan),
  'beaconing.pcap': pcap(beacon), 'dns-anomaly.pcap': pcap(dnsAnomaly),
  'truncated.pcap': pcap(browsing).subarray(0, -13), 'corrupt.pcapng': pcapng(browsing).subarray(0, -3),
};
await Promise.all(Object.entries(fixtures).map(([filename, data]) => writeFile(new URL(filename, directory), data)));
