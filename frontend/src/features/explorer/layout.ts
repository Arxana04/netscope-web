import type { Flow, Host } from '@netscope/shared';

export type Device = { id: string; label: string; host?: Host; count: number; category: Host['category']; suspicious: boolean; bytes: number; size: number; x: number; y: number };
export type Connection = { id: string; a: Device; b: Device; flows: Flow[]; bytes: number };
export type Scene = { nodes: Device[]; edges: Connection[]; byHost: Map<string, Device> };
export const colors = { internal: '#4cd4ef', external: '#a09cff', unknown: '#91a3c0', suspicious: '#ffa661' };
export const nodeColor = (node: Device) => node.suspicious ? colors.suspicious : colors[node.category];
export const world = { width: 900, height: 480 };
const pair = (a: string, b: string) => a < b ? `${a}/${b}` : `${b}/${a}`;

export function layout(hosts: Host[], flows: Flow[], focus: string | undefined, detailed: boolean): Scene {
  const limit = detailed ? 240 : 95;
  const nodes: Device[] = [];
  const byHost = new Map<string, Device>();
  const groups = new Map<string, Device>();
  const max = Math.max(1, hosts[0]?.bytes ?? 1);
  for (const [i, host] of hosts.entries()) {
    if (i < limit || host.id === focus) {
      const node = { id: host.id, label: host.hostname === 'Gateway' ? `Gateway · ${host.ip}` : host.ip, host, count: 1, category: host.category, suspicious: host.suspicious, bytes: host.bytes,
        size: 10 + 14 * Math.sqrt(host.bytes / max), x: 0, y: 0 };
      nodes.push(node); byHost.set(host.ip, node);
    } else {
      const id = `cluster:${host.category}`;
      const node = groups.get(id) ?? { id, label: '', count: 0, category: host.category, suspicious: false, bytes: 0, size: 19, x: 0, y: 0 };
      if (!groups.has(id)) { groups.set(id, node); nodes.push(node); }
      node.count++;
      node.label = `${node.count} ${host.category} hosts`;
      node.bytes += host.bytes;
      node.suspicious ||= host.suspicious;
      byHost.set(host.ip, node);
    }
  }
  const links = new Map<string, Connection>();
  for (const flow of flows) {
    const a = byHost.get(flow.src);
    const b = byHost.get(flow.dst);
    if (!a || !b || a === b) continue;
    const id = pair(a.id, b.id);
    const link = links.get(id) ?? { id, a, b, flows: [], bytes: 0 };
    link.flows.push(flow);
    link.bytes += flow.bytes;
    links.set(id, link);
  }
  const forceNodes = nodes.map((node, i) => {
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const radius = 20 + 15 * Math.sqrt(i);
    return { node, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, dx: 0, dy: 0 };
  });
  const positions = new Map(forceNodes.map(n => [n.node.id, n]));
  const forceEdges = [...links.values()].map(edge => ({ a: positions.get(edge.a.id)!, b: positions.get(edge.b.id)! }));
  for (let step = 0; step < 68; step++) {
    const cool = 0.88 * (1 - step / 80);
    for (const [i, a] of forceNodes.entries()) {
      a.dx -= a.x * .012;
      a.dy -= a.y * .012;
      for (let j = i + 1; j < forceNodes.length; j++) {
        const b = forceNodes[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const strength = Math.min(.55, 1000 / Math.max(11, dx * dx + dy * dy));
        a.dx -= dx * strength; a.dy -= dy * strength; b.dx += dx * strength; b.dy += dy * strength;
      }
    }
    for (const { a, b } of forceEdges) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy) || 1;
      const strength = .028 * (length - (a.node.category === b.node.category ? 110 : 155)) / length;
      a.dx += dx * strength; a.dy += dy * strength; b.dx -= dx * strength; b.dy -= dy * strength;
    }
    for (const point of forceNodes) {
      point.x += Math.max(-52, Math.min(52, point.dx)) * cool;
      point.y += Math.max(-52, Math.min(52, point.dy)) * cool;
      point.dx = 0; point.dy = 0;
    }
  }
  const projected = forceNodes.map(({ node, x, y }) => ({ node, x: (x - y) * .866, y: (x + y) * .5 }));
  const radius = (values: number[]) => values.map(Math.abs).sort((a, b) => a - b)[Math.floor(values.length * .89)] ?? 1;
  const scale = Math.min(3, 348 / Math.max(1, radius(projected.map(p => p.x))), 182 / Math.max(1, radius(projected.map(p => p.y))));
  for (const p of projected) {
    p.node.x = world.width / 2 + Math.max(-375, Math.min(375, p.x * scale));
    p.node.y = world.height / 2 + Math.max(-173, Math.min(173, p.y * scale));
  }
  const spacing = Math.max(22, 57 - nodes.length / 10);
  for (let step = 0; step < 28; step++) for (const [i, a] of nodes.entries()) {
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]!;
      const x = b.x - a.x;
      const y = b.y - a.y;
      const separation = Math.hypot(x, y * 1.4);
      if (separation >= spacing) continue;
      const move = (spacing - separation) * .19 / Math.max(1, separation);
      const dx = (x || .5) * move;
      const dy = (y || .5) * move;
      a.x = Math.max(55, Math.min(845, a.x - dx)); b.x = Math.max(55, Math.min(845, b.x + dx));
      a.y = Math.max(45, Math.min(428, a.y - dy)); b.y = Math.max(45, Math.min(428, b.y + dy));
    }
  }
  return { nodes: nodes.sort((a, b) => a.y - b.y), edges: [...links.values()], byHost };
}
