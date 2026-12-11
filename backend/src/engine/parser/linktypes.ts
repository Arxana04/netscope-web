import { ethernet, ipv4, ipv6 } from '../decoders/network.js';
import type { NetworkPacket } from '../decoders/network.js';

const raw = (bytes: Buffer) => bytes[0]! >> 4 === 4 ? ipv4(bytes) : ipv6(bytes);
const handlers = new Map<number, (bytes: Buffer) => NetworkPacket | undefined>([
  [1, ethernet], [101, raw], [228, ipv4], [229, ipv6],
]);
export const decodeLink = (type: number, bytes: Buffer) => handlers.get(type)?.(bytes);
