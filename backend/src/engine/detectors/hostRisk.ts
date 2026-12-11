import { evidence, group } from './context.js';
import type { Candidate, Context, Thresholds } from './context.js';
const weights = { informational: 0, low: 1, medium: 2, high: 4, critical: 8 };
export function hostRisk({ observed }: Context, t: Thresholds, findings: Candidate[]) {
  const results: Candidate[] = [];
  const events = new Map(observed.map(p => [p.id, p]));
  for (const [src, rows] of group(findings, row => row.src)) {
    const score = rows.reduce((sum, row) => sum + weights[row.severity], 0);
    if (score < t.riskScore || new Set(rows.map(row => row.type)).size < 2) continue;
    const ids = new Set(rows.flatMap(row => row.packetIds));
    results.push(evidence({ type: 'hostRisk', title: 'Multiple host risk indicators', description: 'Several independent detector rules flagged activity from this host.',
      src, severity: 'medium', confidence: 'medium', reason: 'The combined severity score crossed the host review threshold.',
      calculation: `Score ${score} across ${rows.length} findings (threshold ${t.riskScore}); weights 0/1/2/4/8 by severity; at least two rule types. Counts cover the retained evidence references.`,
      falsePositives: 'Monitoring or administrative hosts can legitimately trigger several rules.' }, [...ids].flatMap(id => events.get(id) ?? [])));
  }
  return results;
}
