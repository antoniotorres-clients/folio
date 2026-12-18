// The address Worker (worker/site.js): antoniotorres.eu/folio served from GitHub Pages, the old address moved on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upstreamUrl, publicLocation, movedUrl, handle, pickListing, readEcb, sameToken, sha256hex, quoteTtl, SOURCES, MAX_ISINS } from '../worker/site.js';

test('the Worker maps only /folio to GitHub Pages', () => {
  assert.equal(upstreamUrl('https://antoniotorres.eu/folio/'), 'https://antoniotorres-clients.github.io/folio/');
  assert.equal(upstreamUrl('https://antoniotorres.eu/folio/js/main.js?x=1'), 'https://antoniotorres-clients.github.io/folio/js/main.js?x=1');
  assert.equal(upstreamUrl('https://antoniotorres.eu/folio'), 'https://antoniotorres-clients.github.io/folio');
  assert.equal(upstreamUrl('https://antoniotorres.eu/foliox/'), null);
  assert.equal(upstreamUrl('https://antoniotorres.eu/money-viewer/'), null);
  assert.equal(upstreamUrl('https://antoniotorres.eu/eco-viewer/'), null);
});

test('the old address /money-viewer moves on to the same path under /folio', () => {
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewer/'), 'https://antoniotorres.eu/folio/');
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewer'), 'https://antoniotorres.eu/folio');
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewer/js/main.js?x=1'), 'https://antoniotorres.eu/folio/js/main.js?x=1');
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewerx/'), null);
  assert.equal(movedUrl('https://antoniotorres.eu/folio/'), null);
});

test('a request to the old address gets a 301 without reaching GitHub Pages', async () => {
  const r = await handle(new Request('https://antoniotorres.eu/money-viewer/?x=1'));
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('Location'), 'https://antoniotorres.eu/folio/?x=1');
  assert.equal((await handle(new Request('https://antoniotorres.eu/money-viewer/', { method: 'POST' }))).status, 405);
});

test('redirects from GitHub Pages stay on the public address', () => {
  assert.equal(publicLocation('https://antoniotorres-clients.github.io/folio/', 'https://antoniotorres.eu'), 'https://antoniotorres.eu/folio/');
  assert.equal(publicLocation('/folio/', 'https://antoniotorres.eu'), '/folio/');
  assert.equal(publicLocation('https://example.org/', 'https://antoniotorres.eu'), 'https://example.org/');
});

test('the share card image is served from GitHub Pages as it is, PNG type and bytes untouched', async (t) => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    asked.push([String(url), init]);
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=600', 'Set-Cookie': 'x=1' } });
  });
  const r = await handle(new Request('https://antoniotorres.eu/folio/og-image.png', { headers: { Cookie: 'a=b', 'If-None-Match': '"e"' } }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'image/png');
  assert.equal(r.headers.get('Cache-Control'), 'max-age=600');
  assert.equal(r.headers.get('Set-Cookie'), null);
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), png);
  assert.equal(asked.length, 1);
  assert.equal(asked[0][0], 'https://antoniotorres-clients.github.io/folio/og-image.png');
  assert.deepEqual(asked[0][1].headers, { 'If-None-Match': '"e"' });
});

// ---------- The refresh (/folio/api/atualizar) ----------
// The sources are stand-ins: EODHD's search and live quotes and the ECB's SDMX JSON, in the shapes read on
// 2026-12-15. Cloudflare's cache is a Map.
// Fictional values, built at run time so that no secret scanner mistakes them for real ones.
// KEY stands for a login's key (login.js accessKey); FOLIO_ACESSOS holds its SHA-256, as tools/login-hash.mjs prints it.
const KEY = 'a1'.repeat(32), OTHER = 'b2'.repeat(32);
const ENV = { EODHD_KEY: 'k'.repeat(24), FOLIO_TOKEN: 't'.repeat(30), FOLIO_ACESSOS: (await sha256hex(OTHER)) + ', ' + (await sha256hex(KEY)) };
const VWCE = 'IE00BK5BQT80', IWDA = 'IE00B4L5Y983', XEON = 'LU0290358497', NONE = 'IE0000000006';
const ECB_JSON = { dataSets: [{ series: { '0:0:0:0:0:0:0': { observations: { 0: [2.5] } } } }], structure: { dimensions: { observation: [{ values: [{ id: '2026-12-15' }] }] } } };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

