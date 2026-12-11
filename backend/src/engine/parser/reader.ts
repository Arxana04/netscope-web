import { open } from 'node:fs/promises';

const chunkSize = 256 * 1024;
export const maxPacket = 1024 * 1024;
export const maxBlock = 2 * 1024 * 1024;

export async function withReader<T>(path: string, task: (reader: Reader) => Promise<T>): Promise<T> {
  const handle = await open(path, 'r');
  try {
    const { size } = await handle.stat();
    let offset = 0;
    let start = 0;
    let buffer = Buffer.alloc(0);
    return await task({
      size,
      get offset() { return offset; },
      async read(length) {
        if (!Number.isSafeInteger(length) || length < 0 || length > maxBlock || offset + length > size) {
          throw new Error(`Invalid or truncated capture at byte ${offset} (requested ${length} bytes)`);
        }
        if (offset < start || offset + length > start + buffer.length) {
          start = offset;
          buffer = Buffer.allocUnsafe(Math.min(size - offset, Math.max(length, chunkSize)));
          let filled = 0;
          while (filled < buffer.length) {
            const { bytesRead } = await handle.read(buffer, filled, buffer.length - filled, start + filled);
            if (!bytesRead) throw new Error('Capture changed or ended during analysis');
            filled += bytesRead;
          }
        }
        const result = buffer.subarray(offset - start, offset - start + length);
        offset += length;
        return result;
      },
    });
  } finally {
    await handle.close();
  }
}
export type Reader = { size: number; readonly offset: number; read(length: number): Promise<Buffer> };
export type RawPacket = { ts: number | null; wireLength: number; linkType: number; bytes: Buffer };
export type EmitPacket = (packet: RawPacket, offset: number) => void;
export type Endian = 'little' | 'big';

const headers = new Map([
  ['d4c3b2a1', { format: 'pcap', endian: 'little', resolution: 1e-6 }],
  ['a1b2c3d4', { format: 'pcap', endian: 'big', resolution: 1e-6 }],
  ['4d3cb2a1', { format: 'pcap', endian: 'little', resolution: 1e-9 }],
  ['a1b23c4d', { format: 'pcap', endian: 'big', resolution: 1e-9 }],
  ['0a0d0d0a', { format: 'pcapng' }],
] as const);
type Magic = NonNullable<ReturnType<typeof headers.get>>;
export function magic(bytes: Buffer): Magic {
  const result = headers.get(bytes.subarray(0, 4).toString('hex') as Parameters<typeof headers.get>[0]);
  if (!result) throw new Error('Unsupported capture signature. Upload a PCAP or PCAPNG file.');
  return result;
}

export function numbers(endian: Endian) {
  return {
    u16: (value: Buffer, offset: number) => endian === 'little' ? value.readUInt16LE(offset) : value.readUInt16BE(offset),
    u32: (value: Buffer, offset: number) => endian === 'little' ? value.readUInt32LE(offset) : value.readUInt32BE(offset),
    i64: (value: Buffer, offset: number) => endian === 'little' ? value.readBigInt64LE(offset) : value.readBigInt64BE(offset),
  };
}
