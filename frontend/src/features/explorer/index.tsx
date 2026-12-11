import { Activity, ArrowUpRight, Router } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Finding, Flow, Host, Overview, Page } from '@netscope/shared';
import { capPath, segment, useData } from '../../api';
import { Details, Empty, Failure, Link, Loading, Panel, SeverityPill, ViewHeader } from '../../components/ui';
import { bytes, duration, number, titleCase } from '../../format';
import { go } from '../../navigation';
import type { Location } from '../../navigation';
import { ReplayControls, useReplayEvents } from '../replay';
import { useClock } from '../replay/clock';
import { Canvas } from './canvas';
import { colors } from './layout';

type Profile = { host: Host; protocols: { name: string; packets: number }[]; topFlows: Flow[]; findings: Finding[] };
export function Explorer({ data, location }: { data: Overview; location: Location }) {
  const id = data.capture.id;
  const [category, setCategory] = useState('');
  const [suspicious, setSuspicious] = useState(false);
  const [activeOnly, setActiveOnly] = useState(false);
  const [volume, setVolume] = useState(0);
  const [filter, setFilter] = useState('');
  const hosts = useData<Page<Host>>(capPath(id, 'hosts?limit=500'));
  const flows = useData<Page<Flow>>(capPath(id, 'flows?limit=500'));
  const profile = useData<Profile>(location.host ? capPath(id, `hosts/${segment(location.host)}/profile`) : undefined);
  const flow = useData<Flow>(location.flow ? capPath(id, `flows/${segment(location.flow)}`) : undefined);
  const finding = useData<Finding>(location.finding ? capPath(id, `findings/${segment(location.finding)}`) : undefined);
  const pair = useData<Page<Flow>>(location.host ? capPath(id, `flows?host=${segment(location.host)}&limit=400`) : undefined);
  const events = useReplayEvents(id);
  const clock = useClock();
  const playhead = activeOnly ? Math.floor(clock.time / 1000) * 1000 : 0;
  const activeHosts = useMemo(() => {
    if (!activeOnly) return undefined;
    return new Set(events.data?.items.flatMap(event => event.ts !== null && event.ts >= playhead && event.ts < playhead + 1000
      ? [event.src, event.dst] : []));
  }, [activeOnly, events.data, playhead]);
  const visible = useMemo(() => {
    const rows = hosts.data?.items ?? [];
    const focus = profile.data?.host;
    const combined = focus && !rows.some(h => h.id === focus.id) ? [...rows, focus] : rows;
    return combined.filter(host => (host.ip === location.host) || ((!category || host.category === category) &&
      (!suspicious || host.suspicious) && (!activeHosts || activeHosts.has(host.ip)) && host.bytes >= volume));
  }, [hosts.data, profile.data, location.host, category, suspicious, activeHosts, volume]);
  const edges = useMemo(() => [...new Map([...(flows.data?.items ?? []), ...(pair.data?.items ?? []), ...(flow.data ? [flow.data] : [])].map(item => [item.id, item])).values()],
    [flows.data, pair.data, flow.data]);
  const recent = events.data?.items ?? [];
  const selected = profile.data?.host;
  return <>
    <ViewHeader title="Network explorer" detail="Inspect the hosts and connections observed in this capture." action={<ReplayControls/>}/>
    {finding.data && <div className="context-banner"><SeverityPill value={finding.data.severity}/><b>{finding.data.title}</b><span>{finding.data.src ?? 'Capture-wide'}{finding.data.dst ? ` → ${finding.data.dst}` : ''}</span>
      <Link to={{ view: 'threats', finding: finding.data.id }}>Finding evidence <ArrowUpRight size={14}/></Link></div>}
    <div className="graph-split">
      <Panel title="Isometric topology" subtitle="Explore connected hosts and observed flows.">
        <div className="filters graph-filters">
          <label>Category <select aria-label="Host category" value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option><option value="internal">Internal</option><option value="external">External</option><option value="unknown">Unknown</option></select></label>
          <label>Volume <select aria-label="Traffic volume" value={volume} onChange={e => setVolume(Number(e.target.value))}><option value="0">Any volume</option><option value="10240">≥ 10 KB</option><option value="102400">≥ 100 KB</option><option value="1048576">≥ 1 MB</option></select></label>
          <label className="check"><input type="checkbox" checked={suspicious} onChange={e => setSuspicious(e.target.checked)}/> Flagged</label>
          <label className="check" title="Hosts with captured packets in the playhead’s one-second interval"><input type="checkbox" checked={activeOnly} onChange={e => setActiveOnly(e.target.checked)}/> At playhead</label>
        </div>
        {hosts.error || flows.error ? <Failure error={hosts.error ?? flows.error}/> : hosts.isPending || flows.isPending ? <Loading/> : visible.length ?
          <Canvas hosts={visible} flows={edges} focus={location.host} flow={location.flow} events={recent}
            select={host => go({ host, flow: undefined })} chooseFlow={flow => go({ flow, host: undefined })}/> :
          <Empty title="No matching hosts" detail="Adjust the filters to see more observed hosts."/>}
        <div className="graph-legend">{Object.entries(colors).map(([name, color]) => <span key={name}><i className="dot" style={{ background: color }}/>{name === 'suspicious' ? 'Flagged' : titleCase(name)}</span>)}</div>
        {(hosts.data?.total ?? 0) > 500 && <p className="section-note">The graph starts with the 500 highest-volume hosts. Search for an address to inspect any other host.</p>}
      </Panel>
      <Panel title={flow.data ? 'Connection inspector' : 'Host inspector'} subtitle={flow.data ? 'Observed conversation' : 'Host details and evidence'}>
        {profile.error && <Failure error={profile.error}/>}
        {flow.error && <Failure error={flow.error}/>}
        {location.host && profile.isFetching && !profile.data && <Loading/>}
        {location.flow && flow.isFetching && !flow.data && <Loading/>}
        {!location.host && !location.flow && <Empty title="Select a host or connection" detail="Click a platform, edge, or host in the table."/>}
        {selected && <>
          <div className="inspector-hero"><Router size={21}/><div><b>{selected.ip}</b><span>{selected.hostname ?? titleCase(selected.category)}</span></div></div>
          <Details rows={[[ 'MAC observed', selected.mac ], [ 'Vendor', selected.vendor ], [ 'Packets', number(selected.packets) ],
            [ 'Traffic', bytes(selected.bytes) ], [ 'Sent / received', `${bytes(selected.sent)} / ${bytes(selected.received)}` ], [ 'Connected peers', selected.peers ],
            [ 'Protocols', profile.data?.protocols.map(p => `${p.name} (${number(p.packets)})`).join(', ') ]]}/>
          {profile.data?.findings.map(f => <Link to={{ view: 'threats', finding: f.id }} key={f.id} className="inspector-finding"><SeverityPill value={f.severity}/>{f.title}</Link>)}
          <Link className="button neutral inspector-action" to={{ view: 'traffic', host: selected.id, tab: 'conversations' }} clear><Activity size={15}/> Host conversations</Link>
          <Link className="button neutral inspector-action" to={{ view: 'replay', host: selected.id, time: selected.first ?? undefined }} clear>Replay host activity</Link>
        </>}
        {flow.data && <><Details rows={[[ 'Source', flow.data.src ], [ 'Destination', flow.data.dst ], [ 'Ports', `${flow.data.srcPort ?? '—'} → ${flow.data.dstPort ?? '—'}` ],
          [ 'Protocol', flow.data.protocol ], [ 'Packets', number(flow.data.packets) ], [ 'Bytes', bytes(flow.data.bytes) ], [ 'Forward / reverse', `${flow.data.forward} / ${flow.data.reverse}` ],
          [ 'Duration', duration((flow.data.last ?? 0) - (flow.data.first ?? 0)) ]]}/>
          <Link className="button neutral inspector-action" to={{ view: 'traffic', flow: flow.data.id, tab: 'conversations' }} clear>Open packet sequence <ArrowUpRight size={14}/></Link></>}
      </Panel>
    </div>
    <Panel title="Observed hosts" subtitle="Select a host to highlight its observed peers." action={<input aria-label="Filter shown hosts" type="search" placeholder="Filter host or IP" value={filter} onChange={e => setFilter(e.target.value)}/>}>
      <div className="table-scroll"><table><thead><tr><th>IP address</th><th>Hostname</th><th>Category</th><th>Packets</th><th>Volume</th><th>Peers</th></tr></thead>
        <tbody>{visible.filter(h => [h.ip, h.hostname].some(value => value?.toLowerCase().includes(filter.toLowerCase()))).slice(0, 100).map(h =>
          <tr key={h.id} className={h.id === location.host ? 'row-selected' : ''}><td><button className="table-link mono" onClick={() => go({ host: h.id, flow: undefined })}>{h.ip}</button></td><td>{h.hostname ?? '—'}</td>
            <td>{h.suspicious ? <><span className="text-orange">Flagged</span> · </> : ''}{titleCase(h.category)}</td><td>{number(h.packets)}</td><td>{bytes(h.bytes)}</td><td>{number(h.peers)}</td></tr>)}</tbody>
      </table></div>
    </Panel>
  </>;
}
