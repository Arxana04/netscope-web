import { randomUUID, createHash } from 'node:crypto';
import type { LiveConfig, LiveDevice, LiveEvent, LiveFlow, LiveNeighbor, LiveNetwork, LiveProtocol, LiveSample } from '@netscope/shared';
import { aggregate } from '../../engine/aggregate/index.js';
import { decodePacket } from '../../engine/decoders/index.js';
import type { Decoded } from '../../engine/decoders/index.js';
import { detect } from '../../engine/detectors/index.js';
import type { Thresholds } from '../../engine/detectors/context.js';
import { createRegistry } from '../intelligence/registry.js';
import type { FingerprintProvider } from '../intelligence/registry.js';
import { normalizeAddress } from '../intelligence/endpoints.js';
import { bestHostname, identify } from '../intelligence/identity.js';
import type { RawPacket } from '../../engine/parser/reader.js';

const MAX_ACTIVE_FLOWS = 3500;
const MAX_INTERVAL_FLOWS = 200;
const MAX_DETECTOR_PACKETS = 6000;
const horizon = 120000;
const empty = Buffer.alloc(0);
const hash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 26);
const protocolOf = (packet: Decoded): LiveProtocol => packet.udpClass ?? (packet.tls ? 'TLS' : packet.http || packet.basic || packet.cleartext === 'HTTP request' ? 'HTTP' : packet.protocol);
const connectionKey = (p: Decoded) => JSON.stringify([p.transport, ...[`${p.src}/${p.srcPort ?? ''}`, `${p.dst}/${p.dstPort ?? ''}`].sort()]);
export const networkKey = (network: LiveNetwork, gatewayMac?: string) => hash(JSON.stringify([
  network.name, network.mac, network.ssid, gatewayMac ?? network.gateway, network.addresses.find(a => a.family === 'IPv4')?.cidr?.split('/')[1],
]));

type Usage = Pick<LiveDevice, 'sentBytes' | 'receivedBytes' | 'sentPackets' | 'receivedPackets' | 'protocols'>;
const noUsage = (): Usage => ({ sentBytes: 0, receivedBytes: 0, sentPackets: 0, receivedPackets: 0, protocols: {} });
export type IntervalTraffic = {
  at: number; from: number; packets: number; bytes: number; flows: LiveFlow[]; trafficAvailable: boolean;
  usage: Record<string, Usage>; protocols: Partial<Record<LiveProtocol, { packets: number; bytes: number }>>;
  truncatedFlows: boolean; dnsMs: number | null; dnsReplies: number; dnsErrors: number;
};
type Observation = { ts: number; len: number; id: number; flowId: string; packet: Decoded };
type Connection = { flow: LiveFlow; sourceSeq?: number; handshakeAck?: number; fin: Set<string> };

