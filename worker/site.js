// Address proxy and refresh for Folio: a Cloudflare Worker on antoniotorres.eu.
//
// GitHub Pages publishes the page at antoniotorres-clients.github.io/folio/ (the repository's name). This Worker
// serves those same files at antoniotorres.eu/folio, so the browser keeps showing antoniotorres.eu. It logs nothing.
//
// The page was first published as Money Viewer at antoniotorres.eu/money-viewer: that address answers with a
// permanent redirect to the same path under /folio, so links and bookmarks keep working. Same origin, so whatever the
// page keeps in the browser is still there.
//
// The page's "Atualizar" button asks this Worker, at /folio/api/atualizar, for today's prices of the positions, the
// monthly closes the page still lacks (about a year back) and the ECB deposit rate. The Worker holds the EODHD key (secret EODHD_KEY) and answers only to the owner's refresh code
// (secret FOLIO_TOKEN), so the browser talks to its own address only. It talks to nothing but GitHub Pages and the
// SOURCES below, receives ISINs and tickers only (never units or amounts), and keeps quotes, tickers and the rate in
// Cloudflare's cache for a while, so a second click does not spend the free plan's calls.
//
// Once an hour a Cron Trigger runs its scheduled task, which renews the returns and risk of the ETF base of
// Recomendações from Alpha Vantage (secret ALPHAVANTAGE_KEY), one ETF a run, and keeps them in KV (binding FOLIO_KV)
// until the button brings them to the page. See "The ETF figures of Recomendações" below.
//
// Deploy: paste this file into a Worker in the Cloudflare dashboard, add its four routes, its three secrets, its KV
// binding and its Cron Trigger (see README).

export const PAGES_ORIGIN = 'https://antoniotorres-clients.github.io';
export const BASE = '/folio';
export const OLD_BASE = '/money-viewer';
export const API = BASE + '/api/atualizar';
export const EODHD = 'https://eodhd.com/api';
export const ECB = 'https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=jsondata&lastNObservations=1';
// Every host the Worker may reach besides GitHub Pages.
export const SOURCES = ['eodhd.com', 'data-api.ecb.europa.eu', 'www.alphavantage.co'];
// Exchanges that quote UCITS ETFs in euros, in the order a listing is chosen (EODHD's codes).
export const EXCHANGES = ['XETRA', 'F', 'AS', 'PA', 'MI', 'BE', 'STU', 'DU', 'MU', 'HM', 'HA', 'BR'];
export const MAX_ISINS = 20;
// Monthly closes: at most this many ETFs in one call (each costs one EODHD call), at most this many months back.
export const MAX_HIST = 10, HIST_MONTHS = 12;
const MAX_BODY = 8192;
const MIN_TOKEN = 20;
// Seconds in Cloudflare's cache: a quote is 15 to 20 min late anyway; a ticker barely changes; the rate is daily.
const TTL = { quote: 900, ticker: 2592000, ecb: 21600, eod: 86400 };
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const TICKER = /^[A-Z0-9][A-Z0-9-]{0,11}\.[A-Z]{1,6}$/;
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
// The month (YYYY-MM) n months before a month.
const monthsBack = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };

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

