import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderReport } from '../dist/modules/reports/html.js';

const require = createRequire(import.meta.url);
test('analysis processes fixtures with network entry points blocked', async () => {
  const attempts = [];
  const saved = [];
  function deny(object, key) {
    const original = object[key];
    object[key] = () => { attempts.push(key); throw new Error(`Unexpected outbound network call: ${key}`); };
    saved.push(() => { object[key] = original; });
  }
  deny(globalThis, 'fetch');
  deny(require('node:net').Socket.prototype, 'connect');
  deny(require('node:dgram'), 'createSocket');
  deny(require('node:tls'), 'connect');
  for (const protocol of ['node:http', 'node:https']) for (const key of ['request', 'get']) deny(require(protocol), key);
  for (const dns of [require('node:dns'), require('node:dns/promises')]) {
    for (const key of Object.keys(dns).filter(key => /^(lookup|resolve|reverse)/.test(key) && typeof dns[key] === 'function')) deny(dns, key);
  }
  syncBuiltinESMExports();
  try {
    const { analyze } = await import('../dist/engine/pipeline.js');
    const file = fileURLToPath(new URL('../test-fixtures/normal-browsing.pcapng', import.meta.url));
    const result = await analyze(file);
    assert.equal(result.stats.packets, 18);
    assert.deepEqual(attempts, []);
  } finally { for (const restore of saved.reverse()) restore(); syncBuiltinESMExports(); }
});
test('report data cannot end its script or open external connections', () => {
  const crafted = '</script><script>throw "attacker"</script>';
  const html = renderReport({ capture: { name: crafted }, stats: {}, topHosts: [{ hostname: crafted }], timeline: [], protocols: [], findings: [] });
  assert.equal(html.match(/<script\b/g)?.length, 1);
  assert.equal(html.includes(crafted), false);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /base-uri 'none'/);
  assert.match(html, /\\u003c\/script/);
  const script = html.match(/<script [^>]+>([\s\S]+)<\/script>/)?.[1];
  assert.ok(script);
  execFileSync(process.execPath, ['--check'], { input: script });
});
