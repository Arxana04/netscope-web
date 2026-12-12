export type NetworkPacket = { src: string; dst: string; srcMac?: string; dstMac?: string; ipProtocol?: number; hopLimit?: number; payload: Buffer; arp?: boolean; arpIdentity?: boolean; fragmented?: boolean };

export const ipv4Address = (b: Buffer, p: number) => [...b.subarray(p, p + 4)].join('.');
export const macAddress = (b: Buffer, p: number) => b.subarray(p, p + 6).toString('hex').match(/../g)?.join(':') ?? '';
export function ipv6Address(b: Buffer, p: number) {
  const words = Array.from({ length: 8 }, (_, i) => b.readUInt16BE(p + 2 * i).toString(16));
  let best = 0;
  let start = -1;
  for (let i = 0; i < words.length;) {
    if (words[i] !== '0') { i++; continue; }
    const at = i;
    while (words[i] === '0') i++;
    if (i - at > best) { best = i - at; start = at; }
  }
  return best > 1 ? `${words.slice(0, start).join(':')}::${words.slice(start + best).join(':')}` : words.join(':');
}

export function ipv4(b: Buffer): NetworkPacket | undefined {
  if (b.length < 20 || b[0]! >> 4 !== 4) return;
  const header = (b[0]! & 15) * 4;
  const length = b.readUInt16BE(2);
  if (header < 20 || header > b.length || length < header) return;
  const fragment = b.readUInt16BE(6);
  return { src: ipv4Address(b, 12), dst: ipv4Address(b, 16), ipProtocol: b[9]!, hopLimit: b[8], payload: b.subarray(header, length), fragmented: Boolean(fragment & 0x1fff) };
}

export function ipv6(b: Buffer): NetworkPacket | undefined {
  if (b.length < 40 || b[0]! >> 4 !== 6) return;
  const end = Math.min(b.length, 40 + b.readUInt16BE(4));
  let protocol = b[6]!;
  let at = 40;
  let fragmented = false;
  for (let n = 0; n < 12 && [0, 43, 44, 51, 60].includes(protocol); n++) {
    if (at + 2 > end) return;
    let length = (b[at + 1]! + 1) * 8;
    if (protocol === 44) {
      length = 8;
      if (at + length > end) return;
      fragmented = Boolean(b.readUInt16BE(at + 2) & 0xfff8);
    } else if (protocol === 51) length = (b[at + 1]! + 2) * 4;
    if (at + length > end) return;
    protocol = b[at]!;
    at += length;
    if (fragmented) break;
  }
  return { src: ipv6Address(b, 8), dst: ipv6Address(b, 24), ipProtocol: protocol, hopLimit: b[7], payload: b.subarray(at, end), fragmented };
}

export function arp(b: Buffer): NetworkPacket | undefined {
  if (b.length < 28 || b.readUInt16BE(0) !== 1 || b.readUInt16BE(2) !== 0x800 || b[4] !== 6 || b[5] !== 4) return;
  const dstMac = macAddress(b, 18);
  const opcode = b.readUInt16BE(6);
  return { src: ipv4Address(b, 14), dst: ipv4Address(b, 24), srcMac: macAddress(b, 8), dstMac: dstMac === '00:00:00:00:00:00' ? undefined : dstMac,
    payload: b.subarray(28, 28), arp: true, arpIdentity: opcode === 1 || opcode === 2 };
}

export function ethernet(b: Buffer): NetworkPacket | undefined {
  if (b.length < 14) return;
  let type = b.readUInt16BE(12);
  let at = 14;
  for (let i = 0; i < 4 && [0x8100, 0x88a8, 0x9100].includes(type); i++) {
    if (at + 4 > b.length) return;
    type = b.readUInt16BE(at + 2);
    at += 4;
  }
  const payload = b.subarray(at);
  if (type === 0x806) {
    const packet = arp(payload);
    return packet && { ...packet, arpIdentity: packet.arpIdentity && packet.srcMac === macAddress(b, 6) };
  }
  const packet = type === 0x800 ? ipv4(payload) : type === 0x86dd ? ipv6(payload) : undefined;
  return packet && { ...packet, srcMac: macAddress(b, 6), dstMac: macAddress(b, 0) };
}
