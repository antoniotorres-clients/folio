// The dev version at /folio-dev: its server (worker/dev.js) and the script that keeps its data apart (site/js/separar.js).
// tests/browser/separacao.test.mjs opens both versions side by side in Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { dev, DEV } from '../worker/dev.js';
import { SEGURANCA, sha256hex } from '../worker/site.js';

const HOST = 'https://antoniotorres.eu', MARK = 'folio-dev:';
const file = (path) => 'site' + (path === '/' ? '/index.html' : path);
// The files of site/ as Cloudflare's binding gives them; changed: other contents for some of them.
const assets = (changed = {}) => ({ ASSETS: { fetch: async (q) => {
  const path = new URL(q.url).pathname;
  if (path === '/index.html') return new Response(null, { status: 307, headers: { Location: '/' } });
  if (changed[path] === undefined && !existsSync(file(path))) return new Response('', { status: 404 });
  return new Response(changed[path] ?? readFileSync(file(path)), { headers: { ETag: '"x"' } });
} } });
const get = (path, init, env = assets()) => dev(new Request(HOST + path, init), env);

test('dev answers at /folio-dev alone, with the headers of /folio', async () => {
  const moved = await get('/folio-dev?x=1');
  assert.equal(moved.status, 301);
  assert.equal(moved.headers.get('Location'), HOST + '/folio-dev/?x=1');
  assert.equal((await get('/folio-dev/index.html')).headers.get('Location'), '/folio-dev/', 'never to the root of the address');
  for (const path of ['/folio-devx', '/folio/', '/', '/folio-dev/none.js']) assert.equal((await get(path)).status, 404, path);
  assert.equal((await get('/folio-dev/', { method: 'POST' })).status, 405);
  for (const path of ['/folio-dev/', '/folio-dev/js/store.js']) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    for (const [k, v] of Object.entries(SEGURANCA)) assert.equal(r.headers.get(k), v, path);
  }
});

test('the page says it is dev, and starts only from the script that keeps the data apart', async () => {
  const r = await get('/folio-dev/'), html = await r.text();
  assert.equal(r.headers.get('ETag'), null, 'the ETag is of the file before the changes');
  assert.match(html, /<title>Folio dev</);
  assert.equal(html.match(/>Folio</g), null, 'no name without the mark');
  assert.match(html, /class="imprint">antoniotorres\.eu\/folio-dev</);
  assert.doesNotMatch(html, /antoniotorres\.eu\/folio[/<]/, 'no address of /folio');
  const scripts = [...html.matchAll(/<script([^>]*)>/g)].map((m) => m[1].trim());
  assert.equal(scripts[0], 'src="js/separar.js"');
  assert.deepEqual(scripts.filter((s) => /src=/.test(s)), ['src="js/separar.js"']);
  assert.match(readFileSync('site/js/separar.js', 'utf8'), /s\.src = 'js\/main\.js'/);
  assert.doesNotMatch(readFileSync('site/index.html', 'utf8'), /separar/, '/folio does not use it');
  const m = JSON.parse(await (await get('/folio-dev/manifest.webmanifest')).text());
  assert.deepEqual([m.id, m.name, m.short_name, m.start_url, m.scope], ['/folio-dev/', 'Folio dev', 'Folio dev', './', './']);
  assert.match(await (await get('/folio-dev/js/definicoes.js')).text(), /name = 'folio-copia-dev-'/);
  assert.match(await (await get('/folio-dev/js/main.js')).text(), /' · Folio dev'/);
});

test('the page Empresas is in dev alone: in the menu before Dados, and in its place', async () => {
  const html = await (await get('/folio-dev/')).text(), menu = [...html.matchAll(/<a class="nl" href="#(\w+)"/g)].map((m) => m[1]), panes = [...html.matchAll(/<section class="pane" id="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(panes, menu);
  assert.equal(menu[menu.indexOf('dados') - 1], 'empresas');
  assert.equal(new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])).size, [...html.matchAll(/\bid="([^"]+)"/g)].length, 'a repeated id');
  assert.doesNotMatch(readFileSync('site/index.html', 'utf8'), /empresas/i, '/folio does not have it');
});

test('a page that changed and no longer takes the mark is not served', async () => {
  const html = readFileSync('site/index.html', 'utf8');
  for (const from of ['<title>Folio<', '<script id="address">', '<script type="module" src="js/main.js"></script>', '<div class="grp tools">', '<section class="pane" id="dados"']) {
    assert.ok(html.includes(from), from);
    assert.equal((await get('/folio-dev/', {}, assets({ '/': html.replace(from, '') }))).status, 500, from);
  }
});

