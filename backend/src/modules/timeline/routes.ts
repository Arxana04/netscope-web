import { Router } from 'express';
import { z } from 'zod';
import { id, inWindow, page, send, user, windowQuery } from '../../http.js';
import { analysis, owned, packetIndex } from '../../storage.js';
import { rebin } from '../captures/service.js';

export const timelineRouter = Router();
const timelineQuery = windowQuery.extend({ bucket: z.coerce.number().int().min(1).max(86400).default(1) });
timelineRouter.get('/captures/:id/timeline', async (req, res) => {
  const q = timelineQuery.parse(req.query);
  const data = await analysis(await owned(id.parse(req.params.id), user(res)));
  const bucketMs = Math.ceil(q.bucket * 1000 / data.bucketMs) * data.bucketMs;
  const rows = rebin(data, bucketMs).filter(b => b.ts + bucketMs > (q.from ?? -Infinity) && b.ts <= (q.to ?? Infinity));
  send(res, { ...page(rows, q), bucketMs });
});
timelineRouter.get('/captures/:id/replay', async (req, res) => {
  const q = windowQuery.parse(req.query);
  const capture = await owned(id.parse(req.params.id), user(res));
  const [rows, data] = await Promise.all([packetIndex(capture), analysis(capture)]);
  const selected = page(rows.filter(p => inWindow(p.ts, q.from, q.to)), q);
  const needed = new Set(selected.items.map(event => event.flow));
  const flows = new Map(data.flows.filter(f => needed.has(f.id)).map(f => [f.id, f]));
  send(res, { ...selected, items: selected.items.map(event => {
    const f = flows.get(event.flow);
    return { ...event, src: event.reverse ? f?.dst : f?.src, dst: event.reverse ? f?.src : f?.dst, protocol: f?.protocol };
  }) });
});
