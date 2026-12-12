import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { DeviceAnnotation, LiveConfig, LiveCounter, LiveDashboard, LiveEvent, LiveInterface, LiveNetwork, LiveSample, LiveSession } from '@netscope/shared';
import { median } from '../../engine/detectors/context.js';
import { loadVendorLookup } from '../../engine/aggregate/vendors.js';
import { env } from '../../env.js';
import { HttpError, missing } from '../../http.js';
import { evaluatePerformance } from './diagnostics.js';
import { captureAvailable, captureBackend, startPassiveCapture, unknownHealth } from './packets.js';
import { annotate, annotations, checkpoint, createSession, emptyHistory, getSession, knownDevices, loadHistory } from './storage.js';
import type { IntervalTraffic } from './traffic.js';
import type { LiveHistory } from './storage.js';
import * as system from './system.js';
import { createTraffic, mergeTraffic, networkKey, windowDashboard } from './traffic.js';
import { addressScope, physicalEndpoint } from '../intelligence/endpoints.js';
import { loadFingerbank } from '../intelligence/fingerbank.js';
import { parseInventory } from '../intelligence/inventory.js';
import type { InventoryInput, InventoryObservation } from '../intelligence/inventory.js';
import type { FingerprintProvider } from '../intelligence/registry.js';

type Sources = Pick<typeof system, 'listInterfaces' | 'readNetwork' | 'readCounters' | 'readNeighbors' | 'probeGateway'> & {
  startPackets: typeof startPassiveCapture; canCapture: typeof captureAvailable;
};
const realSources: Sources = { ...system, startPackets: startPassiveCapture, canCapture: captureAvailable };
const day = 86400000;
const maxEvents = 12000;
const flushEvery = 60000;
const changed = (previous?: string, current?: string) => previous !== undefined && current !== undefined && previous !== current;
const ipv4 = (network: LiveNetwork) => network.addresses.find(address => address.family === 'IPv4')?.ip;
const sameLink = (a: LiveNetwork, b: LiveNetwork) => !changed(a.gateway, b.gateway) && !changed(a.ssid, b.ssid) && !changed(ipv4(a), ipv4(b));

export function makeSample(at: number, current: LiveCounter | undefined, previous: { at: number; counters: LiveCounter } | undefined) {
  const valid = current && previous && at > previous.at && current.rx >= previous.counters.rx && current.tx >= previous.counters.tx;
  const elapsedMs = valid ? at - previous.at : null;
  const rx = valid ? current.rx - previous.counters.rx : null;
  const tx = valid ? current.tx - previous.counters.tx : null;
  return { at, elapsedMs, rx, tx, rxPerSecond: elapsedMs && rx !== null ? rx * 1000 / elapsedMs : null,
    txPerSecond: elapsedMs && tx !== null ? tx * 1000 / elapsedMs : null };
}

function dashboard(session: LiveSession, history: LiveHistory, minutes: number, end?: number, latestTraffic?: IntervalTraffic): LiveDashboard {
  const snapshotAt = session.stoppedAt ?? Date.now();
  const to = Math.min(end ?? snapshotAt, snapshotAt);
  const from = Math.max(session.startedAt, minutes > 0 ? to - minutes * 60000 : session.startedAt);
  const scope = addressScope(session.network);
  const devices = history.devices.flatMap(row => {
    const addresses = row.addresses.filter(address => physicalEndpoint(scope.classify(address.ip)));
    if (!addresses.length) return [];
    const ip = addresses.some(address => address.ip === row.ip) ? row.ip : addresses.at(-1)!.ip;
    return [{ ...row, ip, addresses }];
  });
  const result = windowDashboard(history.samples, history.traffic, devices, from, to, snapshotAt, session.status === 'running', latestTraffic);
  const events = history.events.filter(event => event.at >= from && event.at <= to).sort((a, b) => b.at - a.at);
  return { ...result, destinations: result.destinations.map(row => ({ ...row, kind: scope.classify(row.ip) })),
    session, window: { from, to }, events: events.slice(0, 2000),
    limitations: [
      'Visibility comes from the selected interface, OS network data, and any imported inventory. Peer-to-peer traffic may be invisible.',
      'Discovery and imported records may identify a device without measuring its traffic.',
      ...(session.sensorHealth ? ['Sensor counters are for the latest capture run. Resuming capture starts a fresh set of libpcap counters.'] : []),
      ...(session.intelligenceWarnings ?? []),
      'Observed traffic rates measure usage. Internet capacity, WAN latency and device disconnects require independent evidence.',
      'Encrypted payloads stay opaque. Service labels use visible protocol metadata.',
      'Historical traffic totals use the time of each retained traffic bucket. Persisted buckets may span approximately one minute.',
      ...(result.truncated ? ['Detailed flow history is bounded. Packet, protocol and device totals use all processed observations within coverage.'] : []),
      ...(events.length > 2000 ? ['The most recent 2,000 matching events are included.'] : []),
    ] };
}

