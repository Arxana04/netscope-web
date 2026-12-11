import { useId } from 'react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Bucket, ProtocolStat } from '@netscope/shared';
import { bytes, clockTime, compact, number, percent, protocolColors } from '../format';

export function TimelineChart({ data, onFinding, active, metric = 'packets' }: { data: Bucket[]; onFinding?: (id: string, time: number) => void; active?: number; metric?: 'packets' | 'bytes' }) {
  const gradient = 'traffic-' + useId().replace(/[^a-z0-9]/gi, '');
  if (!data.length) return <div className="chart-empty">No timestamped packets in this interval.</div>;
  const formatter = metric === 'packets' ? number : bytes;
  const points = data.filter(b => b.findingIds.length);
  return <div className="timeline-chart" aria-label="Traffic activity chart">
    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
      <AreaChart data={data} margin={{ top: 16, right: 13, bottom: 0, left: -9 }}>
        <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#169fea" stopOpacity={.37}/><stop offset="97%" stopColor="#169fea" stopOpacity={.025}/></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="#1a293d" strokeDasharray="3 4"/>
        <XAxis dataKey="ts" tickFormatter={value => clockTime(Number(value), true)} tick={{ fill: '#8293ad', fontSize: 11 }} tickMargin={10} axisLine={false} tickLine={false} minTickGap={31}/>
        <YAxis tickFormatter={value => metric === 'packets' ? compact(Number(value)) : bytes(Number(value))} tick={{ fill: '#8293ad', fontSize: 11 }} tickMargin={9} width={55} axisLine={false} tickLine={false} tickCount={5}/>
        <Tooltip cursor={{ stroke: '#42637f', strokeDasharray: '4 4' }} labelFormatter={value => `${clockTime(Number(value))} UTC`}
          formatter={value => [formatter(Number(value)), metric === 'packets' ? 'Packets' : 'Volume']}
          contentStyle={{ background: '#0d1728', border: '1px solid #29415c', borderRadius: 8, color: '#e8f1ff', fontSize: 12 }} labelStyle={{ color: '#a9bed8' }}/>
        <Area name={metric} type="monotone" dataKey={metric} stroke="#38c5ff" strokeWidth={2} fill={`url(#${gradient})`} isAnimationActive={false} activeDot={{ r: 4, fill: '#70e2fa', stroke: '#0f2037', strokeWidth: 2 }}/>
        {points.map(p => <ReferenceDot key={p.ts} x={p.ts} y={p[metric]} r={4.8} fill="#ffab5f" stroke="#253047" strokeWidth={2}
          className={onFinding ? 'chart-marker clickable' : 'chart-marker'} onClick={() => { if (p.findingIds[0]) onFinding?.(p.findingIds[0], p.ts); }}/>)}
        {active !== undefined && <ReferenceLine x={data.reduce((nearest, row) => Math.abs(row.ts - active) < Math.abs(nearest - active) ? row.ts : nearest, data[0]!.ts)} stroke="#70f3ec" strokeDasharray="4 3"/>}
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}

export function ProtocolChart({ protocols, packets }: { protocols: ProtocolStat[]; packets: number }) {
  const stats = new Map<string, number>();
  for (const item of protocols) stats.set(item.name, (stats.get(item.name) ?? 0) + item.packets);
  const data = [...stats].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  return <div className="protocol-chart">
    <div className="donut" aria-label="Protocol distribution">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
        <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius="72%" outerRadius="95%" startAngle={90} endAngle={-270} paddingAngle={data.length > 1 ? 3 : 0} stroke="none" isAnimationActive={false}>
          {data.map(row => <Cell key={row.name} fill={protocolColors[row.name]}/>)}
        </Pie>
        <Tooltip formatter={value => number(Number(value))} contentStyle={{ background: '#101a2b', border: '1px solid #29415c', borderRadius: 7, color: 'white' }}/>
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center"><b>{data.length}</b><span>PROTOCOLS</span></div>
    </div>
    <div className="protocol-list">{(data.length ? data : [{ name: 'Other', value: 0 }]).map(row =>
      <div className="protocol-row" key={row.name}><span className="dot" style={{ backgroundColor: protocolColors[row.name] }}/><span>{row.name}</span><b>{percent(packets ? row.value / packets : 0)}</b></div>
    )}</div>
  </div>;
}
