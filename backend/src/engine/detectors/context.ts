import { z } from 'zod';
import type { Finding, Flow, Protocol } from '@netscope/shared';
import type { aggregate, Observed } from '../aggregate/index.js';

export const thresholdSchema = z.object({
  scanPorts: z.number().int().min(2).default(20), scanWindowMs: z.number().int().positive().default(10000),
  scanIncompleteRatio: z.number().min(0.5).max(1).default(0.65),
  beaconCount: z.number().int().min(3).default(7), beaconDurationMs: z.number().positive().default(60000), beaconCv: z.number().positive().default(0.12),
  spikeMad: z.number().positive().default(6), spikeRatio: z.number().min(1).default(4), spikeMinPackets: z.number().int().positive().default(15),
  dnsEntropy: z.number().positive().default(3.8), dnsLabelLength: z.number().int().min(2).default(28),
  dnsNxRatio: z.number().min(0).max(1).default(0.65), dnsMinResponses: z.number().int().positive().default(12), dnsQueriesPerMinute: z.number().int().positive().default(100),
  tcpIncompleteMin: z.number().int().positive().default(5), tcpResetRatio: z.number().min(0).max(1).default(0.35),
  riskScore: z.number().positive().default(5), rarePeerMinPackets: z.number().int().positive().default(12),
}).strict();
export type Thresholds = z.infer<typeof thresholdSchema>;
export type Context = ReturnType<ReturnType<typeof aggregate>['finish']>;
type Fields = Pick<Finding, 'type' | 'title' | 'description' | 'reason' | 'severity' | 'confidence' | 'calculation' | 'falsePositives'> & Pick<Partial<Finding>, 'src' | 'dst' | 'ports'>;
export type Candidate = Omit<Finding, 'id'>;
export function evidence(fields: Fields, packets: Observed[]): Candidate {
  const ports = new Set<number>();
  const protocols = new Set<Protocol>();
  const flowIds = new Set<string>();
  const packetIds: number[] = [];
  let bytes = 0;
  let first: number | null = null;
  let last: number | null = null;
  for (const p of packets) {
    if (p.dstPort !== undefined && ports.size < 2048) ports.add(p.dstPort);
    protocols.add(p.protocol);
    if (p.flow && flowIds.size < 512) flowIds.add(p.flow);
    if (packetIds.length < 256) packetIds.push(p.id);
    if (p.ts !== null) {
      if (first === null || p.ts < first) first = p.ts;
      if (last === null || p.ts > last) last = p.ts;
    }
    bytes += p.len;
  }
  return { ports: [...ports], protocols: [...protocols], flowIds: [...flowIds], packetIds, bytes, packets: packets.length, first, last, ...fields };
}
export const pct = (n: number) => `${(100 * n).toFixed(1)}%`;
export function group<T>(items: Iterable<T>, key: (value: T) => string | undefined) {
  const result = new Map<string, T[]>();
  for (const value of items) {
    const name = key(value);
    if (name === undefined) continue;
    const rows = result.get(name);
    if (rows) rows.push(value);
    else result.set(name, [value]);
  }
  return result;
}
export const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length ? (sorted[i]! + sorted[Math.ceil(sorted.length / 2) - 1]!) / 2 : 0;
};
export const webPorts = new Set([21, 22, 23, 25, 53, 80, 123, 143, 443, 465, 587, 853, 993, 995, 1900, 5353, 8080, 8443]);
export function servicePort(flow: Flow) { return flow.srcPort !== undefined && webPorts.has(flow.srcPort) && !webPorts.has(flow.dstPort ?? -1) ? flow.srcPort : flow.dstPort; }
