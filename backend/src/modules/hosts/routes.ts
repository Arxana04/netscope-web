import { Router } from 'express';
import { z } from 'zod';
import { hostCategories } from '@netscope/shared';
import { id, missing, page, pagination, send, slug, user } from '../../http.js';
import { analysis, owned } from '../../storage.js';

export const hostRouter = Router();
const params = z.object({ id, hostId: slug });
const query = z.object({ ...pagination, category: z.enum(hostCategories).optional(), suspicious: z.enum(['true', 'false']).optional(), q: z.string().max(160).optional() });

hostRouter.get('/captures/:id/hosts', async (req, res) => {
  const filters = query.parse(req.query);
  const data = await analysis(await owned(id.parse(req.params.id), user(res)));
  const q = filters.q?.toLowerCase() ?? '';
  const rows = data.hosts.filter(h => (!filters.category || h.category === filters.category) &&
    (filters.suspicious === undefined || h.suspicious === (filters.suspicious === 'true')) &&
    (!q || [h.ip, h.hostname, h.mac].some(value => value?.toLowerCase().includes(q))));
  send(res, page(rows, filters));
});

hostRouter.get(['/captures/:id/hosts/:hostId', '/captures/:id/hosts/:hostId/profile'], async (req, res) => {
  const { id, hostId } = params.parse(req.params);
  const data = await analysis(await owned(id, user(res)));
  const host = data.hosts.find(h => h.id === hostId);
  if (!host) throw missing('Host');
  if (!req.path.endsWith('/profile')) { send(res, host); return; }
  const flows = data.flows.filter(f => f.src === host.ip || f.dst === host.ip);
  const protocols = [...new Set(flows.map(f => f.protocol))].map(name => ({
    name, packets: flows.filter(f => f.protocol === name).reduce((sum, f) => sum + f.packets, 0),
  }));
  send(res, { host, protocols, topFlows: flows.slice(0, 12), findings: data.findings.filter(f => f.src === host.ip || f.dst === host.ip).slice(0, 15) });
});