export function createTraffic(network: LiveNetwork, config: LiveConfig, known: LiveDevice[], onEvent: (event: LiveEvent) => void, vendor?: (mac: string) => string | undefined, fingerprint?: FingerprintProvider) {
  const registry = createRegistry(network, config, known, hash(`local:${network.name}`), event, vendor, fingerprint);
  const devices = registry.devices;
  const selected = new Set(config.devices.flatMap(ip => normalizeAddress(ip) ?? []));
  const flows = new Map<string, Connection>();
  let deltas = new Map<string, LiveFlow>();
  let usage = new Map<string, Usage>();
  let protocols: IntervalTraffic['protocols'] = {};
  let packetCount = 0;
  let bytes = 0;
  let truncatedFlows = false;
  let packetId = 0;
  let window: Observation[] = [];
  const dnsPending = new Map<string, number>();
  let dnsTime = 0;
  let dnsReplies = 0;
  let dnsErrors = 0;
  const eventKeys = new Map<string, number>();
  let intervalEvents = 0;

  function event(value: Omit<LiveEvent, 'id'>, key?: string) {
    if (intervalEvents >= 65) return;
    if (key && value.at - (eventKeys.get(key) ?? -Infinity) < horizon) return;
    if (key) {
      if (eventKeys.size >= 2000) eventKeys.delete(eventKeys.keys().next().value!);
      eventKeys.set(key, value.at);
    }
    intervalEvents++;
    onEvent({ ...value, id: randomUUID() });
  }
  const stale = new Set<string>();
  function tick(at: number) {
    for (const device of devices.values()) {
      if (device.role !== 'peer' || stale.has(device.id) || device.last < at - horizon * 2 || device.last >= at - horizon) continue;
      stale.add(device.id);
      event({ at, type: 'device', severity: 'informational', title: 'Device no longer recently observed',
        description: `${device.ip} has no recent observations.`, evidence: [`Last observation: ${new Date(device.last).toISOString()}`], devices: [device.id],
        explanations: ['An idle device or expired neighbor entry can produce the same signal.'], confidence: 'high' }, `stale:${device.id}`);
    }
  }
  function addUsage(row: LiveDevice | undefined, len: number, protocol: LiveProtocol, outgoing: boolean) {
    if (!row) return;
    const total = usage.get(row.id) ?? noUsage();
    const volume = outgoing ? 'sentBytes' : 'receivedBytes';
    const count = outgoing ? 'sentPackets' : 'receivedPackets';
    total[volume] += len;
    total[count]++;
    total.protocols[protocol] = (total.protocols[protocol] ?? 0) + len;
    usage.set(row.id, total);
  }
  function annotate(flow: LiveFlow, packet: Decoded) {
    const hostname = packet.tls ?? packet.http ?? packet.dns?.domain;
    if (hostname) flow.hostname = hostname;
    if (packet.tls) { flow.service = 'Encrypted TLS'; flow.serviceEvidence = 'ClientHello SNI'; }
    else if (packet.http) { flow.service = 'HTTP web request'; flow.serviceEvidence = 'HTTP Host header'; }
    else if (packet.udpClass) { flow.service = packet.udpClass; flow.serviceEvidence = packet.udpClass === 'QUIC' ? 'UDP/443 and recognized QUIC long header version' : 'DHCP ports and BOOTP magic cookie'; }
    else if (packet.dns) { flow.service = 'Name resolution'; flow.serviceEvidence = 'Decoded DNS message'; }
  }
  function trackDns(p: Decoded, at: number) {
    if (!p.dns || p.dnsTransaction === undefined) return;
    const key = JSON.stringify([connectionKey(p), p.dnsTransaction, p.dns.domain, p.dns.type]);
    if (!p.dns.response) {
      if (dnsPending.size >= 1800) dnsPending.delete(dnsPending.keys().next().value!);
      dnsPending.set(key, at);
      return;
    }
    const start = dnsPending.get(key);
    dnsPending.delete(key);
    if (p.dns.code !== 0) dnsErrors++;
    if (start === undefined || at < start || at - start > 30000) return;
    dnsReplies++;
    dnsTime += at - start;
  }
  function ingest(raw: RawPacket) {
    if (raw.ts === null) return;
    const packet = decodePacket(raw, true);
    if (!packet) return;
    const { src, dst, transport, flags, srcPort, dstPort } = packet;
    const discovery = packet.discovery;
    const scopedLease = discovery?.ip && selected.has(normalizeAddress(discovery.ip) ?? '');
    if (selected.size && !scopedLease && !selected.has(normalizeAddress(src) ?? '') && !selected.has(normalizeAddress(dst) ?? '')) return;
    const ts = raw.ts;
    const len = raw.wireLength;
    const protocol = protocolOf(packet);
    packetCount++;
    bytes += len;
    const totals = protocols[protocol] ?? { packets: 0, bytes: 0 };
    totals.packets++;
    totals.bytes += len;
    protocols[protocol] = totals;
    if (discovery) registry.packetDiscovery(discovery, src, packet.srcMac, ts);
    const sender = protocol !== 'ARP' || packet.arpIdentity ? registry.frame(src, packet.srcMac, ts, protocol, packet.stack) : undefined;
    const candidate = registry.association(dst, ts);
    const recipient = candidate && (!candidate.mac || !packet.dstMac || candidate.mac === packet.dstMac || candidate.role === 'local') ? candidate : undefined;
    addUsage(sender, len, protocol, true);
    addUsage(recipient, len, protocol, false);
    trackDns(packet, ts);
    const key = connectionKey(packet);
    let tracked = flows.get(key);
    const syn = (Number(flags) & 18) === 2;
    if (!tracked || (syn && (tracked.sourceSeq !== packet.seq || tracked.flow.endedAt !== undefined)) || (ts - tracked.flow.last > horizon)) {
      const id = hash(`${key}/${ts}/${packetId}`);
      tracked = { sourceSeq: syn ? packet.seq : undefined, fin: new Set(), flow: {
        id, src, dst, srcPort, dstPort, transport, protocol, first: ts, last: ts, packets: 0, bytes: 0,
        forward: 0, reverse: 0, forwardBytes: 0, reverseBytes: 0, initiation: syn ? 'syn' : 'first-observed', state: 'recent',
      } };
      if (flows.size >= MAX_ACTIVE_FLOWS) flows.delete(flows.keys().next().value!);
      flows.set(key, tracked);
      if (syn) event({ at: ts, type: 'connection', severity: 'informational', title: 'TCP connection attempt',
        description: `${src} → ${dst}:${dstPort ?? '—'}`, evidence: [`TCP SYN observed; packet #${packetId + 1}`],
        flowIds: [id], packetReferences: [packetId + 1], devices: [sender?.id, recipient?.id].filter((v): v is string => Boolean(v)),
        protocols: [transport], ports: dstPort === undefined ? [] : [dstPort], confidence: 'high' }, `syn:${src}/${dst}/${dstPort}`);
    }
    const flow = tracked.flow;
    const forward = src === flow.src && srcPort === flow.srcPort;
    const sourceDevice = forward ? sender?.id : recipient?.id;
    const destinationDevice = forward ? recipient?.id : sender?.id;
    flow.sourceDevice ??= sourceDevice;
    flow.destinationDevice ??= destinationDevice;
    if (protocol !== 'TCP' && protocol !== 'UDP') flow.protocol = protocol;
    annotate(flow, packet);
    if (tracked.sourceSeq !== undefined && flow.establishedAt === undefined) {
      if ((Number(flags) & 18) === 18 && src === flow.dst && packet.ack === ((tracked.sourceSeq + 1) >>> 0) && packet.seq !== undefined) {
        tracked.handshakeAck = (packet.seq + 1) >>> 0;
      } else if ((Number(flags) & 22) === 16 && src === flow.src && tracked.handshakeAck !== undefined && packet.ack === tracked.handshakeAck) {
        flow.establishedAt = ts;
        event({ at: ts, type: 'connection', severity: 'informational', title: 'TCP handshake completed',
          description: `${flow.src} → ${flow.dst}:${flow.dstPort ?? '—'}`,
          evidence: [`Matched SYN, SYN-ACK, and ACK; final packet #${packetId + 1}`], confidence: 'high',
          flowIds: [flow.id], packetReferences: [packetId + 1], devices: [sender?.id, recipient?.id].filter((v): v is string => Boolean(v)),
          protocols: ['TCP'], ports: flow.dstPort === undefined ? [] : [flow.dstPort],
        }, `established:${flow.src}/${flow.dst}/${flow.dstPort}`);
      }
    }
    if (Number(flags) & 1) tracked.fin.add(src);
    if (flow.endedAt === undefined && ((Number(flags) & 4) || tracked.fin.size > 1)) {
      flow.endedAt = ts;
      flow.state = 'closed';
      event({ at: ts, type: 'connection', severity: 'informational', title: 'TCP closure observed', description: `${flow.src} ↔ ${flow.dst}`,
        evidence: [Number(flags) & 4 ? 'TCP RST observed' : 'FIN observed in both directions', `Packet #${packetId + 1}`],
        flowIds: [flow.id], packetReferences: [packetId + 1], devices: [sender?.id, recipient?.id].filter((v): v is string => Boolean(v)),
        protocols: [transport], ports: dstPort === undefined ? [] : [dstPort], confidence: 'high' }, `closed:${flow.src}/${flow.dst}/${flow.dstPort}`);
    }
    flow.last = Math.max(flow.last, ts);
    const reverse = src !== flow.src || srcPort !== flow.srcPort;
    const direction = reverse ? 'reverse' : 'forward';
    const volume = reverse ? 'reverseBytes' : 'forwardBytes';
    flow.packets++;
    flow.bytes += len;
    flow[direction]++;
    flow[volume] += len;
    let part = deltas.get(flow.id);
    if (!part && deltas.size < MAX_ACTIVE_FLOWS) {
      part = { ...flow, packets: 0, bytes: 0, forward: 0, reverse: 0, forwardBytes: 0, reverseBytes: 0 };
      deltas.set(flow.id, part);
    }
    if (part) {
      part.packets++;
      part.bytes += len;
      part[direction]++;
      part[volume] += len;
      Object.assign(part, { protocol: flow.protocol, last: flow.last, sourceDevice: flow.sourceDevice, destinationDevice: flow.destinationDevice, state: flow.state, establishedAt: flow.establishedAt, endedAt: flow.endedAt,
        hostname: flow.hostname, service: flow.service, serviceEvidence: flow.serviceEvidence });
    } else truncatedFlows = true;
    window.push({ ts, len, id: ++packetId, flowId: flow.id, packet });
    if (window.length > MAX_DETECTOR_PACKETS + 200) window = window.slice(-MAX_DETECTOR_PACKETS);
  }
  function checkSecurity(at: number, thresholds: Thresholds) {
    window = window.filter(packet => packet.ts >= at - horizon);
    if (!window.length) return;
    const a = aggregate();
    for (const o of window) a.push({ ts: o.ts, linkType: 1, wireLength: o.len, bytes: empty }, o.packet);
    for (const f of detect(a.finish(), thresholds).slice(0, 18)) {
      const refs = f.packetIds.flatMap(id => window[id - 1] ?? []);
      const sources = [f.src, f.dst].filter((s): s is string => Boolean(s));
      event({ at: f.first ?? at, type: 'security', severity: f.severity, title: f.title, description: f.reason, confidence: f.confidence,
        evidence: [f.calculation, `${f.packets} packets / ${f.bytes} wire bytes in the retained evidence window`, 'Source: passive packet metadata'],
        explanations: [f.falsePositives], devices: sources.flatMap(ip => registry.association(ip, at)?.id ?? []),
        flowIds: [...new Set(refs.map(p => p.flowId))].slice(0, 30), packetReferences: refs.map(p => p.id).slice(0, 30),
        protocols: f.protocols, ports: f.ports.slice(0, 40),
      }, `security:${f.type}/${f.src ?? ''}/${f.dst ?? ''}`);
    }
  }
  function interval(from: number, at: number, available: boolean): IntervalTraffic {
    const list = [...deltas.values()].sort((a, b) => b.bytes - a.bytes);
    const result = { at, from, packets: packetCount, bytes, trafficAvailable: available, flows: list.slice(0, MAX_INTERVAL_FLOWS), usage: Object.fromEntries(usage),
      protocols, truncatedFlows: truncatedFlows || list.length > MAX_INTERVAL_FLOWS, dnsMs: dnsReplies ? dnsTime / dnsReplies : null, dnsReplies, dnsErrors };
    deltas = new Map(); usage = new Map(); protocols = {}; packetCount = 0; bytes = 0; intervalEvents = 0; truncatedFlows = false;
    dnsReplies = 0; dnsErrors = 0; dnsTime = 0;
    return result;
  }
  return { devices, refreshNetwork: registry.refreshNetwork, neighbors: registry.neighbors, observe: registry.observe,
    tick, ingest, interval, checkSecurity, drainDevices: registry.drainDevices };

}

