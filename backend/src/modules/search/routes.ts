import { Router } from 'express';
import { z } from 'zod';
import type { SearchHit } from '@netscope/shared';
import { id, page, pagination, send, textQuery, user } from '../../http.js';
import { analysis, owned } from '../../storage.js';

export const searchRouter = Router();
searchRouter.get('/captures/:id/search', async (req, res) => {
  const q = z.object({ ...pagination, q: textQuery }).parse(req.query);
  const data = await analysis(await owned(id.parse(req.params.id), user(res)));
  const query = q.q.toLowerCase();
  const hits: SearchHit[] = [];
  const add = (kind: SearchHit['kind'], id: string, label: string, detail: string) => {
    if (`${label} ${detail}`.toLowerCase().includes(query)) hits.push({ kind, id, label, detail });
  };
  for (const host of data.hosts) add('host', host.id, host.ip, host.hostname ?? host.category);
  for (const finding of data.findings) add('finding', finding.id, finding.title, `${finding.severity} · ${finding.description}`);
  for (const name of new Set(data.protocols.map(p => p.name))) add('protocol', name, name, 'Protocol');
  const domains = new Set(data.dns.map(d => d.domain));
  const tls = new Set(data.tls.map(a => a.value));
  for (const domain of new Set([...domains, ...tls, ...data.http.map(a => a.value)])) {
    add('domain', domain, domain, domains.has(domain) ? 'DNS domain' : tls.has(domain) ? 'TLS hostname' : 'HTTP hostname');
  }
  for (const flow of data.flows) add('flow', flow.id, `${flow.src}${flow.srcPort === undefined ? '' : `:${flow.srcPort}`} → ${flow.dst}${flow.dstPort === undefined ? '' : `:${flow.dstPort}`}`, flow.protocol);
  send(res, page(hits, q));
});
