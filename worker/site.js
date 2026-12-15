// Address proxy and refresh for Folio: a Cloudflare Worker on antoniotorres.eu.
//
// GitHub Pages publishes the page at antoniotorres-clients.github.io/folio/ (the repository's name). This Worker
// serves those same files at antoniotorres.eu/folio, so the browser keeps showing antoniotorres.eu. It logs nothing.
//
// The page was first published as Money Viewer at antoniotorres.eu/money-viewer: that address answers with a
// permanent redirect to the same path under /folio, so links and bookmarks keep working. Same origin, so whatever the
// page keeps in the browser is still there.
//
// The page's "Atualizar" button asks this Worker, at /folio/api/atualizar, for today's prices of the positions and
// the ECB deposit rate. The Worker holds the EODHD key (secret EODHD_KEY) and answers only to the owner's refresh code
// (secret FOLIO_TOKEN), so the browser talks to its own address only. It talks to nothing but GitHub Pages and the
// SOURCES below, receives ISINs and tickers only (never units or amounts), and keeps quotes, tickers and the rate in
// Cloudflare's cache for a while, so a second click does not spend the free plan's calls.
//
// Deploy: paste this file into a Worker in the Cloudflare dashboard, add its four routes and its two secrets (see
// README).

export const PAGES_ORIGIN = 'https://antoniotorres-clients.github.io';
export const BASE = '/folio';
export const OLD_BASE = '/money-viewer';
export const API = BASE + '/api/atualizar';
export const EODHD = 'https://eodhd.com/api';
export const ECB = 'https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=jsondata&lastNObservations=1';
// Every host the Worker may reach besides GitHub Pages.
export const SOURCES = ['eodhd.com', 'data-api.ecb.europa.eu'];
// Exchanges that quote UCITS ETFs in euros, in the order a listing is chosen (EODHD's codes).
export const EXCHANGES = ['XETRA', 'F', 'AS', 'PA', 'MI', 'BE', 'STU', 'DU', 'MU', 'HM', 'HA', 'BR'];
export const MAX_ISINS = 20;
const MAX_BODY = 4096;
const MIN_TOKEN = 20;
// Seconds in Cloudflare's cache: a quote is 15 to 20 min late anyway; a ticker barely changes; the rate is daily.
const TTL = { quote: 900, ticker: 2592000, ecb: 21600 };
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const TICKER = /^[A-Z0-9][A-Z0-9-]{0,11}\.[A-Z]{1,6}$/;

// Request headers passed on, so that the browser cache keeps working. Nothing else (no cookies) is sent.
const FORWARDED = ['Accept', 'If-None-Match', 'If-Modified-Since'];

const under = (pathname, base) => pathname === base || pathname.startsWith(base + '/');

// The GitHub Pages address for a path under BASE, or null for anything else. The paths are the same on both sides.
export function upstreamUrl(requestUrl) {
  const url = new URL(requestUrl);
  return under(url.pathname, BASE) ? PAGES_ORIGIN + url.pathname + url.search : null;
}

// The new address for a path under OLD_BASE, or null for anything else.
export function movedUrl(requestUrl) {
  const url = new URL(requestUrl);
  return under(url.pathname, OLD_BASE) ? url.origin + BASE + url.pathname.slice(OLD_BASE.length) + url.search : null;
}

// A redirect from GitHub Pages (such as /folio to /folio/) must stay on the public address.
export function publicLocation(location, publicOrigin) {
  if (!location) return location;
  if (location === PAGES_ORIGIN + BASE || location.startsWith(PAGES_ORIGIN + BASE + '/')) return publicOrigin + location.slice(PAGES_ORIGIN.length);
  return location;
}

