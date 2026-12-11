import { BookmarkPlus, ChevronRight, Clock3, ListFilter, Network, Workflow, X } from 'lucide-react';
import { useState } from 'react';
import { confidences, findingTypes, severities } from '@netscope/shared';
import type { Finding, Flow, Overview, PacketIndex, Page } from '@netscope/shared';
import { capPath, post, segment, useData } from '../../api';
import { Details, Empty, Failure, Link, Loading, Pagination, Panel, SeverityIcon, SeverityPill, ViewHeader } from '../../components/ui';
import { bytes, dayTime, flagLabel, number, titleCase } from '../../format';
import { go } from '../../navigation';
import type { Location } from '../../navigation';

const labels: Record<Finding['type'], string> = { portScan: 'Port scan', beaconing: 'Beaconing', trafficSpike: 'Traffic spike', dnsAnomaly: 'DNS anomaly', cleartext: 'Cleartext', suspiciousConnection: 'Uncommon connection', tcpAnomaly: 'TCP anomaly', hostRisk: 'Host risk' };
export function Threats({ data, location }: { data: Overview; location: Location }) {
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState('');
  const [type, setType] = useState('');
  const [confidence, setConfidence] = useState('');
  const id = data.capture.id;
  const query = new URLSearchParams({ page: String(page), limit: '15' });
  if (severity) query.set('severity', severity);
  if (type) query.set('type', type);
  if (confidence) query.set('confidence', confidence);
  if (location.host) query.set('host', location.host);
  const rows = useData<Page<Finding>>(capPath(id, `findings?${query}`));
  const detail = useData<Finding>(location.finding ? capPath(id, `findings/${segment(location.finding)}`) : undefined);
  const selected = detail.data;
  return <>
    <ViewHeader title="Threat intelligence" detail="Investigate measured signals, supporting packet references, and detection thresholds."/>
    <div className="severity-grid">{[...severities].reverse().map(label => <button key={label} aria-pressed={severity === label} className={`panel severity-stat severity-${label}`}
      onClick={() => { setSeverity(value => value === label ? '' : label); setPage(1); }}>
      <SeverityIcon value={label}/><span>{titleCase(label)}<b>{number(data.severityCounts[label])}</b></span>
    </button>)}</div>
    <div className={location.finding ? 'findings-split' : ''}>
      <Panel title="Capture findings" subtitle={location.host ? `Signals involving ${location.host}` : 'Open a finding to see how it was measured.'} action={<ListFilter size={18}/>}>
        <div className="filters">
          <label>Severity <select value={severity} onChange={e => { setSeverity(e.target.value); setPage(1); }}><option value="">All</option>{severities.map(s => <option value={s} key={s}>{titleCase(s)}</option>)}</select></label>
          <label>Type <select value={type} onChange={e => { setType(e.target.value); setPage(1); }}><option value="">All rules</option>{findingTypes.map(t => <option value={t} key={t}>{labels[t]}</option>)}</select></label>
          <label>Confidence <select value={confidence} onChange={e => { setConfidence(e.target.value); setPage(1); }}><option value="">All</option>{confidences.map(c => <option value={c} key={c}>{titleCase(c)}</option>)}</select></label>
        </div>
        {rows.error && <Failure error={rows.error}/>}
        {rows.isPending && <Loading/>}
        {rows.data?.items.length === 0 && <Empty title="No matching findings"/>}
        {rows.data?.items.map(f => <button key={f.id} className={`finding-row ${f.id === location.finding ? 'selected' : ''}`} onClick={() => go({ finding: f.id, time: f.first ?? undefined })}>
          <SeverityIcon value={f.severity}/><span><b>{f.title}</b><small>{f.description}</small></span><SeverityPill value={f.severity}/><ChevronRight size={16}/>
        </button>)}
        <Pagination data={rows.data} onPage={setPage}/>
      </Panel>
      {location.finding && <Panel title="Investigation" subtitle="Finding, affected hosts, timeline, and evidence" action={<button className="icon-button" aria-label="Close finding" onClick={() => go({ finding: undefined })}><X size={17}/></button>}>
        {detail.error && <Failure error={detail.error}/>}
        {detail.isPending && <Loading/>}
        {selected && <FindingDetail key={selected.id} capture={id} data={selected}/>}
      </Panel>}
    </div>
  </>;
}
function FindingDetail({ capture, data }: { capture: string; data: Finding }) {
  const result = useData<{ packets: PacketIndex[]; flows: Flow[] }>(capPath(capture, `findings/${segment(data.id)}/evidence`));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try { await post(capPath(capture, 'bookmarks'), { label: data.title, finding: data.id, host: data.src, time: data.first ?? undefined }); setSaved(true); }
    catch (error) { setError(error); }
    finally { setSaving(false); }
  }
  return <div className="finding-detail">
    <div className="detail-title"><SeverityIcon value={data.severity}/><div><h3>{data.title}</h3><p>{data.description}</p></div></div>
    <div className="detail-tags"><SeverityPill value={data.severity}/><span className="pill">{titleCase(data.confidence)} confidence</span></div>
    <div className="detail-actions">
      <Link className="button neutral small" to={{ view: 'explorer', finding: data.id, host: data.src, flow: data.src ? undefined : data.flowIds[0], time: data.first ?? undefined }} clear><Network size={15}/> View on graph</Link>
      <Link className="button neutral small" to={{ view: 'replay', finding: data.id, host: data.src, time: data.first ?? undefined }} clear><Clock3 size={15}/> Jump to timeline</Link>
      <button className="button neutral small" disabled={saved || saving} onClick={() => void save()}><BookmarkPlus size={15}/>{saved ? 'Bookmarked' : 'Bookmark'}</button>
    </div>
    {Boolean(error) && <Failure error={error}/>}
    <div className="calculation"><b>Detection calculation</b><p>{data.calculation}</p></div>
    <section><h4>Why it was flagged</h4><p>{data.reason}</p><h4>Legitimate explanations</h4><p>{data.falsePositives}</p></section>
    <Details rows={[[ 'Source', data.src ], [ 'Destination', data.dst ], [ 'Protocols', data.protocols.join(', ') || '—' ], [ 'Ports', data.ports.join(', ') || '—' ],
      [ 'First observed', dayTime(data.first) ], [ 'Last observed', dayTime(data.last) ], [ 'Evidence traffic', `${number(data.packets)} packets · ${bytes(data.bytes)}` ]]}/>
    <details className="evidence-list"><summary>Conversation references ({number(data.flowIds.length)})</summary>
      {result.data?.flows.map(flow => <Link key={flow.id} to={{ view: 'traffic', flow: flow.id, tab: 'conversations' }} className="evidence-link" clear><Workflow size={15}/>{flow.src} → {flow.dst}{flow.dstPort ? `:${flow.dstPort}` : ''} <small>{flow.id}</small></Link>)}
    </details>
    <details className="evidence-list"><summary>Packet references ({number(data.packetIds.length)})</summary>
      {result.error && <Failure error={result.error}/>}
      {result.isFetching && <Loading/>}
      {result.data?.packets.map(p => <div key={p.id} className="packet-reference"><b>#{p.id}</b><span>{flagLabel(p.flags)}</span><span>{bytes(p.len)}</span><span>{p.ts === null ? 'Untimed' : dayTime(p.ts)}</span></div>)}
    </details>
  </div>;
}