class Runtime {
  history = emptyHistory();
  private unsaved = emptyHistory();
  private pending: IntervalTraffic[] = [];
  private latestTraffic?: IntervalTraffic;
  private sampleControl?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  private expires?: ReturnType<typeof setTimeout>;
  private stopCapture?: () => void;
  private generation = 0;
  private previous?: { at: number; counters: LiveCounter };
  private previousAt: number;
  private lastFlush: number;
  private previousNetwork: number;
  private lastDetections = 0;
  private index = 0;
  private saves = Promise.resolve();
  private usageBaseline: Array<Map<string, number>> = [];
  private eventCooldown = new Map<string, number>();
  private traffic: ReturnType<typeof createTraffic>;
  private scope: LiveNetwork;
  readonly emitter = new EventEmitter();

  constructor(readonly owner: string, readonly session: LiveSession, private source: Sources, private networkId: string,
    known: LiveHistory['devices'], vendor?: (mac: string) => string | undefined, fingerprint?: FingerprintProvider) {
    this.scope = session.network;
    this.previousAt = this.lastFlush = this.previousNetwork = session.startedAt;
    this.traffic = createTraffic(session.network, session.config, known, event => this.record(event), vendor, fingerprint);
    this.unsaved.devices = [...this.traffic.devices.values()];
  }

  data(minutes: number, end?: number) {
    const records = [...this.history.traffic, ...this.pending, ...this.unsaved.traffic];
    return dashboard(this.session, { ...this.history, traffic: records, devices: [...this.traffic.devices.values()] }, minutes, end, this.latestTraffic);
  }

  async importInventory(rows: InventoryObservation[], at: number) {
    const accepted = new Set<string>();
    for (const row of rows) {
      const device = this.traffic.observe(row.ip, row.mac, at, row.source, row.evidence);
      if (device) accepted.add(device.id);
    }
    if (accepted.size) {
      await this.flush();
      this.emitter.emit('update');
    }
    return { accepted: accepted.size, records: rows.length };
  }

  private record(event: LiveEvent) {
    if (this.history.events.length >= maxEvents) return;
    this.history.events.push(event);
    this.unsaved.events.push(event);
  }

  private emit(title: string, description: string, type: LiveEvent['type'] = 'session', severity: LiveEvent['severity'] = 'informational', at = Date.now()) {
    this.record({ id: randomUUID(), at, title, description, type, severity, evidence: [description] });
  }

  private updateSource(name: keyof LiveSession['sources'], status: string) {
    if (this.session.sources[name] === status) return;
    this.session.sources[name] = status;
    this.emit(`${name[0]!.toUpperCase()}${name.slice(1)} source updated`, status, 'source');
  }

  private flush() {
    this.saves = this.saves.catch(() => {}).then(async () => {
      const batch = this.unsaved;
      const current = this.traffic.drainDevices();
      const records = new Map([...batch.devices, ...current].map(row => [row.id, row]));
      batch.devices = [...records.values()];
      this.unsaved = emptyHistory();
      this.pending = batch.traffic;
      const merged = mergeTraffic(batch.traffic);
      try {
        await checkpoint(this.owner, this.session, this.networkId, { ...batch, traffic: merged }, this.index);
        this.history.traffic.push(...merged);
        this.index++;
      } catch (error) {
        this.unsaved = {
          samples: [...batch.samples, ...this.unsaved.samples].slice(-1000),
          traffic: [...batch.traffic, ...this.unsaved.traffic].slice(-600),
          events: [...batch.events, ...this.unsaved.events].slice(-2000),
          devices: batch.devices,
        };
        throw error;
      } finally { this.pending = []; }
    });
    return this.saves;
  }

