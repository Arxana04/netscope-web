import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadVendorLookup } from '../dist/engine/aggregate/vendors.js';
import { dhcpDiscovery, mdnsDiscovery, ndDiscovery, ssdpDiscovery } from '../dist/engine/decoders/discovery.js';
import { addressScope } from '../dist/modules/intelligence/endpoints.js';
import { loadFingerbank } from '../dist/modules/intelligence/fingerbank.js';
import { addEvidence, identify } from '../dist/modules/intelligence/identity.js';
import { parseInventory } from '../dist/modules/intelligence/inventory.js';
import { createRegistry } from '../dist/modules/intelligence/registry.js';
import { createTraffic, windowDashboard } from '../dist/modules/live/traffic.js';

const at = 1700000000000;
const network = {
  name: 'fixture0', gateway: '192.168.4.1', dns: [], dnsScope: 'unavailable', type: 'Ethernet', default: true,
  connected: true, readAt: at, mac: '00:aa:bb:cc:dd:ee',
  addresses: [{ ip: '192.168.4.10', family: 'IPv4', netmask: '255.255.254.0' },
    { ip: 'fd12:3456::10', family: 'IPv6', netmask: 'ffff:ffff:ffff:ffff::', cidr: 'fd12:3456::10/64' }],
};
const config = { devices: [], packets: true };
const mac = '00:11:22:33:44:55';
const other = '02:11:22:33:44:56';
const outside = [['224.0.0.251', 'multicast'], ['239.255.255.250', 'multicast'], ['ff02::fb', 'multicast'],
  ['192.168.5.255', 'broadcast'], ['255.255.255.255', 'broadcast'], ['0.0.0.0', 'unspecified'], ['::', 'unspecified'],
  ['127.0.0.1', 'loopback'], ['::1', 'loopback'], ['203.0.113.5', 'external']];
const field = (source, key, value, basis) => ({ source, field: key, value, basis });

test('the subnet mask determines directed broadcast and cache rows cannot create non-device identities', () => {
  const scope = addressScope(network);
  for (const [ip, kind] of outside) assert.equal(scope.classify(ip), kind);
  assert.equal(scope.classify('192.168.4.255'), 'peer');
  assert.equal(scope.classify('::ffff:192.168.5.255'), 'broadcast');
  assert.equal(scope.classify('FD12:3456:0:0::99'), 'peer');
  assert.equal(addressScope({ addresses: [{ ip: '192.0.2.6', netmask: '255.255.255.254' }] }).classify('192.0.2.7'), 'peer');
  const registry = createRegistry(network, config, [], 'local', () => {});
  registry.neighbors(outside.map(([ip]) => ({ ip, mac, state: 'cached' })), at);
  assert.equal(registry.devices.size, 0);
});

test('aliases share recent matching link evidence and IP reuse leaves past devices separate', () => {
  const registry = createRegistry(network, config, [], 'local', () => {});
  const hostname = [field('mdns', 'hostname', 'shared.local', 'advertised')];
  const first = registry.observe('192.168.4.20', mac, at, 'mdns', hostname);
  assert.equal(registry.observe('fd12:3456::999', mac, at + 1, 'packet').id, first.id);
  const second = registry.observe('192.168.4.21', other, at + 2, 'mdns', hostname);
  assert.notEqual(first.id, second.id);
  registry.neighbors([{ ip: first.ip === '192.168.4.20' ? first.ip : '192.168.4.20', mac: other, state: 'reachable' }], at + 3);
  assert.equal(registry.association('192.168.4.20', at + 4).id, first.id);
  assert.equal(registry.frame('192.168.4.20', other, at + 5, 'TCP').id, second.id);
  assert.equal(first.addresses.length, 2);
  const resumed = createRegistry(network, config, registry.drainDevices(), 'local', () => {});
  assert.equal(resumed.frame('192.168.4.22', mac, at + 1000, 'ARP').id, first.id);
  assert.notEqual(resumed.frame('192.168.4.23', other, at + 86400001 + 5, 'ARP').id, second.id);
});

test('identity resolution retains conflicts and only renders explicit or system model evidence', () => {
  const records = addEvidence([], [
    field('ieee', 'mac-vendor', 'Chipset vendor', 'observation'), field('mdns', 'model', 'Printer X1', 'advertised'),
    field('nmap', 'model', 'Unverified model', 'heuristic'), field('fingerbank', 'kind', 'desktop', 'heuristic'),
    field('mdns', 'kind', 'printer', 'heuristic'),
  ], at);
  const result = identify(records);
  assert.equal(result.manufacturer, undefined);
  assert.equal(result.model.value, 'Printer X1');
  assert.equal(result.lastVerifiedAt, at);
  assert.equal(result.classification, 'unknown');
  assert.deepEqual(new Set(result.conflicts[0].values), new Set(['desktop', 'printer']));
  assert.equal(identify(records.filter(row => row.source !== 'mdns')).model, undefined);
});

