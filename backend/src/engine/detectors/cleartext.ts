import { evidence, group } from './context.js';
import type { Context } from './context.js';
export function cleartext({ observed }: Context) {
  return [...group(observed, p => p.cleartext ? JSON.stringify([p.src, p.dst, p.cleartext]) : undefined).values()].map(packets => {
    const p = packets[0]!;
    return evidence({ type: 'cleartext', title: 'Cleartext application traffic', description: `${p.cleartext} observed in the capture.`, src: p.src, dst: p.dst,
      severity: p.cleartext?.includes('Basic') ? 'medium' : 'low', confidence: 'high',
      reason: 'An application signature was visible in captured bytes.',
      calculation: `${packets.length} packet(s) matched the ${p.cleartext} signature. Threshold: one signature match.`,
      falsePositives: 'Local appliances, test services, and explicitly permitted unencrypted traffic.' }, packets);
  });
}
