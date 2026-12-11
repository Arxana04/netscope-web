export function tlsServerName(b: Buffer) {
  if (b.length < 44 || b[0] !== 22 || b[1] !== 3 || b[5] !== 1) return;
  const end = 9 + b.readUIntBE(6, 3);
  if (end > b.length || end > 5 + b.readUInt16BE(3) || end < 44) return;
  let at = 44 + b[43]!;
  if (at + 2 > end) return;
  at += 2 + b.readUInt16BE(at);
  if (at + 1 > end) return;
  at += 1 + b[at]!;
  if (at + 2 > end) return;
  const extensionsEnd = at + 2 + b.readUInt16BE(at);
  if (extensionsEnd > end) return;
  for (at += 2; at + 4 <= extensionsEnd;) {
    const type = b.readUInt16BE(at);
    const extEnd = at + 4 + b.readUInt16BE(at + 2);
    at += 4;
    if (extEnd > extensionsEnd) return;
    if (type === 0 && at + 2 <= extEnd) {
      const namesEnd = at + 2 + b.readUInt16BE(at);
      if (namesEnd !== extEnd) return;
      for (at += 2; at + 3 <= namesEnd;) {
        const kind = b[at]!;
        const size = b.readUInt16BE(at + 1);
        at += 3;
        if (at + size > namesEnd) return;
        if (kind === 0 && size <= 253) {
          const value = b.toString('latin1', at, at + size);
          return /^[\w.-]+$/.test(value) ? value : undefined;
        }
        at += size;
      }
    }
    at = extEnd;
  }
}

export function httpMetadata(b: Buffer) {
  if (b.length < 12) return;
  const text = b.toString('latin1', 0, 8192);
  if (!/^(GET|POST|HEAD|PUT|DELETE|OPTIONS|CONNECT|PATCH|TRACE) [^\r\n]+ HTTP\/1\.[01]\r?\n/.test(text)) return;
  const end = text.indexOf('\r\n\r\n');
  const headers = end >= 0 ? text.slice(0, end) : text.slice(0, text.lastIndexOf('\n'));
  return {
    host: /^host:[ \t]*([^\r\n]{1,253})\r?$/im.exec(headers)?.[1]?.trim(),
    basic: /^(?:proxy-)?authorization:[ \t]*basic[ \t]/im.test(headers),
  };
}

export function sshBanner(b: Buffer) {
  if (b.length < 8 || b.toString('ascii', 0, 4) !== 'SSH-') return;
  const text = b.toString('latin1', 0, 256);
  return /^SSH-[12]\.\d+-[^\r\n]+(?=\r?\n)/.exec(text)?.[0];
}
