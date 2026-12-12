import type { Metadata } from '@netscope/shared';
import { maxPacket, numbers } from './reader.js';
import type { Reader, EmitPacket, Endian } from './reader.js';

export function classicHeader(h: Buffer, endian: Endian) {
  const { u16, u32 } = numbers(endian);
  const major = u16(h, 0);
  const minor = u16(h, 2);
  if (major !== 2 || minor !== 4) throw new Error(`Unsupported PCAP version ${major}.${minor}`);
  const snaplen = u32(h, 12);
  const linkType = u32(h, 16) & 0xffff;
  if (!snaplen) throw new Error('Invalid PCAP snapshot length');
  return { snaplen, linkType, version: `${major}.${minor}` };
}

export function classicRecord(record: Buffer, endian: Endian, resolution: number, snaplen: number, offset: number) {
  const { u32 } = numbers(endian);
  const fraction = u32(record, 4);
  const length = u32(record, 8);
  const wireLength = u32(record, 12);
  if (length > maxPacket || length > snaplen || length > wireLength || fraction >= Math.round(1 / resolution)) {
    throw new Error(`Invalid PCAP packet header at byte ${offset}`);
  }
  return { length, wireLength, ts: u32(record, 0) * 1000 + fraction * resolution * 1000 };
}

export async function parsePcap(reader: Reader, metadata: Metadata, endian: Endian, resolution: number, emit: EmitPacket) {
  const { snaplen, linkType, version } = classicHeader(await reader.read(20), endian);
  metadata.endian.push(endian);
  metadata.version.push(version);
  metadata.interfaces.push({ section: 0, id: 0, linkType, snaplen, resolution, timestampOffset: 0, comments: [] });
  while (reader.offset < reader.size) {
    const offset = reader.offset;
    const { length, wireLength, ts } = classicRecord(await reader.read(16), endian, resolution, snaplen, offset);
    const bytes = await reader.read(length);
    emit({ ts, wireLength, linkType, bytes }, reader.offset);
  }
}
