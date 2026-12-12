import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { LiveSample } from '@netscope/shared';
import { bytes, clockTime } from '../../format';
import { Empty } from '../../components/ui';

export function LiveChart({ samples, metric = 'rate' }: { samples: LiveSample[]; metric?: 'rate' | 'latency' | 'loss' | 'signal' }) {
  const rows = samples.map(row => ({
    at: row.at, received: row.rxPerSecond, sent: row.txPerSecond, rtt: row.gateway?.rttMs, jitter: row.gateway?.jitterMs,
    dns: row.dnsMs, loss: row.gateway?.sent ? 100 * (1 - row.gateway.replies / row.gateway.sent) : null, signal: row.signalDbm,
  }));
  const config = {
    rate: { lines: [{ key: 'received', label: 'Received', color: '#50ddc5' }, { key: 'sent', label: 'Sent', color: '#62aaff' }], unit: (n: number) => `${bytes(n)}/s` },
    latency: { lines: [{ key: 'rtt', label: 'Gateway RTT', color: '#58d8f9' }, { key: 'jitter', label: 'RTT variation', color: '#c2a3ff' },
      { key: 'dns', label: 'DNS response', color: '#64deae' }], unit: (n: number) => `${n.toFixed(1)} ms` },
    loss: { lines: [{ key: 'loss', label: 'Gateway probe loss', color: '#ffa96f' }], unit: (n: number) => `${Math.round(n)}%` },
    signal: { lines: [{ key: 'signal', label: 'Wi-Fi signal', color: '#66deb0' }], unit: (n: number) => `${n} dBm` },
  }[metric];
  if (!rows.some(row => config.lines.some(line => row[line.key as keyof typeof row] != null))) return <Empty title="No measurements in this interval" detail="Measurements appear when the relevant source reports usable data."/>;
  return <>
    <div className="live-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={rows} margin={{ left: 3, top: 15, right: 19, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#26354a" strokeDasharray="3 5"/>
        <XAxis dataKey="at" type="number" domain={['dataMin', 'dataMax']} tickFormatter={n => clockTime(Number(n), true)} tick={{ fill: '#94aac6', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={32}/>
        <YAxis width={metric === 'rate' ? 85 : 68} tickFormatter={n => config.unit(Number(n))} tick={{ fill: '#94aac6', fontSize: 10 }} axisLine={false} tickLine={false} tickCount={5}
          domain={metric === 'signal' ? [-100, -20] : metric === 'loss' ? [0, 100] : [0, 'auto']}/>
        <Tooltip labelFormatter={n => `${clockTime(Number(n))} UTC`} formatter={n => config.unit(Number(n))}
          contentStyle={{ background: '#111c30', border: '1px solid #365877', borderRadius: 7, fontSize: 11 }}/>
        {config.lines.map(line => <Line key={line.key} dataKey={line.key} name={line.label} stroke={line.color}
          strokeWidth={2} type="linear" connectNulls={false} dot={rows.length < 4} isAnimationActive={false}/>)}
      </LineChart>
    </ResponsiveContainer></div>
    <div className="graph-legend">{config.lines.map(line => <span key={line.key}><i className="dot" style={{ background: line.color }}/>{line.label}</span>)}</div>
  </>;
}
