import { randomUUID } from 'node:crypto';
import type { EvidenceInput, LiveConfig, LiveDevice, LiveEvent, LiveNeighbor, LiveNetwork } from '@netscope/shared';
import { addEvidence, advertisedService, bestHostname, identify } from './identity.js';
import { addressScope, normalizeAddress, physicalEndpoint, privateMac, unicastMac } from './endpoints.js';
import type { PacketDiscovery } from '../../engine/decoders/discovery.js';

const maxDevices = 500;
const activeBinding = 120000;
const privateBinding = 86400000;
const publicBinding = 7 * privateBinding;
const used = (): Pick<LiveDevice, 'sentBytes' | 'receivedBytes' | 'sentPackets' | 'receivedPackets' | 'protocols'> =>
  ({ sentBytes: 0, receivedBytes: 0, sentPackets: 0, receivedPackets: 0, protocols: {} });
type Emit = (value: Omit<LiveEvent, 'id'>, key?: string) => void;
export type FingerprintProvider = (fields: EvidenceInput[]) => EvidenceInput[];

export function createRegistry(network: LiveNetwork, config: LiveConfig, previous: LiveDevice[], localId: string, emit: Emit,
  vendor?: (mac: string) => string | undefined, fingerprint?: FingerprintProvider) {
  const scope = addressScope(network);
  const selected = new Set(config.devices.flatMap(address => normalizeAddress(address) ?? []));
  const devices = new Map<string, LiveDevice>();
  const bindings = new Map<string, { id: string; at: number }>();
  const macs = new Map<string, { id: string; at: number }>();
  const pendingDhcp = new Map<string, { at: number; fields: EvidenceInput[] }>();
  const updated = new Set<string>();
  const refresh = new Map<string, number>();
  const primary = [...scope.local].find(ip => !ip.includes(':')) ?? [...scope.local][0];
  for (const old of [...previous].sort((a, b) => a.last - b.last).slice(-maxDevices)) {
    const addresses = old.addresses.filter(entry => physicalEndpoint(scope.classify(entry.ip)));
    if (!addresses.length || (old.role === 'local' && old.id !== localId)) continue;
    const ip = addresses.find(value => value.ip === old.ip)?.ip ?? addresses.at(-1)!.ip;
    const row = { ...structuredClone(old), ip, addresses, ...used(), downPerSecond: null, upPerSecond: null };
    devices.set(row.id, row);
    for (const address of addresses) {
      const addressKey = normalizeAddress(address.ip)!;
      if ((bindings.get(addressKey)?.at ?? -Infinity) <= address.last) bindings.set(addressKey, { id: row.id, at: address.last });
    }
    const mac = unicastMac(row.mac);
    if (mac) macs.set(mac, { id: row.id, at: row.last });
  }
  function permitted(ip: string) {
    const kind = scope.classify(ip);
    return physicalEndpoint(kind) && (!selected.size || kind === 'local' || kind === 'gateway' || selected.has(ip));
  }
  const statusSource = new Set<EvidenceInput['source']>(['arp', 'ipv6-nd', 'packet', 'mdns', 'ssdp']);
  const supplementarySource = new Set<EvidenceInput['source']>(['neighbor-cache', 'router', 'nmap']);
  function remember(row: LiveDevice, fields: EvidenceInput[], at: number) {
    const additions = fields.filter(input => {
      const key = JSON.stringify([row.id, input.source, input.field, input.value]);
      const last = refresh.get(key);
      if (last !== undefined && at - last < 30000) return false;
      if (refresh.size >= 6000) refresh.delete(refresh.keys().next().value!);
      refresh.set(key, at);
      return true;
    });
    if (!additions.length && row.identity) return;
    const records = addEvidence(row.identity?.evidence ?? [], additions, at);
    row.identity = identify(records);
    if (records.some(e => e.field === 'hostname')) row.hostname = bestHostname(records);
  }
  function association(ip: string, timestamp: number) {
    const binding = bindings.get(ip);
    if (!binding) return;
    const row = devices.get(binding.id);
    return row && (row.role === 'local' || timestamp - binding.at < activeBinding) ? row : undefined;
  }

  function observe(value: string, addressMac: string | undefined, at: number, source: EvidenceInput['source'],
    fields: EvidenceInput[] = [], neighbor?: LiveNeighbor['state']) {
    const ip = normalizeAddress(value);
    if (!ip || !permitted(ip)) return;
    const role = scope.classify(ip) as LiveDevice['role'];
    const mac = unicastMac(addressMac);
    const priorKey = bindings.get(ip);
    const prior = priorKey && devices.get(priorKey.id);
    const sameMac = mac && macs.get(mac);
    const existing = sameMac && at - sameMac.at <= (privateMac(mac) ? privateBinding : publicBinding)
      ? devices.get(sameMac.id) : undefined;
    if (prior?.mac && mac && prior.mac !== mac && priorKey &&
        (at < priorKey.at || (supplementarySource.has(source) && at - (prior.lastTraffic ?? -Infinity) < activeBinding))) return;
    if (source === 'neighbor-cache' && neighbor === 'unreachable' && (!prior || (mac && prior.mac && prior.mac !== mac))) return;
    const ipOnly = prior && priorKey && at - priorKey.at <= activeBinding && (!prior.mac || !mac || prior.mac === mac) ? prior : undefined;
    const reused = role === 'local' ? devices.get(localId) : existing?.role !== 'local' ? existing ?? ipOnly : undefined;
    if (!reused && devices.size >= maxDevices) return;
    const row: LiveDevice = reused ?? {
      id: role === 'local' ? localId : randomUUID(),
      ip, role, mac, vendor: mac ? vendor?.(mac) : undefined, addresses: [], first: at, last: at, status: 'new',
      ...used(), downPerSecond: null, upPerSecond: null,
    };
    const priorStatus = row.neighbor;
    if (role !== 'peer') row.role = role;
    if (mac && !row.mac) { row.mac = mac; row.vendor = vendor?.(mac); }
    if (statusSource.has(source)) row.lastTraffic = Math.max(at, row.lastTraffic ?? -Infinity);
    if (source === 'neighbor-cache' && (row.lastNeighbor === undefined || at >= row.lastNeighbor)) { row.lastNeighbor = at; row.neighbor = neighbor; }
    if (at >= row.last) row.ip = row.role === 'local' ? primary ?? ip : ip;
    row.last = Math.max(at, row.last);
    const seen = row.addresses.find(item => item.ip === ip);
    if (seen) seen.last = Math.max(at, seen.last);
    else {
      if (row.addresses.length >= 24) row.addresses.shift();
      row.addresses.push({ ip, first: at, last: at });
      if (reused && role !== 'local') emit({ at, type: 'device', severity: 'informational', title: 'Address associated with known device',
        description: `${ip} was observed with a matching device identity.`, evidence: [`Observation source: ${source}`], devices: [row.id] }, `address:${row.id}/${ip}`);
    }
    const base: EvidenceInput[] = [{ source, field: 'address', value: ip, basis: source === 'os-interface' ? 'system' : 'observation',
      detail: mac ? `Link address ${mac}` : undefined }];
    if (row.vendor) base.push({ source: 'ieee', field: 'mac-vendor', value: row.vendor, basis: 'observation', detail: 'Local MAC prefix registry' });
    if (source === 'os-interface' && role === 'gateway') base.push({ source, field: 'kind', value: 'router', basis: 'system', detail: 'Operating system default gateway' });
    if (source === 'os-interface' && role === 'local') {
      if (network.hostname) base.push({ source, field: 'hostname', value: network.hostname, basis: 'system' });
      if (network.operatingSystem) base.push({ source, field: 'os', value: network.operatingSystem, basis: 'system' });
    }
    remember(row, [...base, ...fields], at);
    if (!reused && role === 'peer' && neighbor !== 'unreachable') emit({ at, type: 'device', severity: 'informational', title: 'First device observation',
      description: `${ip} was first observed by this workspace.`, evidence: [`Source: ${source}`, mac ? `MAC: ${mac}` : 'MAC unavailable'],
      devices: [row.id], confidence: 'high' }, `new:${row.id}`);
    if (prior?.mac && mac && prior.mac !== mac) emit({ at, type: 'device', severity: 'low', title: 'Address association changed',
      description: `${ip} was observed with a different MAC address.`, evidence: [`Previous MAC: ${prior.mac}`, `Observed MAC: ${mac}`],
      devices: [row.id, prior.id], explanations: ['DHCP renewal, a private MAC, or a different device using the address.'], confidence: 'high' }, `changed:${ip}/${mac}`);
    if (source === 'neighbor-cache' && priorStatus !== 'unreachable' && neighbor === 'unreachable') emit({
      at, type: 'device', severity: 'low', title: 'Neighbor reported unreachable', description: `The OS reported ${ip} as unreachable.`,
      evidence: ['OS neighbor state: FAILED'], devices: [row.id], confidence: 'medium',
    }, `unreachable:${row.id}`);
    devices.set(row.id, row);
    if (row.mac && (!macs.has(row.mac) || at >= macs.get(row.mac)!.at)) macs.set(row.mac, { id: row.id, at });
    if (!priorKey || (at >= priorKey.at && (source !== 'os-interface' || role === 'local'))) bindings.set(ip, { id: row.id, at });
    if (bindings.size > maxDevices * 24) bindings.delete(bindings.keys().next().value!);
    updated.add(row.id);
    return row;
  }

  function packetDiscovery(observation: PacketDiscovery, sender: string, frameMac: string | undefined, at: number) {
    const reported = unicastMac(observation.mac);
    const linkMac = unicastMac(frameMac);
    const fields = observation.fields.flatMap(row => row.field === 'service' && (observation.source === 'mdns' || observation.source === 'ssdp')
      ? advertisedService(observation.source, row.value) : [row]);
    if (observation.source === 'dhcp' && observation.fingerprint) {
      if (!reported || (linkMac && linkMac !== reported)) return;
      const combined = [...fields, ...(fingerprint?.(fields) ?? [])];
      if (!permitted(sender) || !linkMac) {
        if (!selected.size && linkMac) {
          if (pendingDhcp.size >= 256) pendingDhcp.delete(pendingDhcp.keys().next().value!);
          pendingDhcp.set(reported, { at, fields: combined });
        }
        return;
      }
      return observe(sender, reported, at, observation.source, combined);
    }
    if (observation.source === 'dhcp' && observation.ip && reported) {
      return observe(observation.ip, reported, at, observation.source, takeDhcp(reported, at));
    }
    if (observation.source === 'ipv6-nd' && linkMac && reported && linkMac !== reported) return;
    return observe(sender, linkMac ?? reported, at, observation.source, fields);
  }

  function takeDhcp(mac: string | undefined, at: number) {
    if (!mac) return [];
    const value = pendingDhcp.get(mac);
    if (!value) return [];
    pendingDhcp.delete(mac);
    return at - value.at <= 120000 ? value.fields : [];
  }
  function frame(ip: string, mac: string | undefined, at: number, protocol: string, stack?: string) {
    if (!permitted(ip)) return;
    const resolved = unicastMac(mac);
    const fields = takeDhcp(resolved, at);
    if (stack) fields.push({ source: 'packet', field: 'tcp-fingerprint', value: stack, basis: 'observation' });
    return observe(ip, resolved, at, protocol === 'ARP' ? 'arp' : 'packet', fields);
  }
  return { devices, scope, permitted, observe, frame, packetDiscovery,
    association: (ip: string, at: number) => { const normalized = normalizeAddress(ip); return normalized ? association(normalized, at) : undefined; },
    refreshNetwork(at: number) {
      for (const ip of scope.local) if (scope.classify(ip) === 'local' &&
        !devices.get(localId)?.identity?.evidence.some(row => row.source === 'os-interface' && row.field === 'address' && row.value === ip)) {
        observe(ip, network.mac, at, 'os-interface');
      }
      if (scope.gateway && !bindings.has(scope.gateway)) observe(scope.gateway, undefined, at, 'os-interface');
    },
    neighbors(rows: LiveNeighbor[], at: number) {
      for (const row of rows.slice(0, maxDevices * 2)) observe(row.ip, row.mac, at, 'neighbor-cache', [], row.state);
    },
    drainDevices() {
      const rows = [...updated].flatMap(id => devices.get(id) ?? []).map(row => structuredClone(row));
      updated.clear();
      return rows;
    },
  };
}
