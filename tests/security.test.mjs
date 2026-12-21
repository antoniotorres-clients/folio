// The policy the page carries (site/index.html) and the headers the Worker adds (worker/site.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { handle, SEGURANCA } from '../worker/site.js';

const html = readFileSync('site/index.html', 'utf8').replaceAll('\r\n', '\n'); // the browser hashes with LF
const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
const dir = Object.fromEntries(csp.split('; ').map((d) => { const [k, ...v] = d.split(' '); return [k, v]; }));

test('the policy allows each script written in the page by its hash, and no other', () => {
  const hashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  assert.equal(hashes.length, 2);
  assert.deepEqual(dir['script-src'], ["'self'", ...hashes], 'a script changed: put its new hash in the policy of site/index.html');
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'before any script');
});

test('nothing is loaded from, or sent to, another address', () => {
  assert.deepEqual(dir['default-src'], ["'none'"]);
  assert.deepEqual(dir['connect-src'], ["'self'"]);
  assert.doesNotMatch(csp, /https?:|\*|unsafe-eval/);
  assert.deepEqual(Object.keys(dir).filter((k) => dir[k].includes("'unsafe-inline'")), ['style-src']);
  assert.doesNotMatch(html, /\son[a-z]+="/, 'a handler written on an element would be blocked');
});

test('the Worker adds its headers to every file, and keeps the policy of an error page', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const get = async (status, headers) => { globalThis.fetch = async () => new Response('x', { status, headers }); return (await handle(new Request('https://antoniotorres.eu/folio/'))).headers; };
  const ok = await get(200, { 'Content-Type': 'text/html' });
  for (const [k, v] of Object.entries(SEGURANCA)) assert.equal(ok.get(k), v);
  assert.equal((await get(404, { 'Content-Security-Policy': "default-src 'none'" })).get('Content-Security-Policy'), "default-src 'none', frame-ancestors 'none'");
});