export function mergeTraffic(intervals: IntervalTraffic[]): IntervalTraffic[] {
  const first = intervals[0], last = intervals.at(-1);
  if (!first || !last) return [];
  if (first === last) return intervals;
  const totals = windowDashboard([], intervals, [], first.at, last.at, last.at, false);
  const usage: IntervalTraffic['usage'] = {};
  const protocols: IntervalTraffic['protocols'] = {};
  let dnsTime = 0, dnsReplies = 0, dnsErrors = 0;
  let available = false;
  for (const row of intervals) {
    available ||= row.trafficAvailable;
    dnsTime += (row.dnsMs ?? 0) * row.dnsReplies;
    dnsReplies += row.dnsReplies;
    dnsErrors += row.dnsErrors;
    for (const [id, part] of Object.entries(row.usage)) {
      const total = usage[id] ??= noUsage();
      addTrafficUsage(total, part);
    }
  }
  for (const item of totals.protocols) protocols[item.name] = { bytes: item.bytes, packets: item.packets };
  return [{ at: last.at, from: first.from, packets: totals.totals.packets ?? 0, bytes: totals.totals.wireBytes ?? 0,
    flows: totals.flows.slice(0, MAX_INTERVAL_FLOWS), trafficAvailable: available, usage, protocols,
    truncatedFlows: totals.truncated || totals.flows.length > MAX_INTERVAL_FLOWS, dnsMs: dnsReplies ? dnsTime / dnsReplies : null, dnsReplies, dnsErrors }];
}
function addTrafficUsage(total: Usage, part: Usage) {
  total.sentBytes += part.sentBytes; total.receivedBytes += part.receivedBytes;
  total.sentPackets += part.sentPackets; total.receivedPackets += part.receivedPackets;
  for (const [name, count] of Object.entries(part.protocols) as [LiveProtocol, number][]) total.protocols[name] = (total.protocols[name] ?? 0) + count;
}