// ---------- The ETF figures of Recomendações (a scheduled task, once an hour) ----------
// The page sends, with each refresh, the ISIN and Alpha Vantage symbol of every ETF of its base (public identifiers,
// never units or amounts); the Worker keeps that list in its KV store (binding FOLIO_KV). Once an hour the scheduled
// task asks Alpha Vantage (secret ALPHAVANTAGE_KEY, free key: 25 calls a day) for the weekly history of one ETF whose
// figures are older than the last whole month, computes its returns, volatility and drawdowns, and keeps them in KV;
// in the first two days of a month every ETF is done. The refresh gives them back once every ETF of the list has the
// month's figures, so that the page never mixes two months. The same functions build the first base on the owner's
// machine (tools/etf-base.mjs), so both give the same numbers.
//
// The figures, from closes [[YYYY-MM-DD, close]] in date order (weekly, adjusted for distributions), up to a reference
// day (the last close of the last whole month); in percent with two decimals, or null when the closes do not cover the
// whole period:
// - ret_1a, ret_3a, ret_5a: from the close on or before the same day 1, 3 or 5 years earlier; ret_2022: from the last
//   close of 2021 to the last close of 2022.
// - vol_1a, vol_3a, vol_5a: standard deviation (n - 1) of the returns from one close to the next, times the square
//   root of the closes in a year (52 weekly, 252 daily).
// - mdd_3a, mdd_5a, mdd_max: the deepest fall from a previous high, the last one since the first close.
export const ALPHA = 'https://www.alphavantage.co/query';
export const MAX_ETFS = 60;
export const KV_LISTA = 'etf:lista', KV_METRICAS = 'etf:metricas', KV_TENTATIVA = 'etf:tentativa';
// Runs of one ETF cut short (the CPU limit, an answer that breaks the code) before it waits for the next month.
export const MAX_TENTATIVAS = 3;
export const CAMPOS = ['ret_1a', 'ret_3a', 'ret_5a', 'ret_2022', 'vol_1a', 'vol_3a', 'vol_5a', 'mdd_3a', 'mdd_5a', 'mdd_max'];
const FOLGA = 7; // a period may start up to a week before the first close (weekends, holidays, a listing on a Monday)

const r2 = (x) => Math.round(x * 100) / 100;
const dia = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;

// The same day `anos` years before (29 February falls back to 28).
export function anosAntes(d, anos) {
  const y = Number(d.slice(0, 4)) - anos, md = d.slice(5);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return y + '-' + (md === '02-29' && !leap ? '02-28' : md);
}

// The index of the last close on or before d, or -1.
export function ate(serie, d) {
  let lo = 0, hi = serie.length - 1, out = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (serie[m][0] <= d) { out = m; lo = m + 1; } else hi = m - 1; }
  return out;
}

// The index of the close that opens a period starting on d: the last one on or before d, or the first one when the
// series starts at most FOLGA days after d; -1 when the series starts later.
function inicio(serie, d) {
  const i = ate(serie, d);
  if (i >= 0) return i;
  return serie.length && dia(serie[0][0]) - dia(d) <= FOLGA ? 0 : -1;
}

export function retorno(serie, de, para) {
  const a = inicio(serie, de), b = ate(serie, para);
  if (a < 0 || b <= a) return null;
  return r2((serie[b][1] / serie[a][1] - 1) * 100);
}

// The closes in a year, from the usual gap between two: 252 (daily), 52 (weekly) or 12 (monthly).
export function porAno(serie) {
  const g = [];
  for (let i = 1; i < serie.length; i++) g.push(dia(serie[i][0]) - dia(serie[i - 1][0]));
  if (!g.length) return null;
  const m = g.sort((x, y) => x - y)[g.length >> 1];
  return m <= 3 ? 252 : m <= 10 ? 52 : 12;
}

// pa: the closes in a year, when the caller already has them (porAno reads the whole series).
export function volatilidade(serie, de, para, pa) {
  const a = inicio(serie, de), b = ate(serie, para);
  if (a < 0 || b - a < 10) return null;
  const r = [];
  for (let i = a + 1; i <= b; i++) r.push(serie[i][1] / serie[i - 1][1] - 1);
  const m = r.reduce((s, x) => s + x, 0) / r.length;
  const v = r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1);
  return r2(Math.sqrt(v * (pa || porAno(serie))) * 100);
}

export function quedaMax(serie, de, para) {
  const a = de === null ? (serie.length ? 0 : -1) : inicio(serie, de), b = ate(serie, para);
  if (a < 0 || b <= a) return null;
  let topo = serie[a][1], pior = 0;
  for (let i = a; i <= b; i++) { const c = serie[i][1]; if (c > topo) topo = c; else pior = Math.min(pior, c / topo - 1); }
  return r2(pior * 100);
}

