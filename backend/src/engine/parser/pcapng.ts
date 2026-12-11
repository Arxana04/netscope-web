import type { InterfaceInfo, Metadata } from '@netscope/shared';
import { maxBlock, maxPacket, numbers } from './reader.js';
import type { Reader, EmitPacket, Endian } from './reader.js';

const padded = (length: number) => Math.ceil(length / 4) * 4;
function options(block: Buffer, start: number, endian: Endian, apply: (code: number, value: Buffer) => void) {
  const { u16 } = numbers(endian);
  for (let at = start; at < block.length;) {
    if (at + 4 > block.length) throw new Error('Truncated PCAPNG option');
    const code = u16(block, at);
    const length = u16(block, at + 2);
    if (at + 4 + padded(length) > block.length) throw new Error('Invalid PCAPNG option length');
    if (code === 0) {
      if (length || at + 4 !== block.length) throw new Error('Invalid PCAPNG end-of-options');
      return;
    }
    apply(code, block.subarray(at + 4, at + 4 + length));
    at += 4 + padded(length);
  }
}
const storeText = (list: string[], value: Buffer) => {
  if (list.length < 128) list.push(value.toString('utf8', 0, 2048).replaceAll('\0', ''));
};

export async function parsePcapng(reader: Reader, metadata: Metadata, firstType: Buffer, emit: EmitPacket) {
  let type = firstType;
  let endian: Endian = 'little';
  let interfaces: InterfaceInfo[] = [];
  let section = -1;
  while (true) {
    const sizeBytes = await reader.read(4);
    const isSection = type.toString('hex') === '0a0d0d0a';
    let prelude = 0;
    if (isSection) {
      const bom = (await reader.read(4)).toString('hex');
      if (bom !== '4d3c2b1a' && bom !== '1a2b3c4d') throw new Error('Invalid PCAPNG byte-order magic');
      endian = bom === '4d3c2b1a' ? 'little' : 'big';
      prelude = 4;
    }
    const { u16, u32, i64 } = numbers(endian);
    const size = u32(sizeBytes, 0);
    if (size < 12 + prelude || size % 4 || size > maxBlock) throw new Error('Invalid PCAPNG block length');
    const content = await reader.read(size - 8 - prelude);
    if (u32(content, content.length - 4) !== size) throw new Error('PCAPNG block lengths do not match');
    const block = content.subarray(0, -4);
    if (isSection) {
      if (block.length < 12 || u16(block, 0) !== 1) throw new Error('Unsupported PCAPNG section');
      section++;
      if (section >= 256) throw new Error('PCAPNG section limit exceeded');
      interfaces = [];
      if (!metadata.endian.includes(endian)) metadata.endian.push(endian);
      const version = `${u16(block, 0)}.${u16(block, 2)}`;
      if (!metadata.version.includes(version)) metadata.version.push(version);
      options(block, 12, endian, (code, value) => {
        if (code === 1) storeText(metadata.comments, value);
        else metadata.unknownOptions++;
      });
    } else if (u32(type, 0) === 1) {
      if (block.length < 8 || metadata.interfaces.length >= 1024) throw new Error('Invalid PCAPNG interface block');
      const info: InterfaceInfo = { section, id: interfaces.length, linkType: u16(block, 0), snaplen: u32(block, 4), resolution: 1e-6, timestampOffset: 0, comments: [] };
      options(block, 8, endian, (code, value) => {
        if (code === 1 && info.comments.length < 4) storeText(info.comments, value.subarray(0, 512));
        else if (code === 2) info.name = value.toString('utf8', 0, 2048);
        else if (code === 3) info.description = value.toString('utf8', 0, 2048);
        else if (code === 9 && value.length === 1) {
          const exponent = value[0]!;
          info.resolution = (exponent & 128 ? 2 : 10) ** -(exponent & 127);
        } else if (code === 14 && value.length === 8) info.timestampOffset = Number(i64(value, 0));
        else metadata.unknownOptions++;
      });
      interfaces.push(info);
      metadata.interfaces.push(info);
    } else if (u32(type, 0) === 6 || u32(type, 0) === 3) {
      const enhanced = u32(type, 0) === 6;
      const header = enhanced ? 20 : 4;
      if (block.length < header) throw new Error('Truncated PCAPNG packet block');
      const info = interfaces[enhanced ? u32(block, 0) : 0];
      if (!info) throw new Error('PCAPNG packet references an unknown interface');
      const wireLength = u32(block, enhanced ? 16 : 0);
      const length = enhanced ? u32(block, 12) : Math.min(wireLength, info.snaplen || wireLength);
      if (length > maxPacket || length > wireLength || (info.snaplen && length > info.snaplen) || header + padded(length) > block.length) {
        throw new Error('Invalid PCAPNG packet data length');
      }
      let ts = null;
      if (enhanced) {
        ts = ((u32(block, 4) * 2 ** 32 + u32(block, 8)) * info.resolution + info.timestampOffset) * 1000;
        if (!Number.isFinite(ts) || Math.abs(ts) > 8.64e15) throw new Error('PCAPNG timestamp outside supported range');
        options(block, header + padded(length), endian, (code, value) => {
          if (code === 1) storeText(metadata.comments, value);
          else metadata.unknownOptions++;
        });
      } else if (header + padded(length) !== block.length) throw new Error('Invalid PCAPNG simple packet padding');
      emit({ ts, wireLength, linkType: info.linkType, bytes: block.subarray(header, header + length) }, reader.offset);
    }
    if (reader.offset === reader.size) return;
    type = await reader.read(4);
  }
}
