import { Activity, ArrowDown, ArrowUp, Router, Wifi } from 'lucide-react';
import { useState } from 'react';
import type { LiveDashboard } from '@netscope/shared';
import { Details, Empty, Panel } from '../../components/ui';
import { bytes, dayTime, duration, number, titleCase } from '../../format';
import { LiveChart } from './charts';

export const byteValue = (value: number | null | undefined) => value == null ? 'Unavailable' : bytes(value);
export const rateValue = (value: number | null | undefined) => value == null ? 'Unavailable' : `${bytes(value)}/s`;
export const millisecond = (value: number | null | undefined) => value == null ? 'Unavailable' : `${value.toFixed(1)} ms`;

export function LiveOverview({ data, device }: { data: LiveDashboard; device: (id: string) => void }) {
  const { session, samples, totals } = data;
  const { network, sources } = session;
  const health = session.sensorHealth;
  const count = (value: number | null) => value === null ? 'Unavailable' : number(value);
  const latest = samples.at(-1);
  const metrics = [
    { label: 'Received rate', value: rateValue(latest?.rxPerSecond), detail: 'Last interface sample', icon: ArrowDown, tone: 'mint' },
    { label: 'Sent rate', value: rateValue(latest?.txPerSecond), detail: 'Last interface sample', icon: ArrowUp, tone: 'blue' },
    { label: 'Gateway latency', value: millisecond(latest?.gateway?.rttMs), detail: latest?.gateway ? `${latest.gateway.replies}/${latest.gateway.sent} probes replied` : 'No gateway measurement', icon: Activity, tone: 'violet' },
    { label: 'Observed devices', value: number(data.devices.length), detail: `${number(data.devices.filter(d => d.status === 'active').length)} currently active`, icon: Router, tone: 'cyan' },
  ] as const;
  return <>
    <div className="metric-grid live-metrics">{metrics.map(({ label, value, detail, icon: Icon, tone }) => <div className="metric-card" key={label}>
      <div className="metric-head"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17}/></span></div><strong>{value}</strong><small>{detail}</small>
    </div>)}</div>
    <div className="wide-split">
      <Panel title="Interface throughput" subtitle="Measured received and sent bytes per second (UTC)."><LiveChart samples={samples}/></Panel>
      <Panel title="Network information" action={<Wifi size={17}/>}>
        <Details rows={[
          ['Interface', `${network.name} · ${network.type}`], ['SSID', network.ssid ?? 'Unavailable'],
          ['Local address / network', network.addresses.map(a => a.cidr ?? a.ip).join(' · ') || 'Unavailable'],
          ['Subnet mask', network.addresses.find(a => a.family === 'IPv4')?.netmask ?? 'Unavailable'],
          ['Direct public IPv4', network.publicIp ?? 'Unavailable locally'], ['Default gateway', network.gateway ?? 'Unavailable'],
          ['DNS resolvers', network.dns.length ? `${network.dns.join(', ')} (${network.dnsScope})` : 'Unavailable'],
          ['OS link status', network.connected === undefined ? 'Unavailable' : network.connected ? 'Up' : 'Down'],
          ['Wi-Fi signal', network.signalDbm === undefined ? 'Unavailable' : `${network.signalDbm} dBm`],
          ['Monitoring time', duration(session.monitoredMs)], ['Network information sampled', dayTime(network.readAt)],
        ]}/>
      </Panel>
    </div>
    <div className="even-split">
      <Panel title="Traffic totals" subtitle="Selected time range">
        <Details rows={[[ 'Interface received', byteValue(totals.rx) ], [ 'Interface sent', byteValue(totals.tx) ],
          [ 'Decoded packets', totals.packets === null ? 'Unavailable' : number(totals.packets) ], ['Observed packet bytes', byteValue(totals.wireBytes) ]]}/>
      </Panel>
      <Panel title="Collection sources" subtitle="Availability on this monitoring computer">
        <Details rows={Object.entries(sources).map(([name, value]) => [name[0]!.toUpperCase() + name.slice(1), value])}/>
        {session.observationPoint && <Details rows={[[ 'Capture scope', titleCase(session.observationPoint.mode) ], ['Collector', session.observationPoint.source]]}/>}
        {health && <Details rows={[[ 'Sensor status', titleCase(health.state) ], ['libpcap received', count(health.received)],
          ['Kernel drops', count(health.kernelDropped)], ['Interface drops', count(health.interfaceDropped)], ['Collector queue drops', count(health.queueDropped)]]}/>}
      </Panel>
    </div>
    <Bandwidth data={data} device={device}/>
  </>;
}

export function Bandwidth({ data, device }: { data: LiveDashboard; device: (id: string) => void }) {
  const [rank, setRank] = useState<'total' | 'upload' | 'download'>('total');
  const [destinationRank, setDestinationRank] = useState<'bytes' | 'flows'>('bytes');
  const volume = (row: LiveDashboard['devices'][number]) => rank === 'upload' ? row.sentBytes : rank === 'download' ? row.receivedBytes : row.sentBytes + row.receivedBytes;
  const devices = [...data.devices].sort((a, b) => volume(b) - volume(a)).filter(d => volume(d) > 0).slice(0, 5);
  const max = volume(devices[0] ?? { sentBytes: 0, receivedBytes: 0 } as LiveDashboard['devices'][number]);
  const destinations = [...data.destinations].sort((a, b) => b[destinationRank] - a[destinationRank]).slice(0, 5);
  return <div className="even-split">
    <Panel title="Top bandwidth consumers" subtitle="Observed packet bytes within the selected range."
      action={<select aria-label="Rank devices by" value={rank} onChange={event => setRank(event.target.value as typeof rank)}><option value="total">Total</option><option value="download">Received</option><option value="upload">Sent</option></select>}>
      {devices.length ? devices.map(row => <button className="live-ranking" key={row.id} onClick={() => device(row.id)}>
        <span><strong>{row.hostname ?? row.ip}</strong><small>{row.hostname ? row.ip : row.role}</small></span><span><b>{bytes(volume(row))}</b><i><span style={{ width: `${100 * volume(row) / max}%` }}/></i></span>
      </button>) : <Empty title="No ranked device traffic" detail="A usable passive packet source is needed for per-device totals."/>}
    </Panel>
    <Panel title="Top destinations" subtitle="Destination of the first observed flow direction."
      action={<select aria-label="Rank destinations by" value={destinationRank} onChange={e => setDestinationRank(e.target.value as typeof destinationRank)}><option value="bytes">Volume</option><option value="flows">Conversations</option></select>}>
      {destinations.length ? <div className="table-scroll"><table><thead><tr><th>Destination</th><th>Traffic</th><th>Conversations</th></tr></thead>
        <tbody>{destinations.map(row => <tr key={row.ip}><td><span className="mono">{row.ip}</span>
          {row.kind && <small className="live-block">{titleCase(row.kind)}</small>}</td><td>{bytes(row.bytes)}</td><td>{number(row.flows)}</td></tr>)}</tbody></table></div> :
        <Empty title="No recorded destinations"/>}
    </Panel>
  </div>;
}
