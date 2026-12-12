import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import mongoose from 'mongoose';

test('local API upload, status, reads, evidence, comparison, export, deletion and account isolation', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'netscope-api-'));
  const uri = new URL(process.env.NETSCOPE_TEST_MONGO ?? 'mongodb://127.0.0.1:27017/test');
  uri.pathname = '/netscope_test_' + randomUUID().replaceAll('-', '');
  process.env.MONGODB_URI = uri.href;
  process.env.DATA_DIR = scratch;
  process.env.MAX_UPLOAD_MB = '1';
  process.env.AUTH_MODE = 'local';
  process.env.AUTH_SECRET = randomUUID();
  const { createApp } = await import('../dist/app.js');
  const { connect } = await import('../dist/storage.js');
  const { createLiveService } = await import('../dist/modules/live/service.js');
  const { prepareLiveStorage } = await import('../dist/modules/live/storage.js');
  const { readLivePackets } = await import('../dist/modules/live/packets.js');
  const monitored = { name: 'fixture0', type: 'Ethernet', default: true, addresses: [{ ip: '192.168.1.12', family: 'IPv4', cidr: '192.168.1.12/24', netmask: '255.255.255.0' }] };
  const network = { ...monitored, connected: true, dns: [], dnsScope: 'unavailable', readAt: Date.now(), gateway: '192.168.1.1' };
  let byteCounter = 1000;
  let databaseFault;
  const source = {
    listInterfaces: async () => {
      if (databaseFault) throw databaseFault;
      return { supported: true, interfaces: [monitored] };
    },
    readNetwork: async () => network, readCounters: async () => ({ rx: byteCounter += 25000, tx: byteCounter }),
    readNeighbors: async () => [
      { ip: '192.168.1.1', mac: 'b8:01:02:03:04:05', state: 'reachable' },
      { ip: '224.0.0.251', mac: '01:00:5e:00:00:fb', state: 'cached' },
      { ip: '192.168.1.255', mac: 'ff:ff:ff:ff:ff:ff', state: 'cached' },
    ],
    probeGateway: async () => ({ target: network.gateway, sent: 3, replies: 3, rttMs: 8, jitterMs: 1 }),
    canCapture: () => true,
    startPackets: (_name, ingest, status) => {
      status('Passive packet metadata');
      let stop = false;
      void readFile(new URL('../test-fixtures/normal-browsing.pcap', import.meta.url)).then(async input => {
        await readLivePackets((async function* () { yield input; })(), () => {}, row => {
          if (!stop) ingest({ ...row, ts: Date.now() });
        });
      });
      return () => { stop = true; };
    },
  };
  const live = createLiveService(source);
  const { initializeAuth } = await import('../dist/modules/auth/routes.js');
  let server;
  try {
    await connect();
    await initializeAuth();
    await prepareLiveStorage();
    server = createApp({ live }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const root = `http://127.0.0.1:${server.address().port}/api/v1`;
    const req = (path, options) => fetch(root + path, options);
    const body = (value, token, method = 'POST') => ({ method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(value) });
    const get = token => ({ headers: { Authorization: `Bearer ${token}` } });
    const json = async (path, options, status = 200) => {
      const res = await req(path, options);
      const data = await res.json();
      assert.equal(res.status, status, `${path}: ${JSON.stringify(data).slice(0, 300)}`);
      return data.data;
    };
    const register = async email => {
      const res = await req('/auth/register', body({ email, password: 'integration-test-password' }));
      assert.equal(res.status, 200);
      return { token: (await res.json()).data.accessToken, cookie: res.headers.get('set-cookie').split(';')[0] };
    };
    const first = await register('owner@example.test');
    const other = await register('different@example.test');
    const rotated = await req('/auth/refresh', { method: 'POST', headers: { Cookie: first.cookie } });
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.headers.get('set-cookie').split(';')[0], first.cookie);
    assert.equal((await req('/auth/refresh', { method: 'POST', headers: { Cookie: first.cookie } })).status, 401);
    const token = (await rotated.json()).data.accessToken;
    assert.equal((await req('/captures')).status, 401);
    assert.equal((await req('/ready')).status, 200);
    databaseFault = new mongoose.mongo.MongoServerSelectionError('Simulated connection loss', {
      error: new mongoose.mongo.MongoNetworkError('Simulated connection refusal'),
    });
    const unavailable = await req('/live/settings', get(token));
    assert.equal(unavailable.status, 503);
    assert.deepEqual(await unavailable.json(), { success: false, error: {
      code: 'DATABASE_UNAVAILABLE', message: 'Local MongoDB is unavailable. Start the MongoDB service, then retry.',
    } });
    databaseFault = undefined;
    assert.equal((await req('/live/settings', get(token))).status, 200);
    async function upload(filename, input, status = 202) {
      const payload = input ?? await readFile(new URL(`../test-fixtures/${filename}`, import.meta.url));
      const form = new FormData();
      form.append('file', new Blob([payload]), filename);
      return json('/captures', { ...get(token), method: 'POST', body: form }, status);
    }
    await upload('bad.pcap', Buffer.from('nope'), 415);
    await upload('too-large.pcap', Buffer.alloc(1048577), 413);
    const cap = await upload('port-scan.pcap');
    const plain = await upload('normal-browsing.pcap');
    const bad = await upload('corrupt.pcapng');
    async function settle(capture) {
      for (let i = 0; i < 160; i++) {
        const status = await json(`/captures/${capture.id}/status`, get(token));
        if (['ready', 'failed'].includes(status.status)) return status;
        await delay(100);
      }
      assert.fail('Capture was not processed in time');
    }
    assert.equal((await settle(cap)).status, 'ready');
    assert.equal((await settle(plain)).status, 'ready');
    assert.equal((await settle(bad)).status, 'failed');
    const path = `/captures/${cap.id}`;
    assert.equal((await req(path, get(other.token))).status, 404);
    assert.equal((await req(`/hermes/get_capture_overview?captureId=${cap.id}`, get(other.token))).status, 404);
    const list = await json('/captures?limit=2', get(token));
    assert.equal(list.total, 3);
    assert.equal(list.items.length, 2);
    assert.equal((await json(path + '/overview', get(token))).stats.packets, 42);
    assert.equal((await json(path + '/metadata', get(token))).interfaces[0].linkType, 1);
    assert.equal((await json(path + '/hosts', get(token))).total, 2);
    assert.equal((await json(path + '/replay?limit=10', get(token))).items.length, 10);
    const stream = await req(path + '/events', get(token));
    assert.match(await stream.text(), /"status":"ready"/);
    const flow = (await json(path + '/flows?limit=1', get(token))).items[0];
    assert.equal((await json(path + `/flows/${flow.id}/sequence`, get(token))).total, 1);
    const finding = (await json(path + '/findings?type=portScan', get(token))).items[0];
    assert.match(finding.calculation, /42 distinct ports/);
    const evidence = await json(path + `/findings/${finding.id}/evidence`, get(token));
    assert.equal(evidence.packets.length, 42);
    const exact = await json(`/hermes/explain_finding?captureId=${cap.id}&findingId=${finding.id}`, get(token));
    assert.deepEqual(exact, finding);
    const bookmark = await json(path + '/bookmarks', body({ label: 'Check this', finding: finding.id, time: finding.first }, token), 201);
    assert.equal((await json(path + '/bookmarks', get(token))).items[0].id, bookmark.id);
    const compared = await json('/comparisons', body({ captureA: cap.id, captureB: plain.id }, token), 201);
    assert.equal(compared.delta.packets, -25);
    const report = await json(path + '/reports', body({}, token), 201);
    const html = await req(`/reports/${report.id}/download`, get(token));
    assert.match(await html.text(), /NetScope Capture Report/);
    const exported = await req(path + '/export.json', get(token));
    assert.equal((await exported.json()).stats.packets, 42);
    assert.equal((await req(path, { ...get(token), method: 'DELETE' })).status, 204);
    await assert.rejects(stat(join(scratch, cap.id)), { code: 'ENOENT' });
    assert.equal((await req(`/reports/${report.id}/download`, get(token))).status, 404);
    assert.equal((await req(`/comparisons/${compared.id}`, get(token))).status, 404);
    assert.equal((await req(path + '/bookmarks', get(token))).status, 404);
    const request = { interface: 'fixture0', intervalSeconds: 5, durationMinutes: 1, neighbors: true, packets: true, gatewayProbes: true, devices: [] };
    await json('/live/sessions', body({ ...request, consent: false }, token), 400);
    await json('/live/sessions', body({ ...request, interface: '../invalid', consent: true }, token), 400);
    const monitoring = await json('/live/sessions', body({ ...request, consent: true }, token), 201);
    const livePath = `/live/sessions/${monitoring.id}`;
    assert.equal((await req(livePath, get(other.token))).status, 404);
    const progress = await req(livePath + '/stream', get(token));
    const reader = progress.body.getReader();
    const signal = new TextDecoder().decode((await reader.read()).value);
    assert.match(signal, /"status":"running"/);
    await reader.cancel();
    for (let i = 0; i < 80; i++) {
      const observed = await json(livePath, get(token));
      if (observed.samples.length >= 2 && observed.totals.packets === 17) break;
      await delay(100);
    }
    const observed = await json(livePath, get(token));
    assert.equal(observed.totals.packets, 17);
    assert.equal(observed.totals.wireBytes, 4043);
    assert.ok(observed.totals.rx > 0);
    assert.ok(observed.devices.some(row => row.role === 'gateway'));
    assert.ok(observed.protocols.some(row => row.name === 'TLS'));
    assert.ok(!observed.devices.some(row => ['224.0.0.251', '192.168.1.255'].includes(row.ip)));
    const inventory = { authorized: true, format: 'openwrt-leases',
      content: '0 00:ab:bc:04:10:20 192.168.1.90 fixture-printer *\n0 00:ab:bc:04:10:21 192.168.2.90 out-of-scope *' };
    await json(livePath + '/inventory', body(inventory, other.token), 404);
    await json(livePath + '/inventory', body({ ...inventory, authorized: false }, token), 400);
    assert.deepEqual(await json(livePath + '/inventory', body(inventory, token)), { accepted: 1, records: 2 });
    const imported = (await json(livePath, get(token))).devices.find(row => row.ip === '192.168.1.90');
    assert.equal(imported.hostname, 'fixture-printer');
    assert.equal(imported.lastTraffic, undefined);
    assert.ok(imported.identity.sources.includes('router'));
    const correction = { label: 'Reception printer', classification: 'printer' };
    const devicePath = livePath + '/devices/' + imported.id;
    await json(devicePath, body(correction, other.token, 'PATCH'), 404);
    assert.deepEqual(await json(devicePath, body(correction, token, 'PATCH')), correction);
    const edited = (await json(livePath, get(token))).devices.find(row => row.id === imported.id);
    assert.deepEqual(edited.annotation, correction);
    assert.deepEqual(edited.identity, imported.identity);
    assert.equal((await json(livePath + '/control', body({ action: 'pause' }, token))).status, 'paused');
    assert.equal((await json(livePath + '/control', body({ action: 'resume' }, token))).status, 'running');
    assert.equal((await json(livePath + '/control', body({ action: 'stop' }, token))).status, 'stopped');
    const archive = await createLiveService(source).data((await mongoose.connection.collection('users').findOne({ email: 'owner@example.test' })).id, monitoring.id, 0);
    assert.equal(archive.session.status, 'stopped');
    assert.ok(archive.totals.packets >= 17);
    assert.ok(archive.events.some(e => e.title === 'Monitoring ended'));
    assert.deepEqual(archive.devices.find(row => row.id === imported.id).annotation, correction);
    await json(devicePath, body({}, token, 'PATCH'));
    assert.equal((await json(livePath, get(token))).devices.find(row => row.id === imported.id).annotation, undefined);
    const htmlReport = await req(livePath + '/export?format=html', get(token));
    assert.match(await htmlReport.text(), /NetScope Monitoring Report/);
    const csvReport = await req(livePath + '/export?format=csv&category=flows', get(token));
    assert.match(await csvReport.text(), /first_observed_utc/);
    const response = await json(livePath + '/ask', body({ question: 'Which device uses the most bandwidth?' }, token));
    assert.match(response.text, /observed total traffic/);

  } finally {
    await live.shutdown();
    if (server) { server.close(); server.closeAllConnections(); }
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await rm(scratch, { recursive: true, force: true });
  }
});
