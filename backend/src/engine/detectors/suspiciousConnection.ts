import { evidence, servicePort, webPorts } from './context.js';
import type { Context, Thresholds } from './context.js';
export function suspiciousConnection({ flows, hosts, flowPackets }: Context, t: Thresholds) {
  const byIp = new Map(hosts.map(host => [host.ip, host]));
  return flows.filter(flow => {
    const port = servicePort(flow);
    const dst = byIp.get(flow.dst);
    return dst?.category === 'external' && byIp.get(flow.src)?.category === 'internal' && dst.peers === 1 &&
      flow.packets >= t.rarePeerMinPackets && port !== undefined && !webPorts.has(port) && (flow.tcp?.complete ?? 0) > 0;
  }).map(flow => evidence({
    type: 'suspiciousConnection', title: 'Uncommon external service', description: 'An external peer communicated over an uncommon service port.',
    src: flow.src, dst: flow.dst, severity: 'low', confidence: 'low',
    reason: 'This capture shows one peer using a non-baseline service port with a completed TCP handshake.',
    calculation: `Destination had one observed peer; port ${servicePort(flow)} is outside the detector’s baseline list; ${flow.packets} packets (minimum ${t.rarePeerMinPackets}); ${flow.tcp?.complete} completed handshakes (minimum 1).`,
    falsePositives: 'Private APIs, development services, games and custom application ports.',
  }, flowPackets.get(flow.id) ?? []));
}
