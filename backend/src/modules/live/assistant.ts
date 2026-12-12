import type { LiveAnswer, LiveDashboard, LiveDevice } from '@netscope/shared';

const stamp = (time: number) => new Date(time).toISOString();
const count = (value: number) => Math.round(value).toLocaleString('en-US');
export function questionWindow(question: string, now: number, fallback: number, offsetMinutes = 0) {
  const normalized = question.toLowerCase();
  if (/\byesterday\b/.test(normalized)) {
    const shift = offsetMinutes * 60000;
    const localToday = Math.floor((now - shift) / 86400000) * 86400000 + shift;
    return { minutes: 1440, end: localToday - 1 };
  }
  const range = /\blast\s+(\d{1,3})\s*(minute|min|hour|hr)s?\b/.exec(normalized);
  const value = range ? Math.min(1440, Number(range[1]) * (/hour|hr/.test(range[2]!) ? 60 : 1)) : fallback;
  return { minutes: value, end: undefined };
}
const display = (d: LiveDevice) => {
  const name = d.annotation?.label || d.hostname;
  return name ? `${name} (${d.ip})` : d.ip;
};
export function answer(question: string, data: LiveDashboard): LiveAnswer {
  const q = question.toLowerCase();
  const { session, samples, devices, events, window, flows, totals } = data;
  const reply = (text: string, evidence: string[] = []): LiveAnswer => ({ text, evidence, ...window });
  const covered = samples.length > 0 || events.length > 0 || totals.packets !== null;
  const period = `${stamp(window.from)} to ${stamp(Math.max(window.from, window.to))}`;
  if (window.from > window.to || !covered) return reply('This session has no observations for the requested period.', [`Session began ${stamp(session.startedAt)}`]);
  const matchingDevices = devices.filter(d => [d.ip, ...d.addresses.map(a => a.ip), d.hostname, d.annotation?.label]
    .some(value => value && value.length >= 3 && q.includes(value.toLowerCase())));
  if (matchingDevices.length > 1) return reply('Multiple device records match the question. Open the device profile to select one record.',
    matchingDevices.slice(0, 10).map(d => `${display(d)} · ${d.id}`));
  const named = matchingDevices[0];
  if (named && /identity|identify|fingerprint|manufactur|model|operating system|what (?:kind|type)|what is/.test(q)) {
    const identity = named.identity;
    if (!identity) return reply(`No identity evidence was retained for ${display(named)}.`);
    const summary = [`${identity.classification} (${identity.confidence} confidence)`, identity.manufacturer?.value, identity.model?.value ?? identity.family?.value,
      identity.operatingSystem?.value].filter(Boolean).join(' · ');
    return reply(`${display(named)} · ${summary}.`, [
      ...(named.annotation?.classification ? [`Operator correction: ${named.annotation.classification}`] : []),
      ...identity.conflicts.map(row => `Conflicting ${row.field}: ${row.values.join(' / ')}`),
      ...identity.evidence.slice(0, 12).map(row => `${row.source} · ${row.field} · ${row.value} · ${stamp(row.lastSeen)}`),
    ]);
  }
  if (named && /traffic|bandwidth|using|device|laptop/.test(q)) {
    if (totals.packets === null) return reply(`Traffic metadata is unavailable for ${display(named)} in this period.`, [`Last discovery observation: ${stamp(named.last)}`]);
    if (!named.sentPackets && !named.receivedPackets) return reply(`No traffic was observed for ${display(named)} in this period.`, [`Observation window: ${period}`]);
    return reply(`${display(named)} sent ${count(named.sentBytes)} B and received ${count(named.receivedBytes)} B in the visible traffic.`, [
      `${named.sentPackets} sent and ${named.receivedPackets} received packets`, `Observation window: ${period}`, 'Source: passive interface packet metadata',
    ]);
  }
  if (/\b(laptop|phone|tablet|printer)\b/.test(q) && /my|traffic|generated/.test(q)) {
    return reply('No recorded hostname or IP address matched the device in the question. Select a known device by IP address.');
  }
  if (/why|slow|ping|jitter|loss|dns|diagnos|unstable/.test(q)) {
    const diagnostic = events.find(e => e.type === 'performance' && e.severity !== 'informational');
    if (diagnostic) return reply(`${diagnostic.title}. ${diagnostic.description} ${diagnostic.explanations?.[0] ?? ''}`.trim(),
      [stamp(diagnostic.at), ...diagnostic.evidence, ...(diagnostic.steps ?? [])]);
    const latest = samples.findLast(sample => sample.gateway);
    return reply('The selected interval has no recorded performance diagnosis with a supported cause.', [
      ...(latest?.gateway ? [`Latest gateway batch: ${latest.gateway.replies}/${latest.gateway.sent} replies at ${stamp(latest.at)}`] : ['Gateway latency observations unavailable']),
      `Observation window: ${period}`, 'Interface counters measure actual traffic volume.',
    ]);
  }
  if (/bandwidth|most (?:outgoing|download|upload|bytes)|consum/.test(q)) {
    if (totals.packets === null) return reply('The session has no passive packet metadata for a per-device bandwidth ranking.', ['Interface counter totals may still be available.']);
    const upload = /upload|outgoing|sent/.test(q);
    const download = /download|incoming|received/.test(q);
    const value = (d: LiveDevice) => upload ? d.sentBytes : download ? d.receivedBytes : d.sentBytes + d.receivedBytes;
    const leader = [...devices].sort((a, b) => value(b) - value(a))[0];
    if (!leader || !value(leader)) return reply('No device had measured traffic for that ranking in the selected period.');
    return reply(`${display(leader)} led the observed ${upload ? 'outgoing' : download ? 'incoming' : 'total'} traffic with ${count(value(leader))} B.`,
      [`Sent: ${count(leader.sentBytes)} B`, `Received: ${count(leader.receivedBytes)} B`, `Observation window: ${period}`]);
  }
  if (/connections|sessions/.test(q) && /tcp|udp|active|recent/.test(q)) {
    const transport = /\btcp\b/.test(q) ? 'TCP' : /\budp\b/.test(q) ? 'UDP' : undefined;
    const matching = flows.filter(f => (!transport || f.transport === transport) && (!/active|recent/.test(q) || f.state === 'recent'));
    return reply(`The retained records include ${matching.length} matching ${transport ?? 'transport'} conversations.`,
      matching.slice(0, 12).map(f => `${f.src}:${f.srcPort ?? '—'} → ${f.dst}:${f.dstPort ?? '—'} at ${stamp(f.last)} (${f.state}; ${count(f.bytes)} B)`));
  }
  if (/yesterday/.test(q) && /devices|hosts/.test(q)) {
    const visible = devices.flatMap(device => {
      const times = [device.first, device.last, device.lastTraffic, device.lastNeighbor, ...device.addresses.flatMap(a => [a.first, a.last])]
        .filter((time): time is number => time !== undefined && time >= window.from && time <= window.to);
      return times.length ? [{ device, time: Math.max(...times) }] : [];
    });
    return reply(`${visible.length} devices have a retained observation in this period.`,
      visible.slice(0, 20).map(({ device, time }) => `${display(device)} · observed ${stamp(time)}`));
  }
  if (/new device|join|device.*appear/.test(q)) {
    const discoveries = events.filter(e => e.type === 'device' && e.title === 'First device observation');
    return reply(`${discoveries.length} first device observation${discoveries.length === 1 ? '' : 's'} were recorded in the selected period.`,
      discoveries.length ? discoveries.slice(0, 15).map(event => `${stamp(event.at)} · ${event.description}`) :
        [`Observation window: ${period}`, 'Discovery reflects visible packets, cached neighbors, and any inventory imported into the session.']);
  }
  if (/devices|hosts/.test(q) && /active|how many|which/.test(q)) {
    const active = /active/.test(q) ? devices.filter(d => d.status === 'active') : devices.filter(d => d.last >= window.from && d.last <= window.to);
    return reply(`${active.length} devices match the recorded ${/active/.test(q) ? 'current activity' : 'observations'} for this session.`,
      active.slice(0, 15).map(d => `${display(d)} · ${stamp(d.last)} · ${d.status}`));
  }
  const security = /unusual|suspicious|threat|security|alert/.test(q);
  if (!security && !/what happened|events|timeline|overview|activity|last \d/.test(q)) {
    return reply('Ask about observed devices, bandwidth, connections, latency, DNS, unusual activity, or the event timeline.');
  }
  const matched = security ? events.filter(event => event.type === 'security') : events;
  return reply(`${matched.length} recorded ${security ? 'security signals' : 'events'} in the selected period.`,
    matched.length ? matched.slice(0, 10).map(event => `${stamp(event.at)} · ${event.title}: ${event.evidence[0] ?? event.description}`) : [`Observation window: ${period}`]);
}