function sources({ liveStatus = 200 } = {}) {
  const calls = [], store = new Map();
  const search = {
    [VWCE]: [{ Code: 'VWCE', Exchange: 'LSE', Currency: 'GBP' }, { Code: 'VWCE', Exchange: 'F', Currency: 'EUR' }, { Code: 'VWCE', Exchange: 'XETRA', Currency: 'EUR' }],
    [IWDA]: [{ Code: 'IWDA', Exchange: 'LSE', Currency: 'USD' }, { Code: 'EUNL', Exchange: 'XETRA', Currency: 'EUR' }],
    [XEON]: [{ Code: 'XEON', Exchange: 'XETRA', Currency: 'EUR' }],
    [NONE]: [{ Code: 'ABC', Exchange: 'LSE', Currency: 'USD' }],
  };
  const live = {
    'VWCE.XETRA': { code: 'VWCE.XETRA', timestamp: 1797328380, close: 163.48, previousClose: 164.52 },
    'EUNL.XETRA': { code: 'EUNL.XETRA', timestamp: 1797328380, close: 125.65, previousClose: 126.275 },
    'XEON.XETRA': { code: 'XEON.XETRA', timestamp: 'NA', close: 'NA', previousClose: 151.098 },
  };
  const fetch = async (u) => {
    calls.push(u);
    const url = new URL(u);
    if (url.hostname === 'data-api.ecb.europa.eu') return json(ECB_JSON);
    if (url.pathname.startsWith('/api/search/')) return json(search[url.pathname.split('/').pop()] || []);
    if (url.pathname.startsWith('/api/real-time/')) {
      if (liveStatus !== 200) return json({ error: 'limit' }, liveStatus);
      const all = [url.pathname.split('/').pop(), ...(url.searchParams.get('s') || '').split(',').filter(Boolean)];
      const rows = all.map((t) => live[t] || { code: t, close: 'NA', timestamp: 'NA' });
      return json(rows.length === 1 ? rows[0] : rows);
    }
    return new Response('not here', { status: 404 });
  };
  const cache = { match: async (k) => (store.has(k.url) ? new Response(store.get(k.url)) : undefined), put: async (k, r) => { store.set(k.url, await r.text()); } };
  return { calls, deps: { fetch, cache } };
}
const ask = (body, { token = KEY, method = 'POST', headers = {}, path = '/folio/api/atualizar' } = {}) =>
  new Request('https://antoniotorres.eu' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined });

test('the refresh answers only to a login\'s key, from the page itself, once the secrets are set', async () => {
  const s = sources(), body = { isins: [VWCE] };
  assert.equal((await handle(ask(body, { token: '' }), ENV, s.deps)).status, 401);
  assert.equal((await handle(ask(body, { token: KEY.slice(0, 63) + 'f' }), ENV, s.deps)).status, 401);
  assert.equal((await handle(ask(body, { token: ENV.FOLIO_TOKEN }), ENV, s.deps)).status, 401, 'the admin code is not a login');
  assert.equal((await handle(ask(body, { token: await sha256hex(KEY) }), ENV, s.deps)).status, 401, 'the secret itself opens nothing');
  assert.equal((await handle(ask(body, { token: OTHER }), ENV, s.deps)).status, 200, 'every login of the secret');
  s.calls.length = 0;
  assert.equal((await handle(ask(body, { headers: { Origin: 'https://example.org' } }), ENV, s.deps)).status, 403);
  assert.equal((await handle(ask(body), { FOLIO_ACESSOS: ENV.FOLIO_ACESSOS }, s.deps)).status, 503);
  assert.equal((await handle(ask(body), { ...ENV, FOLIO_ACESSOS: 'not-a-hash' }, s.deps)).status, 503);
  assert.equal((await handle(ask(body, { method: 'GET' }), ENV, s.deps)).status, 405);
  const other = await handle(ask(null, { method: 'GET', path: '/folio/api/_cache/quote/VWCE.XETRA' }), ENV, s.deps);
  assert.equal(other.status, 404);
  assert.equal(s.calls.length, 0, 'no source is asked before the checks pass, and the cache is never served');
  assert.ok(sameToken(ENV.FOLIO_TOKEN, ENV.FOLIO_TOKEN));
  assert.ok(!sameToken('', ''));
});

test('a malformed request is refused before any source is asked', async () => {
  const s = sources();
  for (const body of [{}, { isins: 'IE00BK5BQT80' }, { isins: ['IE00BK5BQT8'] }, { isins: ['ie00bk5bqt80'] }, { isins: Array.from({ length: MAX_ISINS + 1 }, (_, i) => 'IE' + String(i).padStart(9, '0') + '0') }]) {
    assert.equal((await handle(ask(body), ENV, s.deps)).status, 400, JSON.stringify(body).slice(0, 40));
  }
  assert.equal(s.calls.length, 0);
});

test('a refresh finds the euro listing, asks every quote in one call, reads the ECB rate, and never returns the key', async () => {
  const s = sources();
  const r = await handle(ask({ isins: [VWCE, IWDA] }), ENV, s.deps);
  assert.equal(r.status, 200);
  const text = await r.text(), o = JSON.parse(text);
  assert.ok(!text.includes(ENV.EODHD_KEY) && !text.includes(ENV.FOLIO_TOKEN) && !text.includes(KEY));
  assert.deepEqual(o.tickers, { [VWCE]: 'VWCE.XETRA', [IWDA]: 'EUNL.XETRA' });
  assert.deepEqual(o.precos[VWCE], { p: 163.48, ts: 1797328380, bolsa: 'XETRA' });
  assert.equal(o.precos[IWDA].p, 125.65);
  assert.deepEqual(o.bce, { taxa: 2.5, data: '2026-12-15' });
  assert.deepEqual(o.falhas, {});
  assert.equal(s.calls.filter((u) => u.includes('/real-time/')).length, 1);
  assert.ok(s.calls.every((u) => SOURCES.includes(new URL(u).hostname)));
});

