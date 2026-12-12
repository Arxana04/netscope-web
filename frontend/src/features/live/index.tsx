import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, CircleStop, Clock3, Pause, Play, Radio, Send, ShieldCheck } from 'lucide-react';
import type { LiveAnswer, LiveConfig, LiveDashboard, LiveInterface, LiveSession, Page } from '@netscope/shared';
import { download, message, observe, post, segment, useData } from '../../api';
import { Details, Dialog, Empty, Failure, Loading, Panel, SeverityPill, ViewHeader } from '../../components/ui';
import { dayTime, number, titleCase } from '../../format';
import { go } from '../../navigation';
import type { Location } from '../../navigation';
import { LiveChart } from './charts';
import { Devices, EventDetail, LiveTraffic } from './investigate';
import { LiveOverview, millisecond } from './overview';
import './live.css';

const tabs = [['overview','Overview'], ['devices','Devices'], ['traffic','Live traffic'], ['diagnostics','Diagnostics'],
  ['events','Event timeline'], ['reports','Reports'], ['assistant','Assistant']] as const;
type Settings = { supported: boolean; enabled: boolean; interfaces: LiveInterface[]; packetCapture: boolean; retentionDays: number };
const listPath = '/live/sessions?limit=50';
const sessionPath = (id: string) => `/live/sessions/${segment(id)}`;

