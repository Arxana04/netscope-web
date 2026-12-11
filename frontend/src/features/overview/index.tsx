import { Activity, ArrowDownToLine, ArrowRight, Cable, ChevronDown, Clock3, FileText, HardDrive, Network, Radio, Router, ShieldCheck, Workflow } from 'lucide-react';
import { useState } from 'react';
import type { Overview as OverviewData } from '@netscope/shared';
import { ProtocolChart, TimelineChart } from '../../components/charts';
import { Empty, Link, More, Panel, SeverityIcon, SeverityPill } from '../../components/ui';
import { bytes, clockTime, duration, number, shortDate, titleCase } from '../../format';
import { go } from '../../navigation';

export function Overview({ data, metadata }: { data: OverviewData; metadata: () => void }) {
  const [range, setRange] = useState('all');
  const [metric, setMetric] = useState<'packets' | 'bytes'>('packets');
  const { capture, stats } = data;
  const metrics = [
    { label: 'Total packets', value: number(stats.packets), detail: 'Across the full capture', icon: Activity, tone: 'cyan', view: 'traffic' },
    { label: 'Data volume', value: bytes(stats.bytes), detail: 'Observed on the wire', icon: HardDrive, tone: 'violet', view: 'traffic' },
    { label: 'Observed hosts', value: number(stats.hosts), detail: 'Unique IP addresses', icon: Network, tone: 'mint', view: 'explorer' },
    { label: 'Conversations', value: number(stats.flows), detail: 'Bidirectional flows', icon: Workflow, tone: 'blue', view: 'traffic' },
  ] as const;
  const cutoff = range === 'all' ? -Infinity : (stats.last ?? 0) - Number(range) * 60000;
  const timeline = data.timeline.filter(b => b.ts >= cutoff);
  const top = data.topHosts.slice(0, 4);
  return <>
    <div className="overview-heading">
      <div className="overview-message">
        <div className="eyebrow"><Radio size={14}/> {capture.demo ? 'SYNTHETIC SAMPLE' : `${capture.format.toUpperCase()} CAPTURE`}</div>
        <h1>Capture overview</h1>
        <p>{stats.first === null ? 'This capture has no packet timestamps.' : `Traffic observed from ${clockTime(stats.first)} to ${clockTime(stats.last)} UTC.`}</p>
        <div className="overview-actions">
          <Link className="button primary" to={{ view: 'explorer' }} clear><Network size={16}/> Open topology <ArrowRight size={15}/></Link>
          <Link className="button neutral" to={{ view: 'reports' }} clear><ArrowDownToLine size={15}/> Export report</Link>
        </div>
      </div>
      <aside className="capture-card">
        <div className="capture-card-top"><span className="capture-file-icon"><FileText size={20}/></span><div><span>ACTIVE CAPTURE</span><b title={capture.name}>{capture.name}</b></div>
          <span className="status-ready"><span className="dot"/> Ready</span></div>
        <div className="capture-card-foot"><span><Clock3 size={14}/>{duration(stats.duration)}</span><span>{shortDate(stats.first)}</span><button onClick={metadata} aria-label="Open capture metadata" title="Capture metadata"><Cable size={15}/></button></div>
      </aside>
    </div>

    <div className="metric-grid">{metrics.map(({ label, value, detail, icon: Icon, tone, view }) =>
      <Link key={label} className="metric-card" to={{ view, tab: label === 'Data volume' ? 'lengths' : undefined }} clear>
        <div className="metric-head"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17}/></span></div>
        <strong>{value}</strong><small>{detail}</small>
      </Link>
    )}</div>

    <div className="overview-grid charts-grid">
      <Panel title="Traffic activity" subtitle="Packet volume across the capture window" className="traffic-panel" action={<div className="chart-controls">
        <button className="button neutral small metric-toggle" onClick={() => setMetric(value => value === 'packets' ? 'bytes' : 'packets')}>{metric === 'packets' ? 'Packets' : 'Bytes'}</button>
        <label className="select-wrap"><select aria-label="Traffic time range" value={range} onChange={e => setRange(e.target.value)}><option value="all">Full capture</option><option value="5">Last 5 min</option><option value="15">Last 15 min</option></select><ChevronDown size={13}/></label>
      </div>}>
        <TimelineChart data={timeline} metric={metric} onFinding={(finding, time) => go({ view: 'threats', finding, time }, true)}/>
        <div className="chart-foot"><span><i className="legend-line"/> {metric === 'packets' ? 'Packet volume' : 'Data volume'}</span><span><i className="legend-marker"/> Finding marker</span><small>UTC</small></div>
      </Panel>
      <Panel title="Protocol breakdown" subtitle="Share of observed packets" className="protocol-panel">
        <ProtocolChart protocols={data.protocols} packets={stats.packets}/>
        <div className="panel-footer"><More to={{ view: 'traffic', tab: 'protocols' }}>View protocol details</More></div>
      </Panel>
    </div>

    <div className="overview-grid bottom-grid">
      <Panel title="Recent findings" subtitle={`${number(stats.findings)} observed signal${stats.findings === 1 ? '' : 's'} in this capture`} action={<More to={{ view: 'threats' }}>View all</More>}>
        {data.findings.length ? <div className="findings-preview">{data.findings.slice(0, 4).map(f => <Link key={f.id} className="finding-preview" to={{ view: 'threats', finding: f.id }} clear>
          <SeverityIcon value={f.severity}/><span className="finding-preview-text"><b>{f.title}</b><small>{f.src ?? 'Capture-wide'}{f.dst ? ` → ${f.dst}` : ''}</small></span>
          <span className="finding-preview-time">{clockTime(f.first)}</span><SeverityPill value={f.severity}/><ArrowRight className="row-arrow" size={15}/>
        </Link>)}</div> : <Empty title="No findings triggered" detail="None of the detection rules crossed its threshold."/>}
      </Panel>
      <Panel title="Top talkers" subtitle="Hosts ranked by traffic volume" action={<More to={{ view: 'explorer' }}>View hosts</More>}>
        {top.length ? <div className="talkers">{top.map(host => <Link key={host.id} to={{ view: 'explorer', host: host.id }} clear className="talker">
          <span className="talker-icon"><Router size={16}/></span><span className="talker-name"><b>{host.ip}</b><small>{host.hostname ?? titleCase(host.category)}</small></span>
          <span className="talker-amount"><b>{bytes(host.bytes)}</b><i><span style={{ width: `${host.bytes / Math.max(1, top[0]!.bytes) * 100}%` }}/></i></span>
        </Link>)}</div> : <Empty title="No decoded hosts"/>}
      </Panel>
    </div>
    <footer className="workspace-footer"><ShieldCheck size={15}/> Capture analysis stays on this machine. NetScope displays metadata and retains the original file locally.</footer>
  </>;
}
