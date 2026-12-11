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
  const { initializeAuth } = await import('../dist/modules/auth/routes.js');
  let server;
  try {
    await connect();
    await initializeAuth();
    server = createApp().listen(0, '127.0.0.1');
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
  } finally {
    if (server) { server.close(); server.closeAllConnections(); }
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await rm(scratch, { recursive: true, force: true });
  }
});