  start(resume = false) {
    this.session.status = 'running';
    this.session.updatedAt = Date.now();
    this.previous = undefined;
    this.latestTraffic = undefined;
    this.usageBaseline = [];
    this.previousAt = this.session.updatedAt;
    const generation = ++this.generation;
    clearTimeout(this.expires);
    this.expires = setTimeout(() => { void this.finish('stopped', 'Duration elapsed').catch(console.error); }, Math.max(0, this.session.endsAt - Date.now()));
    this.expires.unref();
    this.emit(resume ? 'Monitoring resumed' : 'Monitoring started', `Interface: ${this.session.config.interface}`);
    if (this.session.config.packets) {
      this.updateSource('packets', 'Opening packet source');
      this.stopCapture = this.source.startPackets(this.session.config.interface, packet => {
        if (this.generation === generation && packet.ts !== null && packet.ts >= this.previousAt - 2000) this.traffic.ingest(packet);
      }, status => {
        if (this.generation !== generation) return;
        this.updateSource('packets', status);
        this.emitter.emit('update');
      }, health => {
        if (this.generation === generation) this.session.sensorHealth = health;
      });
    }
    void this.sample(generation);
  }

  private async sample(generation: number) {
    if (this.generation !== generation) return;
    const begin = Date.now();
    const control = new AbortController();
    this.sampleControl = control;
    const { config } = this.session;
    try {
      let network = this.session.network;
      if (begin - this.previousNetwork >= 20000 || !this.previous) {
        const updated = await this.source.readNetwork(network);
        if (this.generation !== generation) return;
        if (!sameLink(this.scope, updated)) {
          this.emit('Interface network changed', 'The interface address, SSID, or default gateway changed. Start a new session for this network.', 'source', 'low');
          await this.finish('interrupted', 'Network scope changed');
          return;
        }
        network = this.session.network = updated;
        this.previousNetwork = begin;
      }
      const [counterRead, neighbors, gateway] = await Promise.all([
        this.source.readCounters(config.interface).then(counters => ({ counters, at: Date.now() })),
        config.neighbors ? this.source.readNeighbors(config.interface) : undefined,
        config.gatewayProbes ? this.source.probeGateway(network, control.signal) : undefined,
      ]);
      if (generation !== this.generation) return;
      const at = Date.now();
      const { counters } = counterRead;
      this.traffic.refreshNetwork(at);
      if (neighbors) this.traffic.neighbors(neighbors, at);
      this.traffic.tick(at);
      if (at - this.lastDetections >= 30000 && this.session.sources.packets === 'Passive packet metadata') {
        this.traffic.checkSecurity(at, env.DETECTION_OVERRIDES);
        this.lastDetections = at;
      }
      this.updateSource('counters', counters ? 'OS interface byte counters' : 'Interface counters unavailable');
      if (config.neighbors) this.updateSource('neighbors', neighbors ? 'OS neighbor cache' : 'OS neighbor cache unavailable');
      if (config.gatewayProbes) this.updateSource('probes', gateway ? 'Local gateway ICMP' : 'Gateway ICMP unavailable');
      const traffic = this.traffic.interval(this.previousAt, at, this.session.sources.packets === 'Passive packet metadata');
      this.checkGrowth(traffic);
      const measured = makeSample(counterRead.at, counters, this.previous);
      const sample: LiveSample = { ...measured, connected: network.connected, signalDbm: network.signalDbm, gateway,
        dnsMs: traffic.dnsMs, dnsReplies: traffic.dnsReplies, dnsErrors: traffic.dnsErrors };
      for (const event of evaluatePerformance(sample, this.history.samples)) {
        if (at - (this.eventCooldown.get(event.title) ?? -Infinity) < 120000) continue;
        this.eventCooldown.set(event.title, at);
        if (event.severity !== 'informational' && traffic.trafficAvailable) {
          const peers = Object.entries(traffic.usage).map(([id, value]) => ({
            device: this.traffic.devices.get(id), volume: value.sentBytes + value.receivedBytes,
          })).filter(row => row.device && row.volume > 0).sort((a, b) => b.volume - a.volume).slice(0, 3);
          if (peers.length) {
            event.devices = peers.map(row => row.device!.id);
            event.evidence.push(...peers.map(row => `${row.device!.ip}: ${row.volume} B of concurrent observed traffic (sent + received)`));
            event.explanations?.push('Concurrent device traffic is evidence of usage. Correlation alone does not establish congestion.');
          }
        }
        this.record(event);
      }
      this.history.samples.push(sample); this.unsaved.samples.push(sample);
      this.latestTraffic = traffic; this.unsaved.traffic.push(traffic);
      this.session.monitoredMs += at - this.previousAt;
      this.previousAt = at;
      this.previous = counters ? { at: counterRead.at, counters } : undefined;
      this.session.updatedAt = at;
      this.emitter.emit('update');
      if (at - this.lastFlush >= flushEvery) {
        this.lastFlush = at;
        await this.flush();
      }
    } catch {
      if (this.generation === generation) {
        this.emit('Monitoring source or storage unavailable', 'A sampling or storage operation failed. Further updates may resume on the next interval.', 'source', 'low');
        this.previous = undefined;
        this.emitter.emit('update');
      }
    } finally {
      if (this.sampleControl === control) this.sampleControl = undefined;
      if (this.generation === generation) {
        this.timer = setTimeout(() => { void this.sample(generation); }, Math.max(500, config.intervalSeconds * 1000 - (Date.now() - begin)));
        this.timer.unref();
      }
    }
  }

