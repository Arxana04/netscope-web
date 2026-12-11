import { flags } from '../decoders/transport.js';
import { evidence, group, pct } from './context.js';
import type { Candidate, Context, Thresholds } from './context.js';

export function portScan({ observed }: Context, t: Thresholds): Candidate[] {
  const result: Candidate[] = [];
  const sources = group(observed, p => p.ts !== null && p.dstPort !== undefined &&
    (p.unmatched || (!p.retransmit && ((p.flags ?? 0) & (flags.syn | flags.ack)) === flags.syn)) ? p.src : undefined);
  for (const [src, packets] of sources) {
    const ports = new Map<number, number>();
    const hosts = new Map<string, number>();
    let left = 0;
    let unfinished = 0;
    let best: { from: number; to: number; ports: number; hosts: number; unfinished: number } | undefined;
    for (let right = 0; right < packets.length; right++) {
      const incoming = packets[right]!;
      if (incoming.unmatched) {
        unfinished++;
        ports.set(incoming.dstPort!, (ports.get(incoming.dstPort!) ?? 0) + 1);
        hosts.set(incoming.dst!, (hosts.get(incoming.dst!) ?? 0) + 1);
      }
      while (incoming.ts! - packets[left]!.ts! > t.scanWindowMs) {
        const previous = packets[left++]!;
        if (!previous.unmatched) continue;
        unfinished--;
        const portCount = ports.get(previous.dstPort!)! - 1;
        const hostCount = hosts.get(previous.dst!)! - 1;
        if (portCount) ports.set(previous.dstPort!, portCount); else ports.delete(previous.dstPort!);
        if (hostCount) hosts.set(previous.dst!, hostCount); else hosts.delete(previous.dst!);
      }
      if (unfinished / (right - left + 1) >= t.scanIncompleteRatio && Math.max(ports.size, hosts.size) >= t.scanPorts &&
        Math.max(ports.size, hosts.size) > Math.max(best?.ports ?? 0, best?.hosts ?? 0)) {
        best = { from: left, to: right + 1, ports: ports.size, hosts: hosts.size, unfinished };
      }
    }
    if (!best) continue;
    const sample = packets.slice(best.from, best.to).filter(p => p.unmatched);
    result.push(evidence({ type: 'portScan', title: 'Port scan pattern', description: 'Concentrated unfinished TCP handshakes across distinct targets.', src, dst: best.hosts === 1 ? sample[0]?.dst : undefined,
      reason: 'The source initiated connections across many ports or addresses without an observed completed handshake.',
      severity: 'high', confidence: 'high', calculation: `${best.ports} distinct ports across ${best.hosts} hosts in a ${t.scanWindowMs / 1000}s sliding window. Threshold: ${t.scanPorts} distinct ports or hosts. Incomplete ${best.unfinished}/${best.to - best.from} openings (${pct(best.unfinished / (best.to - best.from))}, minimum ${pct(t.scanIncompleteRatio)}).`,
      falsePositives: 'Asset discovery, vulnerability assessment, and partial or asymmetric capture visibility.' }, sample));
  }
  return result;
}
