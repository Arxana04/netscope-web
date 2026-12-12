import { Camera, CircleHelp, ExternalLink, Filter, Gamepad2, Laptop, Monitor, Printer, Router, Server, Smartphone, Tablet, Tv, Wifi, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { deviceKinds, liveProtocols } from '@netscope/shared';
import type { DeviceAnnotation, DeviceKind, Flow, Host, LiveDashboard, LiveDevice, LiveEvent, LiveFlow } from '@netscope/shared';
import { api, message, post, segment } from '../../api';
import { Details, Empty, Panel, SeverityPill } from '../../components/ui';
import { bytes, dayTime, duration, number, titleCase } from '../../format';
import { Canvas } from '../explorer/canvas';
import { Bandwidth, rateValue } from './overview';

export const deviceStatus: Record<LiveDevice['status'], string> = {
  active: 'Activity observed', new: 'Newly seen', reachable: 'Recently reachable', neighbor: 'Neighbor cached', previous: 'Previously seen', unreachable: 'Neighbor unreachable',
};
const endpoint = (ip: string, port?: number) => port === undefined ? ip : `${ip.includes(':') ? `[${ip}]` : ip}:${port}`;
const throughput = (row: LiveDevice) => row.sentBytes + row.receivedBytes;
const observed = (row: LiveDevice) => row.sentPackets + row.receivedPackets > 0;
const devicesFor = (data: LiveDashboard, ip: string) => data.devices.find(row => row.ip === ip || row.addresses.some(a => a.ip === ip));
const deviceName = (row: LiveDevice) => row.annotation?.label || row.hostname || row.ip;
const deviceType = (row: LiveDevice) => row.annotation?.classification ?? row.identity?.classification ?? 'unknown';
const icons: Partial<Record<DeviceKind, typeof Router>> = {
  desktop: Monitor, laptop: Laptop, smartphone: Smartphone, tablet: Tablet, router: Router, 'access-point': Wifi,
  printer: Printer, 'smart-tv': Tv, console: Gamepad2, camera: Camera, server: Server, 'virtual-machine': Server,
};
const sessionPath = (data: LiveDashboard) => `/live/sessions/${segment(data.session.id)}`;

export function Devices({ data, focus, select, showFlow, refresh }: {
  data: LiveDashboard; focus?: string; select: (id?: string) => void; showFlow: (id: string) => void; refresh: () => Promise<unknown>;
}) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState('');
  const [page, setPage] = useState(0);
  const rows = data.devices.filter(row => (!state || row.status === state) &&
    [row.ip, row.hostname, row.annotation?.label, row.mac, row.vendor, row.identity?.manufacturer?.value, row.identity?.model?.value,
      ...row.addresses.map(a => a.ip)].some(value => value?.toLowerCase().includes(query.toLowerCase())));
  const selected = data.devices.find(row => row.id === focus);
  const related = selected ? data.flows.filter(flow => flow.sourceDevice === selected.id || flow.destinationDevice === selected.id ||
    (!flow.sourceDevice && !flow.destinationDevice && !selected.identity && selected.addresses.some(a => a.ip === flow.src || a.ip === flow.dst))) : [];
  const events = data.events.filter(event => focus && event.devices?.includes(focus)).slice(0, 8);
  const identity = selected?.identity;
  return <div className={selected ? 'wide-split' : ''}>
    <Panel title="Device registry" subtitle="First and last observations from this network’s retained sessions."
      action={<Router size={17}/>}>
      <div className="filters">
        <label>Find device<input type="search" value={query} placeholder="IP, MAC, name or vendor" onChange={e => { setQuery(e.target.value); setPage(0); }}/></label>
        <label>Status<select value={state} onChange={e => { setState(e.target.value); setPage(0); }}><option value="">Any status</option>
          {Object.entries(deviceStatus).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      </div>
      {rows.length ? <div className="table-scroll"><table><thead><tr><th>Device</th><th>Status</th><th>Last activity (UTC)</th><th>Traffic</th></tr></thead><tbody>
        {rows.slice(page * 25, page * 25 + 25).map(row => {
          const Icon = icons[deviceType(row)] ?? CircleHelp;
          const name = deviceName(row);
          return <tr key={row.id} className={row.id === focus ? 'row-selected' : ''}>
            <td><button className="table-link live-device-name" onClick={() => select(row.id)}><Icon size={15} aria-hidden="true"/>{name}</button>
              {name !== row.ip && <small className="live-block mono">{row.ip}</small>}
              <small className="live-block">{row.role === 'local' ? 'Monitoring computer' : row.role === 'gateway' ? 'Gateway' : titleCase(deviceType(row))}
                {row.identity?.model?.value ? ` · ${row.identity.model.value}` : ''}</small></td>
            <td><Status device={row}/></td><td>{row.lastTraffic ? dayTime(row.lastTraffic) : 'Not observed'}</td><td>{observed(row) ? bytes(throughput(row)) : 'Not observed'}</td>
          </tr>;
        })}
      </tbody></table></div> : <Empty title="No matching device observations"/>}
      <Pager count={rows.length} page={page} next={setPage}/>
      <p className="section-note">Neighbor cache entries and packet observations describe visibility. A silent device may still be connected.</p>
      {['running', 'paused'].includes(data.session.status) && <InventoryImport key={data.session.id} path={sessionPath(data)} refresh={refresh}/>}
    </Panel>
    {selected && <Panel title="Device investigation" subtitle={deviceName(selected)} action={<button type="button" className="icon-button" aria-label="Close device" onClick={() => select(undefined)}><X size={16}/></button>}>
      <Details rows={[[ 'Status', <Status device={selected}/> ], [ 'Role', titleCase(selected.role) ],
        ['Classification', titleCase(identity?.classification ?? 'unknown')], ['Confidence', titleCase(identity?.confidence ?? 'unknown')],
        ['Manufacturer', identity?.manufacturer?.value ?? 'Unknown'], ['Device family', identity?.family?.value ?? 'Unknown'],
        ['Advertised or verified model', identity?.model?.value ?? 'Unknown'], ['Operating system', identity?.operatingSystem?.value ?? 'Unknown'],
        ['Latest identity verification', dayTime(identity?.lastVerifiedAt ?? null)],
        ['Interface', data.session.config.interface], ['Address', selected.ip], ['MAC', selected.mac ?? 'Unavailable'], ['MAC vendor', selected.vendor ?? 'Unavailable'],
        ['Hostname', selected.hostname ?? 'Unavailable'], ['First observation', dayTime(selected.first)], ['Latest observation', dayTime(selected.last)],
        ['Last packet activity', dayTime(selected.lastTraffic ?? null)], ['Last OS neighbor evidence', dayTime(selected.lastNeighbor ?? null)],
        ['Sent / received', observed(selected) ? `${bytes(selected.sentBytes)} / ${bytes(selected.receivedBytes)}` : 'Not observed'],
        ['Sent / received packets', observed(selected) ? `${number(selected.sentPackets)} / ${number(selected.receivedPackets)}` : 'Not observed'],
        ['Current upload', rateValue(selected.upPerSecond)], ['Current download', rateValue(selected.downPerSecond)],
        ['Recently active flows', number(related.filter(f => f.state === 'recent').length)],
        ['Protocols', Object.entries(selected.protocols).map(([key, value]) => `${key} ${bytes(value)}`).join(' · ') || 'Unavailable'],
      ]}/>
      <details className="live-disclosure" open><summary>Identity evidence ({identity?.evidence.length ?? 0})</summary>
        {identity?.sources.length ? <p className="section-note">{identity.sources.map(titleCase).join(' · ')}</p> : <p className="section-note">No retained identity evidence for this device.</p>}
        {identity?.conflicts.map(conflict => <p className="section-note" key={conflict.field}><strong>Conflicting {titleCase(conflict.field).toLowerCase()} claims</strong> · {conflict.values.join(' / ')}</p>)}
        {identity?.evidence.map(row => <div className="live-evidence" key={JSON.stringify([row.source,row.field,row.value])}>
          <b>{titleCase(row.field)} · {row.value}</b><small>{titleCase(row.source)} · {titleCase(row.basis)} · {dayTime(row.lastSeen)}</small>
          {row.detail && <small>{row.detail}</small>}
        </div>)}
      </details>
      <DeviceCorrection key={`${data.session.id}/${selected.id}`} path={sessionPath(data)} row={selected} refresh={refresh}/>
      <details className="live-disclosure"><summary>Observed addresses ({selected.addresses.length})</summary>
        {selected.addresses.map(address => <div className="live-evidence" key={address.ip}><b className="mono">{address.ip}</b><small>{dayTime(address.first)} → {dayTime(address.last)}</small></div>)}
      </details>
      <details className="live-disclosure" open><summary>Observed communication ({related.length})</summary>
        {related.slice(0, 12).map(flow => <button className="live-evidence table-link" key={flow.id} onClick={() => showFlow(flow.id)}>
          <ExternalLink size={13}/><span>{endpoint(flow.src, flow.srcPort)} → {endpoint(flow.dst, flow.dstPort)}</span><small>{bytes(flow.bytes)} · {flow.protocol}</small>
        </button>)}
      </details>
      <details className="live-disclosure"><summary>Recent events ({events.length})</summary>
        {events.map(event => <div className="live-evidence" key={event.id}><SeverityPill value={event.severity}/><span>{event.title}</span><small>{dayTime(event.at)}</small></div>)}
      </details>
    </Panel>}
  </div>;
}

function DeviceCorrection({ path, row, refresh }: { path: string; row: LiveDevice; refresh: () => Promise<unknown> }) {
  const [form, setForm] = useState<DeviceAnnotation>(row.annotation ?? {});
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState('');
  return <details className="live-disclosure"><summary>Operator correction{row.annotation?.classification ? ` · ${titleCase(row.annotation.classification)}` : ''}</summary>
    <form className="live-intelligence-form" onSubmit={async event => {
      event.preventDefault();
      setPending(true); setResult('');
      try {
        await api(`${path}/devices/${segment(row.id)}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
        });
        await refresh();
        setResult('Saved for this session.');
      } catch (error) { setResult(message(error)); }
      finally { setPending(false); }
    }}>
      <label>Label<input value={form.label ?? ''} maxLength={80} onChange={e => setForm({ ...form, label: e.target.value })}/></label>
      <label>Device type<select value={form.classification ?? ''} onChange={e => setForm({ ...form, classification: e.target.value as DeviceKind || undefined })}>
        <option value="">Use observed classification</option>{deviceKinds.map(kind => <option value={kind} key={kind}>{titleCase(kind)}</option>)}</select></label>
      <label>Notes<textarea value={form.notes ?? ''} maxLength={500} rows={2} onChange={e => setForm({ ...form, notes: e.target.value })}/></label>
      <button className="button neutral small" disabled={pending}>Save correction</button>
      {result && <small role="status">{result}</small>}
    </form>
  </details>;
}

function InventoryImport({ path, refresh }: { path: string; refresh: () => Promise<unknown> }) {
  const [format, setFormat] = useState('nmap-xml');
  const [content, setContent] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [result, setResult] = useState('');
  const [pending, setPending] = useState(false);
  return <details className="live-disclosure"><summary>Import local inventory</summary>
    <form className="live-intelligence-form" onSubmit={async event => {
      event.preventDefault();
      setPending(true); setResult('');
      try {
        const imported = await post<{ accepted: number; records: number }>(`${path}/inventory`, { format, authorized, content });
        await refresh();
        setResult(`${number(imported.accepted)} devices updated from ${number(imported.records)} inventory records.`);
        if (imported.accepted) { setContent(''); setAuthorized(false); }
      } catch (error) { setResult(message(error)); }
      finally { setPending(false); }
    }}>
      <label>Source<select value={format} onChange={e => setFormat(e.target.value)}>
        <option value="nmap-xml">Existing Nmap XML report</option><option value="openwrt-leases">OpenWrt dnsmasq leases</option></select></label>
      <label>Inventory text<textarea value={content} rows={4} maxLength={8000} onChange={e => setContent(e.target.value)} required/></label>
      <label className="live-inventory-consent"><input type="checkbox" checked={authorized} onChange={e => setAuthorized(e.target.checked)} required/>
        I’m authorized to use these records for the selected network.</label>
      <button className="button neutral small" disabled={pending || !authorized || !content.trim()}>Import inventory</button>
      {result && <small role="status">{result}</small>}
    </form>
  </details>;
}
function Status({ device }: { device: LiveDevice }) {
  return <span className={`live-device-status is-${device.status}`}><i className="dot"/>{deviceStatus[device.status]}</span>;
}
function Pager({ count, page, next }: { count: number; page: number; next: (page: number) => void }) {
  if (count <= 25) return null;
  return <div className="pagination"><span>{page * 25 + 1}–{Math.min((page + 1) * 25, count)} of {number(count)}</span>
    <button className="button neutral small" disabled={page <= 0} onClick={() => next(page - 1)}>Previous</button>
    <button className="button neutral small" disabled={(page + 1) * 25 >= count} onClick={() => next(page + 1)}>Next</button></div>;
}
const noEvents: [] = [];
export function LiveTraffic({ data, focus, selection, showDevice, showFlow }: {
  data: LiveDashboard; focus?: string; selection?: string; showDevice: (id: string) => void; showFlow: (id?: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [protocol, setProtocol] = useState('');
  const [port, setPort] = useState('');
  const [state, setState] = useState('');
  const [volume, setVolume] = useState(0);
  const [page, setPage] = useState(0);
  const selectedDevice = data.devices.find(row => row.id === focus);
  const flows = useMemo(() => data.flows.filter(row =>
    (!protocol || row.protocol === protocol) && (!state || state === row.state) &&
    (!port || row.srcPort === Number(port) || row.dstPort === Number(port)) && row.bytes >= volume &&
    (!query || [row.src,row.dst,row.hostname].some(v => v?.toLowerCase().includes(query.toLowerCase())))),
  [data.flows, protocol, state, port, volume, query]);
  const selected = data.flows.find(f => f.id === selection);
  const graph = useMemo(() => {
    const activeIps = new Set(flows.flatMap(f => [f.src, f.dst]));
    const hosts = new Map<string, Host>();
    const rows = data.devices;
    const forHost = (h: LiveDevice) => {
      const ip = h.addresses.find(a => activeIps.has(a.ip))?.ip ?? h.ip;
      return { id: h.id, ip, hostname: h.role === 'gateway' ? 'Gateway' : h.hostname, mac: h.mac,
        category: 'internal' as const, suspicious: false, packets: h.sentPackets + h.receivedPackets, bytes: throughput(h),
        sent: h.sentBytes, received: h.receivedBytes, peers: 0, first: h.first, last: h.last };
    };
    for (const device of rows) {
      if (device.status !== 'previous' || activeIps.has(device.ip) || device.id === focus || device.role === 'gateway') {
        const row = forHost(device);
        if (!hosts.has(row.ip) || device.id === focus) hosts.set(row.ip, row);
      }
    }
    for (const f of flows.slice(0, 275)) for (const ip of [f.src, f.dst]) {
      if (hosts.has(ip)) continue;
      const device = devicesFor(data, ip);
      const kind = data.destinations.find(row => row.ip === ip)?.kind;
      const h = device ? { ...forHost(device), id: `${device.id}/${ip}`, ip } :
        { id: ip, ip, category: kind === 'external' ? 'external' as const : 'unknown' as const, suspicious: false, packets: f.packets, bytes: f.bytes,
          sent: 0, received: 0, peers: 0, first: f.first, last: f.last };
      hosts.set(ip, h);
    }
    const edges: Flow[] = flows.slice(0, 275).map(f => ({
      ...f, protocol: f.protocol === 'TLS' || f.protocol === 'HTTP' ? 'TCP' : f.protocol === 'QUIC' || f.protocol === 'DHCP' ? 'UDP' : f.protocol,
    }));
    return { hosts: [...hosts.values()].sort((a,b)=>b.bytes-a.bytes), edges, active: new Set(flows.filter(f => f.state === 'recent').map(f => f.id)) };
  }, [data.devices, data.destinations, flows, focus]);
  return <>
    {selection && !selected && <p className="section-note">This connection is outside the retained results for this range. Try expanding the session time range.</p>}
    <Panel title="Observed network topology" subtitle="Green links carried recent observed traffic. Arrows show the dominant observed packet direction."
      action={<Filter size={17}/>}>
      <div className="filters">
        <label>Address or hostname<input type="search" value={query} placeholder="Any endpoint" onChange={e => { setQuery(e.target.value); setPage(0); }}/></label>
        <label>Protocol<select value={protocol} onChange={e => { setProtocol(e.target.value); setPage(0); }}><option value="">All protocols</option>{liveProtocols.map(p => <option key={p}>{p}</option>)}</select></label>
        <label>Port<input type="number" value={port} min={0} max={65535} placeholder="Any port" onChange={e => { setPort(e.target.value); setPage(0); }}/></label>
        <label>State<select value={state} onChange={e => { setState(e.target.value); setPage(0); }}><option value="">All states</option><option value="recent">Recent packets</option><option value="quiet">No recent packets</option><option value="closed">Closure observed</option></select></label>
        <label>Volume<select value={volume} onChange={e => { setVolume(Number(e.target.value)); setPage(0); }}><option value={0}>Any</option><option value={10240}>10 KB or more</option><option value={1048576}>1 MB or more</option></select></label>
      </div>
      {graph.hosts.length ? <Canvas hosts={graph.hosts} flows={graph.edges} focus={focus} flow={selection} events={noEvents} realLinks={graph.active}
        select={id => { const row = graph.hosts.find(h => h.id === id); const device = row && devicesFor(data, row.ip); if (device) showDevice(device.id); }}
        chooseFlow={showFlow}/> : <Empty title="No topology observations"/>}
    </Panel>
    <div className={selected ? 'wide-split' : ''}>
      <Panel title="Observed connections" subtitle={selectedDevice ? `Device context: ${selectedDevice.ip}` : 'Conversation volume is for the selected time range.'}>
        {flows.length ? <div className="table-scroll"><table><thead><tr><th>Source</th><th>Destination</th><th>Protocol</th><th>Bytes</th><th>State</th></tr></thead><tbody>
          {flows.slice(page * 25, page * 25 + 25).map(row => <tr key={row.id} className={row.id === selection ? 'row-selected' : ''}>
            <td><button className="table-link mono" onClick={() => showFlow(row.id)}>{endpoint(row.src, row.srcPort)}</button></td>
            <td className="mono">{endpoint(row.dst, row.dstPort)}</td><td>{row.protocol}</td><td>{bytes(row.bytes)}</td><td>{titleCase(row.state)}</td></tr>)}
        </tbody></table></div> : <Empty title="No matching flows" detail="Enable passive packet metadata and check its collection status to see observed conversations."/>}
        <Pager count={flows.length} page={page} next={setPage}/>
      </Panel>
      {selected && <Panel title="Connection investigation" action={<button className="icon-button" aria-label="Close connection" onClick={() => showFlow(undefined)}><X size={15}/></button>}>
        <Details rows={[[ 'Source', endpoint(selected.src, selected.srcPort) ], [ 'Destination', endpoint(selected.dst, selected.dstPort) ],
          [ 'Start evidence', selected.initiation === 'syn' ? 'TCP SYN observed' : 'First packet observed' ], [ 'Transport / protocol', `${selected.transport} / ${selected.protocol}` ],
          [ 'Service evidence', selected.serviceEvidence ?? 'Unavailable' ], ['Observed hostname', selected.hostname ?? 'Unavailable'],
          [ 'First packet', dayTime(selected.first) ], [ 'Last packet', dayTime(selected.last) ], [ 'Observed duration', duration(selected.last - selected.first) ],
          [ 'Handshake completed', dayTime(selected.establishedAt ?? null) ], [ 'Closure observed', dayTime(selected.endedAt ?? null) ], [ 'Forward / reverse', `${bytes(selected.forwardBytes)} / ${bytes(selected.reverseBytes)}` ],
          [ 'Packets', number(selected.packets) ], [ 'Activity', titleCase(selected.state) ]]}/>
      </Panel>}
    </div>
    <div className="even-split live-protocols"><Panel title="Protocol distribution"><div className="table-scroll"><table><thead><tr><th>Protocol</th><th>Bytes</th><th>Packets</th></tr></thead>
      <tbody>{data.protocols.map(row => <tr key={row.name}><td>{row.name}</td><td>{bytes(row.bytes)}</td><td>{number(row.packets)}</td></tr>)}</tbody></table></div>
      {!data.protocols.length && <p className="section-note">No decoded packets in this interval.</p>}</Panel></div>
    <Bandwidth data={data} device={showDevice}/>
  </>;
}
export function EventDetail({ event, showDevice, showFlow }: { event: LiveEvent; showDevice: (id: string) => void; showFlow: (id: string) => void }) {
  return <div className="live-event-detail">
    <p>{event.description}</p>
    <ul>{event.evidence.map((item, i) => <li key={i}>{item}</li>)}</ul>
    {event.confidence && <p><b>Confidence</b> {titleCase(event.confidence)}</p>}
    {!!event.explanations?.length && <><h4>Possible explanations</h4><ul>{event.explanations.map((item,i) => <li key={i}>{item}</li>)}</ul></>}
    {!!event.steps?.length && <><h4>Troubleshooting steps</h4><ul>{event.steps.map((item,i) => <li key={i}>{item}</li>)}</ul></>}
    {!!event.ports?.length && <p><b>Ports</b> {event.ports.join(', ')} · {event.protocols?.join(', ')}</p>}
    {!!event.packetReferences?.length && <p><b>Observed packet references</b> {event.packetReferences.map(id => `#${id}`).join(', ')}</p>}
    <div className="live-event-links">
      {event.devices?.map((id, i) => <button className="text-button" key={id + i} onClick={() => showDevice(id)}>Inspect device {i + 1}</button>)}
      {event.flowIds?.slice(0, 3).map((id, i) => <button className="text-button" key={id} onClick={() => showFlow(id)}>Inspect connection {i + 1}</button>)}
    </div>
  </div>;
}
