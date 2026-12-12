import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { getServers } from 'node:dns';
import { isIP } from 'node:net';
import { hostname, networkInterfaces } from 'node:os';
import type { LiveCounter, LiveInterface, LiveNeighbor, LiveNetwork, LiveProbe } from '@netscope/shared';

export const support = process.platform === 'darwin' || process.platform === 'linux';
const linux = process.platform === 'linux';
const ipAddress = (value: string | undefined) => value && isIP(value.split('%')[0]!) ? value.split('%')[0] : undefined;
const macAddress = (value: string | undefined) => value && /^[\da-f]{1,2}(?::[\da-f]{1,2}){5}$/i.test(value) && !/^0+(?::0+){5}$/.test(value)
  ? value.toLowerCase().split(':').map(part => part.padStart(2, '0')).join(':') : undefined;

async function command(files: readonly string[], args: string[], timeout = 2400, signal?: AbortSignal) {
  for (const file of files) {
    const result = await new Promise<{ output?: string; missing: boolean }>(resolve => {
      execFile(file, args, { timeout, signal, maxBuffer: 256 * 1024, env: { PATH: '/usr/bin:/usr/sbin:/bin:/sbin', LC_ALL: 'C' } }, (error, stdout) => {
        resolve({ output: !error || stdout ? stdout : undefined, missing: error?.code === 'ENOENT' });
      });
    });
    if (!result.missing) return result.output;
  }
}
async function file(path: string) {
  return readFile(path, 'utf8').catch(() => undefined);
}
function parseJson<T>(value?: string): T[] {
  if (!value) return [];
  try { const parsed: unknown = JSON.parse(value); return Array.isArray(parsed) ? parsed as T[] : []; }
  catch { return []; }
}
const ipCommand = ['/usr/sbin/ip', '/sbin/ip', '/usr/bin/ip', '/bin/ip'];
const networksetup = ['/usr/sbin/networksetup'];
const scopedAddress = (ip: string) => ip.split('%')[0]!;
export async function listInterfaces(): Promise<{ supported: boolean; interfaces: LiveInterface[] }> {
  if (!support) return { supported: false, interfaces: [] };
  const routes = await getRoute();
  const ports = linux ? '' : await command(networksetup, ['-listallhardwareports']);
  const types = new Map<string, LiveInterface['type']>();
  for (const match of (ports ?? '').matchAll(/Hardware Port: ([^\n]+)\nDevice: ([^\n]+)/g)) {
    const [, label, name] = match;
    types.set(name!, /Wi-Fi|AirPort/i.test(label!) ? 'Wi-Fi' : /Ethernet/i.test(label!) ? 'Ethernet' : 'Other');
  }
  const entries = await Promise.all(Object.entries(networkInterfaces()).map(async ([name, addresses]) => {
    const mac = macAddress(addresses?.find(a => macAddress(a.mac))?.mac);
    const loopback = Boolean(addresses?.length && addresses.every(ip => ip.internal));
    const kind = loopback ? 'Loopback' : types.get(name) ?? (linux && await file(`/sys/class/net/${name}/wireless/status`) !== undefined ? 'Wi-Fi' :
      /^(wl|wlan)/.test(name) ? 'Wi-Fi' : /^(eth|enp|eno|ens)/.test(name) ? 'Ethernet' : 'Other');
    const row: LiveInterface = { name, mac, type: kind, default: routes.some(route => route.interface === name),
      addresses: (addresses ?? []).map(({ address, family, cidr, netmask }) => ({ ip: scopedAddress(address), family, cidr, netmask })) };
    return row;
  }));
  return { supported: true, interfaces: entries.sort((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name)) };
}
async function getRoute(): Promise<{ interface: string; gateway?: string }[]> {
  if (linux) {
    const routes = (await file('/proc/net/route') ?? '').split('\n').slice(1).map(row => row.trim().split(/\s+/));
    const ipv4 = routes.filter(r => r[1] === '00000000' && r[2] && Boolean(parseInt(r[3] ?? '', 16) & 1))
      .sort((a, b) => Number(a[6]) - Number(b[6])).map(r => ({ interface: r[0]!, gateway: r[2] === '00000000' ? undefined : Buffer.from(r[2]!, 'hex').reverse().join('.') }));
    const v6 = parseJson<{ dev?: string; gateway?: string }>(await command(ipCommand, ['-j', '-6', 'route', 'show', 'default']))
      .filter(r => r.dev).map(r => ({ interface: r.dev!, gateway: ipAddress(r.gateway) }));
    return [...ipv4, ...v6];
  }
  const routes = await Promise.all(['-inet', '-inet6'].map(family => command(['/sbin/route'], ['-n', 'get', family, 'default'])));
  return routes.flatMap(result => {
    const name = /^\s*interface:\s+(\S+)/m.exec(result ?? '')?.[1];
    return name ? [{ interface: name, gateway: ipAddress(/^\s*gateway:\s+(\S+)/m.exec(result ?? '')?.[1]) }] : [];
  });
}
export async function readNetwork(selected: LiveInterface): Promise<LiveNetwork> {
  const name = selected.name;
  const current = networkInterfaces()[name];
  const addresses = (current ?? []).map(({ address, family, cidr, netmask }) => ({ ip: scopedAddress(address), family, cidr, netmask }));
  const routes = await getRoute();
  const gateway = routes.find(route => route.interface === name && route.gateway)?.gateway;
  const wifi = selected.type === 'Wi-Fi';
  const detail = await (linux ? file(`/sys/class/net/${name}/operstate`) : command(['/sbin/ifconfig'], [name]));
  const state = linux ? detail?.trim() : /^\s*status:\s+(\w+)/m.exec(detail ?? '')?.[1];
  const connected = state === 'up' || state === 'active' ? true : state === 'down' || state === 'inactive' || state === 'lowerlayerdown' ? false : undefined;
  let ssid: string | undefined;
  let signalDbm: number | undefined;
  if (wifi) {
    const link = linux
      ? await command(['/usr/sbin/iw', '/sbin/iw', '/usr/bin/iw'], ['dev', name, 'link'])
      : await command(networksetup, ['-getairportnetwork', name]);
    ssid = /^\s*(?:SSID|Current Wi-Fi Network):\s*(.{1,64})$/m.exec(link ?? '')?.[1];
    const signal = /^\s*signal:\s*(-\d+)\s*dBm/m.exec(link ?? '')?.[1];
    signalDbm = signal ? Number(signal) : undefined;
  }
  const entries = linux ? [] : (await command(['/usr/sbin/scutil'], ['--dns']) ?? '').split(/\n(?=resolver #\d+)/);
  const scoped = entries.filter(block => /^\s*if_index\s*:\s*\d+\s+\(([^)]+)\)/m.exec(block)?.[1] === name);
  const dns = scoped.length ? [...new Set(scoped.flatMap(block => [...block.matchAll(/nameserver\[\d+\]\s*:\s*(\S+)/g)].flatMap(row => ipAddress(row[1]) ?? [])))] : getServers();
  const publicIp = addresses.find(({ ip, family }) => family === 'IPv4' && isPublicIPv4(ip))?.ip;
  return { ...selected, addresses, publicIp, gateway, dns, dnsScope: dns.length ? scoped.length ? 'interface' : 'system' : 'unavailable',
    connected, ssid, signalDbm, hostname: hostname().slice(0, 180) || undefined,
    operatingSystem: process.platform === 'darwin' ? 'macOS' : process.platform === 'linux' ? 'Linux' : undefined, readAt: Date.now() };
}
function isPublicIPv4(ip: string) {
  const [a, b, c] = ip.split('.').map(Number) as [number, number, number, number];
  return a > 0 && a < 224 && ![10, 127].includes(a) &&
    !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && [0, 168].includes(b)) &&
    !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) && !(a === 203 && b === 0 && c === 113);
}
export function parseDarwinCounters(text: string, name: string): LiveCounter | undefined {
  const lines = text.split('\n').map(row => row.trim().split(/\s+/));
  const keys = lines[0] ?? [];
  const values = lines.find(row => row[0]?.replace(/\*$/, '') === name && row[2]?.startsWith('<Link#'));
  if (!values) return;
  const value = (key: string) => {
    const addressOmitted = values.length === keys.length - 1 && /^\d+$/.test(values[3] ?? '');
    const raw = values[keys.indexOf(key) - Number(addressOmitted)];
    return raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : undefined;
  };
  const rx = value('Ibytes'), tx = value('Obytes');
  if (rx === undefined || tx === undefined) return;
  return { rx, tx, rxPackets: value('Ipkts'), txPackets: value('Opkts') };
}
export async function readCounters(name: string): Promise<LiveCounter | undefined> {
  if (!linux) return parseDarwinCounters(await command(['/usr/sbin/netstat'], ['-ibn', '-I', name]) ?? '', name);
  const line = (await file('/proc/net/dev') ?? '').split('\n').find(row => row.split(':')[0]?.trim() === name);
  const values = line?.split(':')[1]?.trim().split(/\s+/).map(Number);
  if (!values || values.length < 16 || !values.every(value => Number.isSafeInteger(value) && value >= 0)) return;
  return { rx: values[0]!, rxPackets: values[1], tx: values[8]!, txPackets: values[9] };
}
export function parseDarwinNeighbors(arp: string, ndp: string, name: string): LiveNeighbor[] {
  const v4 = [...arp.matchAll(/\(([^)]+)\) at (\S+) on (\S+)/g)].flatMap(match => {
    const ip = ipAddress(match[1]);
    return ip && match[3] === name && macAddress(match[2]) ? [{ ip, mac: macAddress(match[2]), state: 'cached' as const }] : [];
  });
  const v6: LiveNeighbor[] = ndp.split('\n').flatMap(row => {
    const [address, mac, intf, , state] = row.trim().split(/\s+/);
    const ip = ipAddress(address);
    return ip && intf === name && macAddress(mac) ? [{ ip, mac: macAddress(mac), state: state === 'R' ? 'reachable' : 'cached' }] : [];
  });
  return [...v4, ...v6];
}
export async function readNeighbors(name: string): Promise<LiveNeighbor[] | undefined> {
  if (linux) {
    const result = await command(ipCommand, ['-j', 'neigh', 'show', 'dev', name]);
    if (result !== undefined) {
      return parseJson<{ dst?: string; lladdr?: string; state?: string[] }>(result).flatMap(row => {
        const ip = ipAddress(row.dst);
        const mac = macAddress(row.lladdr);
        const state = row.state?.includes('REACHABLE') ? 'reachable' : row.state?.includes('FAILED') ? 'unreachable' : 'cached';
        return ip && (mac || state === 'unreachable') ? [{ ip, mac, state }] : [];
      });
    }
    const arp = await file('/proc/net/arp');
    return arp?.split('\n').slice(1).flatMap(row => {
      const [ip, , flags, address, , intf] = row.trim().split(/\s+/);
      const mac = macAddress(address);
      return ip && isIP(ip) && mac && intf === name && flags === '0x2' ? [{ ip, mac, state: 'cached' as const }] : [];
    });
  }
  const [arp, ndp] = await Promise.all([command(['/usr/sbin/arp'], ['-an']), command(['/usr/sbin/ndp'], ['-an'])]);
  if (arp === undefined && ndp === undefined) return;
  return parseDarwinNeighbors(arp ?? '', ndp ?? '', name);
}
export function parseProbe(output: string, target: string): LiveProbe | undefined {
  const summary = /(\d+) packets transmitted,\s*(\d+) (?:packets )?received/i.exec(output);
  if (!summary) return;
  const rtts = [...output.matchAll(/time[=<]\s*([\d.]+)\s*ms/g)].map(m => Number(m[1]));
  const gaps = rtts.slice(1).map((value, i) => Math.abs(value - rtts[i]!));
  return { target, sent: Number(summary[1]), replies: Number(summary[2]),
    rttMs: rtts.length ? rtts.reduce((sum, value) => sum + value, 0) / rtts.length : null,
    jitterMs: gaps.length ? gaps.reduce((sum, value) => sum + value, 0) / gaps.length : null };
}
export async function probeGateway(network: LiveNetwork, signal?: AbortSignal): Promise<LiveProbe | undefined> {
  const target = network.gateway;
  const address = network.addresses.find(address => address.family === 'IPv4');
  if (!target || isIP(target) !== 4 || !address || network.connected === false) return;
  const octets = (ip: string) => ip.split('.').map(Number);
  const mask = octets(address.netmask);
  const source = octets(address.ip);
  if (!octets(target).every((v, index) => (v & mask[index]!) === (source[index]! & mask[index]!))) return;
  const args = linux ? ['-n', '-c', '3', '-i', '0.25', '-w', '3', '-I', network.name, target] :
    ['-n', '-c', '3', '-i', '0.25', '-t', '3', '-S', address.ip, target];
  const output = await command(linux ? ['/usr/bin/ping', '/bin/ping'] : ['/sbin/ping'], args, 4250, signal);
  return output ? parseProbe(output, target) : undefined;
}