function reply(status, message, extra = {}) {
  return new Response(message + '\n', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

// ---------- The refresh (/folio/api/atualizar) ----------

const answer = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

// Compares the code sent with the secret in a time that does not depend on where they differ.
export function sameToken(sent, secret) {
  const a = new TextEncoder().encode(String(sent || '')), b = new TextEncoder().encode(String(secret || ''));
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return d === 0 && b.length >= MIN_TOKEN;
}

// The euro listing of an ISIN from EODHD's search: the first of EXCHANGES that has it. Null when there is none.
export function pickListing(isin, list) {
  if (!Array.isArray(list)) return null;
  const ok = list.filter((x) => x && x.Currency === 'EUR' && EXCHANGES.includes(x.Exchange) && typeof x.Code === 'string' && (!x.ISIN || x.ISIN === isin));
  ok.sort((a, b) => EXCHANGES.indexOf(a.Exchange) - EXCHANGES.indexOf(b.Exchange));
  const t = ok.length ? ok[0].Code + '.' + ok[0].Exchange : null;
  return t && TICKER.test(t) ? t : null;
}

// The last deposit facility rate in the ECB's SDMX JSON: { taxa (% a year), data (YYYY-MM-DD) }, or null.
export function readEcb(j) {
  try {
    const s = Object.values(j.dataSets[0].series)[0];
    const i = Math.max(...Object.keys(s.observations).map(Number));
    const taxa = s.observations[i][0], data = j.structure.dimensions.observation[0].values[i].id;
    return typeof taxa === 'number' && isFinite(taxa) && /^\d{4}-\d{2}-\d{2}$/.test(data) ? { taxa, data } : null;
  } catch { return null; }
}

// A source's JSON, or { erro } in words that never carry the address (and so never the key).
async function source(deps, url) {
  const host = new URL(url).hostname;
  if (!SOURCES.includes(host)) return { erro: 'fonte não permitida' };
  try {
    const r = await deps.fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) return { erro: (host === 'eodhd.com' ? 'EODHD' : 'BCE') + ' respondeu ' + r.status, status: r.status };
    return { json: await r.json() };
  } catch { return { erro: (host === 'eodhd.com' ? 'EODHD' : 'BCE') + ' sem resposta' }; }
}

// Cloudflare's cache, under addresses of the page's own zone that the Worker never serves; nothing in tests.
const cacheKey = (origin, kind, id) => new Request(origin + BASE + '/api/_cache/' + kind + '/' + encodeURIComponent(id));
async function fromCache(deps, key) {
  if (!deps.cache) return null;
  try { const hit = await deps.cache.match(key); return hit ? await hit.json() : null; } catch { return null; }
}
async function toCache(deps, key, value, ttl) {
  if (!deps.cache) return;
  try { await deps.cache.put(key, new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=' + ttl } })); } catch { /* no cache, no harm */ }
}

// The request: { isins: [ISIN], tickers: { ISIN: ticker } }, checked before anything is asked of a source.
export function readAsk(text) {
  let o;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || !Array.isArray(o.isins) || o.isins.length > MAX_ISINS) return null;
  const isins = [...new Set(o.isins)];
  if (!isins.every((x) => typeof x === 'string' && ISIN.test(x))) return null;
  const tickers = {};
  for (const [isin, t] of Object.entries(o.tickers && typeof o.tickers === 'object' ? o.tickers : {})) {
    if (isins.includes(isin) && typeof t === 'string' && TICKER.test(t)) tickers[isin] = t;
  }
  return { isins, tickers };
}

export async function refresh(request, env, deps) {
  if (request.method !== 'POST') return answer(405, { ok: false, erro: 'metodo' });
  const url = new URL(request.url);
  const from = request.headers.get('Origin');
  if (from && from !== url.origin) return answer(403, { ok: false, erro: 'origem' });
  if (!env || !env.EODHD_KEY || String(env.FOLIO_TOKEN || '').length < MIN_TOKEN) return answer(503, { ok: false, erro: 'config' });
  const auth = request.headers.get('Authorization') || '';
  if (!sameToken(auth.startsWith('Bearer ') ? auth.slice(7) : '', env.FOLIO_TOKEN)) return answer(401, { ok: false, erro: 'codigo' });
  const text = await request.text();
  if (text.length > MAX_BODY) return answer(413, { ok: false, erro: 'pedido' });
  const ask = readAsk(text);
  if (!ask) return answer(400, { ok: false, erro: 'pedido' });

  const key = 'api_token=' + encodeURIComponent(env.EODHD_KEY) + '&fmt=json';
  const out = { ok: true, em: new Date().toISOString(), tickers: {}, precos: {}, falhas: {}, bce: null, bceErro: null, cache: 0 };

  // 1. The ticker of each ISIN: the one the page already knows, else the cache, else one search.
  for (const isin of ask.isins) {
    if (ask.tickers[isin]) { out.tickers[isin] = ask.tickers[isin]; continue; }
    const k = cacheKey(url.origin, 'ticker', isin), hit = await fromCache(deps, k);
    if (hit && hit.t) { out.tickers[isin] = hit.t; out.cache++; continue; }
    const r = await source(deps, `${EODHD}/search/${isin}?${key}`);
    if (r.erro) { out.falhas[isin] = r.erro; continue; }
    const t = pickListing(isin, r.json);
    if (!t) { out.falhas[isin] = 'sem cotação em euros'; continue; }
    out.tickers[isin] = t;
    await toCache(deps, k, { t }, TTL.ticker);
  }

  // 2. The quotes: from the cache when recent, the rest in one call (EODHD counts one per ticker).
  const want = [];
  for (const [isin, t] of Object.entries(out.tickers)) {
    const hit = await fromCache(deps, cacheKey(url.origin, 'quote', t));
    if (hit && hit.p) { out.precos[isin] = hit; out.cache++; } else want.push([isin, t]);
  }
  if (want.length) {
    const [first, ...rest] = want.map((w) => w[1]);
    const r = await source(deps, `${EODHD}/real-time/${first}?${rest.length ? 's=' + rest.join(',') + '&' : ''}${key}`);
    const rows = r.json ? (Array.isArray(r.json) ? r.json : [r.json]) : [];
    for (const [isin, t] of want) {
      if (r.erro) { out.falhas[isin] = r.erro; continue; }
      const q = rows.find((x) => x && x.code === t);
      const p = q ? Number(q.close) : NaN, ts = q ? Number(q.timestamp) : NaN;
      if (!(p > 0 && isFinite(p)) || !(ts > 0)) { out.falhas[isin] = 'sem cotação'; continue; }
      out.precos[isin] = { p, ts, bolsa: t.slice(t.lastIndexOf('.') + 1) };
      await toCache(deps, cacheKey(url.origin, 'quote', t), out.precos[isin], TTL.quote);
    }
  }

  // 3. The ECB deposit rate, which needs no key.
  const ek = cacheKey(url.origin, 'ecb', 'dfr'), eh = await fromCache(deps, ek);
  if (eh && eh.taxa !== undefined) { out.bce = eh; out.cache++; } else {
    const r = await source(deps, ECB);
    out.bce = r.json ? readEcb(r.json) : null;
    if (out.bce) await toCache(deps, ek, out.bce, TTL.ecb); else out.bceErro = r.erro || 'resposta do BCE ilegível';
  }
  return answer(200, out);
}

export async function handle(request, env = {}, deps = {}) {
  const url = new URL(request.url);
  deps = { fetch: (...a) => fetch(...a), cache: null, ...deps };
  if (url.pathname === API) return refresh(request, env, deps);
  if (under(url.pathname, BASE + '/api')) return answer(404, { ok: false, erro: 'endereco' }); // never sent to Pages
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Only GET and HEAD', { Allow: 'GET, HEAD' });
  const moved = movedUrl(request.url);
  if (moved) return new Response(null, { status: 301, headers: { Location: moved } });
  const target = upstreamUrl(request.url);
  if (!target) return reply(404, 'Not found');

  const headers = {};
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  let upstream;
  try {
    upstream = await fetch(target, { method: request.method, headers, redirect: 'manual' });
  } catch {
    return reply(502, 'The page could not be reached');
  }

  const out = new Headers(upstream.headers);
  out.delete('Set-Cookie');
  const location = out.get('Location');
  if (location) out.set('Location', publicLocation(location, url.origin));
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export default {
  fetch: (request, env) => handle(request, env, { cache: typeof caches !== 'undefined' ? caches.default : null }),
};
