import type { Analysis, AppRecord, Bucket, Flow, Host, LengthBin, PacketIndex, Protocol, ProtocolStat } from '@netscope/shared';
import type { Decoded } from '../decoders/index.js';
import type { RawPacket } from '../parser/reader.js';
import { flags } from '../decoders/transport.js';

export type Observed = PacketIndex & { src?: string; dst?: string; srcPort?: number; dstPort?: number; protocol: Protocol; cleartext?: string; unmatched?: boolean; retransmit?: boolean; seq?: number; ack?: number };
const limits = [64, 128, 256, 512, 1024, 1519];
export function hostCategory(ip: string): Host['category'] {
  if (ip.includes(':')) {
    if (/^(fc|fd|fe[89ab]|::1$)/.test(ip)) return 'internal';
    return /^[23]/.test(ip) ? 'external' : 'unknown';
  }
  const [a = 0, b = 0, c = 0] = ip.split('.').map(Number);
  if (a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)) return 'internal';
  if (!a || a >= 224 || (a === 192 && b === 0 && c !== 2)) return 'unknown';
  return 'external';
}
type InternalHost = Host & { neighbours: Set<string>; macVotes: Map<string, number> };
const earlier = (a: number | null, b: number | null) => a === null ? b : b === null ? a : Math.min(a, b);
const later = (a: number | null, b: number | null) => a === null ? b : b === null ? a : Math.max(a, b);
export const chronological = (a: PacketIndex, b: PacketIndex) => (a.ts ?? Infinity) - (b.ts ?? Infinity) || a.id - b.id;

export function bucketsFor(index: Iterable<Observed>, bucketMs: number, start: number) {
  const map = new Map<number, Bucket>();
  for (const p of index) {
    if (p.ts === null) continue;
    const ts = start + Math.floor((p.ts - start) / bucketMs) * bucketMs;
    const bucket = map.get(ts) ?? { ts, packets: 0, bytes: 0, protocols: {}, findingIds: [] };
    bucket.packets++;
    bucket.bytes += p.len;
    bucket.protocols[p.protocol] = (bucket.protocols[p.protocol] ?? 0) + 1;
    map.set(ts, bucket);
  }
  return [...map.values()].sort((a, b) => a.ts - b.ts);
}

