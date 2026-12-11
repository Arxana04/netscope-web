import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { copyFile, chmod, mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Worker } from 'node:worker_threads';
import { EventEmitter } from 'node:events';
import busboy from 'busboy';
import type { Request } from 'express';
import type { Analysis, Capture, Overview, Severity } from '@netscope/shared';
import { env } from '../../env.js';
import { HttpError } from '../../http.js';
import { magic } from '../../engine/parser/reader.js';
import { analysis, Captures, clearDerived, folder, owned, pathFor, persist, publicCapture, purge, visible } from '../../storage.js';

export const events = new EventEmitter().setMaxListeners(0);
const queue: string[] = [];
let active: string | undefined;
const notify = async (id: string): Promise<void> => {
  const capture = await Captures.findOne({ id }).lean();
  if (capture) events.emit(id, publicCapture(capture));
};
export async function recover() {
  const rows = await Captures.find({}).lean();
  for (const row of rows) {
    if (row.deleting) await purge(row.id);
    else if (row.status === 'uploaded' || row.status === 'processing') enqueue(row.id);
  }
}
function enqueue(id: string) {
  queue.push(id);
  if (!active) void runNext();
}
async function runNext() {
  const id = queue.shift();
  if (!id) { active = undefined; return; }
  active = id;
  const output = pathFor(id, 'analysis.tmp');
  try {
    await Captures.updateOne({ id }, { status: 'processing', progress: 1, stage: 'Reading capture' });
    await notify(id);
    await new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('../../engine/worker.js', import.meta.url), {
        workerData: { path: pathFor(id, 'capture.bin'), output, vendorFile: env.MAC_VENDOR_FILE, maxPackets: env.MAX_CAPTURE_PACKETS, thresholds: env.DETECTION_OVERRIDES },
        resourceLimits: { maxOldGenerationSizeMb: 420, maxYoungGenerationSizeMb: 24 },
      });
      let writes = Promise.resolve();
      let ending = false;
      const finish = (error?: Error) => {
        if (ending) return;
        ending = true;
        clearTimeout(timer);
        void worker.terminate();
        void writes.then(() => error ? reject(error) : resolve(), reject);
      };
      const timer = setTimeout(() => finish(new Error('Analysis exceeded the configured time limit')), env.ANALYSIS_TIMEOUT_MS);
      worker.on('message', (message: { progress?: number; stage?: string; done?: boolean; error?: string }) => {
        if (ending) return;
        if (message.error) finish(new Error(message.error));
        else if (message.done) finish();
        else if (message.progress !== undefined) {
          writes = writes.then(async () => {
            await Captures.updateOne({ id }, { progress: message.progress, stage: message.stage });
            await notify(id);
          });
          void writes.catch(finish);
        }
      });
      worker.once('error', finish);
      worker.once('exit', () => finish(new Error('Analysis worker stopped before finishing')));
    });
    await persist(id, JSON.parse(await readFile(output, 'utf8')) as Analysis);
  } catch (error) {
    try {
      await clearDerived(id);
      await rm(pathFor(id, 'index.json'), { force: true });
      await Captures.updateOne({ id }, { status: 'failed', stage: 'Analysis failed', error: error instanceof Error ? error.message.slice(0, 400) : 'Analysis failed' });
    } catch (storeError) { console.error('Unable to update capture status:', storeError); }
  } finally {
    await rm(output, { force: true }).catch(() => {});
    await notify(id).catch(() => {});
    void runNext();
  }
}

async function insert(id: string, owner: string, name: string, format: Capture['format'], size: number, demo = false) {
  const capture: Capture = { id, name, format, size, createdAt: Date.now(), status: 'uploaded', progress: 0, stage: 'Queued for analysis', demo };
  await Captures.create({ ...capture, owner });
  enqueue(id);
  return capture;
}