export function Live({ location }: { location: Location }) {
  const client = useQueryClient();
  const settings = useData<Settings>('/live/settings');
  const sessions = useData<Page<LiveSession>>(listPath);
  const options = sessions.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [cutoff, setCutoff] = useState('');
  const [error, setError] = useState<unknown>();
  const [state, setState] = useState('');
  const [connected, setConnected] = useState(false);
  const session = location.liveSession ?? options[0]?.id;
  const query = new URLSearchParams({ minutes: String(minutes) });
  const end = cutoff ? new Date(cutoff).getTime() : undefined;
  if (end !== undefined && Number.isFinite(end)) query.set('end', String(end));
  const path = session ? `${sessionPath(session)}?${query}` : undefined;
  const result = useData<LiveDashboard>(path);
  const record = result.data?.session ?? options.find(s => s.id === session);
  const current = record?.status === 'running' || record?.status === 'paused';
  const selected = tabs.find(([key]) => key === location.tab)?.[0] ?? 'overview';
  const device = (host?: string) => go({ host, tab: 'devices', flow: undefined });
  const flow = (id?: string) => go({ flow: id, tab: 'traffic' });
  useEffect(() => {
    if (!session || !current || !path) { setConnected(false); return; }
    const controller = new AbortController();
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let signature = '';
    function open() {
      void observe<LiveSession>(`${sessionPath(session!)}/stream`, controller.signal, update => {
        setConnected(true);
        const key = JSON.stringify(update);
        if (key === signature) return;
        signature = key;
        void client.invalidateQueries({ queryKey: ['api', path] });
        if (update.status === 'stopped' || update.status === 'interrupted') void client.invalidateQueries({ queryKey: ['api', listPath] });
      }).catch(() => {}).finally(() => {
        if (controller.signal.aborted) return;
        setConnected(false);
        reconnect = setTimeout(open, 2400);
      });
    }
    open();
    return () => { controller.abort(); clearTimeout(reconnect); };
  }, [session, current, path, client]);

  async function control(action: 'pause' | 'resume' | 'stop') {
    if (!session) return;
    setState(action); setError(undefined);
    try {
      await post(`${sessionPath(session)}/control`, { action });
      await Promise.all([client.invalidateQueries({ queryKey: ['api', path] }), client.invalidateQueries({ queryKey: ['api', listPath] })]);
    } catch (error) { setError(error); }
    finally { setState(''); }
  }
  function started(record: LiveSession) {
    setOpen(false); setMinutes(0); setCutoff(''); setError(undefined);
    go({ view: 'live', liveSession: record.id, tab: 'overview' }, true);
    void client.invalidateQueries({ queryKey: ['api', listPath] });
  }
  const data = result.data;
  const failedLoads = [settings, sessions, result].filter(query => query.isError);
  const activeOther = options.find(s => s.id !== session && ['running','paused'].includes(s.status));
  return <div className="live-workspace">
    <ViewHeader title="Live monitoring" detail="Inspect locally observed traffic, device history, and connection performance."
      action={<button className="button primary" disabled={!settings.data?.enabled || !settings.data.supported || Boolean(current || activeOther)} onClick={() => setOpen(true)}><Radio size={16}/> Start monitoring</button>}/>
    <div className="panel live-session-bar">
      <label>Session<select aria-label="Monitoring session" value={session ?? ''} onChange={event => {
        setCutoff(''); go({ view: 'live', liveSession: event.target.value || undefined, tab: 'overview' }, true);
      }}><option value="" disabled>{options.length ? 'Select session' : 'No recorded sessions'}</option>
        {options.map(item => <option key={item.id} value={item.id}>{item.network.name} · {dayTime(item.startedAt)} · {titleCase(item.status)}</option>)}</select></label>
      <label>Range<select aria-label="Monitoring time range" value={minutes} onChange={event => setMinutes(Number(event.target.value))}>
        <option value={0}>Entire session</option><option value={5}>Last 5 minutes</option><option value={15}>Last 15 minutes</option><option value={30}>Last 30 minutes</option>
        <option value={60}>Last hour</option><option value={240}>Last 4 hours</option></select></label>
      <label>End time<input type="datetime-local" value={cutoff} onChange={event => setCutoff(event.target.value)} aria-label="Historical end time (local)"/></label>
      {record && <div className="live-controls"><span className={`live-state is-${record.status}`} role="status"><i className="dot"/>
        {current && !connected ? 'Connecting to updates' : titleCase(record.status)}</span>
        {current && <><button className="button neutral small" type="button" disabled={Boolean(state)} onClick={() => void control(record.status === 'paused' ? 'resume' : 'pause')}>
          {record.status === 'paused' ? <><Play size={14}/> Resume</> : <><Pause size={14}/> Pause</>}</button>
          <button className="button neutral small" type="button" disabled={Boolean(state)} onClick={() => void control('stop')}><CircleStop size={14}/> Stop</button></>}
      </div>}
    </div>
    {record && <p className="live-session-time"><Clock3 size={13}/> Last update {dayTime(record.updatedAt)} · Retained through {dayTime(record.keepUntil)}{cutoff ? ' · Historical range' : ''}</p>}
    {failedLoads.length > 0 && <div className="panel live-retry">
      <Failure error={failedLoads[0]?.error}/>
      <button className="button neutral small" disabled={failedLoads.some(query => query.isFetching)}
        onClick={() => void Promise.all(failedLoads.map(query => query.refetch()))}>Retry loading</button>
    </div>}
    {Boolean(error) && <Failure error={error}/>}
    {activeOther && <p className="section-note"><Radio size={14}/> Another session is {activeOther.status}. <button className="text-button" onClick={() => go({ liveSession: activeOther.id, tab: 'overview' })}>Open that session</button></p>}
    {settings.data && (!settings.data.enabled || !settings.data.supported) && <div className="live-notice" role="status">
      <ShieldCheck size={17}/>{settings.data.enabled ? 'Live collection is available when the NetScope server runs on macOS or Linux.' : 'Live collection is disabled by the local server configuration.'}
    </div>}
    {data ? <>
      <div className="tabs" aria-label="Monitoring views">{tabs.map(([key, label]) =>
        <button key={key} type="button" aria-pressed={selected === key} onClick={() => go({ tab: key, host: undefined, flow: undefined })}>{label}</button>)}</div>
      {selected === 'overview' && <LiveOverview data={data} device={device}/>}
      {selected === 'devices' && <Devices data={data} focus={location.host} select={device} showFlow={flow} refresh={result.refetch}/>}
      {selected === 'traffic' && <LiveTraffic data={data} focus={location.host} selection={location.flow} showDevice={device} showFlow={flow}/>}
      {selected === 'diagnostics' && <Diagnostics data={data} device={device} flow={flow}/>}
      {selected === 'events' && <Timeline key={session} data={data} device={device} flow={flow}/>}
      {selected === 'reports' && <Reports data={data} query={query.toString()}/>}
      {selected === 'assistant' && <Assistant key={session} data={data} minutes={minutes} end={end}/>}
      <details className="panel live-scope"><summary><ShieldCheck size={16}/> Observation scope</summary><ul>{data.limitations.map(note => <li key={note}>{note}</li>)}</ul></details>
    </> : result.isFetching || sessions.isPending ? <Loading label="Loading monitoring sessions…"/> :
      !result.error && <Panel title="Monitoring workspace"><Empty title="No monitoring session selected" detail="Choose an interface and authorize collection before starting. Network activity will appear as it is observed."/></Panel>}
    {open && settings.data && <Start settings={settings.data} close={() => setOpen(false)} accept={started}/>}
  </div>;
}

