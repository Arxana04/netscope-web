import type { EvidenceInput } from '@netscope/shared';
import { dnsName } from './dns.js';
import { ipv4Address, ipv6Address, macAddress } from './network.js';

export type PacketDiscovery = { source: 'dhcp' | 'mdns' | 'ssdp' | 'ipv6-nd'; ip?: string; mac?: string; fields: EvidenceInput[]; fingerprint?: boolean };
const ascii = (data: Buffer, maximum = 160) => {
  if (!data.length || data.length > maximum || data.some(byte => byte < 32 || byte > 126)) return;
  return data.toString('ascii').trim() || undefined;
};
const host = (word?: string) => word && /^([a-z0-9_-]+\.)*[a-z0-9_-]+$/i.test(word) ? word : undefined;
const evidence = (source: PacketDiscovery['source'], field: EvidenceInput['field'], value: string, basis: EvidenceInput['basis'] = 'advertised'): EvidenceInput =>
  ({ source, field, value, basis });

export function dhcpDiscovery(bytes: Buffer, sourcePort: number): PacketDiscovery | undefined {
  if (bytes.length < 240 || bytes[1] !== 1 || bytes[2] !== 6 || bytes.readUInt32BE(236) !== 0x63825363) return;
  const request = bytes[0] === 1 && sourcePort === 68;
  const response = bytes[0] === 2 && sourcePort === 67;
  if (!request && !response) return;
  const mac = macAddress(bytes, 28);
  const fields: EvidenceInput[] = [];
  let type: number | undefined;
  for (let at = 240, count = 0; at < bytes.length && count++ < 96;) {
    const option = bytes[at++]!;
    if (option === 255) break;
    if (option === 0) continue;
    if (at >= bytes.length) break;
    const length = bytes[at++]!;
    if (at + length > bytes.length) break;
    const value = bytes.subarray(at, at + length);
    at += length;
    if (option === 53 && length === 1) type = value[0];
    if (option === 12) {
      const name = host(ascii(value, 63));
      if (name) fields.push(evidence('dhcp', 'hostname', name));
    }
    if (request && option === 55 && length > 0 && length <= 48) fields.push(evidence('dhcp', 'dhcp-options', [...value].join(','), 'observation'));
    if (request && option === 60) {
      const vendor = ascii(value);
      if (vendor) fields.push(evidence('dhcp', 'dhcp-vendor', vendor, 'observation'));
    }
  }
  if (request && [1, 3, 8].includes(type ?? 0)) {
    return { source: 'dhcp', mac, fields, fingerprint: true };
  }
  if (response && type === 5) {
    return { source: 'dhcp', ip: ipv4Address(bytes, 16), mac, fields: [] };
  }
}

type DnsRow = { owner: string; rr: number; from: number; end: number };
function records(bytes: Buffer): DnsRow[] {
  if (bytes.length < 12 || !(bytes[2]! & 0x80) || bytes[3]! & 0x0f) return [];
  const questions = bytes.readUInt16BE(4);
  const answers = bytes.readUInt16BE(6);
  const authorities = bytes.readUInt16BE(8);
  const additional = bytes.readUInt16BE(10);
  if (questions > 20 || answers + authorities + additional > 72) return [];
  let at = 12;
  for (let n = 0; n < questions; n++) {
    const question = dnsName(bytes, at);
    if (!question || question.next + 4 > bytes.length) return [];
    at = question.next + 4;
  }
  const result: DnsRow[] = [];
  for (let n = 0; n < answers + authorities + additional; n++) {
    const owner = dnsName(bytes, at);
    if (!owner || owner.next + 10 > bytes.length) break;
    const rr = bytes.readUInt16BE(owner.next);
    const klass = bytes.readUInt16BE(owner.next + 2) & 0x7fff;
    const ttl = bytes.readUInt32BE(owner.next + 4);
    const from = owner.next + 10;
    const end = from + bytes.readUInt16BE(owner.next + 8);
    if (end > bytes.length) break;
    if (klass === 1 && ttl && (n < answers || n >= answers + authorities)) result.push({ owner: owner.value, rr, from, end });
    at = end;
  }
  return result;
}
export function mdnsDiscovery(bytes: Buffer, sender: string): PacketDiscovery | undefined {
  const rows = records(bytes);
  const own = new Set(rows.flatMap(row => {
    const ip = row.rr === 1 && row.end - row.from === 4 ? ipv4Address(bytes, row.from)
      : row.rr === 28 && row.end - row.from === 16 ? ipv6Address(bytes, row.from) : undefined;
    return ip === sender && row.owner.length <= 180 && row.owner.endsWith('.local') && host(row.owner) ? [row.owner] : [];
  }));
  if (!own.size) return;
  const fields: EvidenceInput[] = [...own].map(value => evidence('mdns', 'hostname', value));
  const instances = new Set<string>();
  for (const row of rows) {
    if (row.rr !== 33 || row.end - row.from < 7) continue;
    const target = dnsName(bytes, row.from + 6);
    if (!target || target.next !== row.end || !own.has(target.value)) continue;
    const service = /\.(_[a-z0-9-]+\._(?:tcp|udp))\.local$/.exec(row.owner)?.[1];
    if (!service) continue;
    instances.add(row.owner);
    fields.push(evidence('mdns', 'service', service));
  }
  for (const row of rows) {
    if (row.rr !== 16 || !instances.has(row.owner)) continue;
    for (let at = row.from; at < row.end;) {
      const len = bytes[at++]!;
      if (at + len > row.end) break;
      const entry = ascii(bytes.subarray(at, at + len));
      at += len;
      const pair = entry && /^(model|manufacturer|os)=(.+)$/i.exec(entry);
      if (pair) fields.push(evidence('mdns', pair[1]!.toLowerCase() as 'model' | 'manufacturer' | 'os', pair[2]!));
    }
  }
  return { source: 'mdns', fields: fields.slice(0, 18) };
}

