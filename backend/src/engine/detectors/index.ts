import { severities } from '@netscope/shared';
import type { Context, Thresholds } from './context.js';
import { portScan } from './portScan.js';
import { beaconing } from './beaconing.js';
import { trafficSpike } from './trafficSpike.js';
import { dnsAnomaly } from './dnsAnomaly.js';
import { cleartext } from './cleartext.js';
import { suspiciousConnection } from './suspiciousConnection.js';
import { tcpAnomaly } from './tcpAnomaly.js';
import { hostRisk } from './hostRisk.js';
export function detect(context: Context, thresholds: Thresholds) {
  const found = [portScan, beaconing, trafficSpike, dnsAnomaly, cleartext, suspiciousConnection, tcpAnomaly]
    .flatMap(detector => detector(context, thresholds));
  return [...found, ...hostRisk(context, thresholds, found)]
    .sort((a, b) => severities.indexOf(b.severity) - severities.indexOf(a.severity) || (a.first ?? 0) - (b.first ?? 0))
    .slice(0, 5000).map((row, i) => ({ ...row, id: `finding-${i + 1}` }));
}
