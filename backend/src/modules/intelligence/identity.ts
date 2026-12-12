import { deviceKindSchema, identityEvidenceSchema, identityVersion } from '@netscope/shared';
import type { DeviceIdentity, EvidenceInput, IdentityClaim, IdentityConfidence, IdentityEvidence } from '@netscope/shared';

const cap = 48;
const strength = { observation: 1, heuristic: 2, advertised: 3, system: 4 };
const evidenceKey = (e: EvidenceInput) => [e.source, e.field, e.value.toLowerCase()].join('\0');
export function addEvidence(values: IdentityEvidence[], observations: EvidenceInput[], at: number) {
  if (!observations.length) return values;
  const existing = new Map(values.map(row => [evidenceKey(row), row]));
  for (const item of observations) {
    const key = evidenceKey(item);
    const row = existing.get(key);
    const evidence = row && strength[row.basis] > strength[item.basis] ? row : item;
    const parsed = identityEvidenceSchema.safeParse({ ...evidence, firstSeen: Math.min(at, row?.firstSeen ?? at), lastSeen: Math.max(at, row?.lastSeen ?? at) });
    if (parsed.success) existing.set(key, parsed.data);
  }
  return [...existing.values()].sort((a, b) => strength[b.basis] - strength[a.basis] || b.lastSeen - a.lastSeen).slice(0, cap);
}

function classify(values: IdentityEvidence[], field: IdentityEvidence['field'], accept = (_: IdentityEvidence) => true) {
  const candidates = new Map<string, { value: string; rows: IdentityEvidence[]; strength: number }>();
  for (const row of values.filter(value => value.field === field && accept(value))) {
    const key = row.value.toLowerCase();
    const item = candidates.get(key) ?? { value: row.value, rows: [], strength: 0 };
    item.rows.push(row);
    item.strength = Math.max(item.strength, strength[row.basis]);
    candidates.set(key, item);
  }
  const ranked = [...candidates.values()].sort((a, b) => b.strength - a.strength || b.rows.length - a.rows.length);
  const first = ranked[0];
  const conflicts = ranked.length > 1 ? { field, values: ranked.map(value => value.value) } : undefined;
  if (!first || ranked[1]?.strength === first.strength) return { conflicts };
  const sources = [...new Set(first.rows.map(row => row.source))];
  const confidence: IdentityConfidence = first.strength === 4 ? 'verified'
    : first.strength === 3 && !conflicts ? 'high'
    : first.strength === 3 || (sources.length > 1 && !conflicts) ? 'moderate' : 'low';
  const claim: IdentityClaim = { value: first.value, confidence, sources };
  return { claim, conflicts };
}

export const bestHostname = (evidence: IdentityEvidence[]) => classify(evidence, 'hostname').claim?.value;

export function identify(evidence: IdentityEvidence[]): DeviceIdentity {
  const kind = classify(evidence, 'kind', row => deviceKindSchema.safeParse(row.value).success && row.value !== 'unknown');
  const maker = classify(evidence, 'manufacturer');
  const family = classify(evidence, 'family');
  const model = classify(evidence, 'model', row => row.basis === 'advertised' || row.basis === 'system');
  const os = classify(evidence, 'os');
  const conflicts = [kind, maker, family, model, os, classify(evidence, 'hostname')].flatMap(row => row.conflicts ?? []);
  const identityFields = new Set(['kind', 'manufacturer', 'family', 'model', 'os']);
  const verified = evidence.filter(row => identityFields.has(row.field) && (row.basis === 'system' || row.basis === 'advertised'));
  return {
    version: identityVersion,
    classification: deviceKindSchema.safeParse(kind.claim?.value).data ?? 'unknown',
    confidence: kind.claim?.confidence ?? 'unknown', manufacturer: maker.claim, family: family.claim, model: model.claim,
    operatingSystem: os.claim, sources: [...new Set(evidence.map(row => row.source))],
    evidence, conflicts, lastVerifiedAt: verified.length ? Math.max(...verified.map(row => row.lastSeen)) : null,
  };
}

export function advertisedService(source: 'mdns' | 'ssdp', service: string): EvidenceInput[] {
  const values: EvidenceInput[] = [{ source, field: 'service', value: service, basis: 'advertised' }];
  const type = service.toLowerCase();
  const kind = /^(?:_ipp|_ipps|_printer)\._tcp$/.test(type) ? 'printer'
    : /^urn:schemas-upnp-org:device:internetgatewaydevice:\d+$/.test(type) ? 'router'
    : /^urn:schemas-upnp-org:device:digitalsecuritycamera:\d+$/.test(type) ? 'camera' : undefined;
  if (kind) values.push({ source, field: 'kind', value: kind, basis: 'heuristic', detail: `Advertised service type ${service}`.slice(0, 240) });
  return values;
}
