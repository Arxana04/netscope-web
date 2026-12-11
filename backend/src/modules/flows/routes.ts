import { Router } from 'express';
import { z } from 'zod';
import { protocols } from '@netscope/shared';
import type { Flow } from '@netscope/shared';
import { id, listQuery, missing, page, pagination, send, slug, user } from '../../http.js';
import { analysis, owned, packetIndex } from '../../storage.js';

export const flowRouter = Router();
export const flowQuery = z.object({ ...pagination, host: slug.optional(), peer: slug.optional(), protocol: z.enum(protocols).optional(), port: z.coerce.number().int().min(0).max(65535).optional() });
export function filterFlows(flows: Flow[], q: ReturnType<typeof flowQuery.parse>) {
  const touches = (flow: Flow, host: string) => flow.src === host || flow.dst === host;
  return flows.filter(flow => (!q.host || touches(flow, q.host)) && (!q.peer || touches(flow, q.peer)) &&
    (!q.protocol || flow.protocol === q.protocol) && (q.port === undefined || [flow.srcPort, flow.dstPort].includes(q.port)));
}
flowRouter.get('/captures/:id/flows', async (req, res) => {
  const q = flowQuery.parse(req.query);
  const data = await analysis(await owned(id.parse(req.params.id), user(res)));
  send(res, page(filterFlows(data.flows, q), q));
});
flowRouter.get('/captures/:id/sequence', async (req, res) => {
  const q = flowQuery.extend({ host: slug, peer: slug }).parse(req.query);
  const capture = await owned(id.parse(req.params.id), user(res));
  const [data, index] = await Promise.all([analysis(capture), packetIndex(capture)]);
  const flows = new Map(filterFlows(data.flows, q).map(flow => [flow.id, flow]));
  send(res, page(index.filter(p => flows.has(p.flow)).map(p => {
    const flow = flows.get(p.flow)!;
    return { ...p, src: p.reverse ? flow.dst : flow.src, dst: p.reverse ? flow.src : flow.dst, protocol: flow.protocol };
  }), q));
});
flowRouter.get(['/captures/:id/flows/:flowId', '/captures/:id/flows/:flowId/sequence'], async (req, res) => {
  const params = z.object({ id, flowId: slug }).parse(req.params);
  const capture = await owned(params.id, user(res));
  const data = await analysis(capture);
  const flow = data.flows.find(f => f.id === params.flowId);
  if (!flow) throw missing('Conversation');
  if (!req.path.endsWith('/sequence')) { send(res, flow); return; }
  const q = listQuery.parse(req.query);
  send(res, page((await packetIndex(capture)).filter(p => p.flow === flow.id), q));
});

const collections = {
  protocols: 'protocols', 'packet-lengths': 'lengths', dns: 'dns', tls: 'tls', http: 'http', ssh: 'ssh',
} as const;
for (const [route, key] of Object.entries(collections)) {
  flowRouter.get(`/captures/:id/${route}`, async (req, res) => {
    const q = z.object({ ...pagination, q: z.string().trim().max(160).optional() }).parse(req.query);
    const data = await analysis(await owned(id.parse(req.params.id), user(res)));
    const rows: unknown[] = data[key];
    const match = q.q?.toLowerCase();
    send(res, page(match ? rows.filter(row => Object.values(row as Record<string, unknown>).some(value => String(value).toLowerCase().includes(match))) : rows, q));
  });
}
flowRouter.get('/captures/:id/tcp-health', async (req, res) => {
  const q = listQuery.parse(req.query);
  const data = await analysis(await owned(id.parse(req.params.id), user(res)));
  const flows = data.flows.filter(f => f.tcp);
  const summary = { attempts: 0, synAck: 0, complete: 0, incomplete: 0, repeated: 0, resets: 0, fin: 0 };
  for (const flow of flows) for (const key of Object.keys(summary) as Array<keyof typeof summary>) summary[key] += flow.tcp![key];
  send(res, { summary, ...page(flows.filter(f => f.tcp!.incomplete || f.tcp!.repeated || f.tcp!.resets), q) });
});
