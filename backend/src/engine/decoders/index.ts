import type { DnsRecord, Protocol } from '@netscope/shared';
import type { RawPacket } from '../parser/reader.js';
import { decodeLink } from '../parser/linktypes.js';
import { tcp, udp, icmp } from './transport.js';
import { dhcpDiscovery, mdnsDiscovery, ndDiscovery, ssdpDiscovery, synStack } from './discovery.js';
import type { PacketDiscovery } from './discovery.js';
import { dns } from './dns.js';
import { httpMetadata, sshBanner, tlsServerName } from './application.js';

export type Decoded = {
  src: string; dst: string; srcMac?: string; dstMac?: string; protocol: Protocol; transport: string;
  srcPort?: number; dstPort?: number; flags?: number; seq?: number; ack?: number; icmpType?: number; icmpCode?: number;
  discovery?: PacketDiscovery; stack?: string; arpIdentity?: boolean;
  dnsTransaction?: number; udpClass?: 'DHCP' | 'QUIC'; dhcpHostname?: string;
  dns?: Omit<DnsRecord, 'id' | 'ts' | 'src' | 'dst'>; tls?: string; http?: string; basic?: boolean;
  ssh?: string; cleartext?: string;
};

export function decodePacket(raw: RawPacket, observeIdentity = false): Decoded | undefined {
  const network = decodeLink(raw.linkType, raw.bytes);
  if (!network) return;
  const { src, dst, srcMac, dstMac, ipProtocol, payload, arp, fragmented, hopLimit } = network;
  const endpoints = { src, dst, srcMac, dstMac };
  if (arp) return { ...endpoints, protocol: 'ARP', transport: 'ARP', arpIdentity: network.arpIdentity };
  if (fragmented) return { ...endpoints, protocol: 'Other', transport: `IP ${ipProtocol}` };
  if (ipProtocol === 6) {
    const segment = tcp(payload);
    if (!segment) return { ...endpoints, protocol: 'TCP', transport: 'TCP' };
    const { srcPort, dstPort, flags, seq, ack, payload: app } = segment;
    const ports = [srcPort, dstPort];
    const record = ports.some(p => p === 53 || p === 5353) ? dns(app, true) : undefined;
    const http = httpMetadata(app);
    const ssh = sshBanner(app);
    let cleartext = http ? (http.basic ? 'HTTP Basic authentication indicator' : 'HTTP request') : undefined;
    if (!cleartext && app.length > 0) {
      const text = app.toString('latin1', 0, 256);
      if (/^(USER|PASS|RETR|STOR) [^\r\n]+\r?\n/.test(text) && ports.includes(21)) cleartext = 'FTP control command';
      if (app[0] === 255 && app[1]! >= 251 && app[1]! <= 254 && ports.includes(23)) cleartext = 'Telnet negotiation';
    }
    return { ...endpoints, protocol: ports.some(p => p === 53 || p === 5353) ? 'DNS' : 'TCP', transport: 'TCP', srcPort, dstPort, flags, seq, ack, dns: record, dnsTransaction: record && app.length >= 4 ? app.readUInt16BE(2) : undefined, tls: tlsServerName(app), http: http?.host, basic: http?.basic, ssh, cleartext,
      stack: observeIdentity && (flags & 18) === 2 ? synStack(payload, hopLimit) : undefined };
  }
  if (ipProtocol === 17) {
    const info = udp(payload);
    if (!info) return { ...endpoints, protocol: 'UDP', transport: 'UDP' };
    const { srcPort, dstPort, payload: app } = info;
    const dnsPort = [srcPort, dstPort].some(p => p === 53 || p === 5353);
    const record = dnsPort ? dns(app) : undefined;
    const dhcp = ((srcPort === 67 && dstPort === 68) || (srcPort === 68 && dstPort === 67)) &&
      app.length >= 240 && app.readUInt32BE(236) === 0x63825363;
    const quic = (srcPort === 443 || dstPort === 443) && app.length >= 7 && (app[0]! & 0xc0) === 0xc0 &&
      [0x00000001, 0x6b3343cf].includes(app.readUInt32BE(1));
    let dhcpHostname: string | undefined;
    if (dhcp && srcPort === 68) for (let at = 240; at < app.length;) {
      const kind = app[at++]!;
      if (kind === 255) break;
      if (kind === 0) continue;
      const length = app[at++] ?? 0;
      if (at + length > app.length) break;
      if (kind === 12 && length <= 63) {
        const value = app.toString('ascii', at, at + length);
        if (/^[a-zA-Z0-9.-]{1,63}$/.test(value)) dhcpHostname = value;
        break;
      }
      at += length;
    }
    const discovery = !observeIdentity ? undefined : dhcp ? dhcpDiscovery(app, srcPort)
      : srcPort === 5353 || dstPort === 5353 ? mdnsDiscovery(app, src)
      : srcPort === 1900 || dstPort === 1900 ? ssdpDiscovery(app) : undefined;
    return { ...endpoints, protocol: dnsPort ? 'DNS' : 'UDP', transport: 'UDP', srcPort, dstPort, dns: record, discovery,
      dnsTransaction: record ? app.readUInt16BE(0) : undefined, udpClass: dhcp ? 'DHCP' : quic ? 'QUIC' : undefined, dhcpHostname };
  }
  if (ipProtocol === 1 || ipProtocol === 58) {
    const info = icmp(payload);
    return { ...endpoints, protocol: 'ICMP', transport: ipProtocol === 1 ? 'ICMP' : 'ICMPv6', icmpType: info?.type, icmpCode: info?.code,
      discovery: observeIdentity && ipProtocol === 58 ? ndDiscovery(payload, src, hopLimit) : undefined };
  }
  return { ...endpoints, protocol: 'Other', transport: `IP ${ipProtocol}` };
}
