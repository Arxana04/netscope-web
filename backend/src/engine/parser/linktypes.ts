import { ethernet, ipv4, ipv6 } from '../decoders/network.js';
import type { NetworkPacket } from '../decoders/network.js';

const raw = (bytes: Buffer) => bytes[0]! >> 4 === 4 ? ipv4(bytes) : ipv6(bytes);
const loop = (bytes: Buffer) => bytes.length >= 4 ? raw(bytes.subarray(4)) : undefined;
const cooked = (bytes: Buffer, header: number, offset: number) => {
  if (bytes.length < header) return;
  const type = bytes.readUInt16BE(offset);
  return type === 0x800 ? ipv4(bytes.subarray(header)) : type === 0x86dd ? ipv6(bytes.subarray(header)) : undefined;
};
const handlers = new Map<number, (bytes: Buffer) => NetworkPacket | undefined>([
  [0, loop], [1, ethernet], [101, raw], [108, loop], [113, b => cooked(b, 16, 14)], [228, ipv4], [229, ipv6],
  [276, b => cooked(b, 20, 0)],
]);
export const supportsLink = (type: number) => handlers.has(type);
export const decodeLink = (type: number, bytes: Buffer) => handlers.get(type)?.(bytes);
