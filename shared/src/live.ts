import { z } from 'zod';
import type { ApplicationClassification, DeviceAnnotation, DeviceIdentity, EndpointKind, ObservationPoint, ProtocolEvent, SensorHealth } from './intelligence.js';

export const liveProtocols = ['TCP', 'UDP', 'DNS', 'HTTP', 'TLS', 'DHCP', 'ARP', 'ICMP', 'QUIC', 'Other'] as const;
export type LiveProtocol = typeof liveProtocols[number];
export const liveInterfaceName = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:@-]{0,63}$/);
export const liveConfigSchema = z.object({
  consent: z.literal(true),
  interface: liveInterfaceName,
  intervalSeconds: z.number().int().min(5).max(60),
  durationMinutes: z.number().int().min(1).max(480),
  neighbors: z.boolean(),
  packets: z.boolean(),
  gatewayProbes: z.boolean(),
  devices: z.array(z.ipv4().or(z.ipv6())).max(32).default([]),
}).strict();
export type LiveConfig = z.infer<typeof liveConfigSchema>;
export type LiveInterface = {
  name: string; addresses: { ip: string; family: 'IPv4' | 'IPv6'; cidr: string | null; netmask: string }[];
  type: 'Wi-Fi' | 'Ethernet' | 'Loopback' | 'Other';
  mac?: string; default: boolean;
};
export type LiveNetwork = LiveInterface & {
  gateway?: string; dns: string[]; dnsScope: 'interface' | 'system' | 'unavailable';
  hostname?: string; operatingSystem?: string; ssid?: string; signalDbm?: number; publicIp?: string; connected?: boolean; readAt: number;
};
export type LiveCounter = { rx: number; tx: number; rxPackets?: number; txPackets?: number };
export type LiveProbe = { target: string; sent: number; replies: number; rttMs: number | null; jitterMs: number | null };
export type LiveSample = {
  at: number; elapsedMs: number | null; rx: number | null; tx: number | null; rxPerSecond: number | null; txPerSecond: number | null;
  connected?: boolean; signalDbm?: number; gateway?: LiveProbe;
  dnsMs: number | null; dnsReplies: number; dnsErrors: number;
};
export type LiveNeighbor = { ip: string; mac?: string; state: 'reachable' | 'cached' | 'unreachable' };
export type LiveDevice = {
  id: string; ip: string; addresses: { ip: string; first: number; last: number }[]; mac?: string; vendor?: string; hostname?: string;
  role: 'local' | 'gateway' | 'peer'; first: number; last: number; lastTraffic?: number; lastNeighbor?: number; neighbor?: LiveNeighbor['state'];
  status: 'new' | 'active' | 'reachable' | 'neighbor' | 'previous' | 'unreachable';
  sentBytes: number; receivedBytes: number; sentPackets: number; receivedPackets: number;
  downPerSecond: number | null; upPerSecond: number | null;
  protocols: Partial<Record<LiveProtocol, number>>;
  identity?: DeviceIdentity; annotation?: DeviceAnnotation;
};
export type LiveFlow = {
  id: string; src: string; dst: string; srcPort?: number; dstPort?: number; protocol: LiveProtocol; transport: string;
  first: number; last: number; packets: number; bytes: number; forward: number; reverse: number; forwardBytes: number; reverseBytes: number;
  initiation: 'syn' | 'first-observed'; state: 'recent' | 'quiet' | 'closed'; establishedAt?: number; endedAt?: number;
  hostname?: string; service?: string; serviceEvidence?: string;
  sourceDevice?: string; destinationDevice?: string; application?: ApplicationClassification;
};
export type LiveEventType = 'session' | 'device' | 'connection' | 'performance' | 'security' | 'source';
export type LiveEvent = {
  id: string; at: number; type: LiveEventType; severity: 'informational' | 'low' | 'medium' | 'high' | 'critical';
  title: string; description: string; evidence: string[]; confidence?: 'low' | 'medium' | 'high';
  explanations?: string[]; steps?: string[]; devices?: string[]; flowIds?: string[];
  packetReferences?: number[]; protocols?: string[]; ports?: number[];
  engines?: string[]; rule?: string; source?: string; destination?: string;
};
export type LiveSession = {
  id: string; config: LiveConfig; status: 'running' | 'paused' | 'stopped' | 'interrupted';
  startedAt: number; endsAt: number; updatedAt: number; stoppedAt?: number; keepUntil: number;
  monitoredMs: number; network: LiveNetwork; observationPoint?: ObservationPoint; sensorHealth?: SensorHealth; intelligenceWarnings?: string[];
  sources: { counters: string; neighbors: string; packets: string; probes: string };
};
export type LiveDashboard = {
  session: LiveSession; samples: LiveSample[]; devices: LiveDevice[]; flows: LiveFlow[]; events: LiveEvent[];
  totals: { rx: number | null; tx: number | null; packets: number | null; wireBytes: number | null };
  protocols: { name: LiveProtocol; bytes: number; packets: number }[];
  destinations: { ip: string; bytes: number; flows: number; packets: number; kind?: EndpointKind }[];
  protocolEvents?: ProtocolEvent[];
  window: { from: number; to: number }; limitations: string[];
};
export type LiveAnswer = { text: string; evidence: string[]; from: number; to: number };
