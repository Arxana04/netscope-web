import mongoose, { Schema } from 'mongoose';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Analysis, Bookmark, Capture, Comparison, PacketIndex } from '@netscope/shared';
import { env } from './env.js';
import { missing, pending } from './http.js';

type CaptureDoc = Capture & { owner: string; summary?: Pick<Analysis, 'stats' | 'metadata' | 'bucketMs'>; deleting?: boolean };
const capture = new Schema<CaptureDoc>({
  id: { type: String, unique: true, required: true }, owner: { type: String, required: true },
  name: String, format: String, size: Number, createdAt: Number, status: String, progress: Number, stage: String,
  error: String, demo: Boolean, summary: Schema.Types.Mixed, deleting: Boolean,
}, { versionKey: false, minimize: false });
capture.index({ owner: 1, createdAt: -1 });
export const Captures = mongoose.model('Capture', capture);

export const visible = () => mongoose.trusted({ $ne: true });
export async function listOwned(owner: string, page: number, limit: number) {
  const filter = { owner, deleting: visible() };
  const [rows, total] = await Promise.all([
    Captures.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Captures.countDocuments(filter),
  ]);
  return { items: rows.map(publicCapture), total, page, limit };
}

const lists = ['hosts', 'flows', 'findings', 'timeline', 'lengths', 'protocols', 'dns', 'tls', 'http', 'ssh'] as const;
type ListKey = typeof lists[number];
type Entry = { captureId: string; position: number; value: unknown };
const entity = new Schema<Entry>({ captureId: { type: String, required: true }, position: Number, value: Schema.Types.Mixed }, { versionKey: false, minimize: false });
entity.index({ captureId: 1, position: 1 }, { unique: true });
const entityNames: Record<ListKey, string> = { hosts: 'hosts', flows: 'flows', findings: 'findings', timeline: 'timeline_buckets', lengths: 'length_histograms', protocols: 'protocol_stats', dns: 'dns_records', tls: 'tls_records', http: 'http_records', ssh: 'ssh_records' };
const makeEntity = (key: ListKey) => mongoose.model(`Entity_${key}`, entity, entityNames[key]);
const entities = new Map(lists.map(key => [key, makeEntity(key)]));

const bm = new Schema<{ captureId: string; value: Bookmark }>({ captureId: String, value: Schema.Types.Mixed }, { versionKey: false });
bm.index({ captureId: 1, 'value.id': 1 }, { unique: true });
export const Bookmarks = mongoose.model('Bookmark', bm);
type ComparisonDoc = { id: string; owner: string; left: string; right: string; value: Comparison };
const comparison = new Schema<ComparisonDoc>({ id: { type: String, unique: true }, owner: String, left: String, right: String, value: Schema.Types.Mixed }, { versionKey: false });
comparison.index({ left: 1 });
comparison.index({ right: 1 });
export const Comparisons = mongoose.model('Comparison', comparison);
const report = new Schema<{ id: string; captureId: string }>({ id: { type: String, unique: true }, captureId: { type: String, index: true } }, { versionKey: false });
export const Reports = mongoose.model('Report', report);

export async function connect() {
  mongoose.set('sanitizeFilter', true);
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 4000, directConnection: true, family: 4 });
  await mkdir(env.DATA_DIR, { recursive: true, mode: 0o700 });
  await Promise.all([Captures, Bookmarks, Comparisons, Reports, ...entities.values()].map(model => model.init()));
}
export const folder = (id: string) => join(env.DATA_DIR, id);
export const pathFor = (id: string, filename: string) => join(folder(id), filename);
export function publicCapture(row: CaptureDoc): Capture {
  const { id, name, format, size, createdAt, status, progress, stage, error, demo } = row;
  return { id, name, format, size, createdAt, status, progress, stage, error, demo };
}
export async function owned(id: string, owner: string) {
  const capture = await Captures.findOne({ id, owner }).lean();
  if (!capture || capture.deleting) throw missing('Capture');
  return capture;
}

export async function persist(id: string, analysis: Analysis) {
  await clearDerived(id);
  for (const key of lists) {
    const rows = analysis[key];
    for (let offset = 0; offset < rows.length; offset += 1500) {
      await entities.get(key)!.insertMany(rows.slice(offset, offset + 1500).map((value, i) => ({ captureId: id, position: offset + i, value })));
    }
  }
  await writeFile(pathFor(id, 'index.tmp'), JSON.stringify(analysis.index), { mode: 0o600 });
  await rename(pathFor(id, 'index.tmp'), pathFor(id, 'index.json'));
  const { stats, metadata, bucketMs } = analysis;
  await Captures.updateOne({ id }, { $set: { summary: { stats, metadata, bucketMs }, status: 'ready', stage: 'Analysis complete', progress: 100 }, $unset: { error: 1 } });
}
export async function clearDerived(id: string) {
  if (cache?.id === id) cache = undefined;
  await Promise.all([...entities.values()].map(model => model.deleteMany({ captureId: id })));
}

export async function purge(id: string) {
  await Promise.all([
    clearDerived(id), Bookmarks.deleteMany({ captureId: id }), Reports.deleteMany({ captureId: id }),
    Comparisons.deleteMany({ left: id }), Comparisons.deleteMany({ right: id }),
    rm(folder(id), { force: true, recursive: true }),
  ]);
  await Captures.deleteOne({ id });
}

type AnalysisData = Omit<Analysis, 'index'>;
let cache: { id: string; value: Promise<AnalysisData> } | undefined;
let packets: { id: string; value: Promise<PacketIndex[]> } | undefined;
export function analysis(capture: CaptureDoc): Promise<AnalysisData> {
  if (capture.status !== 'ready' || !capture.summary) throw pending();
  if (cache?.id === capture.id) return cache.value;
  const value = Promise.all(lists.map(async key => [
    key, (await entities.get(key)!.find({ captureId: capture.id }).sort({ position: 1 }).select('value -_id').lean()).map(row => row.value),
  ] as const)).then(rows => ({ ...capture.summary, ...Object.fromEntries(rows) }) as AnalysisData);
  cache = { id: capture.id, value };
  void value.catch(() => { if (cache?.value === value) cache = undefined; });
  return value;
}
export function packetIndex(capture: CaptureDoc): Promise<PacketIndex[]> {
  if (capture.status !== 'ready') throw pending();
  if (packets?.id === capture.id) return packets.value;
  const value = readFile(pathFor(capture.id, 'index.json'), 'utf8').then(data => JSON.parse(data) as PacketIndex[]);
  packets = { id: capture.id, value };
  void value.catch(() => { if (packets?.value === value) packets = undefined; });
  return value;
}
export function evictPackets(id: string) { if (packets?.id === id) packets = undefined; }

const locks = new Map<string, Promise<void>>();
export async function withCaptures<T>(ids: string[], work: () => Promise<T>): Promise<T> {
  const keys = [...new Set(ids)].sort();
  const previous = keys.map(id => locks.get(id));
  let release!: () => void;
  const done = new Promise<void>(resolve => { release = resolve; });
  const turn = Promise.all(previous).then(() => undefined);
  const finished = turn.then(() => done);
  for (const id of keys) locks.set(id, finished);
  await turn;
  try { return await work(); }
  finally {
    release();
    for (const id of keys) if (locks.get(id) === finished) locks.delete(id);
  }
}
