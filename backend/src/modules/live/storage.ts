import mongoose, { Schema } from 'mongoose';
import type { DeviceAnnotation, LiveDevice, LiveEvent, LiveSample, LiveSession } from '@netscope/shared';
import type { IntervalTraffic } from './traffic.js';

type Scope = { owner: string; expiresAt: Date };
type SessionRow = Scope & { id: string; value: LiveSession };
export type LiveHistory = { samples: LiveSample[]; traffic: IntervalTraffic[]; events: LiveEvent[]; devices: LiveDevice[] };
type ChunkRow = Scope & { session: string; index: number; value: LiveHistory };
type DeviceRow = Scope & { network: string; id: string; value: LiveDevice };
type AnnotationRow = Scope & { session: string; id: string; value: DeviceAnnotation };
const expiry = { type: Date, required: true, index: { expires: 0 } } as const;
const sessionSchema = new Schema<SessionRow>({
  id: { type: String, unique: true, required: true }, owner: { type: String, required: true },
  expiresAt: expiry, value: Schema.Types.Mixed,
}, { versionKey: false, minimize: false });
sessionSchema.index({ owner: 1, 'value.startedAt': -1 });
const LiveSessions = mongoose.model('LiveSession', sessionSchema, 'live_sessions');
const chunkSchema = new Schema<ChunkRow>({
  owner: String, session: String, index: Number, expiresAt: expiry, value: Schema.Types.Mixed,
}, { versionKey: false, minimize: false });
chunkSchema.index({ owner: 1, session: 1, index: 1 }, { unique: true });
const LiveChunks = mongoose.model('LiveChunk', chunkSchema, 'live_chunks');
const deviceSchema = new Schema<DeviceRow>({
  owner: String, network: String, id: String, expiresAt: expiry, value: Schema.Types.Mixed,
}, { versionKey: false, minimize: false });
deviceSchema.index({ owner: 1, network: 1, id: 1 }, { unique: true });
const Registry = mongoose.model('LiveDevice', deviceSchema, 'live_registry');
const annotationSchema = new Schema<AnnotationRow>({
  owner: String, session: String, id: String, expiresAt: expiry, value: Schema.Types.Mixed,
}, { versionKey: false, minimize: false });
annotationSchema.index({ owner: 1, session: 1, id: 1 }, { unique: true });
const Annotations = mongoose.model('LiveAnnotation', annotationSchema, 'live_annotations');

export const prepareLiveStorage = () => Promise.all([LiveSessions.init(), LiveChunks.init(), Registry.init(), Annotations.init()]);
export async function annotations(owner: string, session: string) {
  const rows = await Annotations.find({ owner, session }).lean();
  return new Map(rows.map(row => [row.id, row.value]));
}
export async function annotate(owner: string, session: LiveSession, id: string, value: DeviceAnnotation) {
  const filter = { owner, session: session.id, id };
  if (value.label || value.classification || value.notes) {
    await Annotations.updateOne(filter, { $set: { value, expiresAt: new Date(session.keepUntil) } }, { upsert: true });
  } else await Annotations.deleteOne(filter);
  return value;
}
export const createSession = (owner: string, value: LiveSession) => LiveSessions.create({ owner, id: value.id, expiresAt: new Date(value.keepUntil), value });
export const saveSession = (owner: string, value: LiveSession) => LiveSessions.updateOne({ owner, id: value.id }, { $set: { value } });
export async function listSessions(owner: string, page: number, limit: number) {
  const filter = { owner, expiresAt: mongoose.trusted({ $gt: new Date() }) };
  const [data, total] = await Promise.all([
    LiveSessions.find(filter).sort({ 'value.startedAt': -1 }).skip((page - 1) * limit).limit(limit).lean(),
    LiveSessions.countDocuments(filter),
  ]);
  return { items: data.map(row => row.value), total, page, limit };
}
export async function getSession(owner: string, id: string) {
  return (await LiveSessions.findOne({ id, owner, expiresAt: mongoose.trusted({ $gt: new Date() }) }).lean())?.value;
}
export const emptyHistory = (): LiveHistory => ({ samples: [], traffic: [], events: [], devices: [] });
export async function loadHistory(owner: string, session: string): Promise<LiveHistory> {
  const result = emptyHistory();
  const devices = new Map<string, LiveDevice>();
  const cursor = LiveChunks.find({ owner, session }).sort({ index: 1 }).lean().cursor();
  for await (const row of cursor) {
    result.samples.push(...row.value.samples);
    result.traffic.push(...row.value.traffic);
    result.events.push(...row.value.events);
    for (const device of row.value.devices) devices.set(device.id, device);
  }
  result.devices = [...devices.values()];
  return result;
}
export async function knownDevices(owner: string, network: string) {
  const rows = await Registry.find({ owner, network, expiresAt: mongoose.trusted({ $gt: new Date() }) }).sort({ 'value.last': -1 }).limit(500).lean();
  return rows.map(row => row.value);
}
export async function checkpoint(owner: string, session: LiveSession, network: string, history: LiveHistory, index: number) {
  if (history.samples.length || history.traffic.length || history.events.length || history.devices.length) {
    await LiveChunks.updateOne({ owner, session: session.id, index }, { $set: { value: history, expiresAt: new Date(session.keepUntil) } }, { upsert: true });
  }
  const refreshed = history.devices.filter(device => device.last >= session.startedAt);
  if (refreshed.length) await Registry.bulkWrite(refreshed.map(value => ({
    updateOne: { filter: { owner, network, id: value.id }, update: { $set: { value, expiresAt: new Date(session.keepUntil) } }, upsert: true },
  })), { ordered: false });
  await saveSession(owner, session);
}
export async function interruptStaleSessions() {
  const at = Date.now();
  await LiveSessions.updateMany({ 'value.status': mongoose.trusted({ $in: ['running', 'paused'] }) },
    { $set: { 'value.status': 'interrupted', 'value.stoppedAt': at, 'value.updatedAt': at,
      'value.sources.counters': 'Server restarted', 'value.sources.packets': 'Server restarted',
      'value.sources.neighbors': 'Server restarted', 'value.sources.probes': 'Server restarted' } });
}
