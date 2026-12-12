import { LocateFixed, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { Flow, Host } from '@netscope/shared';
import { downloadBlob } from '../../api';
import { bytes, number } from '../../format';
import { snapshot } from '../replay/clock';
import type { ReplayEvent } from '../replay/clock';
import { layout, nodeColor, world } from './layout';
import type { Connection, Device, Scene } from './layout';

type Point = { x: number; y: number };
const path = (ctx: CanvasRenderingContext2D, points: Point[]) => {
  ctx.beginPath();
  for (const [i, p] of points.entries()) i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
};
function line(ctx: CanvasRenderingContext2D, a: Point, b: Point) { path(ctx, [a, b]); ctx.stroke(); }
function platform(ctx: CanvasRenderingContext2D, node: Device, selected: boolean, active: boolean, label: boolean) {
  const { x, y, size } = node;
  const color = nodeColor(node);
  const s = size + 5;
  const d = s * .48;
  const points = [{ x: x - s, y }, { x, y: y - d }, { x: x + s, y }, { x, y: y + d }];
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = selected ? '#ffd1a2' : color;
  ctx.fillStyle = selected || active ? '#163b53' : '#122238';
  if (node.suspicious || selected || active) { ctx.shadowColor = selected ? '#ffab63' : color; ctx.shadowBlur = selected ? 16 : 9; }
  path(ctx, points); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color + '68';
  path(ctx, [{ x: x - s, y }, { x: x - s, y: y + 5 }, { x, y: y + d + 5 }, { x: x + s, y: y + 5 }, { x: x + s, y }]); ctx.stroke();
  const body = size * .62;
  const up = size * .85;
  ctx.fillStyle = color + '38';
  ctx.strokeStyle = color;
  path(ctx, [{ x: x - body, y: y - 4 }, { x: x - body, y: y - up }, { x, y: y - up - body * .5 },
    { x: x + body, y: y - up }, { x: x + body, y: y - 4 }, { x, y: y + body * .5 }]); ctx.closePath(); ctx.fill(); ctx.stroke();
  path(ctx, [{ x: x - body, y: y - up }, { x, y: y - up + body * .5 }, { x: x + body, y: y - up }]); ctx.stroke();
  line(ctx, { x, y: y - up + body * .5 }, { x, y: y + body * .5 });
  if (label) {
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#dceafa';
    ctx.fillText(node.label, x, y + d + 20);
  }
}
function paint(ctx: CanvasRenderingContext2D, scene: Scene, options: { focus?: string; flow?: string; active: ReplayEvent[]; frame: number; zoom: number; motion: boolean; clock: number; speed: number; realLinks?: ReadonlySet<string> }) {
  const { focus, flow, active, frame, zoom, motion, clock, speed } = options;
  const connected = new Set<string>();
  if (focus) for (const edge of scene.edges) {
    if (edge.a.host?.id === focus) connected.add(edge.b.id);
    if (edge.b.host?.id === focus) connected.add(edge.a.id);
  }
  ctx.save();
  ctx.strokeStyle = '#172b42';
  ctx.lineWidth = .65;
  for (let i = -23; i < 24; i++) {
    const start = world.width / 2 + i * 44;
    line(ctx, { x: start - 520, y: -48 }, { x: start + 520, y: 552 });
    line(ctx, { x: start + 520, y: -48 }, { x: start - 520, y: 552 });
  }
  for (const [i, edge] of scene.edges.entries()) {
    const selected = edge.flows.some(f => f.id === flow);
    const nearby = focus && (edge.a.host?.id === focus || edge.b.host?.id === focus);
    const visibleNow = options.realLinks && edge.flows.some(f => options.realLinks!.has(f.id));
    ctx.globalAlpha = selected || nearby || visibleNow ? 1 : focus ? .13 : .58;
    ctx.strokeStyle = selected ? '#ffd1a2' : visibleNow ? '#55ddad' : nearby ? '#58d7fb' : '#3a7198';
    ctx.lineWidth = selected ? 2.5 : options.realLinks ? Math.min(3.4, .65 + Math.log10(Math.max(1, edge.bytes)) / 3) : nearby ? 1.6 : .9;
    line(ctx, edge.a, edge.b);
    if (options.realLinks && (visibleNow || selected)) {
      const strongest = edge.flows.reduce((a, b) => a.bytes >= b.bytes ? a : b);
      const from = strongest.forward >= strongest.reverse ? strongest.src : strongest.dst;
      const a = scene.byHost.get(from) === edge.a ? edge.a : edge.b;
      const b = a === edge.a ? edge.b : edge.a;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const point = { x: a.x + (b.x - a.x) * .67, y: a.y + (b.y - a.y) * .67 };
      line(ctx, { x: point.x - 6 * Math.cos(angle - .55), y: point.y - 6 * Math.sin(angle - .55) }, point);
      line(ctx, { x: point.x - 6 * Math.cos(angle + .55), y: point.y - 6 * Math.sin(angle + .55) }, point);
    }
    if (motion && !options.realLinks && !focus && i % 3 === 0) {
      ctx.strokeStyle = '#50d7f7';
      ctx.globalAlpha = .12 + .2 * (.5 + .5 * Math.sin(frame / 650 + i * .92));
      line(ctx, edge.a, edge.b);
    }
  }
  const activeNodes = new Set<string>();
  for (const packet of active) {
    if (!packet.src || !packet.dst || packet.ts === null) continue;
    const from = scene.byHost.get(packet.src);
    const to = scene.byHost.get(packet.dst);
    if (!from || !to || from === to) continue;
    const t = Math.max(0, Math.min(1, (clock - packet.ts) / (500 * speed)));
    activeNodes.add(from.id); activeNodes.add(to.id);
    if (!motion) continue;
    ctx.globalAlpha = .92 - t * .43;
    ctx.fillStyle = '#92fcf2';
    ctx.shadowColor = '#4de9f1';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  for (const node of scene.nodes) {
    const selected = node.host?.id !== undefined && node.host.id === focus;
    const emphasis = selected || connected.has(node.id) || activeNodes.has(node.id);
    ctx.globalAlpha = focus && !emphasis ? .2 : 1;
    platform(ctx, node, selected, activeNodes.has(node.id), selected || zoom >= 1.5 || (zoom >= .9 && scene.nodes.length <= 44) || node.count > 1);
  }
  ctx.restore();
}
const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function exportSvg(scene: Scene) {
  const edges = scene.edges.map(({ a, b }) => `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" fill="none" stroke="#4381a5" stroke-opacity=".65"/>`).join('');
  const nodes = scene.nodes.map(n => {
    const color = nodeColor(n);
    const s = n.size + 5;
    const b = n.size * .62;
    const top = -n.size * .85;
    return `<g transform="translate(${n.x} ${n.y})"><title>${escape(n.label)}</title><path d="M-${s} 0L0 -${s * .48}L${s} 0L0 ${s * .48}Z" fill="#122238" stroke="${color}"/><path d="M-${b} -4V${top}L0 ${top - b * .5}L${b} ${top}V-4L0 ${b * .5}Z" fill="${color}" fill-opacity=".27" stroke="${color}"/><text y="${s * .48 + 19}" fill="#dceafa" text-anchor="middle" font-family="system-ui" font-size="11">${escape(n.label)}</text></g>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${world.width}" height="${world.height}" viewBox="0 0 ${world.width} ${world.height}"><title>NetScope topology</title><rect width="100%" height="100%" fill="#091321"/>${edges}${nodes}</svg>`;
  downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'netscope-topology.svg');
}
type Hit = { node?: Device; edge?: Connection };
function hitTest(scene: Scene, point: Point, zoom: number): Hit | undefined {
  for (const node of [...scene.nodes].reverse()) if (Math.hypot(point.x - node.x, point.y - node.y + node.size * .4) <= node.size + 6 / zoom) return { node };
  let nearest = 8 / zoom;
  let result: Hit | undefined;
  for (const edge of scene.edges) {
    const x = edge.b.x - edge.a.x, y = edge.b.y - edge.a.y;
    const unit = Math.min(1, Math.max(0, ((point.x - edge.a.x) * x + (point.y - edge.a.y) * y) / (x * x + y * y || 1)));
    const dist = Math.hypot(point.x - edge.a.x - unit * x, point.y - edge.a.y - unit * y);
    if (dist < nearest) { nearest = dist; result = { edge }; }
  }
  return result;
}

export function Canvas({ hosts, flows, focus, flow, events, select, chooseFlow, realLinks }: { hosts: Host[]; flows: Flow[]; focus?: string; flow?: string; events: ReplayEvent[]; realLinks?: ReadonlySet<string>; select: (id?: string) => void; chooseFlow: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [hover, setHover] = useState<Hit>();
  const [viewport, setViewport] = useState({ width: world.width, height: world.height });
  const drag = useRef<(Point & { origin: Point; moved: boolean }) | undefined>(undefined);
  const active = useRef(events);
  active.current = events;
  const detailed = zoom >= 1.55;
  const scene = useMemo(() => layout(hosts, flows, focus, detailed), [hosts, flows, focus, detailed]);
  const fit = Math.min(viewport.width / world.width, viewport.height / world.height);
  const scale = fit * zoom;
  const origin = { x: (viewport.width - world.width * scale) / 2 + offset.x, y: (viewport.height - world.height * scale) / 2 + offset.y };
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const observer = new ResizeObserver(records => {
      const box = records[0]?.contentRect;
      if (box) setViewport({ width: box.width, height: box.height });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = viewport.width * dpr;
    canvas.height = viewport.height * dpr;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previous = -Infinity;
    function draw(now: number) {
      if (now - previous >= (document.hidden ? 400 : 31)) {
        previous = now;
        ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx!.fillStyle = '#091321';
        ctx!.fillRect(0, 0, viewport.width, viewport.height);
        ctx!.translate(origin.x, origin.y);
        ctx!.scale(scale, scale);
        const clock = snapshot();
        const observed = active.current.filter(p => p.ts !== null && p.ts <= clock.time && p.ts >= clock.time - (clock.playing ? 500 * clock.speed : 220)).slice(-160);
        paint(ctx!, scene, { focus, flow, active: observed, frame: now, zoom, motion: !reduced.matches, clock: clock.time, speed: clock.speed, realLinks });
      }
      if (!realLinks) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [scene, focus, flow, zoom, viewport, origin.x, origin.y, scale, realLinks]);
  const inspect = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return hitTest(scene, { x: (event.clientX - rect.left - origin.x) / scale, y: (event.clientY - rect.top - origin.y) / scale }, zoom);
  };
  const zoomBy = (change: number) => setZoom(value => Math.max(.6, Math.min(3, value + change)));
  function png() {
    const canvas = document.createElement('canvas');
    canvas.width = world.width * 2; canvas.height = world.height * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(2, 2); ctx.fillStyle = '#091321'; ctx.fillRect(0, 0, world.width, world.height);
    paint(ctx, scene, { focus, flow, active: [], frame: 0, zoom: 1.55, motion: false, clock: 0, speed: 1, realLinks });
    canvas.toBlob(blob => { if (blob) downloadBlob(blob, 'netscope-topology.png'); });
  }
  return <div className="graph-wrap">
    <div className="graph-options"><button className="button neutral small" onClick={() => exportSvg(scene)}>Export SVG</button><button className="button neutral small" onClick={png}>Export PNG</button></div>
    <canvas ref={ref} aria-label="Isometric network topology. Use the host list below for keyboard navigation."
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, origin: offset, moved: false }; }}
      onPointerMove={event => {
        const start = drag.current;
        if (!start) { setHover(inspect(event)); return; }
        const x = event.clientX - start.x, y = event.clientY - start.y;
        if (Math.hypot(x, y) > 3) start.moved = true;
        if (start.moved) setOffset({ x: start.origin.x + x, y: start.origin.y + y });
      }}
      onPointerLeave={() => setHover(undefined)} onPointerCancel={() => { drag.current = undefined; }}
      onPointerUp={event => {
        const hit = inspect(event);
        if (!drag.current?.moved) {
          if (hit?.node?.host) select(hit.node.host.id);
          else if (hit?.node) zoomBy(.65);
          else if (hit?.edge?.flows[0]) chooseFlow(hit.edge.flows[0].id);
          else select();
        }
        drag.current = undefined;
      }}/>
    <div className="graph-zoom"><button className="icon-button" aria-label="Zoom in" onClick={() => zoomBy(.25)}><Plus size={18}/></button>
      <button className="icon-button" aria-label="Zoom out" onClick={() => zoomBy(-.25)}><Minus size={18}/></button>
      <button className="icon-button" aria-label="Reset view" onClick={() => { setZoom(1); setOffset({ x: 0, y: 0 }); }}><LocateFixed size={18}/></button></div>
    {hover && <div className="graph-tip">{hover.node ? <><b>{hover.node.label}</b><span>{bytes(hover.node.bytes)} · {hover.node.category}</span></> :
      hover.edge && <><b>{hover.edge.a.label} ↔ {hover.edge.b.label}</b><span>{number(hover.edge.flows.length)} flows · {bytes(hover.edge.bytes)}</span></>}</div>}
    <div className="graph-count">{number(scene.nodes.length)} nodes · {number(scene.edges.length)} connections</div>
  </div>;
}