function Start({ settings, close, accept }: { settings: Settings; close: () => void; accept: (session: LiveSession) => void }) {
  const [name, setName] = useState(settings.interfaces.find(r => r.default)?.name ?? settings.interfaces[0]?.name ?? '');
  const [intervalSeconds, setIntervalSeconds] = useState(5);
  const [durationMinutes, setDuration] = useState(30);
  const [neighbors, setNeighbors] = useState(true);
  const [packets, setPackets] = useState(false);
  const [gatewayProbes, setProbes] = useState(false);
  const [consent, setConsent] = useState(false);
  const [devices, setDevices] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  async function start() {
    if (!consent) return;
    setBusy(true); setError(undefined);
    try {
      const config: LiveConfig = { consent: true, interface: name, intervalSeconds, durationMinutes, neighbors, packets, gatewayProbes,
        devices: devices.split(/[\s,]+/).filter(Boolean) };
      accept(await post<LiveSession>('/live/sessions', config));
    } catch (error) { setError(error); }
    finally { setBusy(false); }
  }
  return <Dialog title="Configure monitoring" className="live-start" close={() => { if (!busy) close(); }}>
    <form onSubmit={event => { event.preventDefault(); void start(); }}>
      <div className="live-config">
        <label>Network interface<select value={name} onChange={event => setName(event.target.value)} aria-label="Network interface" required>
          {settings.interfaces.map(row => <option value={row.name} key={row.name}>{row.name} · {row.type}{row.default ? ' · Default route' : ''}</option>)}</select></label>
        <div className="live-form-row">
          <label>Collection interval<select value={intervalSeconds} onChange={e => setIntervalSeconds(Number(e.target.value))}>
            {[5,10,15,30,60].map(value => <option key={value} value={value}>{value} seconds</option>)}</select></label>
          <label>Monitoring duration<select value={durationMinutes} onChange={e => setDuration(Number(e.target.value))}>
            {[5,15,30,60,240,480].map(value => <option key={value} value={value}>{value < 60 ? `${value} minutes` : `${value / 60} hour${value === 60 ? '' : 's'}`}</option>)}</select></label>
        </div>
        <label>Device IP filter <input type="text" value={devices} maxLength={1400} onChange={e => setDevices(e.target.value)} placeholder="All visible devices" aria-label="Device IP filter"/></label>
        <small>Comma-separated IPs apply to neighbor and packet observations. Interface counters always cover the selected interface.</small>
        <label className="live-checkbox"><input type="checkbox" checked={neighbors} onChange={e => setNeighbors(e.target.checked)}/><span><b>Neighbor cache discovery</b><small>Read the operating system’s existing ARP and IPv6 neighbor entries.</small></span></label>
        <label className="live-checkbox"><input type="checkbox" checked={packets} disabled={!settings.packetCapture} onChange={e => setPackets(e.target.checked)}/><span><b>Passive packet metadata</b>
          <small>{settings.packetCapture ? 'Observe headers visible on this interface. Requires existing capture permission.' : 'tcpdump is unavailable or disabled on this server.'}</small></span></label>
        <label className="live-checkbox"><input type="checkbox" checked={gatewayProbes} onChange={e => setProbes(e.target.checked)}/><span><b>Local gateway latency probes</b>
          <small>Send a small group of ICMP echo requests to this interface’s configured IPv4 gateway per interval.</small></span></label>
        <label className="live-checkbox live-consent"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)}/>
          <span>I’m authorized to monitor the selected interface and devices. Keep collected metadata locally for {settings.retentionDays} days after the session’s scheduled end.</span></label>
      </div>
      {Boolean(error) && <Failure error={error}/>}
      <div className="dialog-actions"><button className="button neutral" type="button" onClick={close} disabled={busy}>Cancel</button>
        <button className="button primary" type="submit" disabled={!consent || !name || busy}><Radio size={15}/> {busy ? 'Starting…' : 'Start session'}</button></div>
    </form>
  </Dialog>;
}

