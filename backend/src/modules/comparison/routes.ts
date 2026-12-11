import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { protocols } from '@netscope/shared';
import type { Comparison } from '@netscope/shared';
import { id, listQuery, missing, page, send, user } from '../../http.js';
import { analysis, Comparisons, owned, publicCapture, withCaptures } from '../../storage.js';

export const comparisonRouter = Router();
comparisonRouter.post('/comparisons', async (req, res) => {
  const { captureA, captureB } = z.object({ captureA: id, captureB: id }).refine(x => x.captureA !== x.captureB, 'Select two different captures').parse(req.body);
  const owner = user(res);
  const value = await withCaptures([captureA, captureB], async () => {
    const [left, right] = await Promise.all([owned(captureA, owner), owned(captureB, owner)]);
    const [a, b] = await Promise.all([analysis(left), analysis(right)]);
    const leftHosts = new Set(a.hosts.map(h => h.ip));
    const rightHosts = new Set(b.hosts.map(h => h.ip));
    const delta = { packets: b.stats.packets - a.stats.packets, bytes: b.stats.bytes - a.stats.bytes, flows: b.stats.flows - a.stats.flows, hosts: b.stats.hosts - a.stats.hosts, findings: b.stats.findings - a.stats.findings };
    const protocolChanges = protocols.map(name => {
      const before = a.protocols.filter(p => p.name === name).reduce((sum, p) => sum + p.packets, 0);
      const after = b.protocols.filter(p => p.name === name).reduce((sum, p) => sum + p.packets, 0);
      return { name, before, after, delta: after - before };
    }).filter(p => p.before || p.after);
    const beforeKinds = new Set(a.findings.map(f => f.type));
    const notable = [...new Set(b.findings.filter(f => !beforeKinds.has(f.type)).map(f => `Only capture B recorded “${f.title}”.`))];
    if (a.stats.duration && b.stats.duration) {
      const ratio = (b.stats.packets / b.stats.duration) / (a.stats.packets / a.stats.duration);
      if (ratio > 2 || ratio < 0.5) notable.push(`Capture B’s packet rate was ${ratio.toFixed(2)}× capture A’s rate.`);
    }
    const value: Comparison = { id: randomUUID(), captureA: publicCapture(left), captureB: publicCapture(right), newHosts: [...rightHosts].filter(h => !leftHosts.has(h)), missingHosts: [...leftHosts].filter(h => !rightHosts.has(h)), delta, protocolChanges, notable };
    await Comparisons.create({ id: value.id, owner, left: captureA, right: captureB, value });
    return value;
  });
  send(res, value, 201);
});
comparisonRouter.get('/comparisons/:id', async (req, res) => {
  const q = listQuery.parse(req.query);
  const result = await Comparisons.findOne({ id: id.parse(req.params.id), owner: user(res) }).lean();
  if (!result) throw missing('Comparison');
  const { newHosts, missingHosts, ...value } = result.value;
  send(res, { ...value, newHosts: page(newHosts, q), missingHosts: page(missingHosts, q) });
});
