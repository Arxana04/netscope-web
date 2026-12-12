import { deviceKindSchema } from '@netscope/shared';
import type { EvidenceInput } from '@netscope/shared';
import { z } from 'zod';
import { readLocalDataset } from '../../engine/aggregate/vendors.js';
import type { FingerprintProvider } from './registry.js';

const claim = z.string().trim().min(1).max(160);
const dataset = z.object({
  version: z.literal(1),
  entries: z.array(z.object({
    dhcpFingerprint: z.array(z.number().int().min(1).max(254)).min(1).max(64),
    dhcpVendor: claim,
    family: claim,
    classification: deviceKindSchema.optional(),
    operatingSystem: claim.optional(),
  }).strict()).max(30000),
}).strict();

export async function loadFingerbank(path: string): Promise<FingerprintProvider> {
  const { entries } = dataset.parse(JSON.parse(await readLocalDataset(path)));
  const matches = new Map<string, EvidenceInput[]>();
  for (const entry of entries) {
    const key = JSON.stringify([entry.dhcpFingerprint.join(','), entry.dhcpVendor]);
    const fields = matches.get(key) ?? [];
    const add = (field: EvidenceInput['field'], value: string) => {
      if (fields.some(row => row.field === field && row.value === value)) return;
      if (fields.length >= 12) throw new Error('Too many conflicting local Fingerbank entries for one signature');
      fields.push({ source: 'fingerbank', field, value, basis: 'heuristic', detail: 'Exact DHCP option order and vendor class in local Fingerbank crosswalk' });
    };
    add('family', entry.family);
    if (entry.classification) add('kind', entry.classification);
    if (entry.operatingSystem) add('os', entry.operatingSystem);
    matches.set(key, fields);
  }
  return fields => {
    const options = fields.find(row => row.field === 'dhcp-options')?.value;
    const vendor = fields.find(row => row.field === 'dhcp-vendor')?.value;
    return options && vendor ? matches.get(JSON.stringify([options, vendor])) ?? [] : [];
  };
}