function Diagnostics({ data, device, flow }: { data: LiveDashboard; device: (id: string) => void; flow: (id: string) => void }) {
  const [metric, setMetric] = useState<'latency' | 'loss' | 'signal'>('latency');
  const recent = data.samples.at(-1);
  const measured = data.samples.filter(r => r.gateway);
  const probes = measured.reduce((acc, s) => ({ sent: acc.sent + s.gateway!.sent, replies: acc.replies + s.gateway!.replies }), { sent: 0, replies: 0 });
  return <>
    <div className="wide-split">
      <Panel title="Performance measurements" subtitle="Measurements are scoped to their indicated source and UTC interval."
        action={<select aria-label="Performance metric" value={metric} onChange={e => setMetric(e.target.value as typeof metric)}>
          <option value="latency">Latency and DNS</option><option value="loss">Packet loss</option><option value="signal">Wi-Fi signal</option></select>}>
        <LiveChart samples={data.samples} metric={metric}/>
      </Panel>
      <Panel title="Measurement summary">
        <Details rows={[
          ['Gateway', recent?.gateway?.target ?? data.session.network.gateway ?? 'Unavailable'], ['Last gateway mean RTT', millisecond(recent?.gateway?.rttMs)],
          ['Last gateway variation', millisecond(recent?.gateway?.jitterMs)], ['Gateway packet loss in range', probes.sent ? `${(100 * (1 - probes.replies / probes.sent)).toFixed(1)}% (${probes.replies}/${probes.sent} replies)` : 'Unavailable'],
          ['Last DNS response mean', millisecond(recent?.dnsMs)], ['DNS replies matched in range', data.totals.packets === null ? 'Unavailable' : number(data.samples.reduce((sum, row) => sum + row.dnsReplies, 0))],
          ['Last measured Wi-Fi signal', recent?.signalDbm === undefined ? 'Unavailable' : `${recent.signalDbm} dBm`],
          ['WAN latency / speed test', 'Outside the collected scope'],
        ]}/>
      </Panel>
    </div>
    <Timeline data={data} device={device} flow={flow} diagnostic/>
  </>;
}
function Timeline({ data, device, flow, diagnostic = false }: { data: LiveDashboard; device: (id: string) => void; flow: (id: string) => void; diagnostic?: boolean }) {
  const [type, setType] = useState('');
  const [severity, setSeverity] = useState('');
  const [host, setHost] = useState('');
  const [count, setCount] = useState(50);
  const events = data.events.filter(event => (!diagnostic || event.type === 'performance') &&
    (!type || event.type === type) && (!severity || event.severity === severity) && (!host || event.devices?.includes(host)));
  return <Panel title={diagnostic ? 'Diagnostic findings' : 'Network event timeline'} subtitle={`${number(events.length)} recorded observations in the selected range`}>
    {!diagnostic && <div className="filters"><label>Event type<select value={type} onChange={e => { setType(e.target.value); setCount(50); }}><option value="">All types</option>
      {['session','device','connection','performance','security','source'].map(row => <option key={row} value={row}>{titleCase(row)}</option>)}</select></label>
      <label>Severity<select value={severity} onChange={e => { setSeverity(e.target.value); setCount(50); }}><option value="">All severities</option>
        {['informational','low','medium','high','critical'].map(row => <option key={row} value={row}>{titleCase(row)}</option>)}</select></label>
      <label>Device<select value={host} onChange={e => { setHost(e.target.value); setCount(50); }}><option value="">All devices</option>
        {data.devices.map(row => <option key={row.id} value={row.id}>{row.hostname ?? row.ip}</option>)}</select></label>
    </div>}
    {events.length ? events.slice(0, count).map(event => <details className="live-event" key={event.id}>
      <summary><SeverityPill value={event.severity}/><b>{event.title}</b><span>{titleCase(event.type)}</span><time>{dayTime(event.at)}</time></summary>
      <EventDetail event={event} showDevice={device} showFlow={flow}/>
    </details>) : <Empty title={diagnostic ? 'No diagnostic findings in this range' : 'No matching events'}/>}
    {events.length > count && <button className="button neutral small live-show-more" onClick={() => setCount(count + 50)}>Show more events</button>}
  </Panel>;
}