  private checkGrowth(traffic: IntervalTraffic) {
    const seconds = (traffic.at - traffic.from) / 1000;
    if (!traffic.trafficAvailable || seconds < 1) return;
    const measured = new Map(Object.entries(traffic.usage).map(([id, value]) => [id, (value.sentBytes + value.receivedBytes) / seconds]));
    const baseline = this.usageBaseline;
    if (baseline.length >= 6) {
      const ranked = [...measured.entries()].sort((a,b) => b[1] - a[1]).slice(0, 8);
      for (const [id, value] of ranked) {
        const prior = median(baseline.map(interval => interval.get(id) ?? 0));
        if (value < Math.max(32768, prior * 4)) continue;
        const device = this.traffic.devices.get(id);
        if (!device) continue;
        const key = `growth/${id}`;
        if (traffic.at - (this.eventCooldown.get(key) ?? -Infinity) < 120000) continue;
        this.eventCooldown.set(key, traffic.at);
        const reference = traffic.flows.filter(flow => device.addresses.some(a => a.ip === flow.src || a.ip === flow.dst)).slice(0, 5);
        this.record({ id: randomUUID(), at: traffic.at, type: 'security', severity: 'low', confidence: 'medium',
          title: 'Unusual device traffic growth', description: `${device.ip} exchanged more observed traffic than its recent baseline.`,
          devices: [id], flowIds: reference.map(flow => flow.id), protocols: [...new Set(reference.map(flow => flow.protocol))],
          ports: [...new Set(reference.flatMap(flow => flow.dstPort === undefined ? [] : [flow.dstPort]))],
          evidence: [`Observed rate: ${Math.round(value)} B/s over ${seconds.toFixed(1)} seconds`, `Baseline median: ${Math.round(prior)} B/s across ${baseline.length} intervals`,
            `Threshold: max(32768 B/s, 4 × baseline)`], explanations: ['A file transfer, synchronization, or a change in capture visibility can explain the increase.'],
          steps: ['Review the destination and protocol breakdown for the same interval.'],
        });
      }
    }
    baseline.push(measured);
    if (baseline.length > 12) baseline.shift();
  }

