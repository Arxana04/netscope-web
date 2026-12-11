import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { id, listQuery, missing, page, send, slug, timeQuery, user } from '../../http.js';
import { analysis, Bookmarks, owned, withCaptures } from '../../storage.js';

export const bookmarkRouter = Router();
const bookmark = z.object({ label: z.string().trim().min(1).max(120), time: timeQuery.optional(), host: slug.optional(), finding: slug.optional() })
  .refine(value => value.time !== undefined || value.host || value.finding, 'Choose a time, host, or finding.');
bookmarkRouter.get('/captures/:id/bookmarks', async (req, res) => {
  const q = listQuery.parse(req.query);
  const capture = await owned(id.parse(req.params.id), user(res));
  const rows = await Bookmarks.find({ captureId: capture.id }).sort({ 'value.createdAt': -1 }).lean();
  send(res, page(rows.map(doc => doc.value), q));
});
bookmarkRouter.post('/captures/:id/bookmarks', async (req, res) => {
  const captureId = id.parse(req.params.id);
  const input = bookmark.parse(req.body);
  const value = await withCaptures([captureId], async () => {
    const data = await analysis(await owned(captureId, user(res)));
    if (input.host && !data.hosts.some(h => h.id === input.host)) throw missing('Host');
    if (input.finding && !data.findings.some(f => f.id === input.finding)) throw missing('Finding');
    const value = { ...input, id: randomUUID(), createdAt: Date.now() };
    await Bookmarks.create({ captureId, value });
    return value;
  });
  send(res, value, 201);
});
bookmarkRouter.delete('/captures/:id/bookmarks/:bookmarkId', async (req, res) => {
  const params = z.object({ id, bookmarkId: id }).parse(req.params);
  await owned(params.id, user(res));
  const row = await Bookmarks.deleteOne({ captureId: params.id, 'value.id': params.bookmarkId });
  if (!row.deletedCount) throw missing('Bookmark');
  res.sendStatus(204);
});
