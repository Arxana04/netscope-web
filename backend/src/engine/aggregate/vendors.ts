import { open } from 'node:fs/promises';

type VendorLookup = (mac: string) => string | undefined;
export async function loadVendorLookup(path: string): Promise<VendorLookup> {
  const file = await open(path, 'r');
  try {
    const limit = 8 * 1024 * 1024;
    const { size } = await file.stat();
    if (size > limit) throw new Error('MAC vendor map exceeds the 8 MB limit');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new Error('MAC vendor map changed while reading');
    const content: unknown = JSON.parse(bytes.toString('utf8', 0, offset));
    if (!content || typeof content !== 'object' || Array.isArray(content)) throw new Error('MAC vendor map must be a JSON object');
    const registry = new Map<string, string>();
    for (const [prefix, value] of Object.entries(content)) {
      if (!/^(?:[0-9a-f]{6}|[0-9a-f]{7}|[0-9a-f]{9})$/i.test(prefix) || typeof value !== 'string' || !value.trim() || value.length > 160) {
        throw new Error('MAC vendor map contains an invalid prefix or vendor name');
      }
      registry.set(prefix.toLowerCase(), value.trim());
    }
    return mac => {
      if (Number.parseInt(mac.slice(0, 2), 16) & 2) return;
      const normalized = mac.replaceAll(':', '').toLowerCase();
      return registry.get(normalized.slice(0, 9)) ?? registry.get(normalized.slice(0, 7)) ?? registry.get(normalized.slice(0, 6));
    };
  } finally { await file.close(); }
}