function Reports({ data, query }: { data: LiveDashboard; query: string }) {
  const [category, setCategory] = useState('samples');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>();
  async function save(format: string) {
    setStatus('Preparing export…'); setError(undefined);
    try { await download(`${sessionPath(data.session.id)}/export?${query}&format=${format}&category=${category}`,
      format === 'csv' ? `netscope-monitoring-${category}.csv` : `netscope-monitoring.${format}`); setStatus('Download ready.'); }
    catch (error) { setError(error); setStatus(''); }
  }
  return <Panel title="Monitoring reports" subtitle="Export the selected time range with timestamps, evidence, and source information.">
    <div className="filters"><button className="button primary" onClick={() => void save('html')}><ArrowDownToLine size={16}/> Download HTML</button>
      <button className="button neutral" onClick={() => void save('json')}><ArrowDownToLine size={16}/> Download JSON</button>
      <label>CSV data<select value={category} onChange={e => setCategory(e.target.value)}>
        {['samples','devices','flows','events'].map(value => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
      <button className="button neutral" onClick={() => void save('csv')}><ArrowDownToLine size={16}/> Download CSV</button></div>
    {status && <p className="section-note" role="status">{status}</p>}{Boolean(error) && <Failure error={error}/>}
    <Details rows={[[ 'Start of range', dayTime(data.window.from) ], [ 'End of range', dayTime(data.window.to) ], ['Interface', data.session.config.interface],
      ['Devices', number(data.devices.length)], ['Event records', number(data.events.length)] ]}/>
  </Panel>;
}
const examples = ['Why is my internet slow?', 'Which device is using the most bandwidth?', 'Show me all active TCP connections.', 'Did a new device appear?'];
function Assistant({ data, minutes, end }: { data: LiveDashboard; minutes: number; end?: number }) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<LiveAnswer>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function ask(text: string) {
    setQuestion(text); setBusy(true); setError('');
    try { setResult(await post<LiveAnswer>(`${sessionPath(data.session.id)}/ask`, { question: text, minutes, end, offsetMinutes: new Date().getTimezoneOffset() })); }
    catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  return <Panel title="Network assistant" subtitle="Ask about this session’s recorded measurements, devices, and events.">
    <div className="live-prompts">{examples.map(example => <button className="button neutral small" key={example} disabled={busy} onClick={() => void ask(example)}>{example}</button>)}</div>
    <form className="live-question" onSubmit={e => { e.preventDefault(); void ask(question); }}>
      <input aria-label="Ask about the network" placeholder="Ask a question about this session…" value={question} maxLength={280} onChange={e => setQuestion(e.target.value)}/>
      <button className="button primary" disabled={busy || question.trim().length < 3}><Send size={15}/> Ask</button>
    </form>
    {busy && <Loading label="Checking recorded observations…"/>}
    {error && <Failure error={new Error(error)}/>}
    {result && <div className="live-answer" role="status"><p>{result.text}</p><ul>{result.evidence.map((line, i) => <li key={i}>{line}</li>)}</ul></div>}
  </Panel>;
}
