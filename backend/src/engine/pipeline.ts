import type { Analysis } from '@netscope/shared';
import { aggregate } from './aggregate/index.js';
import { decodePacket } from './decoders/index.js';
import { detect } from './detectors/index.js';
import { thresholdSchema } from './detectors/context.js';
import type { Thresholds } from './detectors/context.js';
import { parseCapture } from './parser/index.js';

export async function analyze(path: string, options: { maxPackets?: number; vendorLookup?: (mac: string) => string | undefined; thresholds?: Thresholds; progress?: (value: number, stage: string) => void } = {}): Promise<Analysis> {
  const progress = options.progress ?? (() => {});
  const agg = aggregate();
  let packets = 0;
  let unsupported = 0;
  let previous = -1;
  progress(1, 'Reading capture');
  const metadata = await parseCapture(path, (raw, fraction) => {
    if (++packets > (options.maxPackets ?? 500000)) throw new Error('Capture exceeds the configured packet limit');
    const packet = decodePacket(raw);
    unsupported += Number(!packet);
    agg.push(raw, packet);
    const value = Math.floor(fraction * 73);
    if (value >= previous + 3) {
      progress(value + 2, 'Decoding and aggregating packets');
      previous = value;
    }
  });
  metadata.unsupportedPackets = unsupported;
  progress(78, 'Building conversations');
  const context = agg.finish();
  progress(87, 'Evaluating detection rules');
  const findings = detect(context, options.thresholds ?? thresholdSchema.parse({}));
  const suspicious = new Set(findings.filter(f => ['medium', 'high', 'critical'].includes(f.severity) && !['cleartext', 'trafficSpike'].includes(f.type)).flatMap(f => f.src ? [f.src] : []));
  for (const host of context.hosts) {
    host.suspicious = suspicious.has(host.ip);
    if (host.mac && options.vendorLookup) host.vendor = options.vendorLookup(host.mac);
  }
  const { observed, flowPackets: _flowPackets, ...data } = context;
  progress(96, 'Preparing replay index');
  return {
    ...data, metadata, stats: { ...data.stats, findings: findings.length }, findings,
    index: observed.map(({ id, ts, len, flow, flags, reverse }) => ({ id, ts, len, flow, flags, reverse })),
  };
}
