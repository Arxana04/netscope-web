import type { Metadata } from '@netscope/shared';
import { parsePcap } from './pcap.js';
import { parsePcapng } from './pcapng.js';
import { magic, withReader } from './reader.js';
import type { EmitPacket } from './reader.js';

export function parseCapture(path: string, emit: EmitPacket) {
  return withReader(path, async (reader) => {
    const first = await reader.read(4);
    const header = magic(first);
    const metadata: Metadata = { format: header.format, endian: [], version: [], interfaces: [], comments: [], packetsWithoutTimestamp: 0, unsupportedPackets: 0, capturedBytes: 0, unknownOptions: 0 };
    const onPacket: EmitPacket = (packet, offset) => {
      metadata.packetsWithoutTimestamp += Number(packet.ts === null);
      metadata.capturedBytes += packet.bytes.length;
      emit(packet, offset / reader.size);
    };
    if (header.format === 'pcap') await parsePcap(reader, metadata, header.endian, header.resolution, onPacket);
    else await parsePcapng(reader, metadata, first, onPacket);
    return metadata;
  });
}
