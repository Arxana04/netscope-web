import { Activity, ArrowUpRight, CheckCircle2, ChevronsLeftRight, Layers3, Search, X } from 'lucide-react';
import { useState } from 'react';
import type { AppRecord, DnsRecord, Flow, LengthBin, Overview, PacketIndex, Page, ProtocolStat } from '@netscope/shared';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { capPath, segment, useData } from '../../api';
import { ProtocolChart, TimelineChart } from '../../components/charts';
import { Details, Empty, Failure, Link, Loading, Pagination, Panel, ViewHeader } from '../../components/ui';
import { bytes, clockTime, duration, flagLabel, number, protocolColors } from '../../format';
import { go } from '../../navigation';
import type { Location } from '../../navigation';

const tabs = [['conversations', 'Conversations'], ['protocols', 'Protocols'], ['timeline', 'Timeline'], ['lengths', 'Packet lengths'],
  ['dns', 'DNS'], ['tls', 'TLS'], ['http', 'HTTP'], ['ssh', 'SSH'], ['tcp', 'TCP health'], ['sequence', 'Sequence']] as const;
type Tab = typeof tabs[number][0];
export function Traffic({ data, location }: { data: Overview; location: Location }) {
  const selected = tabs.find(([key]) => key === location.tab)?.[0] ?? 'conversations';
  return <>
    <ViewHeader title="Traffic analysis" detail="Inspect protocols, conversations, and application metadata extracted from the capture."/>
    <div className="tabs" aria-label="Traffic views">{tabs.map(([key, label]) => <button key={key} aria-pressed={selected === key} onClick={() => go({ tab: key, query: undefined, flow: key === 'conversations' ? location.flow : undefined })}>{label}</button>)}</div>
    <TrafficTab key={`${selected}/${location.query ?? ''}/${location.host ?? ''}`} tab={selected} data={data} location={location}/>
  </>;
}
function TrafficTab({ tab, data, location }: { tab: Tab; data: Overview; location: Location }) {
  const id = data.capture.id;
  if (tab === 'conversations') return <Conversations id={id} location={location}/>;
  if (tab === 'protocols') return <Protocols data={data} query={location.query}/>;
  if (tab === 'timeline') return <Panel title="Capture timeline" subtitle="Observed packet volume over time (UTC)." className="replay-panel"><TimelineChart data={data.timeline} onFinding={(finding, time) => go({ view: 'threats', finding, time }, true)}/></Panel>;
  if (tab === 'lengths') return <Lengths id={id}/>;
  if (tab === 'tcp') return <TcpHealth id={id}/>;
  if (tab === 'sequence') return <HostSequence id={id} initial={location.host ?? ''}/>;
  return <ApplicationRecords id={id} tab={tab} initial={location.query ?? ''}/>;
}

