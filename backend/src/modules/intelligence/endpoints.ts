import { BlockList, isIP } from 'node:net';
import type { EndpointKind, LiveNetwork } from '@netscope/shared';

const ipv4Number = (value: string) => value.split('.').reduce((out, byte) => (out * 256 + Number(byte)) >>> 0, 0);
const ipv4String = (value: number) => [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.');
export function normalizeAddress(value: string) {
  const address = value.split('%', 1)[0]!.toLowerCase();
  const version = isIP(address);
  if (version === 4) return address;
  if (version !== 6) return;
  const normalized = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const mapped = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/.exec(normalized);
  return mapped ? ipv4String(parseInt(mapped[1]!, 16) * 65536 + parseInt(mapped[2]!, 16)) : normalized;
}
function prefixFromMask(mask: string) {
  if (isIP(mask) !== 4) return;
  const bits = ipv4Number(mask).toString(2).padStart(32, '0');
  if (/^1*0*$/.test(bits)) return bits.indexOf('0') < 0 ? 32 : bits.indexOf('0');
}

export function addressScope(network: Pick<LiveNetwork, 'addresses' | 'gateway'>) {
  const subnets = new BlockList();
  const broadcasts = new Set<string>(['255.255.255.255']);
  const local = new Set<string>();
  const gateway = network.gateway && normalizeAddress(network.gateway);
  for (const row of network.addresses) {
    const ip = normalizeAddress(row.ip);
    if (!ip) continue;
    local.add(ip);
    const version = isIP(ip);
    const prefixText = row.cidr?.split('/')[1];
    const prefix = prefixText && /^\d+$/.test(prefixText) ? Number(prefixText) : version === 4 ? prefixFromMask(row.netmask) : undefined;
    if (prefix === undefined || prefix < 0 || prefix > (version === 4 ? 32 : 128)) continue;
    // A default route is not an on-link subnet.
    if (prefix === 0) continue;
    subnets.addSubnet(ip, prefix, version === 4 ? 'ipv4' : 'ipv6');
    if (version === 4 && prefix <= 30) broadcasts.add(ipv4String(ipv4Number(ip) | (0xffffffff >>> prefix)));
  }
  function classify(value: string): EndpointKind {
    const ip = normalizeAddress(value);
    if (!ip) return 'unknown';
    if (ip === '0.0.0.0' || ip === '::') return 'unspecified';
    if (ip === '::1' || ip.startsWith('127.')) return 'loopback';
    if (broadcasts.has(ip)) return 'broadcast';
    const version = isIP(ip);
    if (version === 4) {
      const first = Number(ip.split('.')[0]);
      if (first >= 224 && first <= 239) return 'multicast';
      if (first === 0 || first >= 240) return 'unknown';
    } else if (ip.startsWith('ff')) return 'multicast';
    if (local.has(ip)) return 'local';
    if (gateway === ip) return 'gateway';
    if (version === 6 && /^fe[89ab][\da-f]:/.test(ip)) return 'peer';
    if (subnets.check(ip, version === 4 ? 'ipv4' : 'ipv6')) return 'peer';
    return 'external';
  }
  return { local, gateway, classify };
}
export const physicalEndpoint = (kind: EndpointKind) => kind === 'local' || kind === 'gateway' || kind === 'peer';
export function unicastMac(value: string | undefined) {
  const mac = value?.toLowerCase();
  if (!mac || !/^(?:[\da-f]{2}:){5}[\da-f]{2}$/.test(mac) || mac === '00:00:00:00:00:00') return;
  return (Number.parseInt(mac.slice(0, 2), 16) & 1) === 0 ? mac : undefined;
}
export const privateMac = (value: string) => (Number.parseInt(value.slice(0, 2), 16) & 2) !== 0;