test('DHCP, mDNS, SSDP, and IPv6 ND parse bounded discovery observations', () => {
  const bootp = Buffer.alloc(240);
  bootp.set([1, 1, 6]);
  Buffer.from(mac.replaceAll(':', ''), 'hex').copy(bootp, 28);
  bootp.writeUInt32BE(0x63825363, 236);
  const request = Buffer.concat([bootp, Buffer.from([53, 1, 1, 55, 3, 1, 6, 3, 60, 3, 65, 66, 67, 255])]);
  assert.deepEqual(dhcpDiscovery(request, 68).fields.map(e => e.value), ['1,6,3', 'ABC']);
  assert.equal(dhcpDiscovery(request, 67), undefined);
  const dns = Buffer.from([0, 0, 132, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  const a = Buffer.from([5, 112, 114, 105, 110, 116, 5, 108, 111, 99, 97, 108, 0, 0, 1, 0x80, 1, 0, 0, 0, 120, 0, 4, 192, 168, 4, 20]);
  assert.equal(mdnsDiscovery(Buffer.concat([dns, a]), '192.168.4.20').fields[0].value, 'print.local');
  assert.equal(mdnsDiscovery(Buffer.concat([dns, a]), '192.168.4.21'), undefined);
  const ssdp = Buffer.from('NOTIFY * HTTP/1.1\r\nNT: urn:schemas-upnp-org:device:InternetGatewayDevice:1\r\nLOCATION: http://127.0.0.1/\r\nMODELNAME: R1\r\n\r\n');
  assert.deepEqual(ssdpDiscovery(ssdp).fields.map(e => e.field), ['service', 'model']);
  const nd = Buffer.alloc(32);
  nd[0] = 135; nd[24] = 1; nd[25] = 1;
  Buffer.from(mac.replaceAll(':', ''), 'hex').copy(nd, 26);
  assert.equal(ndDiscovery(nd, 'fe80::20', 255).mac, mac);
  assert.equal(ndDiscovery(nd, 'fe80::20', 64), undefined);
  nd[25] = 0;
  assert.equal(ndDiscovery(nd, 'fe80::20', 255), undefined);
});

test('cache and imported inventory establish presence evidence without fabricating packet activity', () => {
  const traffic = createTraffic(network, config, [], () => {});
  traffic.neighbors([{ ip: '192.168.4.90', mac, state: 'cached' }], at);
  traffic.observe('192.168.4.91', other, at, 'router');
  const data = windowDashboard([], [traffic.interval(at, at + 1000, true)], [...traffic.devices.values()], at, at + 1000, at + 1000, true);
  for (const row of data.devices) {
    assert.equal(row.lastTraffic, undefined);
    assert.equal(row.upPerSecond, null);
    assert.equal(row.sentPackets + row.receivedPackets, 0);
  }
});

test('ARP identity requires matching Ethernet and sender hardware fields', () => {
  const traffic = createTraffic(network, config, [], () => {});
  const bytes = Buffer.alloc(42);
  bytes.fill(255, 0, 6);
  Buffer.from(mac.replaceAll(':', ''), 'hex').copy(bytes, 6);
  bytes.set([8, 6, 0, 1, 8, 0, 6, 4, 0, 1], 12);
  Buffer.from(other.replaceAll(':', ''), 'hex').copy(bytes, 22);
  bytes.set([192,168,4,20], 28);
  bytes.set([192,168,4,10], 38);
  const ingest = () => traffic.ingest({ ts: at, linkType: 1, wireLength: bytes.length, bytes });
  ingest();
  assert.equal(traffic.devices.size, 0);
  bytes.copy(bytes, 22, 6, 12);
  ingest();
  assert.equal([...traffic.devices.values()][0].identity.evidence[0].source, 'arp');
  assert.equal(traffic.interval(at, at + 1000, true).packets, 2);
});

test('local IEEE, Fingerbank, Nmap and router adapters preserve source boundaries', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'netscope-intelligence-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const vendorFile = join(dir, 'ieee.csv');
  await writeFile(vendorFile, 'Registry,Assignment,Organization Name,Organization Address\r\nMA-L,001122,"Vendor, Inc",example\r\nMA-S,001122334,Precise Vendor,example\r\n');
  const vendor = await loadVendorLookup(vendorFile);
  assert.equal(vendor(mac), 'Precise Vendor');
  assert.equal(vendor('00:11:22:ee:ff:00'), 'Vendor, Inc');
  assert.equal(vendor(other), undefined);
  const crosswalk = join(dir, 'fingerbank.json');
  await writeFile(crosswalk, JSON.stringify({ version: 1, entries: [{ dhcpFingerprint: [1,6,3], dhcpVendor: 'ABC', family: 'Test family' }] }));
  const fingerprint = await loadFingerbank(crosswalk);
  const options = field('dhcp', 'dhcp-options', '1,6,3', 'observation');
  assert.equal(fingerprint([options]).length, 0);
  assert.equal(fingerprint([options, field('dhcp', 'dhcp-vendor', 'ABC', 'observation')])[0].basis, 'heuristic');
  const nmap = '<?xml version="1.0"?><!DOCTYPE nmaprun><nmaprun><host><status state="up"/><address addr="192.168.4.20" addrtype="ipv4"/><os><osmatch name="Test OS" accuracy="95"/></os></host></nmaprun>';
  const [record] = parseInventory({ format: 'nmap-xml', authorized: true, content: nmap }, at);
  assert.equal(record.evidence[0].value, 'Test OS');
  assert.equal(record.evidence[0].basis, 'heuristic');
  assert.throws(() => parseInventory({ format: 'nmap-xml', authorized: true,
    content: '<!DOCTYPE nmaprun SYSTEM "file:///etc/hosts"><nmaprun/>' }, at));
  const leases = `0 ${mac} 192.168.4.20 recorder ignored\n123 ${other} 192.168.4.21 expired ignored`;
  assert.equal(parseInventory({ format: 'openwrt-leases', authorized: true, content: leases }, at).length, 1);
});