export async function uploadCapture(req: Request, owner: string) {
  if (queue.length >= 16) throw new HttpError(429, 'QUEUE_FULL', 'The local analysis queue is full.');
  const id = randomUUID();
  const directory = folder(id);
  const target = pathFor(id, 'capture.bin');
  const max = env.MAX_UPLOAD_MB * 1024 ** 2;
  let parser;
  try {
    parser = busboy({ headers: req.headers, limits: { files: 1, parts: 2, fields: 0, fileSize: max + 1 } });
  } catch { throw new HttpError(400, 'INVALID_UPLOAD', 'Send one capture using multipart field “file”.'); }
  await mkdir(directory, { mode: 0o700 });
  let operation: Promise<void> | undefined;
  let name = '';
  let tooLarge = false;
  let invalid = false;
  try {
    await new Promise<void>((resolve, reject) => {
      parser.on('file', (field, file, info) => {
        if (field !== 'file') { invalid = true; file.resume(); return; }
        name = (info.filename || 'capture').replace(/[\x00-\x1f\x7f/\\]/g, '_').slice(0, 160);
        file.once('limit', () => {
          tooLarge = true;
          req.unpipe(parser);
          req.resume();
          parser.destroy(new Error('Upload limit reached'));
        });
        operation = pipeline(file, createWriteStream(target, { flags: 'wx', mode: 0o600 }));
        void operation.catch(reject);
      });
      parser.on('filesLimit', () => { invalid = true; });
      parser.on('fieldsLimit', () => { invalid = true; });
      parser.on('partsLimit', () => { invalid = true; });
      const aborted = () => parser.destroy(new Error('Upload disconnected'));
      req.once('aborted', aborted);
      parser.once('error', reject);
      parser.once('close', () => {
        req.off('aborted', aborted);
        resolve();
      });
      req.pipe(parser);
    });
    await operation;
    if (invalid || !name || !operation) throw new HttpError(400, 'INVALID_UPLOAD', 'Send one capture using multipart field “file”.');
    const size = (await stat(target)).size;
    if (size > max) throw new HttpError(413, 'CAPTURE_TOO_LARGE', `Maximum upload size is ${env.MAX_UPLOAD_MB} MB.`);
    const handle = await open(target, 'r');
    let format: Capture['format'];
    try {
      const signature = Buffer.alloc(4);
      const { bytesRead } = await handle.read(signature);
      format = magic(signature.subarray(0, bytesRead)).format;
    } catch (error) { throw new HttpError(415, 'INVALID_CAPTURE', (error as Error).message); }
    finally { await handle.close(); }
    return await insert(id, owner, name, format, size);
  } catch (error) {
    if (!parser.destroyed) { req.unpipe(parser); req.resume(); parser.destroy(); }
    await operation?.catch(() => {});
    await rm(directory, { force: true, recursive: true });
    if (tooLarge) throw new HttpError(413, 'CAPTURE_TOO_LARGE', `Maximum upload size is ${env.MAX_UPLOAD_MB} MB.`);
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'INVALID_UPLOAD', 'The capture upload could not be read.');
  }
}

const sampleImports = new Map<string, Promise<Capture>>();
export function sampleCapture(owner: string): Promise<Capture> {
  const existing = sampleImports.get(owner);
  if (existing) return existing;
  const operation = (async () => {
    const found = await Captures.findOne({ owner, demo: true, deleting: visible() }).lean();
    if (found) return publicCapture(found);
    const id = randomUUID();
    const raw = pathFor(id, 'capture.bin');
    await mkdir(folder(id), { mode: 0o700 });
    try {
      await copyFile(new URL('../../../test-fixtures/office-network.pcap', import.meta.url), raw);
      await chmod(raw, 0o600);
      return await insert(id, owner, 'office-network.pcap', 'pcap', (await stat(raw)).size, true);
    } catch (error) { await rm(folder(id), { force: true, recursive: true }); throw error; }
  })();
  sampleImports.set(owner, operation);
  void operation.finally(() => sampleImports.delete(owner)).catch(() => {});
  return operation;
}

export async function overview(id: string, owner: string): Promise<Overview> {
  const capture = await owned(id, owner);
  const data = await analysis(capture);
  const severityCounts: Record<Severity, number> = { informational: 0, low: 0, medium: 0, high: 0, critical: 0 };
  for (const finding of data.findings) severityCounts[finding.severity]++;
  const bucketMs = Math.max(data.bucketMs, Math.ceil(data.stats.duration / 110 / data.bucketMs) * data.bucketMs);
  return { capture: publicCapture(capture), stats: data.stats, protocols: data.protocols,
    timeline: rebin(data, bucketMs, true), bucketMs, topHosts: data.hosts.slice(0, 8),
    findings: [...data.findings].sort((a, b) => (b.last ?? -Infinity) - (a.last ?? -Infinity)).slice(0, 5), severityCounts };
}

export function rebin(data: Omit<Analysis, 'index'>, bucketMs: number, fill = false) {
  const start = data.stats.first ?? 0;
  const at = (time: number) => start + Math.floor((time - start) / bucketMs) * bucketMs;
  const grouped = new Map<number, Analysis['timeline'][number]>();
  const get = (ts: number) => {
    const row = grouped.get(ts) ?? { ts, bytes: 0, packets: 0, findingIds: [], protocols: {} };
    grouped.set(ts, row);
    return row;
  };
  if (fill && data.stats.first !== null) for (let i = 0; i <= Math.floor(data.stats.duration / bucketMs); i++) get(start + i * bucketMs);
  for (const bucket of data.timeline) {
    const row = get(at(bucket.ts));
    row.bytes += bucket.bytes;
    row.packets += bucket.packets;
    for (const protocol of Object.keys(bucket.protocols) as Array<keyof typeof bucket.protocols>) {
      row.protocols[protocol] = (row.protocols[protocol] ?? 0) + (bucket.protocols[protocol] ?? 0);
    }
  }
  for (const finding of data.findings) if (finding.first !== null) get(at(finding.first)).findingIds.push(finding.id);
  return [...grouped.values()].sort((a, b) => a.ts - b.ts);
}

export function unqueue(id: string) {
  if (active === id) throw new HttpError(409, 'CAPTURE_BUSY', 'Wait for analysis to finish before deleting the capture.');
  const waiting = queue.indexOf(id);
  if (waiting >= 0) queue.splice(waiting, 1);
}