// The last trading day of the month before `hoje` that the series has: the reference day of the figures.
export function referencia(serie, hoje) {
  const i = ate(serie, hoje.slice(0, 8) + '00'); // the day before the 1st of this month
  return i < 0 ? null : serie[i][0];
}

export function metricas(serie, ref) {
  const y = (n) => anosAntes(ref, n), last2021 = ate(serie, '2021-12-31'), pa = porAno(serie);
  const ano2022 = ref >= '2022-12-31' && last2021 >= 0 && dia('2021-12-31') - dia(serie[last2021][0]) <= FOLGA
    ? retorno(serie, serie[last2021][0], '2022-12-31') : null;
  return {
    ret_1a: retorno(serie, y(1), ref), ret_3a: retorno(serie, y(3), ref), ret_5a: retorno(serie, y(5), ref), ret_2022: ano2022,
    vol_1a: volatilidade(serie, y(1), ref, pa), vol_3a: volatilidade(serie, y(3), ref, pa), vol_5a: volatilidade(serie, y(5), ref, pa),
    mdd_3a: quedaMax(serie, y(3), ref), mdd_5a: quedaMax(serie, y(5), ref), mdd_max: quedaMax(serie, null, ref),
  };
}

// An answer with the key taken out: Alpha Vantage repeats the key in its notes (the day's limit).
export function tapar(texto, chave) {
  const s = String(texto ?? '');
  return chave && chave.length >= 4 ? s.split(chave).join('(a tua chave)') : s;
}

// Alpha Vantage's answer to TIME_SERIES_WEEKLY_ADJUSTED as a series [[YYYY-MM-DD, adjusted close]] in date order, or
// why there is none: { erro } for a symbol it does not know or an answer it cannot read, { limite } when the day's
// requests are spent (Alpha Vantage answers 200 with a note then).
export function avSerie(json) {
  if (!json || typeof json !== 'object') return { erro: 'resposta ilegível' };
  if (json['Error Message']) return { erro: 'símbolo desconhecido' };
  const nota = String(json.Information || json.Note || '');
  if (nota && /limit|requests per|premium|sparingly/i.test(nota)) return { limite: nota.slice(0, 200) };
  const ts = json['Weekly Adjusted Time Series'];
  if (!ts || typeof ts !== 'object') return { erro: nota ? nota.slice(0, 200) : 'resposta sem fechos' };
  const serie = [];
  for (const [d, r] of Object.entries(ts)) {
    const c = r ? Number(r['5. adjusted close'] ?? r['4. close']) : NaN;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && c > 0 && isFinite(c)) serie.push([d, c]);
  }
  serie.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  return serie.length ? { serie } : { erro: 'resposta sem fechos' };
}

// Alpha Vantage's answer as text: CSV (datatype=csv, newest first, the lighter one to read: about 100 KB for 27 years
// against 250 KB of JSON, within the free plan's 10 ms of CPU) or JSON (an error, the day's limit, or an answer that
// ignored datatype). The same result as avSerie.
export function avLer(texto) {
  const s = String(texto ?? '').trim();
  if (s[0] === '{') { try { return avSerie(JSON.parse(s)); } catch { return { erro: 'resposta ilegível' }; } }
  const nl = s.indexOf('\n'), head = (nl < 0 ? s : s.slice(0, nl)).split(',').map((x) => x.trim());
  let c = head.indexOf('adjusted close');
  if (c < 0) c = head.indexOf('close');
  if (head[0] !== 'timestamp' || c < 0) return { erro: 'resposta ilegível' };
  // Line by line without splitting each one: the date, then the field after the c-th comma.
  const serie = [], DIA = /^\d{4}-\d{2}-\d{2}$/;
  for (let i = nl < 0 ? s.length : nl + 1; i < s.length;) {
    let fim = s.indexOf('\n', i);
    if (fim < 0) fim = s.length;
    let a = i;
    for (let k = 0; k < c && a >= 0 && a < fim; k++) { a = s.indexOf(',', a) + 1; if (a === 0 || a > fim) a = -1; }
    if (a > 0) {
      let b = s.indexOf(',', a);
      if (b < 0 || b > fim) b = fim;
      const d = s.slice(i, i + 10), v = Number(s.slice(a, b));
      if (DIA.test(d) && s[i + 10] === ',' && v > 0 && isFinite(v)) serie.push([d, v]);
    }
    i = fim + 1;
  }
  serie.reverse();
  for (let i = 1; i < serie.length; i++) {
    if (serie[i - 1][0] >= serie[i][0]) { serie.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)); break; }
  }
  return serie.length ? { serie } : { erro: 'resposta sem fechos' };
}

