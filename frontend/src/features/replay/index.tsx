import { BookmarkPlus, Clock3, Network, Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Bookmark, Overview, Page } from '@netscope/shared';
import { api, capPath, post, useData } from '../../api';
import { TimelineChart } from '../../components/charts';
import { Details, Empty, Failure, Link, Loading, Panel, ViewHeader } from '../../components/ui';
import { bytes, clockTime, duration, flagLabel, number } from '../../format';
import { go } from '../../navigation';
import type { Location } from '../../navigation';
import { pause, play, seek, speed, useClock } from './clock';
import type { ReplayEvent } from './clock';

export function useReplayEvents(capture: string) {
  const clock = useClock();
  const from = clock.first + Math.floor((clock.time - clock.first) / 8000) * 8000;
  return useData<Page<ReplayEvent>>(capPath(capture, `replay?from=${from - 4000}&to=${from + 8000}&limit=500`), { enabled: clock.capture === capture });
}
export function ReplayControls() {
  const clock = useClock();
  return <div className="replay-controls">
    <button className="button primary small" disabled={clock.first === clock.last} onClick={play}>{clock.playing ? <Pause size={15}/> : <Play size={15}/>} {clock.playing ? 'Pause' : 'Play'}</button>
    <button className="icon-button" aria-label="Restart playback" onClick={() => { seek(clock.first); go({ time: clock.first }); }}><RotateCcw size={16}/></button>
    <div className="speed-select" aria-label="Playback speed">{([1, 4, 16] as const).map(rate => <button key={rate} aria-pressed={rate === clock.speed} onClick={() => speed(rate)}>{rate}×</button>)}</div>
    <span className="clock-label"><Clock3 size={14}/>{clockTime(clock.time)} UTC</span>
  </div>;
}
export function Replay({ data, location }: { data: Overview; location: Location }) {
  const clock = useClock();
  const events = useReplayEvents(data.capture.id);
  const client = useQueryClient();
  const path = capPath(data.capture.id, 'bookmarks');
  const bookmarks = useData<Page<Bookmark>>(`${path}?limit=100`);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const rows = events.data?.items.filter(event => event.ts !== null && event.ts <= clock.time).slice(-16).reverse() ?? [];
  async function add() {
    const name = label.trim() || `Packet replay · ${clockTime(clock.time)}`;
    setSaving(true);
    setError(undefined);
    try {
      await post(path, { label: name, time: clock.time, host: location.host, finding: location.finding });
      setLabel('');
      await client.invalidateQueries({ queryKey: ['api', `${path}?limit=100`] });
    } catch (e) { setError(e); }
    finally { setSaving(false); }
  }
  async function remove(id: string) {
    try { await api(`${path}/${id}`, { method: 'DELETE' }); await client.invalidateQueries({ queryKey: ['api', `${path}?limit=100`] }); }
    catch (error) { setError(error); }
  }
  return <>
    <ViewHeader title="Packet replay" detail="Follow observed traffic through the capture at its original timing or accelerated playback."
      action={<Link className="button neutral" to={{ view: 'explorer', time: clock.time }}><Network size={16}/> View topology</Link>}/>
    <Panel title="Capture timeline" subtitle={`${duration(data.stats.duration)} of recorded traffic`} action={<ReplayControls/>} className="replay-panel">
      <TimelineChart data={data.timeline} active={clock.time} onFinding={(finding, time) => { pause(); seek(time); go({ finding, time }); }}/>
      <div className="scrub"><span>{clockTime(clock.first)}</span><input type="range" min={clock.first} max={clock.last} step={1} aria-label="Capture playback position"
        value={clock.time} disabled={clock.first === clock.last} onChange={event => { pause(); seek(Number(event.target.value)); }} onPointerUp={() => go({ time: clock.time })}
        onKeyUp={() => go({ time: clock.time })}/><span>{clockTime(clock.last)}</span></div>
      {location.finding && <div className="replay-finding"><span>Linked finding</span><Link to={{ view: 'threats', finding: location.finding }}>Open finding evidence</Link></div>}
    </Panel>
    <div className="wide-split">
      <Panel title="Packets at playhead" subtitle="Recently observed packets in the loaded replay window">
        {events.error && <Failure error={events.error}/>}
        {events.isFetching && !events.data && <Loading/>}
        {events.data && !rows.length && <Empty title="No packets at this position" detail="Play or seek to a busier interval."/>}
        {rows.length > 0 && <div className="table-scroll"><table><thead><tr><th>Time (UTC)</th><th>Source</th><th>Destination</th><th>Protocol</th><th>Length</th><th>Flags</th></tr></thead><tbody>
          {rows.filter(p => !location.host || [p.src, p.dst].includes(location.host)).map(p => <tr key={p.id}><td>{clockTime(p.ts)}</td><td className="mono">{p.src ?? '—'}</td><td className="mono">{p.dst ?? '—'}</td><td>{p.protocol ?? 'Other'}</td><td>{bytes(p.len)}</td><td>{flagLabel(p.flags)}</td></tr>)}
        </tbody></table></div>}
        {events.data && events.data.total > events.data.limit && <p className="section-note">Showing the first {number(events.data.limit)} of {number(events.data.total)} events in this window. Narrow the position for more detail.</p>}
      </Panel>
      <Panel title="Investigation bookmarks" subtitle="Save a moment and return to the same context.">
        <form className="inline-form" onSubmit={event => { event.preventDefault(); void add(); }}>
          <input aria-label="Bookmark label" placeholder="Bookmark name" maxLength={120} value={label} onChange={e => setLabel(e.target.value)}/>
          <button className="button neutral" aria-label="Add bookmark" disabled={saving || data.stats.first === null} type="submit"><BookmarkPlus size={17}/></button>
        </form>
        {Boolean(error) && <Failure error={error}/>}
        {bookmarks.data?.items.length === 0 && <Empty title="No saved bookmarks"/>}
        {bookmarks.data?.items.map(item => <div className="bookmark" key={item.id}>
          <button className="bookmark-link" onClick={() => { pause(); if (item.time !== undefined) seek(item.time); go({ time: item.time, host: item.host, finding: item.finding }); }}>
            <b>{item.label}</b><span>{item.time === undefined ? '—' : `${clockTime(item.time)} UTC`}</span></button>
          <button className="icon-button" aria-label={`Delete ${item.label}`} onClick={() => void remove(item.id)}><Trash2 size={15}/></button>
        </div>)}
        {location.host && <Details rows={[[ 'Tracked host', location.host ]]}/>}
      </Panel>
    </div>
  </>;
}