export function aggregate() {
  const hosts = new Map<string, InternalHost>();
  const flows = new Map<string, Flow>();
  const observed: Observed[] = [];
  const protocolStats = new Map<string, ProtocolStat>();
  const dns: Analysis['dns'] = [];
  const apps = { tls: [] as AppRecord[], http: [] as AppRecord[], ssh: [] as AppRecord[] };
  const lengths: LengthBin[] = [...limits, null].map((max, i) => {
    const min = limits[i - 1] ?? 0;
    return { label: max === null ? `${min}+` : `${min}–${max - 1}`, min, max, packets: 0 };
  });
  let bytes = 0;
  let first: number | null = null;
  let last: number | null = null;
  function touch(ip: string, mac: string | undefined, peer: string, raw: RawPacket, sent: boolean, count = true) {
    const host = hosts.get(ip) ?? {
      id: ip, ip, neighbours: new Set<string>(), macVotes: new Map<string, number>(), category: hostCategory(ip), suspicious: false,
      packets: 0, bytes: 0, sent: 0, received: 0, peers: 0, first: null, last: null,
    };
    if (mac && /^[0-9a-f][02468ace]:/.test(mac) && mac !== '00:00:00:00:00:00' &&
      (host.macVotes.has(mac) || host.macVotes.size < 16)) host.macVotes.set(mac, (host.macVotes.get(mac) ?? 0) + 1);
    host.packets += Number(count);
    host.bytes += count ? raw.wireLength : 0;
    host[sent ? 'sent' : 'received'] += raw.wireLength;
    host.first = earlier(host.first, raw.ts);
    host.last = later(host.last, raw.ts);
    if (peer !== ip) host.neighbours.add(peer);
    hosts.set(ip, host);
  }

  function push(raw: RawPacket, packet: Decoded | undefined) {
    const protocol = packet?.protocol ?? 'Other';
    const transport = packet?.transport ?? 'Undecoded';
    const statKey = `${transport}/${protocol}`;
    const stat = protocolStats.get(statKey) ?? { name: protocol, packets: 0, bytes: 0, transport };
    stat.packets++;
    stat.bytes += raw.wireLength;
    protocolStats.set(statKey, stat);
    const bin = lengths.find(b => b.max === null || raw.wireLength < b.max)!;
    bin.packets++;
    bytes += raw.wireLength;
    first = earlier(first, raw.ts);
    last = later(last, raw.ts);
    const id = observed.length + 1;
    const event: Observed = { id, ts: raw.ts, len: raw.wireLength, flow: '', protocol };
    observed.push(event);
    if (!packet) return;
    const { src, dst, srcPort, dstPort, srcMac, dstMac } = packet;
    touch(src, srcMac, dst, raw, true);
    touch(dst, dstMac, src, raw, false, src !== dst);
    const a = `${src}/${srcPort ?? ''}`;
    const b = `${dst}/${dstPort ?? ''}`;
    const key = JSON.stringify([transport, ...[a, b].sort()]);
    const flow = flows.get(key) ?? { id: `flow-${flows.size + 1}`, src, dst, srcPort, dstPort, transport, protocol, packets: 0, bytes: 0, forward: 0, reverse: 0, first: null, last: null };
    const reverse = src !== flow.src || srcPort !== flow.srcPort;
    flow.packets++;
    flow.bytes += raw.wireLength;
    flow[reverse ? 'reverse' : 'forward']++;
    flow.first = earlier(flow.first, raw.ts);
    flow.last = later(flow.last, raw.ts);
    flows.set(key, flow);
    Object.assign(event, { flow: flow.id, reverse, src, dst, srcPort, dstPort, flags: packet.flags, seq: packet.seq, ack: packet.ack, cleartext: packet.cleartext });
    const app = { id, ts: raw.ts, src, dst };
    if (packet.dns && dns.length < 50000) dns.push({ ...app, ...packet.dns });
    for (const name of ['tls', 'http', 'ssh'] as const) {
      const value = packet[name];
      if (value && apps[name].length < 50000) apps[name].push({ ...app, value });
    }
  }

  function finish() {
    observed.sort(chronological);
    const flowPackets = new Map<string, Observed[]>();
    for (const event of observed) {
      const rows = flowPackets.get(event.flow);
      if (rows) rows.push(event);
      else if (event.flow) flowPackets.set(event.flow, [event]);
    }
    for (const flow of flows.values()) {
      if (flow.transport !== 'TCP') continue;
      const attempts = new Map<string, { open: Observed; synAck?: number; complete: boolean }>();
      const expectedAck = new Map<string, ReturnType<typeof attempts.get>>();
      const health = { attempts: 0, synAck: 0, complete: 0, incomplete: 0, repeated: 0, resets: 0, fin: 0 };
      for (const event of flowPackets.get(flow.id) ?? []) {
        const f = event.flags ?? 0;
        if (f & flags.rst) health.resets++;
        if (f & flags.fin) health.fin++;
        if (event.seq === undefined) continue;
        if ((f & flags.syn) && !(f & flags.ack)) {
          const key = `${Number(event.reverse)}:${(event.seq + 1) >>> 0}`;
          if (attempts.has(key)) { health.repeated++; event.retransmit = true; }
          else attempts.set(key, { open: event, complete: false });
        } else if ((f & flags.syn) && (f & flags.ack)) {
          const attempt = attempts.get(`${Number(!event.reverse)}:${event.ack}`);
          if (attempt && attempt.synAck === undefined) {
            attempt.synAck = (event.seq + 1) >>> 0;
            expectedAck.set(`${Number(!event.reverse)}:${attempt.synAck}`, attempt);
            health.synAck++;
          }
        } else if ((f & flags.ack) && !(f & flags.rst)) {
          const attempt = expectedAck.get(`${Number(event.reverse)}:${event.ack}`);
          if (attempt && !attempt.complete) { attempt.complete = true; health.complete++; }
        }
      }
      health.attempts = attempts.size;
      health.incomplete = attempts.size - health.complete;
      for (const attempt of attempts.values()) if (!attempt.complete) attempt.open.unmatched = true;
      flow.tcp = health;
    }
    const hostnames = new Map<string, string>();
    for (const row of dns) if (row.response && (row.type === 1 || row.type === 28)) {
      for (const value of row.answers) if (/^[0-9.]+$/.test(value) || value.includes(':')) hostnames.set(value, row.domain);
    }
    const hostList: Host[] = [...hosts.values()].map(({ neighbours, macVotes, ...host }) => ({
      ...host, peers: neighbours.size, mac: [...macVotes].sort((a, b) => b[1] - a[1])[0]?.[0], hostname: hostnames.get(host.ip),
    })).sort((a, b) => b.bytes - a.bytes);
    const flowList = [...flows.values()].sort((a, b) => b.bytes - a.bytes);
    const protocols = [...protocolStats.values()].sort((a, b) => b.packets - a.packets);
    const duration = first !== null && last !== null ? last - first : 0;
    const bucketMs = Math.max(1000, Math.ceil(duration / 1600 / 1000) * 1000);
    return {
      observed, flowPackets,
      stats: { packets: observed.length, bytes, first, last, duration, hosts: hostList.length, flows: flowList.length, protocols: new Set(protocols.map(p => p.name)).size, findings: 0 },
      hosts: hostList, flows: flowList, protocols, lengths, dns, ...apps, bucketMs,
      timeline: bucketsFor(observed, bucketMs, first ?? 0),
    };
  }
  return { push, finish };
}