// The last day of the month before the day d (YYYY-MM-DD): an ETF asked after it already has that month's figures.
export const fimMesAnterior = (d) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);

// One run of the scheduled task: at most one call to Alpha Vantage. Returns what it did, in a word (for the tests and
// the Cron Trigger's log). deps: { fetch, now }.
export async function colher(env, deps) {
  const kv = env && env.FOLIO_KV, key = env && env.ALPHAVANTAGE_KEY;
  if (!kv || !key) return 'config';
  const lista = await kv.get(KV_LISTA, 'json');
  if (!lista || !Object.keys(lista).length) return 'sem lista';
  const M = (await kv.get(KV_METRICAS, 'json')) || {};
  for (const i of Object.keys(M)) if (!lista[i]) delete M[i];
  const hoje = deps.now().toISOString().slice(0, 10), fim = fimMesAnterior(hoje);
  // An ETF never asked first, then the one asked longest ago; one asked after the end of the last whole month (with
  // figures or with an answer that said why not) waits for the next month, unless its symbol changed.
  const fila = Object.keys(lista).filter((i) => !M[i] || M[i].simbolo !== lista[i] || !(M[i].pedido > fim))
    .sort((a, b) => ((M[a] && M[a].pedido) || '').localeCompare((M[b] && M[b].pedido) || ''));
  if (!fila.length) return 'em dia';
  const isin = fila[0], simbolo = lista[isin], mes = hoje.slice(0, 7);
  // An ETF whose runs were cut short MAX_TENTATIVAS times this month waits for the next one, so that it never holds
  // the others; no call is spent on it.
  const tent = (await kv.get(KV_TENTATIVA, 'json')) || {};
  const vezes = tent.isin === isin && tent.mes === mes ? Number(tent.vezes) || 0 : 0;
  if (vezes >= MAX_TENTATIVAS) {
    M[isin] = { simbolo, pedido: hoje, erro: 'o cálculo não terminou no servidor' };
    await kv.put(KV_METRICAS, JSON.stringify(M));
    return 'desistiu ' + isin;
  }
  const url = ALPHA + '?' + new URLSearchParams({ function: 'TIME_SERIES_WEEKLY_ADJUSTED', symbol: simbolo, datatype: 'csv', apikey: key });
  if (!SOURCES.includes(new URL(url).hostname)) return 'fonte não permitida';
  let texto;
  try {
    const r = await deps.fetch(url);
    if (!r.ok) return 'erro ' + r.status;
    texto = tapar(await r.text(), key);
  } catch { return 'sem resposta'; }
  // A short answer is read at once: the day's limit (nothing written, the same ETF next hour) or an error. Before the
  // heavy part the attempt is noted apart (another key, so the one write a second per key holds).
  let a = texto.length < 4000 ? avLer(texto) : null;
  if (a && a.limite) return 'limite';
  if (!a || !a.erro) { await kv.put(KV_TENTATIVA, JSON.stringify({ isin, mes, vezes: vezes + 1 })); a = a || avLer(texto); }
  if (a.limite) return 'limite';
  if (a.erro) M[isin] = { simbolo, pedido: hoje, erro: a.erro };
  else {
    const ref = referencia(a.serie, hoje);
    M[isin] = { simbolo, pedido: hoje, data_ref: ref, desde: a.serie[0][0], ...(ref ? metricas(a.serie, ref) : {}) };
  }
  await kv.put(KV_METRICAS, JSON.stringify(M));
  return a.erro ? 'erro ' + isin : 'ok ' + isin;
}

