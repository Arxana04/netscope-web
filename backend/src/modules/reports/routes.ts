import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { writeFile } from 'node:fs/promises';
import { id, missing, send, user } from '../../http.js';
import { analysis, owned, pathFor, publicCapture, Reports, withCaptures } from '../../storage.js';
import { overview } from '../captures/service.js';
import { renderReport } from './html.js';

export const reportRouter = Router();
reportRouter.post('/captures/:id/reports', async (req, res) => {
  const captureId = id.parse(req.params.id);
  const reportId = await withCaptures([captureId], async () => {
    const capture = await owned(captureId, user(res));
    const [data, full] = await Promise.all([overview(captureId, user(res)), analysis(capture)]);
    const reportId = randomUUID();
    const { hosts, findings } = full;
    await writeFile(pathFor(captureId, `${reportId}.html`), renderReport({ ...data, topHosts: hosts.slice(0, 25), findings }), { mode: 0o600 });
    await Reports.create({ id: reportId, captureId });
    return reportId;
  });
  send(res, { id: reportId, download: `/api/v1/reports/${reportId}/download` }, 201);
});
reportRouter.get('/reports/:id/download', async (req, res) => {
  const report = await Reports.findOne({ id: id.parse(req.params.id) }).lean();
  if (!report) throw missing('Report');
  await owned(report.captureId, user(res));
  res.download(pathFor(report.captureId, `${report.id}.html`), 'netscope-report.html');
});
reportRouter.get('/captures/:id/export.json', async (req, res) => {
  const capture = await owned(id.parse(req.params.id), user(res));
  const data = await analysis(capture);
  res.attachment('netscope-analysis.json').json({ capture: publicCapture(capture), ...data });
});
