import { Router } from 'express';
import { z } from 'zod';
import { id, inWindow, listQuery, missing, page, pagination, send, slug, user, windowQuery } from '../../http.js';
import { analysis, listOwned, owned } from '../../storage.js';
import { overview, rebin } from '../captures/service.js';
import { findingQuery, filterFindings } from '../findings/routes.js';
import { filterFlows, flowQuery } from '../flows/routes.js';

export const hermesRouter = Router();
hermesRouter.get('/hermes/list_captures', async (req, res) => {
  const q = listQuery.parse(req.query);
  send(res, await listOwned(user(res), q.page, q.limit));
});
hermesRouter.get('/hermes/get_capture_overview', async (req, res) => send(res, await overview(id.parse(req.query.captureId), user(res))));
hermesRouter.get('/hermes/list_findings', async (req, res) => {
  const q = findingQuery.extend({ captureId: id }).parse(req.query);
  send(res, page(filterFindings((await analysis(await owned(q.captureId, user(res)))).findings, q), q));
});
hermesRouter.get('/hermes/explain_finding', async (req, res) => {
  const q = z.object({ captureId: id, findingId: slug }).parse(req.query);
  const row = (await analysis(await owned(q.captureId, user(res)))).findings.find(f => f.id === q.findingId);
  if (!row) throw missing('Finding');
  send(res, row);
});
hermesRouter.get('/hermes/get_host', async (req, res) => {
  const q = z.object({ captureId: id, hostId: slug }).parse(req.query);
  const data = await analysis(await owned(q.captureId, user(res)));
  const host = data.hosts.find(h => h.id === q.hostId);
  if (!host) throw missing('Host');
  send(res, { host, findings: data.findings.filter(f => f.src === host.ip || f.dst === host.ip).slice(0, 20) });
});
hermesRouter.get('/hermes/query_flows', async (req, res) => {
  const q = flowQuery.extend({ captureId: id }).parse(req.query);
  send(res, page(filterFlows((await analysis(await owned(q.captureId, user(res)))).flows, q), q));
});
hermesRouter.get('/hermes/get_dns_activity', async (req, res) => {
  const q = z.object({ ...pagination, captureId: id, domain: slug.optional() }).parse(req.query);
  const rows = (await analysis(await owned(q.captureId, user(res)))).dns;
  send(res, page(rows.filter(r => !q.domain || r.domain.includes(q.domain.toLowerCase())), q));
});
hermesRouter.get('/hermes/get_timeline_window', async (req, res) => {
  const q = windowQuery.extend({ captureId: id, bucket: z.coerce.number().int().min(1).max(86400).default(1) }).parse(req.query);
  const data = await analysis(await owned(q.captureId, user(res)));
  const bucketMs = Math.ceil(q.bucket * 1000 / data.bucketMs) * data.bucketMs;
  send(res, { ...page(rebin(data, bucketMs).filter(b => inWindow(b.ts, q.from === undefined ? undefined : q.from - bucketMs + 1, q.to)), q), bucketMs });
});
hermesRouter.get('/hermes/generate_report', async (req, res) => {
  const q = z.object({ ...pagination, captureId: id }).parse(req.query);
  const data = await overview(q.captureId, user(res));
  const full = await analysis(await owned(q.captureId, user(res)));
  send(res, { ...data, findings: page(full.findings, q), payloadIncluded: false });
});
