import { z } from 'zod';

export const severities = ['informational', 'low', 'medium', 'high', 'critical'] as const;
export const confidences = ['low', 'medium', 'high'] as const;
export const protocols = ['TCP', 'UDP', 'DNS', 'ICMP', 'ARP', 'Other'] as const;
export const findingTypes = ['portScan', 'beaconing', 'trafficSpike', 'dnsAnomaly', 'cleartext', 'suspiciousConnection', 'tcpAnomaly', 'hostRisk'] as const;
export const hostCategories = ['internal', 'external', 'unknown'] as const;
export type Protocol = typeof protocols[number];
export type Severity = typeof severities[number];
export type FindingType = typeof findingTypes[number];

const number = z.number().nonnegative();
const timestamp = z.number().nullable();
const status = z.enum(['uploaded', 'processing', 'ready', 'failed']);
export const captureSchema = z.object({
  id: z.string(), name: z.string(), format: z.enum(['pcap', 'pcapng']), size: number, createdAt: number,
  status, progress: number, stage: z.string(), error: z.string().optional(), demo: z.boolean().optional(),
});
export type Capture = z.infer<typeof captureSchema>;
export const hostSchema = z.object({
  id: z.string(), ip: z.string(), mac: z.string().optional(), hostname: z.string().optional(), vendor: z.string().optional(),
  category: z.enum(hostCategories), suspicious: z.boolean(), packets: number, bytes: number, sent: number, received: number,
  peers: number, first: timestamp, last: timestamp,
});
export type Host = z.infer<typeof hostSchema>;
export const tcpSchema = z.object({ attempts: number, synAck: number, complete: number, incomplete: number, repeated: number, resets: number, fin: number });
export const flowSchema = z.object({
  id: z.string(), src: z.string(), dst: z.string(), srcPort: number.optional(), dstPort: number.optional(),
  protocol: z.enum(protocols), transport: z.string(), packets: number, bytes: number,
  forward: number, reverse: number, first: timestamp, last: timestamp, tcp: tcpSchema.optional(),
});
export type Flow = z.infer<typeof flowSchema>;
export const findingSchema = z.object({
  id: z.string(), type: z.enum(findingTypes), title: z.string(), description: z.string(), reason: z.string(),
  severity: z.enum(severities), confidence: z.enum(confidences), src: z.string().optional(), dst: z.string().optional(),
  ports: z.array(number), protocols: z.array(z.enum(protocols)), first: timestamp, last: timestamp,
  packets: number, bytes: number, flowIds: z.array(z.string()), packetIds: z.array(number),
  calculation: z.string(), falsePositives: z.string(),
});
export type Finding = z.infer<typeof findingSchema>;
export type PacketIndex = { id: number; ts: number | null; len: number; flow: string; flags?: number; reverse?: boolean };
export type InterfaceInfo = { section: number; id: number; linkType: number; snaplen: number; resolution: number; timestampOffset: number; name?: string; description?: string; comments: string[] };
export type Metadata = { format: Capture['format']; endian: Array<'little' | 'big'>; version: string[]; interfaces: InterfaceInfo[]; comments: string[]; packetsWithoutTimestamp: number; unsupportedPackets: number; capturedBytes: number; unknownOptions: number };
export type ProtocolStat = { name: Protocol; packets: number; bytes: number; transport: string };
export type Bucket = { ts: number; packets: number; bytes: number; protocols: Partial<Record<Protocol, number>>; findingIds: string[] };
export type DnsRecord = { id: number; ts: number | null; src: string; dst: string; domain: string; type: number; response: boolean; code: number; answers: string[] };
export type AppRecord = { id: number; ts: number | null; src: string; dst: string; value: string };
export type Stats = { packets: number; bytes: number; hosts: number; flows: number; protocols: number; first: number | null; last: number | null; duration: number; findings: number };
export type LengthBin = { label: string; min: number; max: number | null; packets: number };
export type Overview = { capture: Capture; stats: Stats; protocols: ProtocolStat[]; timeline: Bucket[]; bucketMs: number; topHosts: Host[]; findings: Finding[]; severityCounts: Record<Severity, number> };
export type Analysis = { metadata: Metadata; stats: Stats; hosts: Host[]; flows: Flow[]; findings: Finding[]; protocols: ProtocolStat[]; timeline: Bucket[]; bucketMs: number; lengths: LengthBin[]; dns: DnsRecord[]; tls: AppRecord[]; http: AppRecord[]; ssh: AppRecord[]; index: PacketIndex[] };
export type Bookmark = { id: string; label: string; time?: number; host?: string; finding?: string; createdAt: number };
export type Comparison = { id: string; captureA: Capture; captureB: Capture; newHosts: string[]; missingHosts: string[]; delta: Pick<Stats, 'packets' | 'bytes' | 'flows' | 'hosts' | 'findings'>; protocolChanges: { name: Protocol; before: number; after: number; delta: number }[]; notable: string[] };
export type SearchHit = { kind: 'host' | 'flow' | 'domain' | 'finding' | 'protocol'; id: string; label: string; detail: string };
export type Page<T> = { items: T[]; page: number; limit: number; total: number };

export * from './live.js';

export * from './intelligence.js';
