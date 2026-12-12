import type { EvidenceInput } from '@netscope/shared';
import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { normalizeAddress, unicastMac } from './endpoints.js';

export const inventorySchema = z.object({
  format: z.enum(['nmap-xml', 'openwrt-leases']),
  authorized: z.literal(true),
  content: z.string().trim().min(1).max(8000),
}).strict();
export type InventoryInput = z.infer<typeof inventorySchema>;
export type InventoryObservation = { ip: string; mac?: string; source: 'router' | 'nmap'; evidence: EvidenceInput[] };
type NmapHost = { ips: Set<string>; mac?: string; up: boolean; evidence: EvidenceInput[] };

function nmapInventory(xml: string): InventoryObservation[] {
  const parser = new SaxesParser();
  const path: string[] = [];
  const records: InventoryObservation[] = [];
  let host: NmapHost | undefined;
  parser.on('doctype', value => { if (value.trim() !== 'nmaprun') throw new Error('Unsupported XML declaration'); });
  parser.on('opentag', ({ name, attributes }) => {
    path.push(name);
    const position = path.join('/');
    if (path.length > 24 || (path.length === 1 && name !== 'nmaprun')) throw new Error('Expected Nmap XML');
    if (position === 'nmaprun/host') host = { ips: new Set(), up: false, evidence: [] };
    if (!host) return;
    const record = (field: EvidenceInput['field'], value: string | undefined, detail: string) => {
      if (value?.trim() && host!.evidence.length < 16) {
        host!.evidence.push({ source: 'nmap', field, value: value.trim().slice(0, 180), basis: 'heuristic', detail });
      }
    };
    if (position === 'nmaprun/host/status') host.up = attributes.state === 'up';
    if (position === 'nmaprun/host/address') {
      if (attributes.addrtype === 'mac') host.mac = unicastMac(attributes.addr);
      else if (attributes.addrtype === 'ipv4' || attributes.addrtype === 'ipv6') {
        const address = normalizeAddress(attributes.addr ?? '');
        if (address && host.ips.size < 24) host.ips.add(address);
      }
    }
    if (position === 'nmaprun/host/hostnames/hostname') record('hostname', attributes.name, 'Hostname from imported Nmap results');
    if (position === 'nmaprun/host/os/osmatch') record('os', attributes.name, 'OS fingerprint from imported Nmap results');
    if (position === 'nmaprun/host/ports/port/service' && attributes.method === 'probed') {
      record('service', [attributes.name, attributes.product].filter(Boolean).join(' '), 'Service fingerprint from imported Nmap results');
    }
  });
  parser.on('closetag', () => {
    if (path.length === 2 && path[1] === 'host' && host) {
      if (host.up) for (const ip of host.ips) records.push({ ip, mac: host.mac, source: 'nmap', evidence: host.evidence });
      host = undefined;
    }
    path.pop();
  });
  parser.write(xml).close();
  return records;
}

export function parseInventory(input: InventoryInput, at: number): InventoryObservation[] {
  if (input.format === 'nmap-xml') return nmapInventory(input.content);
  return input.content.split(/\r?\n/).flatMap(line => {
    const [expiry, addr, address, name] = line.trim().split(/\s+/);
    if (!expiry || !/^\d{1,12}$/.test(expiry) || (+expiry > 0 && +expiry * 1000 <= at)) return [];
    const ip = normalizeAddress(address ?? '');
    const mac = unicastMac(addr);
    if (!ip || !mac) return [];
    const evidence: EvidenceInput[] = name && name !== '*' ? [{ source: 'router', field: 'hostname',
      value: name.slice(0, 180), basis: 'observation', detail: 'Hostname from imported DHCP lease' }] : [];
    return [{ ip, mac, source: 'router', evidence }];
  });
}