  async finish(status: 'paused' | 'stopped' | 'interrupted', reason: string) {
    this.generation++;
    this.sampleControl?.abort();
    clearTimeout(this.timer);
    if (status !== 'paused') clearTimeout(this.expires);
    this.stopCapture?.();
    this.stopCapture = undefined;
    const at = Date.now();
    const wasRunning = this.session.status === 'running';
    if (wasRunning) {
      const traffic = this.traffic.interval(this.previousAt, at, this.session.sources.packets === 'Passive packet metadata');
      this.latestTraffic = traffic; this.unsaved.traffic.push(traffic);
      this.session.monitoredMs += at - this.previousAt;
    }
    this.session.status = status;
    this.session.updatedAt = at;
    if (this.session.sensorHealth) this.session.sensorHealth = { ...this.session.sensorHealth, state: status === 'paused' ? 'paused' : 'stopped', at };
    if (status !== 'paused') this.session.stoppedAt = at;
    this.emit(status === 'paused' ? 'Monitoring paused' : 'Monitoring ended', reason, 'session', 'informational', at);
    const state = status === 'paused' ? 'Paused' : 'Stopped';
    for (const key of Object.keys(this.session.sources) as (keyof LiveSession['sources'])[]) {
      if (this.session.sources[key] !== 'Disabled') this.session.sources[key] = state;
    }
    try { await this.flush(); }
    finally { this.emitter.emit('update'); }
  }
}

