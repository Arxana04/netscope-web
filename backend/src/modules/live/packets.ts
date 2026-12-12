import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import type { SensorHealth } from '@netscope/shared';
import { z } from 'zod';
import { classicHeader, classicRecord } from '../../engine/parser/pcap.js';
import { magic } from '../../engine/parser/reader.js';
import type { RawPacket } from '../../engine/parser/reader.js';
import { supportsLink } from '../../engine/parser/linktypes.js';
import { env } from '../../env.js';

const programs = ['/usr/sbin/tcpdump', '/usr/bin/tcpdump', '/sbin/tcpdump'];
const nonnegative = z.number().int().nonnegative().max(0xffffffff).nullable();
const sensorStats = z.object({
  version: z.literal(1), received: nonnegative, kernelDropped: nonnegative, interfaceDropped: nonnegative, queueDropped: nonnegative,
}).strict();
export const captureBackend = () => env.NETSCOPE_SENSOR_BIN ? 'NetScope Rust / libpcap' : 'tcpdump / libpcap';
export const unknownHealth = (state: SensorHealth['state'], detail?: string): SensorHealth => ({
  version: 1, state, detail, at: Date.now(), received: null, kernelDropped: null, interfaceDropped: null, queueDropped: null,
});
function program() {
  const candidates = env.NETSCOPE_SENSOR_BIN ? [env.NETSCOPE_SENSOR_BIN] : programs;
  return candidates.find(path => {
    try { accessSync(path, constants.X_OK); return true; }
    catch { return false; }
  });
}
export const captureAvailable = () => Boolean(program());
export async function readLivePackets(chunks: AsyncIterable<Buffer>, onStart: (supported: boolean) => void, emit: (p: RawPacket) => void) {
  let bytes: Buffer = Buffer.alloc(0);
  let offset = 0;
  let header: (ReturnType<typeof classicHeader> & { endian: 'little' | 'big'; resolution: number }) | undefined;
  for await (const chunk of chunks) {
    bytes = bytes.length ? Buffer.concat([bytes, chunk]) : chunk;
    if (!header) {
      if (bytes.length < 24) continue;
      const signature = magic(bytes);
      if (signature.format !== 'pcap') throw new Error('Live capture did not produce classic PCAP');
      header = { ...signature, ...classicHeader(bytes.subarray(4, 24), signature.endian) };
      offset = 24;
      bytes = bytes.subarray(24);
      const supported = supportsLink(header.linkType);
      onStart(supported);
      if (!supported) return;
    }
    let at = 0;
    while (at + 16 <= bytes.length) {
      const { length, ts, wireLength } = classicRecord(bytes.subarray(at, at + 16), header.endian, header.resolution, header.snaplen, offset + at);
      if (at + 16 + length > bytes.length) break;
      const end = at + 16 + length;
      emit({ ts, linkType: header.linkType, wireLength, bytes: bytes.subarray(at + 16, end) });
      at = end;
    }
    offset += at;
    bytes = bytes.subarray(at);
  }
  if (!header || bytes.length) throw new Error('Live packet source ended between records');
}
export function startPassiveCapture(name: string, onPacket: (packet: RawPacket) => void, status: (value: string) => void,
  health: (value: SensorHealth) => void = () => {}) {
  const native = Boolean(env.NETSCOPE_SENSOR_BIN);
  const binary = program();
  if (!binary) {
    const reason = native ? 'Configured NetScope sensor binary is unavailable or is not executable' : 'tcpdump is unavailable';
    status(reason);
    health(unknownHealth('unavailable', reason));
    return () => {};
  }
  health(unknownHealth('opening'));
  const args = native ? ['capture', name] : ['-n', '-p', '-U', '-s', '512', '-i', name, '-w', '-'];
  const process = spawn(binary, args, {
    stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: '/usr/bin:/usr/sbin:/bin:/sbin', LC_ALL: 'C' },
  });
  let stopped = false;
  let diagnostic = '';
  let lineBuffer = '';
  let started = false;
  let lastHealth = unknownHealth('opening');
  function report(state: SensorHealth['state'], detail?: string) {
    lastHealth = { ...lastHealth, state, detail, at: Date.now() };
    health(lastHealth);
  }
  function close() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    if (process.exitCode === null && process.signalCode === null) {
      process.kill('SIGTERM');
      const kill = setTimeout(() => {
        if (process.exitCode === null && process.signalCode === null) process.kill('SIGKILL');
      }, 1500);
      kill.unref();
      process.once('close', () => clearTimeout(kill));
    }
  }
  const timeout = setTimeout(() => {
    if (stopped || started) return;
    status('Packet source did not start in time');
    report('unavailable', 'Packet source did not start in time');
    close();
  }, 6500);
  timeout.unref();
  process.stderr.on('data', (data: Buffer) => {
    if (stopped) return;
    if (diagnostic.length < 4096) diagnostic += data.toString('utf8', 0, 4096 - diagnostic.length);
    if (!native) return;
    lineBuffer += data.toString('utf8');
    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop()!;
    if (lineBuffer.length > 1024) lineBuffer = '';
    for (const line of lines) {
      if (!line.startsWith('{') || line.length > 1024) continue;
      try {
        const parsed = sensorStats.safeParse(JSON.parse(line));
        if (parsed.success) {
          lastHealth = { ...parsed.data, state: started ? 'capturing' : 'opening', at: Date.now() };
          health(lastHealth);
        }
      } catch { /* ignore non-telemetry stderr */ }
    }
  });
  const fail = () => {
    if (stopped) return;
    const reason = /permission|not permitted|bpf|privilege/i.test(diagnostic)
      ? 'Packet capture permission unavailable' : 'Packet capture source stopped';
    status(reason);
    report('unavailable', reason);
    close();
  };
  process.once('error', fail);
  void readLivePackets(process.stdout, supported => {
    if (!supported) { status('Packet link type is unsupported'); report('unavailable', 'Packet link type is unsupported'); close(); return; }
    started = true;
    clearTimeout(timeout);
    status('Passive packet metadata');
    report('capturing');
  }, onPacket).then(fail, fail);
  return close;
}
