import { flags } from '../decoders/transport.js';
import { evidence, group, pct } from './context.js';
import type { Candidate, Context, Thresholds } from './context.js';
export function tcpAnomaly({ observed, flows, flowPackets }: Context, t: Thresholds) {
  const results: Candidate[] = [];
  for (const packets of group(observed, p => p.unmatched ? JSON.stringify([p.src, p.dst]) : undefined).values()) {
    if (packets.length < t.tcpIncompleteMin) continue;
    results.push(evidence({ type: 'tcpAnomaly', title: 'Incomplete TCP handshakes', description: 'TCP openings without an observed completed three-way handshake.',
      src: packets[0]?.src, dst: packets[0]?.dst, severity: 'low', confidence: 'medium',
      reason: 'The SYN sequence did not lead to a matching SYN-ACK and final ACK in this capture.',
      calculation: `${packets.length} incomplete openings between this pair, threshold ${t.tcpIncompleteMin}.`,
      falsePositives: 'Firewall policies, unavailable services, short captures and asymmetric visibility.' }, packets));
  }
  for (const flow of flows) {
    if (!flow.tcp || flow.packets < t.tcpIncompleteMin || flow.tcp.resets / flow.packets < t.tcpResetRatio) continue;
    const packets = flowPackets.get(flow.id)?.filter(p => (p.flags ?? 0) & flags.rst) ?? [];
    results.push(evidence({ type: 'tcpAnomaly', title: 'Elevated TCP resets', description: 'A sizable share of connection packets carried the RST flag.',
      src: flow.src, dst: flow.dst, severity: 'low', confidence: 'medium', reason: 'The reset share exceeded the configured threshold.',
      calculation: `${flow.tcp.resets}/${flow.packets} RST packets = ${pct(flow.tcp.resets / flow.packets)}; threshold ${pct(t.tcpResetRatio)}, minimum ${t.tcpIncompleteMin} packets.`,
      falsePositives: 'Normal refusals, middlebox resets, health probes and abruptly stopped services.' }, packets));
  }
  return results;
}
