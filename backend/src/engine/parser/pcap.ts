import type { Metadata } from '@netscope/shared';
import { maxPacket, numbers } from './reader.js';
import type { Reader, EmitPacket, Endian } from './reader.js';

export async function parsePcap(reader: Reader, metadata: Metadata, endian: Endian, resolution: number, emit: EmitPacket) {
  const h = await reader.read(20);
  const { u16, u32 } = numbers(endian);
  const major = u16(h, 0);
  const minor = u16(h, 2);
  if (major !== 2 || minor !== 4) throw new Error(`Unsupported PCAP version ${major}.${minor}`);
  const snaplen = u32(h, 12);
  const linkType = u32(h, 16) & 0xffff;
  if (!snaplen) throw new Error('Invalid PCAP snapshot length');
  metadata.endian.push(endian);
  metadata.version.push(`${major}.${minor}`);
  metadata.interfaces.push({ section: 0, id: 0, linkType, snaplen, resolution, timestampOffset: 0, comments: [] });
  while (reader.offset < reader.size) {
    const record = await reader.read(16);
    const fraction = u32(record, 4);
    const length = u32(record, 8);
    const wireLength = u32(record, 12);
    if (length > maxPacket || length > snaplen || length > wireLength || fraction >= Math.round(1 / resolution)) {
      throw new Error(`Invalid PCAP packet header at byte ${reader.offset - 16}`);
    }
    const bytes = await reader.read(length);
    emit({ ts: u32(record, 0) * 1000 + fraction * resolution * 1000, wireLength, linkType, bytes }, reader.offset);
  }
}
