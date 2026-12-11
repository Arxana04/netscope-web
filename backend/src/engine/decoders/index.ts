import type { DnsRecord, Protocol } from '@netscope/shared';
import type { RawPacket } from '../parser/reader.js';
import { decodeLink } from '../parser/linktypes.js';
import { tcp, udp, icmp } from './transport.js';
import { dns } from './dns.js';
import { httpMetadata, sshBanner, tlsServerName } from './application.js';

export type Decoded = {
  src: string; dst: string; srcMac?: string; dstMac?: string; protocol: Protocol; transport: string;
  srcPort?: number; dstPort?: number; flags?: number; seq?: number; ack?: number; icmpType?: number; icmpCode?: number;
  dns?: Omit<DnsRecord, 'id' | 'ts' | 'src' | 'dst'>; tls?: string; http?: string; basic?: boolean;
  ssh?: string; cleartext?: string;
};

export function decodePacket(raw: RawPacket): Decoded | undefined {
  const network = decodeLink(raw.linkType, raw.bytes);
  if (!network) return;
  const { src, dst, srcMac, dstMac, ipProtocol, payload, arp, fragmented } = network;
  const endpoints = { src, dst, srcMac, dstMac };
  if (arp) return { ...endpoints, protocol: 'ARP', transport: 'ARP' };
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
    return { ...endpoints, protocol: ports.some(p => p === 53 || p === 5353) ? 'DNS' : 'TCP', transport: 'TCP', srcPort, dstPort, flags, seq, ack, dns: record, tls: tlsServerName(app), http: http?.host, basic: http?.basic, ssh, cleartext };
  }
  if (ipProtocol === 17) {
    const info = udp(payload);
    if (!info) return { ...endpoints, protocol: 'UDP', transport: 'UDP' };
    const { srcPort, dstPort, payload: app } = info;
    const dnsPort = [srcPort, dstPort].some(p => p === 53 || p === 5353);
    return { ...endpoints, protocol: dnsPort ? 'DNS' : 'UDP', transport: 'UDP', srcPort, dstPort, dns: dnsPort ? dns(app) : undefined };
  }
  if (ipProtocol === 1 || ipProtocol === 58) {
    const info = icmp(payload);
    return { ...endpoints, protocol: 'ICMP', transport: ipProtocol === 1 ? 'ICMP' : 'ICMPv6', icmpType: info?.type, icmpCode: info?.code };
  }
  return { ...endpoints, protocol: 'Other', transport: `IP ${ipProtocol}` };
}
