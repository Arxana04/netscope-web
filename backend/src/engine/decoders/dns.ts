import { ipv4Address, ipv6Address } from './network.js';

export function dnsName(bytes: Buffer, start: number) {
  const parts: string[] = [];
  let resume = -1;
  let at = start;
  let characters = 0;
  const seen = new Set<number>();
  for (let n = 0; at < bytes.length && n < 128; n++) {
    if (seen.has(at)) break;
    seen.add(at);
    const length = bytes[at++]!;
    if (!length) return { value: parts.join('.').toLowerCase(), next: resume < 0 ? at : resume };
    if ((length & 0xc0) === 0xc0) {
      if (at >= bytes.length) break;
      const target = ((length & 0x3f) << 8) | bytes[at++]!;
      if (target >= at - 2) break;
      if (resume < 0) resume = at;
      at = target;
      continue;
    }
    characters += length + 1;
    if (length > 63 || at + length > bytes.length || characters > 255) break;
    parts.push(bytes.toString('latin1', at, at + length).replace(/[^\x21-\x7e]/g, '�'));
    at += length;
  }
}

export function dns(payload: Buffer, framed = false) {
  if (framed && (payload.length < 2 || payload.readUInt16BE(0) > payload.length - 2)) return;
  const bytes = framed ? payload.subarray(2, 2 + payload.readUInt16BE(0)) : payload;
  if (bytes.length < 12) return;
  const questions = bytes.readUInt16BE(4);
  const records = bytes.readUInt16BE(6);
  if (!questions || questions > 32) return;
  let at = 12;
  const query = dnsName(bytes, at);
  if (!query || query.next + 4 > bytes.length) return;
  const type = bytes.readUInt16BE(query.next);
  for (let i = 0; i < questions; i++) {
    const question = dnsName(bytes, at);
    if (!question || question.next + 4 > bytes.length) return;
    at = question.next + 4;
  }
  const answers: string[] = [];
  for (let i = 0; i < Math.min(records, 24); i++) {
    const record = dnsName(bytes, at);
    if (!record || record.next + 10 > bytes.length) return;
    const len = bytes.readUInt16BE(record.next + 8);
    at = record.next + 10;
    if (at + len > bytes.length) return;
    const rr = bytes.readUInt16BE(record.next);
    if (rr === 1 && len === 4) answers.push(ipv4Address(bytes, at));
    if (rr === 28 && len === 16) answers.push(ipv6Address(bytes, at));
    if (rr === 5 || rr === 12 || rr === 2) {
      const alias = dnsName(bytes, at);
      if (alias && alias.next <= at + len) answers.push(alias.value);
    }
    at += len;
  }
  return { domain: query.value || '.', type, response: Boolean(bytes[2]! & 128), code: bytes[3]! & 15, answers };
}
