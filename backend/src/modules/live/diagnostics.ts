import { randomUUID } from 'node:crypto';
import type { LiveEvent, LiveSample } from '@netscope/shared';
import { median } from '../../engine/detectors/context.js';

export function evaluatePerformance(now: LiveSample, history: LiveSample[]): LiveEvent[] {
  const prior = history.at(-1);
  const events: LiveEvent[] = [];
  const add = (fields: Omit<LiveEvent, 'id' | 'at' | 'type'>) => events.push({ id: randomUUID(), at: now.at, type: 'performance', ...fields });
  const rate = (s: LiveSample) => s.rxPerSecond === null || s.txPerSecond === null ? undefined : s.rxPerSecond + s.txPerSecond;
  const priorRates = history.slice(-18).flatMap(row => rate(row) ?? []);
  const baseline = median(priorRates);
  const current = rate(now);
  const probe = now.gateway;
  if (now.connected === false && prior?.connected !== false) add({
    title: 'Interface link went down', description: 'The operating system reported the selected interface down.',
    severity: 'high', confidence: 'high', evidence: ['OS interface status: down'],
    explanations: ['Wi-Fi may have disconnected, an Ethernet cable may have been removed, or the adapter may be disabled.'],
    steps: ['Check the adapter and the connection to the access point or Ethernet switch.'],
  });
  if (now.connected === true && prior?.connected === false) add({
    title: 'Interface link recovered', description: 'The operating system again reported an active link.', severity: 'informational', confidence: 'high',
    evidence: ['Previous OS interface status: down', 'Current OS interface status: up'],
  });
  if (probe && probe.sent > 0) {
    const loss = (probe.sent - probe.replies) / probe.sent;
    const priorRtts = history.slice(-18).flatMap(row => row.gateway?.rttMs ?? []);
    const middle = median(priorRtts);
    const high = probe.rttMs !== null && probe.rttMs > Math.max(30, 2.5 * middle);
    const noisy = probe.jitterMs !== null && probe.jitterMs > 12;
    if (loss >= 1 / 3 || high || noisy) add({
      title: probe.replies === 0 ? 'Gateway did not answer ICMP' : loss >= 1 / 3 ? 'Gateway probe packet loss' : high ? 'High gateway latency' : 'Variable gateway latency',
      description: 'Measurements concern only the path to the configured local gateway.',
      severity: probe.replies === 0 ? 'medium' : 'low', confidence: 'medium',
      evidence: [`${probe.target}: ${probe.replies}/${probe.sent} ICMP replies`, `Mean RTT: ${probe.rttMs?.toFixed(1) ?? 'unavailable'} ms`,
        `Mean successive RTT variation: ${probe.jitterMs?.toFixed(1) ?? 'unavailable'} ms`, `Recent median gateway RTT: ${priorRtts.length ? middle.toFixed(1) + ' ms' : 'unavailable'}`,
        now.signalDbm === undefined ? 'Wi-Fi signal unavailable' : `Measured Wi-Fi signal: ${now.signalDbm} dBm`,
        current === undefined ? 'Interface traffic rate unavailable' : `Concurrent interface rate: ${Math.round(current)} B/s`],
      explanations: ['The gateway may deprioritize or filter ICMP.', ...(now.signalDbm !== undefined && now.signalDbm < -72 ? ['Weak Wi-Fi could contribute to instability on the local hop.'] : []),
        ...(current !== undefined && baseline > 0 && current > 3 * baseline ? ['Concurrent traffic volume rose above its recent baseline. Queueing is possible.'] : [])],
      steps: ['Compare with a wired connection or move closer to the access point.', 'Check whether repeated measurements show the same pattern before attributing internet latency to the router.'],
    });
    if (probe.replies === probe.sent && prior?.gateway && prior.gateway.replies < prior.gateway.sent) add({
      title: 'Gateway probe replies recovered', description: 'Every ICMP probe in the latest batch received a reply.',
      severity: 'informational', confidence: 'high', evidence: [`Prior: ${prior.gateway.replies}/${prior.gateway.sent}`, `Current: ${probe.replies}/${probe.sent}`],
    });
  }
  if (now.signalDbm !== undefined && now.signalDbm < -72) add({
    title: 'Weak measured Wi-Fi signal', description: 'The interface reported signal strength below −72 dBm.',
    severity: 'low', confidence: 'high', evidence: [`${now.signalDbm} dBm from OS wireless status`],
    explanations: ['Range and obstructions can weaken a signal. Signal strength alone cannot identify radio interference.'],
    steps: ['Compare signal near the access point or test over Ethernet.'],
  });
  if (now.dnsErrors >= 3 || (now.dnsMs !== null && now.dnsReplies >= 3 && now.dnsMs > 250)) add({
    title: now.dnsErrors >= 3 ? 'DNS error responses observed' : 'Slow observed DNS replies',
    description: 'Measured from visible DNS query and response metadata.', severity: 'low', confidence: 'medium',
    evidence: [`Nonzero DNS response codes: ${now.dnsErrors}`, `Matched replies: ${now.dnsReplies}`, `Mean response time: ${now.dnsMs?.toFixed(1) ?? 'unavailable'} ms`],
    explanations: ['Some errors are ordinary NXDOMAIN responses.', 'An overloaded resolver or a slow upstream lookup could increase response time.'],
    steps: ['Review resolver health, repeated failed names, and resolution times during the incident.'],
  });
  if (priorRates.length >= 6 && baseline >= 16000 && current !== undefined && (current > 3 * baseline || current < baseline / 4)) {
    const spike = current > baseline;
    add({ title: spike ? 'Interface traffic spike' : 'Interface traffic dropped', description: 'Measured bytes per second changed relative to recent intervals.',
      severity: 'low', confidence: 'medium',
      evidence: [`Observed: ${Math.round(current)} B/s`, `Recent median: ${Math.round(baseline)} B/s`, `Ratio: ${(current / baseline).toFixed(2)}×`, `Baseline intervals: ${priorRates.length}`],
      explanations: [spike ? 'A transfer or several simultaneous applications may account for the increase.' : 'Demand may have fallen. Interface traffic rate alone cannot measure available internet capacity.'],
      steps: ['Inspect the bandwidth rankings and compare the interval against latency and packet-loss measurements.'],
    });
  }
  return events;
}
