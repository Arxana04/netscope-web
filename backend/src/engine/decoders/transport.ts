export const flags = { fin: 1, syn: 2, rst: 4, psh: 8, ack: 16 };
export function tcp(bytes: Buffer) {
  if (bytes.length < 20) return;
  const header = (bytes[12]! >> 4) * 4;
  if (header < 20 || header > bytes.length) return;
  return { srcPort: bytes.readUInt16BE(0), dstPort: bytes.readUInt16BE(2), seq: bytes.readUInt32BE(4), ack: bytes.readUInt32BE(8), flags: bytes[13]!, payload: bytes.subarray(header) };
}
export function udp(bytes: Buffer) {
  if (bytes.length < 8 || bytes.readUInt16BE(4) < 8) return;
  return { srcPort: bytes.readUInt16BE(0), dstPort: bytes.readUInt16BE(2), payload: bytes.subarray(8, bytes.readUInt16BE(4)) };
}
export function icmp(bytes: Buffer) {
  if (bytes.length < 4) return;
  return { type: bytes[0]!, code: bytes[1]! };
}