export function createLiveService(source = realSources) {
  const runs = new Map<string, Runtime>();
  const starting = new Set<string>();
  const cached = new Map<string, Promise<LiveHistory>>();
  function prune() {
    for (const [owner, runtime] of runs) if (runtime.session.stoppedAt !== undefined && Date.now() - runtime.session.stoppedAt > 60000) runs.delete(owner);
  }
  async function start(owner: string, config: LiveConfig) {
    prune();
    const current = runs.get(owner)?.session;
    if (starting.has(owner) || current?.status === 'running' || current?.status === 'paused') throw new HttpError(409, 'LIVE_BUSY', 'Stop your current session before starting another one.');
    if ([...runs.values()].filter(run => !run.session.stoppedAt).length + starting.size >= 3) throw new HttpError(429, 'LIVE_CAPACITY', 'The local monitoring collector is busy.');
    starting.add(owner);
    try {
      const available = await source.listInterfaces();
      if (!available.supported) throw new HttpError(422, 'PLATFORM_UNAVAILABLE', 'Live monitoring is available on macOS and Linux.');
      const selected: LiveInterface | undefined = available.interfaces.find(i => i.name === config.interface);
      if (!selected) throw missing('Network interface');
      const network = await source.readNetwork(selected);
      const neighbors = config.neighbors ? await source.readNeighbors(config.interface) : undefined;
      const networkId = networkKey(network, neighbors?.find(row => row.ip === network.gateway)?.mac);
      const at = Date.now();
      const endsAt = at + config.durationMinutes * 60000;
      const value: LiveSession = { id: randomUUID(), config, network, status: 'running', startedAt: at, endsAt, updatedAt: at, keepUntil: endsAt + env.LIVE_RETENTION_DAYS * day,
        observationPoint: { version: 1, mode: 'endpoint', interface: selected.name,
          source: !config.packets ? 'Operating system' : source.startPackets === startPassiveCapture ? captureBackend() : 'Configured packet source' },
        sensorHealth: config.packets ? unknownHealth('opening') : undefined,
        monitoredMs: 0, sources: { counters: 'Starting', neighbors: config.neighbors ? 'Starting' : 'Disabled', packets: config.packets ? 'Starting' : 'Disabled', probes: config.gatewayProbes ? 'Starting' : 'Disabled' } };
      const [known, vendor, fingerprint] = await Promise.all([
        knownDevices(owner, networkId),
        env.MAC_VENDOR_FILE ? loadVendorLookup(env.MAC_VENDOR_FILE).catch(() => null) : undefined,
        env.FINGERBANK_LOCAL_FILE ? loadFingerbank(env.FINGERBANK_LOCAL_FILE).catch(() => null) : undefined,
      ]);
      value.intelligenceWarnings = [
        ...(vendor === null ? ['Vendor lookup unavailable. Check MAC_VENDOR_FILE and the configured IEEE CSV or JSON.'] : []),
        ...(fingerprint === null ? ['Fingerbank lookup unavailable. Check FINGERBANK_LOCAL_FILE and the local crosswalk format.'] : []),
      ];
      const runtime = new Runtime(owner, value, source, networkId, known, vendor ?? undefined, fingerprint ?? undefined);
      await createSession(owner, value);
      runs.set(owner, runtime);
      runtime.start();
      return structuredClone(value);
    } finally { starting.delete(owner); }
  }
  async function unannotatedData(owner: string, id: string, minutes: number, end?: number) {
    prune();
    const run = runs.get(owner);
    if (run?.session.id === id) return run.data(minutes, end);
    const session = await getSession(owner, id);
    if (!session) throw missing('Monitoring session');
    const key = `${owner}/${id}`;
    let history = cached.get(key);
    if (!history) {
      history = loadHistory(owner, id);
      if (cached.size >= 2) cached.delete(cached.keys().next().value!);
      cached.set(key, history);
      void history.catch(() => cached.delete(key));
    }
    return dashboard(session, await history, minutes, end);
  }
  async function data(owner: string, id: string, minutes: number, end?: number) {
    const result = await unannotatedData(owner, id, minutes, end);
    if (!result.devices.length) return result;
    const labels = await annotations(owner, id);
    return { ...result, devices: result.devices.map(row => ({ ...row, annotation: labels.get(row.id) })) };
  }
  async function updateAnnotation(owner: string, id: string, deviceId: string, value: DeviceAnnotation) {
    const result = await unannotatedData(owner, id, 0);
    if (!result.devices.some(device => device.id === deviceId)) throw missing('Device');
    const updated = await annotate(owner, result.session, deviceId, value);
    const run = runs.get(owner);
    if (run?.session.id === id) run.emitter.emit('update');
    return updated;
  }
  async function importInventory(owner: string, id: string, input: InventoryInput) {
    const session = await state(owner, id);
    const run = runs.get(owner);
    if (!run || run.session.id !== id || !['running', 'paused'].includes(session.status)) {
      throw new HttpError(409, 'SESSION_ENDED', 'Start a monitoring session to import local inventory.');
    }
    const at = Date.now();
    let rows: InventoryObservation[];
    try { rows = parseInventory(input, at); }
    catch { throw new HttpError(422, 'INVALID_INVENTORY', 'Could not read the selected inventory format. Use a well-formed Nmap XML report or dnsmasq lease file.'); }
    return run.importInventory(rows, at);
  }
  async function control(owner: string, id: string, action: 'pause' | 'resume' | 'stop') {
    const run = runs.get(owner);
    if (!run || run.session.id !== id) {
      if (!await getSession(owner, id)) throw missing('Monitoring session');
      throw new HttpError(409, 'SESSION_ENDED', 'This monitoring session has ended.');
    }
    const status = run.session.status;
    if (status === 'stopped' || status === 'interrupted') throw new HttpError(409, 'SESSION_ENDED', 'This monitoring session has ended.');
    if (action === 'pause' && status === 'running') await run.finish('paused', 'Paused by the operator');
    else if (action === 'resume' && status === 'paused') {
      if (Date.now() >= run.session.endsAt) await run.finish('stopped', 'Duration elapsed');
      else run.start(true);
    } else if (action === 'stop') await run.finish('stopped', 'Stopped by the operator');
    return structuredClone(run.session);
  }
  async function state(owner: string, id: string) {
    const runtime = runs.get(owner);
    const session = runtime?.session.id === id ? runtime.session : await getSession(owner, id);
    if (!session) throw missing('Monitoring session');
    return session;
  }
  return { start, data, state, control, updateAnnotation, importInventory, interfaces: source.listInterfaces, captureAvailable: source.canCapture,
    subscribe(owner: string, id: string, update: () => void) {
      const run = runs.get(owner);
      if (!run || run.session.id !== id) return () => {};
      run.emitter.on('update', update);
      return () => run.emitter.off('update', update);
    },
    async shutdown() {
      await Promise.allSettled([...runs.values()].filter(run => !run.session.stoppedAt).map(run => run.finish('interrupted', 'Server shutdown')));
    },
  };
}

export const liveService = createLiveService();
