import { Router } from 'express';
import { z } from 'zod';
import { confidences, findingTypes, severities } from '@netscope/shared';
import type { Finding } from '@netscope/shared';
import { id, missing, page, pagination, send, slug, user } from '../../http.js';
import { analysis, owned, packetIndex } from '../../storage.js';

export const findingRouter = Router();
export const findingQuery = z.object({ ...pagination, severity: z.enum(severities).optional(), type: z.enum(findingTypes).optional(), host: slug.optional(), confidence: z.enum(confidences).optional() });
export function filterFindings(rows: Finding[], q: ReturnType<typeof findingQuery.parse>) {
  return rows.filter(f => (!q.severity || q.severity === f.severity) && (!q.type || q.type === f.type) &&
    (!q.host || q.host === f.src || q.host === f.dst) && (!q.confidence || q.confidence === f.confidence));
}
findingRouter.get('/captures/:id/findings', async (req, res) => {
  const q = findingQuery.parse(req.query);
  const data = await analysis(await owned(id.parse(req.params.id), user(res)));
  send(res, page(filterFindings(data.findings, q), q));
});
findingRouter.get(['/captures/:id/findings/:findingId', '/captures/:id/findings/:findingId/evidence'], async (req, res) => {
  const params = z.object({ id, findingId: slug }).parse(req.params);
  const capture = await owned(params.id, user(res));
  const data = await analysis(capture);
  const item = data.findings.find(f => f.id === params.findingId);
  if (!item) throw missing('Finding');
  if (!req.path.endsWith('/evidence')) { send(res, item); return; }
  const packets = new Set(item.packetIds);
  const flows = new Set(item.flowIds);
  send(res, { packets: (await packetIndex(capture)).filter(p => packets.has(p.id)), flows: data.flows.filter(f => flows.has(f.id)) });
});
