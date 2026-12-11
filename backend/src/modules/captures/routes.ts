import { Router } from 'express';
import type { Capture } from '@netscope/shared';
import { env } from '../../env.js';
import { captureParams, limiter, listQuery, send, user } from '../../http.js';
import { analysis, Captures, evictPackets, listOwned, owned, publicCapture, purge, withCaptures } from '../../storage.js';
import { events, overview, sampleCapture, unqueue, uploadCapture } from './service.js';

export const captureRouter = Router();
const uploadLimit = limiter(20, 60000);
captureRouter.get('/captures', async (req, res) => {
  const list = listQuery.parse(req.query);
  send(res, await listOwned(user(res), list.page, list.limit));
});
captureRouter.post('/captures', async (req, res) => {
  uploadLimit(req);
  send(res, await uploadCapture(req, user(res)), 202);
});
captureRouter.post('/captures/sample', async (req, res) => {
  uploadLimit(req);
  send(res, await sampleCapture(user(res)), 202);
});
captureRouter.get('/captures/:id', async (req, res) => send(res, publicCapture(await owned(captureParams.parse(req.params).id, user(res)))));
captureRouter.get('/captures/:id/status', async (req, res) => {
  const capture = await owned(captureParams.parse(req.params).id, user(res));
  send(res, publicCapture(capture));
});
captureRouter.get('/captures/:id/events', async (req, res) => {
  const { id } = captureParams.parse(req.params);
  const owner = user(res);
  await owned(id, owner);
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive' });
  res.flushHeaders();
  const write = (value: Capture) => {
    res.write(`data: ${JSON.stringify(value)}\n\n`);
    if (value.status === 'ready' || value.status === 'failed') res.end();
  };
  events.on(id, write);
  const heartbeat = setInterval(() => res.write(': progress\n\n'), 15000);
  const deadline = setTimeout(() => res.end(), env.ANALYSIS_TIMEOUT_MS + 180000);
  res.once('close', () => { events.off(id, write); clearInterval(heartbeat); clearTimeout(deadline); });
  try {
    const latest = await owned(id, owner);
    if (!res.writableEnded) write(publicCapture(latest));
  } catch { res.end(); }
});
captureRouter.get('/captures/:id/overview', async (req, res) => send(res, await overview(captureParams.parse(req.params).id, user(res))));
captureRouter.get('/captures/:id/metadata', async (req, res) => {
  const capture = await owned(captureParams.parse(req.params).id, user(res));
  const data = await analysis(capture);
  send(res, { ...data.metadata, first: data.stats.first, last: data.stats.last });
});
captureRouter.delete('/captures/:id', async (req, res) => {
  const { id } = captureParams.parse(req.params);
  await withCaptures([id], async () => {
    await owned(id, user(res));
    unqueue(id);
    await Captures.updateOne({ id }, { deleting: true });
    evictPackets(id);
    await purge(id);
  });
  res.sendStatus(204);
});