function Conversations({ id, location }: { id: string; location: Location }) {
  const [page, setPage] = useState(1);
  const [protocol, setProtocol] = useState('');
  const [port, setPort] = useState('');
  const params = new URLSearchParams({ page: String(page), limit: '25' });
  if (protocol) params.set('protocol', protocol);
  if (location.host) params.set('host', location.host);
  if (port) params.set('port', port);
  const rows = useData<Page<Flow>>(capPath(id, `flows?${params}`));
  const selected = useData<Flow>(location.flow ? capPath(id, `flows/${segment(location.flow)}`) : undefined);
  return <div className={location.flow ? 'wide-split' : ''}>
    <Panel title="Conversation explorer" subtitle={location.host ? `Showing conversations for ${location.host}` : 'Bidirectional flows sorted by observed traffic volume.'}
      action={location.host && <button className="button neutral small" onClick={() => go({ host: undefined })}>Clear host <X size={14}/></button>}>
      <div className="filters">
        <label>Protocol <select value={protocol} onChange={e => { setProtocol(e.target.value); setPage(1); }}><option value="">All protocols</option>{Object.keys(protocolColors).map(p => <option key={p}>{p}</option>)}</select></label>
        <label>Port <input type="number" min="0" max="65535" value={port} placeholder="Any port" onChange={e => { setPort(e.target.value); setPage(1); }}/></label>
      </div>
      {rows.error && <Failure error={rows.error}/>}
      {rows.isPending && <Loading/>}
      {rows.data?.items.length === 0 && <Empty title="No matching conversations"/>}
      {rows.data && rows.data.items.length > 0 && <FlowTable rows={rows.data.items} selection={location.flow}/>}
      <Pagination data={rows.data} onPage={setPage}/>
    </Panel>
    {location.flow && <Panel title="Conversation detail" action={<button className="icon-button" aria-label="Close conversation" onClick={() => go({ flow: undefined })}><X size={17}/></button>}>
      {selected.error && <Failure error={selected.error}/>}
      {selected.isPending && <Loading/>}
      {selected.data && <FlowDetail key={selected.data.id} id={id} flow={selected.data}/>}
    </Panel>}
  </div>;
}
function FlowTable({ rows, selection }: { rows: Flow[]; selection?: string }) {
  return <div className="table-scroll"><table><thead><tr><th>Source</th><th>Destination</th><th>Protocol</th><th>Packets</th><th>Bytes</th><th>Duration</th></tr></thead><tbody>
    {rows.map(f => <tr key={f.id} className={f.id === selection ? 'row-selected' : ''}>
      <td><button className="table-link mono" onClick={() => go({ view: 'traffic', flow: f.id, tab: 'conversations' })}>{f.src}<small>{f.srcPort === undefined ? '' : ` · ${f.srcPort}`}</small></button></td>
      <td className="mono">{f.dst}<small>{f.dstPort === undefined ? '' : ` · ${f.dstPort}`}</small></td><td><span className="protocol-label"><i className="dot" style={{ background: protocolColors[f.protocol] }}/>{f.protocol}</span></td>
      <td>{number(f.packets)}</td><td>{bytes(f.bytes)}</td><td>{duration((f.last ?? 0) - (f.first ?? 0))}</td>
    </tr>)}
  </tbody></table></div>;
}
function FlowDetail({ id, flow }: { id: string; flow: Flow }) {
  const [page, setPage] = useState(1);
  const result = useData<Page<PacketIndex>>(capPath(id, `flows/${segment(flow.id)}/sequence?page=${page}&limit=20`));
  return <>
    <Details rows={[[ 'Source', flow.src ], [ 'Destination', flow.dst ], [ 'Ports', `${flow.srcPort ?? '—'} → ${flow.dstPort ?? '—'}` ],
      [ 'Protocol / transport', `${flow.protocol} / ${flow.transport}` ], [ 'Volume', bytes(flow.bytes) ], [ 'Forward packets', number(flow.forward) ], [ 'Reverse packets', number(flow.reverse) ],
      [ 'First / last (UTC)', `${clockTime(flow.first)} / ${clockTime(flow.last)}` ]]}/>
    <Link className="button neutral inspector-action" to={{ view: 'explorer', flow: flow.id }} clear>Show on topology <ArrowUpRight size={14}/></Link>
    <div className="sequence-head"><ChevronsLeftRight size={16}/> Packet sequence</div>
    {result.error && <Failure error={result.error}/>}
    {result.isPending && <Loading/>}
    {result.data && <Sequence rows={result.data.items} left={flow.src} right={flow.dst}/>}
    <Pagination data={result.data} onPage={setPage}/>
  </>;
}
type DirectionEvent = PacketIndex & { src?: string; dst?: string };
function Sequence({ rows, left, right }: { rows: DirectionEvent[]; left: string; right: string }) {
  return <div className="sequence"><div className="seq-endpoints"><b>{left}</b><b>{right}</b></div>
    {rows.map(row => {
      const reverse = row.src ? row.src !== left : row.reverse;
      return <div className="seq-row" key={row.id}><time>{clockTime(row.ts)}</time>
        <div className={reverse ? 'seq-line reverse' : 'seq-line'}><span>{flagLabel(row.flags)} · {bytes(row.len)} · #{row.id}</span></div>
      </div>;
    })}
  </div>;
}
function HostSequence({ id, initial }: { id: string; initial: string }) {
  const [left, setLeft] = useState(initial);
  const [right, setRight] = useState('');
  const [pair, setPair] = useState({ left: '', right: '' });
  const [page, setPage] = useState(1);
  const result = useData<Page<DirectionEvent>>(pair.left && pair.right ? capPath(id, `sequence?host=${segment(pair.left)}&peer=${segment(pair.right)}&limit=30&page=${page}`) : undefined);
  return <Panel title="Conversation sequence" subtitle="Chronological metadata exchanged between two selected hosts.">
    <form className="filters" onSubmit={event => { event.preventDefault(); setPair({ left: left.trim(), right: right.trim() }); setPage(1); }}>
      <label>First host <input required maxLength={64} value={left} placeholder="IP address" onChange={e => setLeft(e.target.value)}/></label>
      <label>Second host <input required maxLength={64} value={right} placeholder="IP address" onChange={e => setRight(e.target.value)}/></label>
      <button className="button primary small" type="submit">Show sequence</button>
    </form>
    {result.error && <Failure error={result.error}/>}
    {result.isFetching && <Loading/>}
    {result.data?.items.length === 0 && <Empty title="No traffic between these hosts"/>}
    {result.data && result.data.items.length > 0 && <Sequence rows={result.data.items} left={pair.left} right={pair.right}/>}
    <Pagination data={result.data} onPage={setPage}/>
  </Panel>;
}
function Protocols({ data, query }: { data: Overview; query?: string }) {
  const rows = data.protocols.filter(row => !query || row.name.toLowerCase().includes(query.toLowerCase()));
  const layers = rows.reduce<Map<string, ProtocolStat[]>>((result, row) => {
    result.set(row.transport, [...(result.get(row.transport) ?? []), row]); return result;
  }, new Map());
  return <div className="wide-split">
    <Panel title="Protocol hierarchy" subtitle="Transport and application classifications inferred from packet headers.">
      {layers.size === 0 && <Empty title="No matching protocols"/>}
      {[...layers].map(([transport, items]) => <section className="protocol-group" key={transport}>
        <h3><Layers3 size={16}/>{transport}<span>{number(items.reduce((sum, item) => sum + item.packets, 0))} packets</span></h3>
        {items.map(item => <div className="protocol-group-row" key={item.name}><i className="dot" style={{ background: protocolColors[item.name] }}/><b>{item.name}</b><span>{number(item.packets)} packets</span><span>{bytes(item.bytes)}</span></div>)}
      </section>)}
    </Panel>
    <Panel title="Protocol share"><ProtocolChart protocols={data.protocols} packets={data.stats.packets}/></Panel>
  </div>;
}
function Lengths({ id }: { id: string }) {
  const result = useData<Page<LengthBin>>(capPath(id, 'packet-lengths'));
  return <Panel title="Packet length distribution" subtitle="Counts by original packet length in bytes.">
    {result.error && <Failure error={result.error}/>}
    {result.isPending && <Loading/>}
    {result.data && <div className="histogram" role="img" aria-label="Histogram of packet lengths"><ResponsiveContainer width="100%" height="100%">
      <BarChart data={result.data.items} margin={{ left: 10, right: 30, top: 24, bottom: 12 }}>
        <CartesianGrid vertical={false} stroke="#243753" strokeDasharray="3 4"/><XAxis dataKey="label" tick={{ fill: '#a8b8d0' }}/><YAxis tick={{ fill: '#a8b8d0' }}/>
        <Tooltip cursor={{ fill: '#142941' }} contentStyle={{ background: '#0e1a2c', border: '1px solid #28415c' }}/><Bar name="Packets" dataKey="packets" fill="#38bdef" radius={[4, 4, 0, 0]} isAnimationActive={false}/>
      </BarChart>
    </ResponsiveContainer></div>}
  </Panel>;
}
const recordTypes: Record<number, string> = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 15: 'MX', 16: 'TXT', 28: 'AAAA', 33: 'SRV', 65: 'HTTPS' };
const codes: Record<number, string> = { 0: 'NOERROR', 1: 'FORMERR', 2: 'SERVFAIL', 3: 'NXDOMAIN', 4: 'NOTIMP', 5: 'REFUSED' };
const appTitles = { dns: 'DNS explorer', tls: 'TLS ClientHello', http: 'HTTP hosts', ssh: 'SSH banners' };
function ApplicationRecords({ id, tab, initial }: { id: string; tab: keyof typeof appTitles; initial: string }) {
  const [query, setQuery] = useState(initial);
  const [page, setPage] = useState(1);
  const result = useData<Page<AppRecord | DnsRecord>>(capPath(id, `${tab}?q=${segment(query)}&limit=30&page=${page}`));
  return <Panel title={appTitles[tab]} subtitle={tab === 'dns' ? 'Queries and responses observed in the capture.' : 'Application metadata visible in individual packets.'}
    action={<label className="search-field compact"><Search size={15}/><input type="search" aria-label="Search application records" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Filter records"/></label>}>
    {result.error && <Failure error={result.error}/>}
    {result.isPending && <Loading/>}
    {result.data?.items.length === 0 && <Empty title="No matching records"/>}
    {result.data && result.data.items.length > 0 && <div className="table-scroll"><table><thead><tr><th>Time (UTC)</th><th>Source</th><th>Destination</th><th>{tab === 'dns' ? 'Domain' : tab === 'ssh' ? 'Banner' : 'Hostname'}</th>
      {tab === 'dns' && <><th>Record type</th><th>Response</th><th>Answers</th></>}</tr></thead><tbody>{result.data.items.map(row => <tr key={row.id}>
        <td>{clockTime(row.ts)}</td><td className="mono">{row.src}</td><td className="mono">{row.dst}</td><td className="break">{'domain' in row ? row.domain : row.value}</td>
        {'domain' in row && <><td>{recordTypes[row.type] ?? row.type}</td><td>{row.response ? codes[row.code] ?? row.code : 'Query'}</td><td>{row.answers.join(', ') || '—'}</td></>}
      </tr>)}</tbody></table></div>}
    <Pagination data={result.data} onPage={setPage}/>
  </Panel>;
}
type Health = { summary: NonNullable<Flow['tcp']> } & Page<Flow>;
function TcpHealth({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const result = useData<Health>(capPath(id, `tcp-health?page=${page}&limit=30`));
  return <Panel title="TCP connection health" subtitle="Handshake stages, repeated attempts, and reset flags observed in this capture.">
    {result.error && <Failure error={result.error}/>}
    {result.isPending && <Loading/>}
    {result.data && <>
      <Details rows={Object.entries(result.data.summary).map(([key, value]) => [key === 'synAck' ? 'SYN-ACK observed' : key === 'fin' ? 'FIN packets' : key, number(value)])}/>
      {result.data.items.length === 0 && <p className="section-note"><CheckCircle2 size={16}/> No incomplete handshakes, retransmitted SYNs, or resets were observed.</p>}
      {result.data.items.length > 0 && <div className="table-scroll"><table><thead><tr><th>Conversation</th><th>Attempts</th><th>Completed</th><th>Incomplete</th><th>Repeated</th><th>Reset flags</th></tr></thead>
        <tbody>{result.data.items.map(f => <tr key={f.id}><td><Link to={{ view: 'traffic', flow: f.id, tab: 'conversations' }} className="text-button"><Activity size={14}/>{f.src} → {f.dst}:{f.dstPort}</Link></td>
          <td>{f.tcp?.attempts}</td><td>{f.tcp?.complete}</td><td>{f.tcp?.incomplete}</td><td>{f.tcp?.repeated}</td><td>{f.tcp?.resets}</td></tr>)}</tbody></table></div>}
      <Pagination data={result.data} onPage={setPage}/>
    </>}
  </Panel>;
}