test('known tickers skip the search, and a second click within the cache time asks no source', async () => {
  const k = sources();
  await handle(ask({ isins: [VWCE, IWDA], tickers: { [VWCE]: 'VWCE.XETRA', [IWDA]: 'EUNL.XETRA' } }), ENV, k.deps);
  assert.equal(k.calls.filter((u) => u.includes('/search/')).length, 0);
  const s = sources();
  await handle(ask({ isins: [VWCE, IWDA] }), ENV, s.deps);
  assert.equal(s.calls.length, 4, 'two searches, one call for both quotes, the ECB');
  const n = s.calls.length;
  const o = await (await handle(ask({ isins: [VWCE, IWDA] }), ENV, s.deps)).json();
  assert.equal(s.calls.length, n, 'tickers, quotes and the rate all come from the cache');
  assert.equal(o.precos[VWCE].p, 163.48);
  assert.equal(o.cache, 5);
});

test('a missing listing, a missing quote and a refusal by EODHD are told per ISIN, without the key', async () => {
  const s = sources();
  const o = await (await handle(ask({ isins: [VWCE, XEON, NONE] }), ENV, s.deps)).json();
  assert.equal(o.falhas[NONE], 'sem cotação em euros');
  assert.equal(o.falhas[XEON], 'sem cotação');
  assert.ok(o.precos[VWCE]);
  const t = sources({ liveStatus: 402 });
  const text = await (await handle(ask({ isins: [VWCE] }), ENV, t.deps)).text();
  assert.equal(JSON.parse(text).falhas[VWCE], 'EODHD respondeu 402');
  assert.ok(!text.includes(ENV.EODHD_KEY));
});

test('the listing in euros follows the order of the exchanges; the ECB rate is read from SDMX JSON', () => {
  assert.equal(pickListing(VWCE, [{ Code: 'VWCE', Exchange: 'F', Currency: 'EUR' }, { Code: 'VWCE', Exchange: 'XETRA', Currency: 'EUR' }]), 'VWCE.XETRA');
  assert.equal(pickListing(VWCE, [{ Code: 'VWCE', Exchange: 'XETRA', Currency: 'EUR', ISIN: 'IE00B4L5Y983' }]), null);
  assert.equal(pickListing(VWCE, [{ Code: 'VWRL', Exchange: 'LSE', Currency: 'GBP' }]), null);
  assert.equal(pickListing(VWCE, null), null);
  assert.deepEqual(readEcb(ECB_JSON), { taxa: 2.5, data: '2026-12-15' });
  assert.equal(readEcb({}), null);
});

test('a quote stays in the cache until the end of the session in Frankfurt, then until 09:00 of the next weekday', () => {
  const at = (iso) => quoteTtl(new Date(iso));
  // Winter (UTC+1): Thursday 17 December 2026.
  assert.equal(at('2026-12-17T09:00:00Z'), (17 * 60 + 55 - 10 * 60) * 60, '10:00 in Frankfurt: until 17:55');
  assert.equal(at('2026-12-17T16:54:00Z'), 60, 'a minute before the end: the shortest');
  assert.equal(at('2026-12-17T17:00:00Z'), 15 * 3600, '18:00: until Friday 09:00');
  assert.equal(at('2026-12-17T06:00:00Z'), 2 * 3600, '07:00: until 09:00 the same day');
  assert.equal(at('2026-12-18T17:00:00Z'), (6 + 48 + 9) * 3600, 'Friday 18:00: until Monday 09:00');
  assert.equal(at('2026-12-19T11:00:00Z'), (12 + 24 + 9) * 3600, 'Saturday noon: until Monday 09:00');
  // Summer (UTC+2): Wednesday 15 July 2026, 10:00 in Frankfurt is 08:00 UTC.
  assert.equal(at('2026-07-15T08:00:00Z'), (7 * 60 + 55) * 60);
});

test('a second refresh by another person in the same session asks EODHD nothing more', async () => {
  const s = sources();
  const now = () => new Date('2026-12-17T09:00:00Z');
  await handle(ask({ isins: [VWCE] }), ENV, { ...s.deps, now });
  const n = s.calls.filter((u) => u.includes('/real-time/')).length;
  await handle(ask({ isins: [VWCE] }, { token: OTHER }), ENV, { ...s.deps, now });
  assert.equal(s.calls.filter((u) => u.includes('/real-time/')).length, n);
});