function historicalDevice(device: LiveDevice, to: number): LiveDevice {
  const addresses = device.addresses.filter(row => row.first <= to).map(row => ({ ...row, last: row.last <= to ? row.last : row.first }));
  const lastTraffic = device.lastTraffic !== undefined && device.lastTraffic <= to ? device.lastTraffic : undefined;
  const lastNeighbor = device.lastNeighbor !== undefined && device.lastNeighbor <= to ? device.lastNeighbor : undefined;
  const latest = [...addresses].sort((a, b) => b.last - a.last)[0];
  const identity = device.identity && identify(device.identity.evidence.filter(row => row.firstSeen <= to).map(row =>
    ({ ...row, lastSeen: row.lastSeen <= to ? row.lastSeen : row.firstSeen })));
  const vendor = identity?.evidence.find(row => row.field === 'mac-vendor')?.value;
  return { ...device, identity, vendor, addresses, lastTraffic, lastNeighbor, neighbor: undefined, hostname: identity && bestHostname(identity.evidence), ip: latest?.ip ?? device.ip,
    last: Math.max(device.first, latest?.last ?? -Infinity, lastTraffic ?? -Infinity, lastNeighbor ?? -Infinity) };
}
export function windowDashboard(samples: LiveSample[], traffic: IntervalTraffic[], registry: LiveDevice[], from: number, to: number, snapshotAt: number, running: boolean, latestTraffic?: IntervalTraffic) {
  const inRange = (at: number) => at >= from && at <= to;
  const selected = samples.filter(sample => inRange(sample.at));
  const chosen = traffic.filter(bucket => inRange(bucket.at));
  const bytes = { rx: 0, tx: 0, wireBytes: 0, packets: 0 };
  let interfaceMeasured = false;
  let trafficMeasured = false;
  const usage = new Map<string, Usage>();
  const flows = new Map<string, LiveFlow>();
  const protocols = new Map<LiveProtocol, { name: LiveProtocol; bytes: number; packets: number }>();
  let truncated = false;
  for (const sample of selected) {
    if (sample.rx === null || sample.tx === null) continue;
    interfaceMeasured = true;
    bytes.rx += sample.rx;
    bytes.tx += sample.tx;
  }
  for (const bucket of chosen) {
    trafficMeasured ||= bucket.trafficAvailable;
    if (bucket.trafficAvailable || bucket.packets) {
      bytes.wireBytes += bucket.bytes;
      bytes.packets += bucket.packets;
    }
    truncated ||= bucket.truncatedFlows;
    for (const [id, part] of Object.entries(bucket.usage)) {
      const total = usage.get(id) ?? noUsage();
      addTrafficUsage(total, part);
      usage.set(id, total);
    }
    for (const [name, value] of Object.entries(bucket.protocols) as [LiveProtocol, { packets: number; bytes: number }][]) {
      const total = protocols.get(name) ?? { name, packets: 0, bytes: 0 };
      total.packets += value.packets; total.bytes += value.bytes;
      protocols.set(name, total);
    }
    for (const part of bucket.flows) {
      const previous = flows.get(part.id);
      if (!previous) flows.set(part.id, { ...part });
      else {
        previous.bytes += part.bytes; previous.packets += part.packets;
        previous.forward += part.forward; previous.reverse += part.reverse;
        previous.forwardBytes += part.forwardBytes; previous.reverseBytes += part.reverseBytes;
        Object.assign(previous, { last: part.last, state: part.state, establishedAt: part.establishedAt ?? previous.establishedAt, endedAt: part.endedAt, protocol: part.protocol,
          hostname: part.hostname, service: part.service, serviceEvidence: part.serviceEvidence,
          sourceDevice: previous.sourceDevice ?? part.sourceDevice, destinationDevice: previous.destinationDevice ?? part.destinationDevice });
      }
    }
  }
  const current = latestTraffic ?? chosen.at(-1);
  const duration = current ? (current.at - current.from) / 1000 : 0;
  const devices = registry.filter(device => device.first <= to).map(device => {
    const recent = running && to >= snapshotAt - 1000;
    const scoped = device.last <= to ? device : historicalDevice(device, to);
    const row = { ...scoped, ...(usage.get(device.id) ?? noUsage()) };
    const last = Math.max(device.lastTraffic ?? -Infinity, device.lastNeighbor ?? -Infinity);
    const latest = selected.at(-1);
    const localActivity = device.role === 'local' && latest && (latest.rx ?? 0) + (latest.tx ?? 0) > 0;
    row.status = !recent ? 'previous' : localActivity || (device.lastTraffic && snapshotAt - device.lastTraffic <= 30000) ? 'active'
      : device.neighbor === 'unreachable' && last > snapshotAt - horizon ? 'unreachable'
      : snapshotAt - device.first <= 30000 ? 'new'
      : device.neighbor === 'reachable' && device.lastNeighbor && snapshotAt - device.lastNeighbor <= horizon ? 'reachable'
      : device.neighbor !== 'unreachable' && device.lastNeighbor && snapshotAt - device.lastNeighbor <= horizon ? 'neighbor' : 'previous';
    const currentUsage = current?.usage[row.id];
    row.downPerSecond = recent && current?.trafficAvailable && currentUsage && duration > 0 ? currentUsage.receivedBytes / duration : null;
    row.upPerSecond = recent && current?.trafficAvailable && currentUsage && duration > 0 ? currentUsage.sentBytes / duration : null;
    return row;
  }).sort((a, b) => b.sentBytes + b.receivedBytes - a.sentBytes - a.receivedBytes || b.last - a.last);
  const destinationMap = new Map<string, { ip: string; bytes: number; flows: number; packets: number }>();
  for (const flow of flows.values()) {
    if (flow.state !== 'closed' && (!running || to < snapshotAt - 1000 || snapshotAt - flow.last > 30000)) flow.state = 'quiet';
    const destination = destinationMap.get(flow.dst) ?? { ip: flow.dst, bytes: 0, flows: 0, packets: 0 };
    destination.bytes += flow.bytes; destination.flows++; destination.packets += flow.packets;
    destinationMap.set(flow.dst, destination);
  }
  const destinations = [...destinationMap.values()];
  const rankedDestinations = new Map([
    ...destinations.sort((a, b) => b.bytes - a.bytes).slice(0, 25),
    ...destinations.sort((a, b) => b.flows - a.flows).slice(0, 25),
  ].map(row => [row.ip, row]));
  return {
    samples: selected, devices, flows: [...flows.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 500),
    protocols: [...protocols.values()].sort((a, b) => b.bytes - a.bytes),
    destinations: [...rankedDestinations.values()],
    totals: { rx: interfaceMeasured ? bytes.rx : null, tx: interfaceMeasured ? bytes.tx : null,
      packets: trafficMeasured || bytes.packets ? bytes.packets : null, wireBytes: trafficMeasured || bytes.packets ? bytes.wireBytes : null },
    truncated: truncated || flows.size > 500,
  };
}