export function ssdpDiscovery(bytes: Buffer): PacketDiscovery | undefined {
  const text = bytes.toString('latin1', 0, 2400);
  const end = text.indexOf('\r\n\r\n');
  if (end < 0) return;
  const [start, ...lines] = text.slice(0, end).split('\r\n');
  if (start !== 'NOTIFY * HTTP/1.1' && !/^HTTP\/1\.[01] 200(?: |$)/.test(start ?? '')) return;
  const fields: EvidenceInput[] = [];
  for (const line of lines.slice(0, 32)) {
    const pair = /^(NT|ST|MODELNAME|MANUFACTURER):[ \t]*([\x20-\x7e]{1,160})$/i.exec(line);
    if (!pair) continue;
    const value = pair[2]!.trim();
    if (!value) continue;
    const key = pair[1]!.toUpperCase();
    if (key === 'NT' || key === 'ST') {
      if (/^urn:[\w.:/-]+$/i.test(value)) fields.push(evidence('ssdp', 'service', value));
    } else fields.push(evidence('ssdp', key === 'MODELNAME' ? 'model' : 'manufacturer', value));
  }
  if (fields.length) return { source: 'ssdp', fields: fields.slice(0, 12) };
}

export function ndDiscovery(bytes: Buffer, sender: string, hop?: number): PacketDiscovery | undefined {
  if (hop !== 255 || bytes[1] !== 0 || bytes.length < 16 || !sender.includes(':') || sender === '::') return;
  const type = bytes[0];
  if (type !== 134 && type !== 135 && type !== 136) return;
  const start = type === 134 ? 16 : 24;
  if (bytes.length < start || (type === 136 && sender !== ipv6Address(bytes, 8))) return;
  let mac: string | undefined;
  for (let at = start; at + 2 <= bytes.length;) {
    const length = bytes[at + 1]! * 8;
    if (!length || at + length > bytes.length) return;
    if (bytes[at] === (type === 136 ? 2 : 1) && length === 8) mac = macAddress(bytes, at + 2);
    at += length;
  }
  const fields: EvidenceInput[] = [];
  if (type === 134 && /^fe[89ab]/i.test(sender) && bytes.readUInt16BE(6) > 0) {
    fields.push(evidence('ipv6-nd', 'kind', 'router', 'heuristic'));
  }
  return { source: 'ipv6-nd', mac, fields };
}

export function synStack(bytes: Buffer, hop?: number) {
  const size = (bytes[12]! >> 4) * 4;
  if (size < 20 || size > bytes.length || hop === undefined) return;
  const options: number[] = [];
  for (let i = 20; i < size;) {
    const code = bytes[i++]!;
    options.push(code);
    if (code === 0) break;
    if (code === 1) continue;
    const length = bytes[i++]!;
    if (!length || length < 2 || i + length - 2 > size) return;
    i += length - 2;
  }
  return `hop=${hop};window=${bytes.readUInt16BE(14)};options=${options.join(',')}`;
}