// The refresh's part: the list remembered (written only when it changed), and the figures once every ETF of the list
// has the month's: { completo, feitos, total, ref (the latest reference day), calc (the day the last ETF was done),
// m: { ISIN: { data_ref, desde, ...CAMPOS } }, falhas: { ISIN: erro } }.
export async function etfAnswer(kv, etfs, now) {
  const lista = await kv.get(KV_LISTA, 'json');
  const norm = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, o[k]]));
  if (norm(lista) !== norm(etfs)) await kv.put(KV_LISTA, JSON.stringify(etfs));
  const M = (await kv.get(KV_METRICAS, 'json')) || {}, fim = fimMesAnterior(now.toISOString().slice(0, 10));
  const isins = Object.keys(etfs), done = isins.filter((i) => M[i] && M[i].simbolo === etfs[i] && M[i].pedido > fim);
  const out = { completo: done.length === isins.length, feitos: done.length, total: isins.length, ref: null, calc: null, m: {}, falhas: {} };
  if (!out.completo) return out;
  for (const i of done) {
    if (!out.calc || M[i].pedido > out.calc) out.calc = M[i].pedido;
    if (M[i].erro || !M[i].data_ref) { out.falhas[i] = M[i].erro || 'sem fechos do mês'; continue; }
    const o = { data_ref: M[i].data_ref, desde: M[i].desde };
    for (const k of CAMPOS) o[k] = typeof M[i][k] === 'number' ? M[i][k] : null;
    out.m[i] = o;
    if (!out.ref || o.data_ref > out.ref) out.ref = o.data_ref;
  }
  return out;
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

// The monthly closes in EODHD's monthly EOD rows: { 'YYYY-MM': close } for the months before `cur`. Each row is dated
// on the month's first trading day and carries the month's last close (the current month: the latest one).
export function readEod(rows, cur) {
  if (!Array.isArray(rows)) return null;
  const out = {};
  for (const r of rows) {
    const m = r && typeof r.date === 'string' ? r.date.slice(0, 7) : '', c = r ? Number(r.close) : NaN;
    if (YM.test(m) && m < cur && c > 0 && isFinite(c)) out[m] = c;
  }
  return out;
}