test('the API is that of /folio: dev reads its quotes and writes only its own', async () => {
  const KEY = 'a'.repeat(64), ISIN = 'IE00BK5BQT80', kept = new Map(), asked = [];
  const cache = { match: async (k) => (kept.has(k.url) ? new Response(kept.get(k.url)) : undefined), put: async (k, r) => { kept.set(k.url, await r.text()); } };
  const env = { ...assets(), EODHD_KEY: 'k', FOLIO_ACESSOS: await sha256hex(KEY) };
  const fetch = async (u) => { asked.push(String(u)); return new Response('[]', { headers: { 'Content-Type': 'application/json' } }); };
  const ask = async () => (await dev(new Request(HOST + '/folio-dev/api/atualizar', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY }, body: JSON.stringify({ isins: [ISIN] }) }), env, { cache, fetch })).json();
  const folio = HOST + '/folio/api/_cache/';
  kept.set(folio + 'ticker/' + ISIN, JSON.stringify({ t: 'VWCE.XETRA' }));
  kept.set(folio + 'quote/VWCE.XETRA', JSON.stringify({ p: 150, ts: 1, bolsa: 'XETRA' }));
  const before = [...kept.keys()];
  assert.equal((await ask()).precos[ISIN].p, 150);
  assert.equal(asked.filter((u) => /eodhd/.test(u)).length, 0, 'no paid call for a quote /folio already has');
  kept.set(folio + 'ecb/dfr', JSON.stringify({ taxa: 2, data: '2026-12-29' }));
  kept.delete(folio + 'quote/VWCE.XETRA');
  await ask();
  assert.ok(asked.some((u) => /eodhd/.test(u)));
  for (const k of kept.keys()) assert.ok(k.startsWith(HOST + DEV + '/api/_cache/') || [...before, folio + 'ecb/dfr'].includes(k), 'written where /folio reads: ' + k);
  for (const path of ['/folio-dev/api', '/folio-dev/api/other', '/folio-dev/api/_cache/ecb/dfr']) assert.equal((await dev(new Request(HOST + path), env, { cache, fetch })).status, 404, path);
});

// A browser's storage, and a window with the two of them.
const storage = (kept = {}) => {
  const m = new Map(Object.entries(kept));
  return { m, get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear() };
};
function browser(local, session, sealed) {
  const w = { ready: null, added: [], addEventListener: (name, f) => { if (name === 'DOMContentLoaded') w.ready = f; }, document: { createElement: (tag) => ({ tag }), body: { append: (s) => w.added.push(s) } } };
  Object.defineProperty(w, 'localStorage', { value: local, configurable: !sealed });
  Object.defineProperty(w, 'sessionStorage', { value: session, configurable: true });
  runInNewContext(readFileSync('site/js/separar.js', 'utf8'), { window: w, DOMException });
  return w;
}

test('dev sees, changes and erases only its own keys', () => {
  const real = { 'money.data.v1': 'real', 'money.login': 'in' }, local = storage(real), session = storage({ 'money.login': 'tab' }), w = browser(local, session);
  assert.equal(w.localStorage.length, 0);
  assert.equal(w.localStorage.getItem('money.data.v1'), null);
  assert.equal(w.sessionStorage.getItem('money.login'), null);
  w.localStorage.setItem('money.data.v1', 'dev');
  w.localStorage.removeItem('money.login');
  assert.deepEqual([w.localStorage.length, w.localStorage.key(0), w.localStorage.key(1), w.localStorage.getItem('money.data.v1')], [1, 'money.data.v1', null, 'dev']);
  assert.deepEqual(Object.fromEntries(local.m), { ...real, [MARK + 'money.data.v1']: 'dev' });
  w.localStorage.clear(); w.sessionStorage.clear();
  assert.deepEqual(Object.fromEntries(local.m), real);
  assert.deepEqual(Object.fromEntries(session.m), { 'money.login': 'tab' });
});

test('dev stops at half of the space, and saving the same key again does not count twice', () => {
  const local = storage({ 'money.data.v1': 'x'.repeat(2000000) }), w = browser(local, storage());
  w.localStorage.setItem('a', 'y'.repeat(2400000));
  w.localStorage.setItem('a', 'z'.repeat(2400000));
  assert.throws(() => w.localStorage.setItem('b', 'y'.repeat(200000)), { name: 'QuotaExceededError' });
  assert.equal(w.localStorage.getItem('b'), null);
});

test('the page starts after the separation, and not at all when it fails', () => {
  const w = browser(storage(), storage());
  assert.deepEqual(w.added, [], 'not before the page is read');
  w.ready();
  assert.deepEqual(w.added.map((s) => ({ ...s })), [{ tag: 'script', type: 'module', src: 'js/main.js' }]);
  assert.throws(() => browser(storage(), storage(), true), 'a storage that cannot be replaced');
});

test('the pages keep nothing in a place that the mark does not cover', () => {
  const files = readdirSync('site', { recursive: true }).map((f) => 'site/' + String(f).replaceAll('\\', '/')).filter((f) => /\.(js|html)$/.test(f) && !f.startsWith('site/data/'));
  assert.ok(files.length > 30);
  for (const f of files) {
    const hit = readFileSync(f, 'utf8').match(/indexedDB|document\.cookie|BroadcastChannel|SharedWorker|serviceWorker|navigator\.locks|storage\.getDirectory|\bcaches\.|window\.name\b|addEventListener\(\s*['"]storage['"]|onstorage/);
    assert.equal(hit, null, `${f} uses ${hit}: dev would share it with /folio; separate it in site/js/separar.js first`);
  }
});
