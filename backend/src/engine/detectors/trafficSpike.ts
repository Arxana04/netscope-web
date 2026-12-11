import { evidence, group, median } from './context.js';
import type { Candidate, Context, Thresholds } from './context.js';
export function trafficSpike({ observed, timeline, bucketMs, stats }: Context, t: Thresholds): Candidate[] {
  if (timeline.length < 6 || stats.first === null) return [];
  const volumes = timeline.map(b => b.packets);
  const baseline = median(volumes);
  const mad = median(volumes.map(v => Math.abs(v - baseline)));
  const threshold = Math.max(t.spikeMinPackets, baseline + t.spikeMad * mad, t.spikeRatio * baseline);
  const target = new Set(timeline.filter(b => b.packets > threshold).sort((a, b) => b.packets - a.packets).slice(0, 24).map(b => b.ts));
  const start = stats.first;
  const events = group(observed, p => {
    if (p.ts === null) return;
    const ts = start + Math.floor((p.ts - start) / bucketMs) * bucketMs;
    return target.has(ts) ? String(ts) : undefined;
  });
  return [...events.values()].map(packets => evidence({ type: 'trafficSpike', title: 'Traffic volume spike',
    description: 'A traffic interval exceeded the observed baseline.', reason: 'Packet count cleared the robust threshold across active intervals.',
    severity: 'medium', confidence: 'medium',
    calculation: `${packets.length} packets in ${bucketMs / 1000}s vs median ${baseline} (${(packets.length / baseline).toFixed(1)}×); MAD ${mad}; observed > max(${t.spikeMinPackets}, median + ${t.spikeMad} × MAD, median × ${t.spikeRatio}) = ${threshold}.`,
    falsePositives: 'Bulk transfers, backups, software downloads, or concurrent applications.' }, packets));
}
