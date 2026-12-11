import { randomBytes } from 'node:crypto';
import type { Overview } from '@netscope/shared';

export function renderReport(data: Overview) {
  const nonce = randomBytes(18).toString('base64');
  const json = JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; connect-src 'none'">
<title>NetScope Capture Report</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{max-width:960px;margin:5vh auto;padding:24px;background:#080d17;color:#eaf1ff;font:16px system-ui}h1{font-size:2.4rem;margin:.4em 0}.brand{letter-spacing:.16em;color:#39d9ed;font-weight:800}.meta,small{color:#9bacbf}section{margin-top:24px;padding:20px;border:1px solid #27354b;border-radius:12px;background:#101827}article{padding:13px 0;border-bottom:1px solid #27354b}summary{cursor:pointer;font-weight:700}button,input,select{font:inherit;color:inherit;background:#101a2b;border:1px solid #435876;border-radius:6px;padding:8px;margin-right:8px}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:10px;border-bottom:1px solid #27354b;overflow-wrap:anywhere}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}dt{color:#9bacbf}dd{margin:5px 0;font-size:1.45rem}p{overflow-wrap:anywhere}svg{width:100%;height:120px;background:#0a1321;border-radius:8px}label{display:inline-block;margin-bottom:12px}
</style></head><body><p class="brand">NETSCOPE / CAPTURE REPORT</p><h1 id="title"></h1><p class="meta" id="meta"></p>
<section><h2>Capture summary</h2><dl id="stats"></dl><h3>Packet activity</h3><svg id="timeline" viewBox="0 0 760 120" preserveAspectRatio="none" role="img" aria-label="Packet activity over time"></svg><p id="range" class="meta"></p><h3>Observed protocols</h3><table><thead><tr><th scope="col">Protocol</th><th scope="col">Transport</th><th scope="col">Packets</th><th scope="col">Bytes</th></tr></thead><tbody id="protocols"></tbody></table></section>
<section><h2>Findings</h2><label>Severity <select id="severity"><option value="">All severities</option><option>informational</option><option>low</option><option>medium</option><option>high</option><option>critical</option></select></label><label>Search evidence <input id="query" type="search"></label><div id="findings"></div></section>
<section><h2>Top hosts</h2><table><thead><tr><th scope="col">Host</th><th scope="col">Hostname</th><th scope="col">Packets</th><th scope="col">Bytes</th></tr></thead><tbody id="hosts"></tbody></table></section>
<p class="meta">The report contains packet metadata and evidence references. Full packet payloads are omitted.</p>
<script nonce="${nonce}">
const data = ${json};
const el = id => document.getElementById(id);
const make = (tag, text) => { const node = document.createElement(tag); node.textContent = text; return node; };
const fmt = value => Number(value).toLocaleString();
const date = value => value === null ? 'Unavailable' : new Date(value).toISOString();
el('title').textContent = data.capture.name;
el('meta').textContent = data.capture.format.toUpperCase() + ' · ' + date(data.stats.first) + ' → ' + date(data.stats.last);
for (const key of ['packets','bytes','hosts','flows','protocols','findings']) {
  const group = make('div', '');
  group.append(make('dt', key), make('dd', fmt(data.stats[key])));
  el('stats').append(group);
}
function table(target, rows) {
  for (const row of rows) { const entry = make('tr', ''); entry.append(...row.map(value => make('td', value))); el(target).append(entry); }
}
table('hosts', data.topHosts.map(h => [h.ip,h.hostname || '—',fmt(h.packets),fmt(h.bytes)]));
table('protocols', data.protocols.map(p => [p.name,p.transport,fmt(p.packets),fmt(p.bytes)]));
const peak = Math.max(1,...data.timeline.map(b => b.packets));
const width = 760 / Math.max(1,data.timeline.length);
for (const [i,b] of data.timeline.entries()) {
  const bar = document.createElementNS('http://www.w3.org/2000/svg','rect');
  const h = 112 * b.packets / peak;
  for (const [k,v] of Object.entries({x:i*width,y:120-h,width:Math.max(1,width-1),height:h,fill:b.findingIds.length?'#ffab61':'#37d7ec'})) bar.setAttribute(k,v);
  bar.appendChild(document.createElementNS('http://www.w3.org/2000/svg','title')).textContent = date(b.ts) + ' · ' + fmt(b.packets) + ' packets';
  el('timeline').append(bar);
}
el('range').textContent = data.timeline.length ? (data.bucketMs / 1000) + ' seconds per bucket' : 'No timestamped packets';
function findings() {
  const filter = el('severity').value;
  const query = el('query').value.toLowerCase();
  const rows = data.findings.filter(f => (!filter || f.severity === filter) && (!query || JSON.stringify(f).toLowerCase().includes(query)));
  el('findings').replaceChildren();
  for (const f of rows) {
    const article = make('article', '');
    const detail = make('details','');
    detail.append(make('summary', f.title + ' · ' + f.severity + ' · ' + f.confidence + ' confidence'));
    for (const value of [f.description,f.reason,f.calculation,'Context: ' + f.falsePositives,
      'Endpoints: ' + (f.src || 'Multiple') + ' → ' + (f.dst || 'Multiple'),
      'Protocols: ' + (f.protocols.join(', ') || 'Unavailable') + ' · Ports: ' + (f.ports.join(', ') || 'Unavailable'),
      date(f.first) + ' → ' + date(f.last), fmt(f.packets) + ' packets · ' + fmt(f.bytes) + ' bytes',
      'Flows: ' + f.flowIds.join(', '), 'Packets: ' + f.packetIds.join(', ')]) detail.append(make('p',value));
    article.append(detail); el('findings').append(article);
  }
  if (!rows.length) el('findings').append(make('p','No matching findings.'));
}
el('severity').addEventListener('change', findings); el('query').addEventListener('input', findings); findings();
</script></body></html>`;
}
