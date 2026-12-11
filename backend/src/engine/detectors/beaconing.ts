import { flags } from '../decoders/transport.js';
import { evidence, group } from './context.js';
import type { Candidate, Context, Thresholds } from './context.js';

export function beaconing({ observed }: Context, t: Thresholds): Candidate[] {
  const result: Candidate[] = [];
  const connections = group(observed, p => p.ts !== null && p.flags !== undefined && (p.flags & (flags.syn | flags.ack)) === flags.syn
    ? JSON.stringify([p.src, p.dst, p.dstPort]) : undefined);
  for (const packets of connections.values()) {
    const distinct = new Map<string, typeof packets[number]>();
    for (const p of packets) {
      const key = `${p.flow}/${p.seq}`;
      if (!distinct.has(key)) distinct.set(key, p);
    }
    const unique = [...distinct.values()];
    if (unique.length < t.beaconCount) continue;
    const first = unique[0]!;
    if (unique.at(-1)!.ts! - first.ts! < t.beaconDurationMs) continue;
    const intervals = unique.slice(1).map((p, i) => (p.ts! - unique[i]!.ts!) / 1000);
    const average = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const jitter = Math.sqrt(intervals.reduce((a, gap) => a + (gap - average) ** 2, 0) / intervals.length);
    if (!average || jitter / average > t.beaconCv) continue;
    result.push(evidence({ type: 'beaconing', title: 'Periodic connection pattern', description: 'TCP connections repeated at nearly fixed intervals.', src: first.src, dst: first.dst,
      reason: 'Distinct TCP openings to the same destination and service have low inter-arrival variation.', severity: 'medium', confidence: 'medium',
      calculation: `${unique.length} openings (minimum ${t.beaconCount}); mean ${average.toFixed(2)}s; jitter σ ${jitter.toFixed(2)}s; CV ${(jitter / average).toFixed(3)} ≤ ${t.beaconCv}; minimum duration ${t.beaconDurationMs / 1000}s.`,
      falsePositives: 'Telemetry, monitoring, polling, update checks and scheduled jobs.' }, unique));
  }
  return result;
}
