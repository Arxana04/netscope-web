import { randomBytes } from 'node:crypto';
import type { LiveDashboard } from '@netscope/shared';

const timestamp = (at: number | undefined) => at === undefined ? '' : new Date(at).toISOString();
function cell(value: string | number | boolean | undefined | null) {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
const csv = (headers: string[], rows: (string | number | boolean | undefined | null)[][]) =>
  [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';

export function liveCsv(data: LiveDashboard, category: 'samples' | 'devices' | 'flows' | 'events') {
  switch (category) {
    case 'devices': return csv(['interface', 'last_observation_utc', 'role', 'address', 'mac', 'hostname', 'status', 'sent_bytes', 'received_bytes', 'evidence_source'],
      data.devices.map(row => [data.session.config.interface, timestamp(row.last), row.role, row.ip, row.mac, row.hostname, row.status, row.sentBytes, row.receivedBytes, 'OS neighbor table and observed packets']));
    case 'flows': return csv(['first_observed_utc','last_observed_utc','source','source_port','destination','destination_port','protocol','bytes','packets','state','evidence_source'],
      data.flows.map(f => [timestamp(f.first), timestamp(f.last), f.src, f.srcPort, f.dst, f.dstPort, f.protocol, f.bytes, f.packets, f.state, f.serviceEvidence ?? 'Passive packet metadata']));
    case 'events': return csv(['time_utc', 'type', 'severity', 'title', 'description', 'measurements'],
      data.events.map(e => [timestamp(e.at), e.type, e.severity, e.title, e.description, e.evidence.join(' | ')]));
    case 'samples': return csv(['time_utc','interface','elapsed_ms','received_bytes','sent_bytes','received_bytes_per_second','sent_bytes_per_second','probe_target','probe_sent','probe_replies','gateway_rtt_ms','gateway_jitter_ms','dns_mean_ms','dns_matched_replies','dns_error_replies','wifi_dbm','link_up'],
      data.samples.map(s => [timestamp(s.at), data.session.config.interface, s.elapsedMs, s.rx, s.tx, s.rxPerSecond, s.txPerSecond, s.gateway?.target,
        s.gateway?.sent, s.gateway?.replies, s.gateway?.rttMs, s.gateway?.jitterMs, s.dnsMs, s.dnsReplies, s.dnsErrors, s.signalDbm, s.connected]));
  }
}
export function liveHtml(data: LiveDashboard) {
  const nonce = randomBytes(18).toString('base64');
  const json = JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>NetScope Monitoring Report</title>
<style nonce="${nonce}">body{background:#0a1020;color:#e9f4ff;font:15px system-ui;max-width:1100px;margin:48px auto;padding:0 20px}h1,h2{color:#8fe2f7}section{background:#121e32;border:1px solid #294661;border-radius:8px;margin:18px 0;padding:15px;overflow:auto}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #294661;text-align:left;overflow-wrap:anywhere}label{display:block;margin:12px 0}input{border:1px solid #42617b;color:#e9f4ff;background:#0a1529;padding:7px}p{line-height:1.55}small{color:#a3bfd3}</style></head>
<body><h1>NetScope Monitoring Report</h1><p id="scope"></p><label>Filter report rows <input id="filter" type="search"></label><main id="report"></main>
<script nonce="${nonce}">
const result = ${json};
const fmt = ts => ts == null ? '—' : new Date(ts).toISOString();
const el = (tag, value) => { const node = document.createElement(tag); node.textContent = value ?? '—'; return node; };
const root = document.getElementById('report');
function table(title, headers, rows) {
  const panel = el('section', ''); const table = el('table', ''); const header = el('tr', '');
  header.append(...headers.map(value => el('th',value))); const head = el('thead',''); head.append(header);
  const body = el('tbody','');
  for (const values of rows) { const row = el('tr',''); row.append(...values.map(value => el('td',value))); body.append(row); }
  if (!rows.length) panel.append(el('h2',title), el('p','No observations in this range.'));
  else { table.append(head, body); panel.append(el('h2',title),table); }
  root.append(panel);
}
document.getElementById('scope').textContent = result.session.network.name + ' · ' + fmt(result.window.from) + ' → ' + fmt(result.window.to);
table('Network and sources', ['Field','Observation'], Object.entries({...result.session.sources,
  'Interface': result.session.network.name, 'Gateway': result.session.network.gateway, 'DNS': result.session.network.dns.join(', '),
  'Session status':result.session.status,'Received (B)':result.totals.rx,'Sent (B)':result.totals.tx,'Decoded packets':result.totals.packets}));
table('Devices',['IP','MAC','Name','Role','First seen UTC','Last seen UTC','Received (B)','Sent (B)'],result.devices.map(d=>[d.ip,d.mac,d.hostname,d.role,fmt(d.first),fmt(d.last),d.receivedBytes,d.sentBytes]));
table('Protocol distribution',['Protocol','Bytes','Packets'],result.protocols.map(p=>[p.name,p.bytes,p.packets]));
table('Destinations',['IP','Bytes','Conversations'],result.destinations.map(d=>[d.ip,d.bytes,d.flows]));
table('Connections',['First observed UTC','Last observed UTC','Source','Destination','Protocol','Bytes','State','Source evidence'],result.flows.map(f=>[fmt(f.first),fmt(f.last),f.src+':'+(f.srcPort??'—'),f.dst+':'+(f.dstPort??'—'),f.protocol,f.bytes,f.state,f.serviceEvidence??'Passive packet metadata']));
table('Measurements',['UTC','Down (B/s)','Up (B/s)','Gateway RTT (ms)','Probe replies','Jitter (ms)','DNS (ms)','Signal (dBm)'],result.samples.map(m=>[fmt(m.at),m.rxPerSecond,m.txPerSecond,m.gateway?.rttMs,m.gateway?m.gateway.replies+'/'+m.gateway.sent:undefined,m.gateway?.jitterMs,m.dnsMs,m.signalDbm]));
table('Event timeline and diagnostics',['UTC','Type','Severity','Observation','Measured evidence','Possible explanations','Actions'],result.events.map(e=>[fmt(e.at),e.type,e.severity,e.title,e.evidence.join(' · '),e.explanations?.join(' '),e.steps?.join(' ')]));
root.append(...result.limitations.map(note=>el('p',note)));
document.getElementById('filter').addEventListener('input', event => {
  const query = event.target.value.toLowerCase();
  for (const row of document.querySelectorAll('tbody tr')) row.hidden = !row.textContent.toLowerCase().includes(query);
});
</script></body></html>`;
}
