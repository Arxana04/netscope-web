import { Router } from 'express';
import { z } from 'zod';
import { deviceAnnotationSchema, liveConfigSchema } from '@netscope/shared';
import { env } from '../../env.js';
import { HttpError, id, limiter, listQuery, send, timeQuery, user } from '../../http.js';
import { answer, questionWindow } from './assistant.js';
import { liveCsv, liveHtml } from './exports.js';
import { liveService } from './service.js';
import { listSessions } from './storage.js';
import { inventorySchema } from '../intelligence/inventory.js';

const createLimit = limiter(8, 60000);
const controlLimit = limiter(30, 60000);
const minutes = z.coerce.number().int().min(0).max(1440).default(0);
const range = z.object({ minutes, end: timeQuery.optional() });
const exportQuery = range.extend({ format: z.enum(['html', 'json', 'csv']), category: z.enum(['samples', 'devices', 'flows', 'events']).default('samples') });
export function createLiveRouter(service = liveService) {
  const router = Router();
  router.get('/live/settings', async (_req, res) => {
    const config = env.ENABLE_LIVE_DISCOVERY ? await service.interfaces() : { supported: false, interfaces: [] };
    send(res, { ...config, enabled: env.ENABLE_LIVE_DISCOVERY, packetCapture: env.LIVE_ALLOW_PACKET_CAPTURE && service.captureAvailable(),
      retentionDays: env.LIVE_RETENTION_DAYS });
  });
  router.get('/live/sessions', async (req, res) => {
    const query = listQuery.parse(req.query);
    send(res, await listSessions(user(res), query.page, Math.min(query.limit, 100)));
  });
  router.post('/live/sessions', async (req, res) => {
    createLimit(req);
    if (!env.ENABLE_LIVE_DISCOVERY) throw new HttpError(403, 'MONITORING_DISABLED', 'Live monitoring is disabled in local configuration.');
    const config = liveConfigSchema.parse(req.body);
    if (config.packets && !env.LIVE_ALLOW_PACKET_CAPTURE) throw new HttpError(403, 'PACKETS_DISABLED', 'Passive packet capture is disabled in local configuration.');
    send(res, await service.start(user(res), config), 201);
  });
  router.get('/live/sessions/:id', async (req, res) => {
    const { minutes, end } = range.parse(req.query);
    send(res, await service.data(user(res), id.parse(req.params.id), minutes, end));
  });
  router.post('/live/sessions/:id/control', async (req, res) => {
    controlLimit(req);
    const { action } = z.object({ action: z.enum(['pause', 'resume', 'stop']) }).strict().parse(req.body);
    send(res, await service.control(user(res), id.parse(req.params.id), action));
  });
  router.patch('/live/sessions/:id/devices/:deviceId', async (req, res) => {
    controlLimit(req);
    const deviceId = z.string().regex(/^[\w-]{1,80}$/).parse(req.params.deviceId);
    send(res, await service.updateAnnotation(user(res), id.parse(req.params.id), deviceId, deviceAnnotationSchema.parse(req.body)));
  });
  router.post('/live/sessions/:id/inventory', async (req, res) => {
    controlLimit(req);
    send(res, await service.importInventory(user(res), id.parse(req.params.id), inventorySchema.parse(req.body)));
  });
  router.get('/live/sessions/:id/stream', async (req, res) => {
    const session = id.parse(req.params.id);
    const scope = user(res);
    range.parse(req.query);
    const initial = await service.state(scope, session);
    res.set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    let closed = false;
    let writing = false;
    const write = (data: typeof initial) => res.write(`data: ${JSON.stringify(data)}\n\n`);
    write(initial);
    if (!['running', 'paused'].includes(initial.status)) { res.end(); return; }
    const release = service.subscribe(scope, session, () => {
      if (closed || writing) return;
      writing = true;
      void service.state(scope, session).then(data => {
        if (closed) return;
        write(data);
        if (!['running', 'paused'].includes(data.status)) res.end();
      }).catch(() => { res.end(); }).finally(() => { writing = false; });
    });
    const heartbeat = setInterval(() => { if (!closed) res.write(': heartbeat\n\n'); }, 15000);
    const deadline = setTimeout(() => res.end(), 4 * 60000);
    res.once('close', () => { closed = true; release(); clearInterval(heartbeat); clearTimeout(deadline); });
  });
  router.post('/live/sessions/:id/ask', async (req, res) => {
    const values = z.object({ question: z.string().trim().min(3).max(280), minutes, end: timeQuery.optional(), offsetMinutes: z.number().int().min(-840).max(840).default(0) }).strict().parse(req.body);
    const window = questionWindow(values.question, Date.now(), values.minutes, values.offsetMinutes);
    send(res, answer(values.question, await service.data(user(res), id.parse(req.params.id), window.minutes, window.end ?? values.end)));
  });
  router.get('/live/sessions/:id/export', async (req, res) => {
    const request = exportQuery.parse(req.query);
    const data = await service.data(user(res), id.parse(req.params.id), request.minutes, request.end);
    if (request.format === 'json') { res.attachment('netscope-monitoring.json').json(data); return; }
    if (request.format === 'html') { res.attachment('netscope-monitoring.html').type('text/html').send(liveHtml(data)); return; }
    res.attachment(`netscope-monitoring-${request.category}.csv`).type('text/csv').send(liveCsv(data, request.category));
  });
  return router;
}
export const liveRouter = createLiveRouter();
