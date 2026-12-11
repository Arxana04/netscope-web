import { evidence, group, pct } from './context.js';
import type { Candidate, Context, Thresholds } from './context.js';
export function entropy(label: string) {
  return [...group(label, c => c).values()].reduce((s, group) => {
    const p = group.length / label.length;
    return s - p * Math.log2(p);
  }, 0);
}
export function dnsAnomaly({ dns, observed }: Context, t: Thresholds): Candidate[] {
  if (!dns.length) return [];
  const packets = new Map(observed.map(p => [p.id, p]));
  const clients = group(dns, row => row.response ? row.dst : row.src);
  const results: Candidate[] = [];
  for (const [src, rows] of clients) {
    const anomalies = rows.filter(r => !r.response).flatMap(row => row.domain.split('.').filter(label => label.length >= t.dnsLabelLength).map(label => ({ row, label, entropy: entropy(label) })))
      .filter(item => item.entropy >= t.dnsEntropy).sort((a, b) => b.entropy - a.entropy);
    const replies = rows.filter(r => r.response);
    const nxdomain = replies.filter(r => r.code === 3);
    const ratio = nxdomain.length / (replies.length || 1);
    const minute = group(rows, r => !r.response && r.ts !== null ? String(Math.floor(r.ts / 60000)) : undefined);
    const burst = [...minute.values()].reduce<typeof rows>((max, batch) => batch.length > max.length ? batch : max, []);
    if (anomalies.length || (replies.length >= t.dnsMinResponses && ratio >= t.dnsNxRatio) || burst.length >= t.dnsQueriesPerMinute) {
      const references = new Set([...anomalies.map(a => a.row.id), ...nxdomain.map(r => r.id), ...burst.map(r => r.id)]);
      const max = anomalies[0];
      results.push(evidence({ type: 'dnsAnomaly', title: max ? 'High-entropy DNS query' : 'Unusual DNS activity',
        description: max ? `Unusually variable labels queried under ${max.row.domain.split('.').slice(-2).join('.')}.` : 'DNS error rate or query volume crossed its threshold.',
        src, dst: max?.row.dst, severity: 'medium', confidence: 'medium',
        reason: 'Query labels, response codes and per-minute counts were measured from DNS metadata.',
        calculation: `${max ? `Longest qualifying label sample: ${max.label.length} characters with ${max.entropy.toFixed(2)} bits/character. ` : ''}Label rule ≥ ${t.dnsLabelLength} characters and entropy ≥ ${t.dnsEntropy}; NXDOMAIN ${nxdomain.length}/${replies.length} (${pct(ratio)}), rule ≥ ${pct(t.dnsNxRatio)} with ≥ ${t.dnsMinResponses} replies; peak ${burst.length}/min, rule ≥ ${t.dnsQueriesPerMinute}.`,
        falsePositives: 'Content delivery, anti-abuse tokens, search suffixes, and legitimate service discovery.' }, [...references].flatMap(id => packets.get(id) ?? [])));
    }
  }
  return results;
}