// The request: { isins: [ISIN], tickers: { ISIN: ticker }, hist: { ISIN: 'YYYY-MM' }, etfs: { ISIN: symbol } },
// checked before anything is asked of a source. hist names, per ETF, the oldest month whose close the page lacks; it
// may name an ETF no longer held. etfs is the ETF base of Recomendações, for the scheduled task.
export function readAsk(text) {
  let o;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || !Array.isArray(o.isins) || o.isins.length > MAX_ISINS) return null;
  const isins = [...new Set(o.isins)];
  if (!isins.every((x) => typeof x === 'string' && ISIN.test(x))) return null;
  const hist = {};
  if (o.hist !== undefined) {
    if (!o.hist || typeof o.hist !== 'object' || Array.isArray(o.hist)) return null;
    const e = Object.entries(o.hist);
    if (e.length > MAX_HIST || !e.every(([i, m]) => ISIN.test(i) && typeof m === 'string' && YM.test(m))) return null;
    e.forEach(([i, m]) => { hist[i] = m; });
  }
  const etfs = {};
  if (o.etfs !== undefined) {
    if (!o.etfs || typeof o.etfs !== 'object' || Array.isArray(o.etfs)) return null;
    const e = Object.entries(o.etfs);
    if (e.length > MAX_ETFS || !e.every(([i, s]) => ISIN.test(i) && typeof s === 'string' && TICKER.test(s))) return null;
    e.forEach(([i, s]) => { etfs[i] = s; });
  }
  const all = [...new Set([...isins, ...Object.keys(hist)])];
  if (all.length > MAX_ISINS) return null;
  const tickers = {};
  for (const [isin, t] of Object.entries(o.tickers && typeof o.tickers === 'object' ? o.tickers : {})) {
    if (all.includes(isin) && typeof t === 'string' && TICKER.test(t)) tickers[isin] = t;
  }
  return { isins, tickers, hist, etfs, all };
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
  const out = { ok: true, em: new Date().toISOString(), tickers: {}, precos: {}, falhas: {}, fechos: {}, fechosFalhas: {}, bce: null, bceErro: null, cache: 0 };
  const now = deps.now ? deps.now() : new Date();

  // 1. The ticker of each ISIN (held, or with closes asked): the one the page already knows, else the cache, else one
  // search.
  for (const isin of ask.all) {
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
  for (const [isin, t] of Object.entries(out.tickers).filter(([i]) => ask.isins.includes(i))) {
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

  // 3. The monthly closes asked: one call per ETF, from the month asked (at most HIST_MONTHS back) to today; the
  // current month, not over yet, is left out. Kept a day in the cache.
  const cur = now.toISOString().slice(0, 7), oldest = monthsBack(cur, HIST_MONTHS), last = monthsBack(cur, 1);
  for (const [isin, m] of Object.entries(ask.hist)) {
    const t = out.tickers[isin];
    if (!t) { out.fechosFalhas[isin] = out.falhas[isin] || 'sem cotação em euros'; if (!ask.isins.includes(isin)) delete out.falhas[isin]; continue; }
    const from = m < oldest ? oldest : m;
    if (from > last) continue;
    const k = cacheKey(url.origin, 'eod', t + '|' + from + '|' + cur), hit = await fromCache(deps, k);
    if (hit && hit.f) { out.fechos[isin] = hit.f; out.cache++; continue; }
    const r = await source(deps, `${EODHD}/eod/${t}?period=m&from=${from}-01&to=${now.toISOString().slice(0, 10)}&${key}`);
    if (r.erro) { out.fechosFalhas[isin] = r.erro; continue; }
    const f = readEod(r.json, cur);
    if (!f || !Object.keys(f).length) { out.fechosFalhas[isin] = 'sem fechos'; continue; }
    out.fechos[isin] = f;
    await toCache(deps, k, { f }, TTL.eod);
  }

  // 4. The ECB deposit rate, which needs no key.
  const ek = cacheKey(url.origin, 'ecb', 'dfr'), eh = await fromCache(deps, ek);
  if (eh && eh.taxa !== undefined) { out.bce = eh; out.cache++; } else {
    const r = await source(deps, ECB);
    out.bce = r.json ? readEcb(r.json) : null;
    if (out.bce) await toCache(deps, ek, out.bce, TTL.ecb); else out.bceErro = r.erro || 'resposta do BCE ilegível';
  }

  // 5. The ETF figures the scheduled task keeps, for the base of Recomendações the page sent.
  if (Object.keys(ask.etfs).length) {
    if (!env.FOLIO_KV || !env.ALPHAVANTAGE_KEY) out.etf = { config: true };
    else { try { out.etf = await etfAnswer(env.FOLIO_KV, ask.etfs, now); } catch { out.etf = { erro: 'armazenamento indisponível' }; } }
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
  // The Cron Trigger (once an hour, for example "17 * * * *"): one ETF of Recomendações at a time.
  scheduled: (controller, env, ctx) => ctx.waitUntil(colher(env, { fetch: (...a) => fetch(...a), now: () => new Date(controller.scheduledTime) })),
};
