import { open } from 'node:fs/promises';

type VendorLookup = (mac: string) => string | undefined;
export async function readLocalDataset(path: string) {
  const file = await open(path, 'r');
  try {
    const limit = 8 * 1024 * 1024;
    const { size } = await file.stat();
    if (size > limit) throw new Error('Local dataset exceeds the 8 MB limit');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new Error('Local dataset changed while reading');
    return bytes.toString('utf8', 0, offset).replace(/^\uFEFF/, '');
  } finally { await file.close(); }
}

function* ieeeEntries(csv: string): Generator<[string, string]> {
  const records = csv.split(/\r?\n/);
  if (!records.shift()?.startsWith('Registry,Assignment,Organization Name,')) throw new Error('Expected an IEEE registry CSV header');
  for (const record of records) {
    if (!record.trim()) continue;
    const match = /^(MA-L|MA-M|MA-S),([0-9a-f]+),(?:"((?:[^"]|"")*)"|([^,]+)),/i.exec(record);
    if (!match) throw new Error('Invalid IEEE registry CSV row');
    yield [match[2]!, (match[3] ?? match[4] ?? '').replaceAll('""', '"')];
  }
}

export async function loadVendorLookup(path: string): Promise<VendorLookup> {
  const raw = await readLocalDataset(path);
  const json: unknown = raw.trimStart().startsWith('{') ? JSON.parse(raw) : undefined;
  const entries = json && typeof json === 'object' && !Array.isArray(json) ? Object.entries(json) : ieeeEntries(raw);
  const registry = new Map<string, string>();
  for (const [prefix, value] of entries) {
    if (!/^(?:[0-9a-f]{6}|[0-9a-f]{7}|[0-9a-f]{9})$/i.test(prefix) || typeof value !== 'string' || !value.trim() || value.length > 160) {
      throw new Error('MAC vendor map contains an invalid prefix or vendor name');
    }
    registry.set(prefix.toLowerCase(), value.trim());
  }
  return mac => {
    if (Number.parseInt(mac.slice(0, 2), 16) & 3) return;
    const normalized = mac.replaceAll(':', '').toLowerCase();
    return registry.get(normalized.slice(0, 9)) ?? registry.get(normalized.slice(0, 7)) ?? registry.get(normalized.slice(0, 6));
  };
}
