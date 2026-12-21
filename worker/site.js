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
// monthly closes the page still lacks (about a year back) and the ECB deposit rate. At /folio/api/referencia it serves
// the reference data of Histórico (index series and inflation) and Recomendações (the ETF base with the last month's
// returns and risk), asked after each login and with each refresh. The Worker holds the EODHD key (secret EODHD_KEY)
// and answers only to a key derived from a login allowed on it (secret FOLIO_ACESSOS, see "Access" below), so the browser
// talks to its own address only and no one types a code. It talks to nothing but GitHub Pages and the SOURCES below,
// receives ISINs and tickers only (never units or amounts), and keeps quotes, tickers and the rate in Cloudflare's
// cache, so that a second click, or another person's, does not spend the free plan's calls.
//
// Once an hour a Cron Trigger runs its scheduled task, one call to a source a run: after the end of each month it
// renews the returns and risk of the ETF base from Alpha Vantage (secret ALPHAVANTAGE_KEY), then the index series of
// Histórico from Curvo Backtest's MCP server and the inflation of Portugal from Eurostat, and keeps them in KV (binding
// FOLIO_KV). The owner publishes the base and the first series once with tools/etf-base.mjs (secret FOLIO_TOKEN, the
// admin code), and again only when the Xetra list or the fichas change.
//
// Deploy: paste this file into a Worker in the Cloudflare dashboard, add its four routes, its four secrets, its KV
// binding and its Cron Trigger.

export const PAGES_ORIGIN = 'https://antoniotorres-clients.github.io';
export const BASE = '/folio';
export const OLD_BASE = '/money-viewer';
export const API = BASE + '/api/atualizar';
export const API_REF = BASE + '/api/referencia';
export const EODHD = 'https://eodhd.com/api';
export const ECB = 'https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=jsondata&lastNObservations=1';
// Every host the Worker may reach besides GitHub Pages.
export const SOURCES = ['eodhd.com', 'data-api.ecb.europa.eu', 'www.alphavantage.co', 'curvo.eu', 'ec.europa.eu'];
// Exchanges that quote UCITS ETFs in euros, in the order a listing is chosen (EODHD's codes).
export const EXCHANGES = ['XETRA', 'F', 'AS', 'PA', 'MI', 'BE', 'STU', 'DU', 'MU', 'HM', 'HA', 'BR'];
export const MAX_ISINS = 20;
// Monthly closes: at most this many ETFs in one call (each costs one EODHD call), at most this many months back.
export const MAX_HIST = 10, HIST_MONTHS = 12;
const MAX_BODY = 8192;
const MIN_TOKEN = 20;
// Seconds in Cloudflare's cache: a ticker barely changes; the rate is daily; a quote, see quoteTtl.
const TTL = { ticker: 2592000, ecb: 21600, eod: 86400 };
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const TICKER = /^[A-Z0-9][A-Z0-9-]{0,11}\.[A-Z]{1,6}$/;
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
// The month (YYYY-MM) n months before a month.
const monthsBack = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };

// Request headers passed on, so that the browser cache keeps working. Nothing else (no cookies) is sent.
const FORWARDED = ['Accept', 'If-None-Match', 'If-Modified-Since'];

// Said with every file of the page, beside the policy the page itself carries (site/index.html), which cannot say these:
// no other site shows it in a frame, the browser trusts the declared type of a file, and other sites get no address.
export const SEGURANCA = { 'Content-Security-Policy': "frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };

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

// ---------- Access ----------
// At login the page derives a key from the user and password (site/js/login.js, accessKey: SHA-256 of
// "folio-acesso", the user and the password) and keeps it beside the login. The secret FOLIO_ACESSOS holds the SHA-256
// of the key of each login allowed to get the server's data, comma-separated (tools/login-hash.mjs prints it), so that
// the secret never gives the key. Only the owner's login is allowed: the EODHD and Alpha Vantage terms are for personal
// use and forbid sharing the data (owner decision of 2026-12-17). Any other key gets 401, and the page says why. Every
// call to the API sends the key. FOLIO_TOKEN is only the owner's admin code, to publish the reference data.
const HEX64 = /^[0-9a-f]{64}$/;
export async function sha256hex(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const bearer = (request) => { const a = request.headers.get('Authorization') || ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : ''; };
// 'ok', 'config' (no valid FOLIO_ACESSOS) or 'codigo' (a key that is not one of the logins').
export async function acesso(request, env) {
  const lista = String((env && env.FOLIO_ACESSOS) || '').split(',').map((x) => x.trim().toLowerCase()).filter((x) => HEX64.test(x));
  if (!lista.length) return 'config';
  const k = bearer(request);
  if (!HEX64.test(k)) return 'codigo';
  const h = await sha256hex(k);
  let ok = false;
  for (const x of lista) if (sameToken(h, x)) ok = true; // every entry is compared, found or not
  return ok ? 'ok' : 'codigo';
}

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

// Seconds a quote stays in Cloudflare's cache, shared by everyone: until the end of the trading session in Frankfurt
// (Xetra closes at 17:30; quotes come 15 to 20 minutes late, so 17:55), or, for one taken after that, until 09:00 of the
// next weekday. So an ETF costs at most two EODHD calls a day, one in the session and one after the close, however many
// people refresh. Summer time as in the EU (last Sunday of March to last Sunday of October, at 01:00 UTC); holidays are
// not known, and on one the quote simply repeats.
export function quoteTtl(now) {
  const y = now.getUTCFullYear();
  const lastSun = (m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1); };
  const off = now.getTime() >= lastSun(2) && now.getTime() < lastSun(9) ? 2 : 1;
  const local = new Date(now.getTime() + off * 3600e3); // its UTC fields are Frankfurt's time
  const mins = local.getUTCHours() * 60 + local.getUTCMinutes(), wd = local.getUTCDay();
  const at = (days, h, m) => Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, h, m) - off * 3600e3;
  const weekday = wd >= 1 && wd <= 5;
  let until;
  if (weekday && mins < 9 * 60) until = at(0, 9, 0);
  else if (weekday && mins < 17 * 60 + 55) until = at(0, 17, 55);
  else { let d = 1; while ((wd + d) % 7 === 0 || (wd + d) % 7 === 6) d++; until = at(d, 9, 0); }
  return Math.max(60, Math.round((until - now.getTime()) / 1000));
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
// The owner publishes the ETF base (see "The reference data" below); the Worker keeps in its KV store (binding
// FOLIO_KV) the ISIN and Alpha Vantage symbol of each of its ETFs. Once an hour the scheduled task asks Alpha Vantage (secret ALPHAVANTAGE_KEY, free key: 25 calls a day) for the weekly history of one ETF whose
// figures are older than the last whole month, computes its returns, volatility and drawdowns, and keeps them in KV;
// in the first two days of a month every ETF is done. The refresh gives them back once every ETF of the list has the
// month's figures, so that the page never mixes two months; the page merges them into its copy of the base. The same functions build the first base on the owner's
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

// The figures, once every ETF of the list has the month's: { completo, feitos, total, ref (the latest reference day),
// calc (the day the last ETF was done), m: { ISIN: { data_ref, desde, ...CAMPOS } }, falhas: { ISIN: erro } }.
export async function etfAnswer(kv, now) {
  const etfs = (await kv.get(KV_LISTA, 'json')) || {};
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
    const nome = host === 'eodhd.com' ? 'EODHD' : host === 'ec.europa.eu' ? 'Eurostat' : 'BCE';
    if (!r.ok) return { erro: nome + ' respondeu ' + r.status, status: r.status };
    return { json: await r.json() };
  } catch { return { erro: (host === 'eodhd.com' ? 'EODHD' : host === 'ec.europa.eu' ? 'Eurostat' : 'BCE') + ' sem resposta' }; }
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

// The request: { isins: [ISIN], tickers: { ISIN: ticker }, hist: { ISIN: 'YYYY-MM' } }, checked before anything is
// asked of a source. hist names, per ETF, the oldest month whose close the page lacks; it may name an ETF no longer
// held. Anything else (the list of the ETF base that pages before 2026-12-17 sent) is ignored.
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
  const all = [...new Set([...isins, ...Object.keys(hist)])];
  if (all.length > MAX_ISINS) return null;
  const tickers = {};
  for (const [isin, t] of Object.entries(o.tickers && typeof o.tickers === 'object' ? o.tickers : {})) {
    if (all.includes(isin) && typeof t === 'string' && TICKER.test(t)) tickers[isin] = t;
  }
  return { isins, tickers, hist, all };
}

export async function refresh(request, env, deps) {
  if (request.method !== 'POST') return answer(405, { ok: false, erro: 'metodo' });
  const url = new URL(request.url);
  const from = request.headers.get('Origin');
  if (from && from !== url.origin) return answer(403, { ok: false, erro: 'origem' });
  const who = await acesso(request, env);
  if (!env || !env.EODHD_KEY || who === 'config') return answer(503, { ok: false, erro: 'config' });
  if (who !== 'ok') return answer(401, { ok: false, erro: 'codigo' });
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

  // 2. The quotes: from the cache when taken in the same session (quoteTtl), the rest in one call (EODHD counts one per
  // ticker).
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
      await toCache(deps, cacheKey(url.origin, 'quote', t), out.precos[isin], quoteTtl(now));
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
  return answer(200, out);
}

// ---------- The reference data (/folio/api/referencia) ----------
// Third-party data the page needs and that never enters the repository: the ETF base of Recomendações (Xetra costs,
// issuers' fichas, symbols; its returns and risk renewed by the scheduled task above) and the series of Histórico
// (monthly returns of six indices from Curvo Backtest, each less the TER of its ETF; the HICP of Portugal from
// Eurostat; the long history of each ETF). The owner publishes them with tools/etf-base.mjs (PUT, admin code); the
// page asks for them (POST, a login's key) after each login and with each refresh, saying which versions it keeps, and
// gets only what is newer. Shared with the people who have a login: private use, not commercial (owner decision of
// 2026-12-17). KV: ref:etf { pub, base, fonte }, etf:lista { ISIN: symbol }, hist:serie { versao, m0, recolha, hicpAte,
// r, h, longo, fontes, longoIds }, hist:tarefa (the month being collected).
export const KV_REF_ETF = 'ref:etf', KV_HIST = 'hist:serie', KV_HTAREFA = 'hist:tarefa';
export const MAX_REF_BODY = 2000000;
const VERSAO = /^[0-9A-Za-z:.+-]{1,40}$/;
const ID = /^[A-Za-z0-9-]{2,40}$/;
export const ymOf = (m) => Math.floor(m / 12) + '-' + String((m % 12) + 1).padStart(2, '0');
export const mOf = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

// The base and the series sent by the owner, checked; { etf?, hist? } or a reason.
export function readPub(o) {
  if (!o || typeof o !== 'object') return { erro: 'pedido' };
  const out = {};
  if (o.etf !== undefined) {
    const b = o.etf && o.etf.base;
    if (!b || typeof b !== 'object' || !Array.isArray(b.etfs) || !b.etfs.length || b.etfs.length > 300) return { erro: 'base' };
    const lista = {};
    for (const e of b.etfs) {
      if (!e || !ISIN.test(e.isin)) return { erro: 'base' };
      if (typeof e.simbolo === 'string' && TICKER.test(e.simbolo)) lista[e.isin] = e.simbolo;
    }
    if (Object.keys(lista).length > MAX_ETFS) return { erro: 'base' };
    out.etf = { base: b, fonte: typeof o.etf.fonte === 'string' ? o.etf.fonte.slice(0, 300) : '', lista };
  }
  if (o.hist !== undefined) {
    const h = o.hist, ks = h && h.r && typeof h.r === 'object' ? Object.keys(h.r) : [];
    const n = ks.length && Array.isArray(h.r[ks[0]]) ? h.r[ks[0]].length : 0;
    const int = (a) => Array.isArray(a) && a.every((x) => Number.isInteger(x));
    if (!h || !Number.isInteger(h.m0) || !/^\d{4}-\d{2}-\d{2}$/.test(h.recolha) || !/^\d{2}\/\d{4}$/.test(h.hicpAte) || !n
      || !ks.every((k) => int(h.r[k]) && h.r[k].length === n) || !int(h.h) || !h.h.length
      || !Array.isArray(h.longo) || !h.longo.every((x) => Array.isArray(x) && x.length === 8 && x.every((y) => typeof y === 'string'))
      || !h.fontes || !ks.every((k) => typeof h.fontes[k] === 'string' && ID.test(h.fontes[k]))
      || !Array.isArray(h.longoIds) || h.longoIds.length !== h.longo.length || !h.longoIds.every((x) => x === null || (typeof x === 'string' && ID.test(x)))) return { erro: 'series' };
    const fontes = {};
    ks.forEach((k) => { fontes[k] = h.fontes[k]; });
    out.hist = { m0: h.m0, recolha: h.recolha, hicpAte: h.hicpAte, r: h.r, h: h.h, longo: h.longo, fontes, longoIds: h.longoIds };
  }
  return out.etf || out.hist ? out : { erro: 'pedido' };
}

// The month the series run to (YYYY-MM).
const histAte = (H) => { const ks = Object.keys(H.r); return ymOf(H.m0 + H.r[ks[0]].length); };

export async function serveRef(request, env, deps) {
  const url = new URL(request.url), now = deps.now ? deps.now() : new Date();
  if (request.method !== 'POST' && request.method !== 'PUT') return answer(405, { ok: false, erro: 'metodo' });
  const from = request.headers.get('Origin');
  if (from && from !== url.origin) return answer(403, { ok: false, erro: 'origem' });
  const kv = env && env.FOLIO_KV;

  // The owner publishes: the admin code, the whole body checked before anything is written.
  if (request.method === 'PUT') {
    if (!kv || String(env.FOLIO_TOKEN || '').length < MIN_TOKEN) return answer(503, { ok: false, erro: 'config' });
    if (!sameToken(bearer(request), env.FOLIO_TOKEN)) return answer(401, { ok: false, erro: 'codigo' });
    const text = await request.text();
    if (text.length > MAX_REF_BODY) return answer(413, { ok: false, erro: 'pedido' });
    let o;
    try { o = JSON.parse(text); } catch { return answer(400, { ok: false, erro: 'pedido' }); }
    const p = readPub(o);
    if (p.erro) return answer(400, { ok: false, erro: p.erro });
    const pub = now.toISOString(), out = { ok: true };
    if (p.etf) {
      await kv.put(KV_REF_ETF, JSON.stringify({ pub, base: p.etf.base, fonte: p.etf.fonte }));
      await kv.put(KV_LISTA, JSON.stringify(p.etf.lista));
      out.etf = { pub, etfs: p.etf.base.etfs.length, simbolos: Object.keys(p.etf.lista).length };
    }
    if (p.hist) {
      await kv.put(KV_HIST, JSON.stringify({ versao: pub, ...p.hist }));
      await kv.put(KV_HTAREFA, '{}');
      out.hist = { versao: pub, ate: histAte(p.hist), hicpAte: p.hist.hicpAte };
    }
    return answer(200, out);
  }

  // Someone with a login asks: { etf: version kept or null, hist: version kept or null }.
  const who = await acesso(request, env);
  if (!kv || who === 'config') return answer(503, { ok: false, erro: 'config' });
  if (who !== 'ok') return answer(401, { ok: false, erro: 'codigo' });
  const text = await request.text();
  if (text.length > 1024) return answer(413, { ok: false, erro: 'pedido' });
  let ask;
  try { ask = JSON.parse(text || '{}'); } catch { return answer(400, { ok: false, erro: 'pedido' }); }
  const kept = (v) => (typeof v === 'string' && VERSAO.test(v) ? v : null);
  const out = { ok: true, etf: null, hist: null };
  try {
    const E = await kv.get(KV_REF_ETF, 'json');
    if (E) {
      out.etf = { pub: E.pub, mes: env.ALPHAVANTAGE_KEY ? await etfAnswer(kv, now) : { config: true } };
      if (kept(ask && ask.etf) !== E.pub) Object.assign(out.etf, { base: E.base, fonte: E.fonte });
    }
    const H = await kv.get(KV_HIST, 'json');
    if (H) {
      out.hist = { versao: H.versao, ate: histAte(H), hicpAte: H.hicpAte };
      if (kept(ask && ask.hist) !== H.versao) out.hist.dados = { m0: H.m0, recolha: H.recolha, hicpAte: H.hicpAte, r: H.r, h: H.h, longo: H.longo };
    }
  } catch { return answer(503, { ok: false, erro: 'armazenamento' }); }
  return answer(200, out);
}

// ---------- The series of Histórico (the same scheduled task, after the ETF figures) ----------
// After the end of each month, one call a run: the series of each index from Curvo Backtest's MCP server (get_series,
// no key: the index less the fund's TER, in euros, one value a month), then the long history of an ETF that no series
// covers, then the HICP of Portugal from Eurostat (published about two weeks after the month). A source that does not
// have the month yet is asked again the next day. The month is appended once every series has it; past months never
// change, so the early parts that Curvo does not cover (the frozen ones) stay as published.
export const CURVO = 'https://curvo.eu/backtest/mcp';
export const EUROSTAT = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=PT&coicop18=TOTAL&unit=I15&format=JSON&lang=EN&sinceTimePeriod=';

// Curvo's answer to get_series (Server-Sent Events, or JSON) as { points: [[YYYY-MM, value]] } or { erro }.
export function curvoLer(texto) {
  const s = String(texto ?? '').trim();
  const data = s[0] === '{' ? s : s.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
  let j, o;
  try { j = JSON.parse(data); } catch { return { erro: 'resposta ilegível' }; }
  if (j && j.error) return { erro: String(j.error.message || 'erro').slice(0, 120) };
  const c = j && j.result && Array.isArray(j.result.content) ? j.result.content[0] : null;
  if (!c || j.result.isError) return { erro: String((c && c.text) || 'sem série').slice(0, 120) };
  try { o = JSON.parse(c.text); } catch { return { erro: 'resposta ilegível' }; }
  const pts = Array.isArray(o && o.points) ? o.points.filter((p) => Array.isArray(p) && YM.test(p[0]) && p[1] > 0 && isFinite(p[1])) : [];
  return pts.length > 1 ? { points: pts } : { erro: 'série vazia' };
}

// The monthly returns from the month `desde` on, in units of 0,001% (1e-5) as the page keeps them, while every month
// and the one before it are in the series.
export function retornos(points, desde) {
  const P = new Map(points), out = [];
  for (let m = mOf(desde); P.has(ymOf(m)) && P.has(ymOf(m - 1)); m++) out.push(Math.round((P.get(ymOf(m)) / P.get(ymOf(m - 1)) - 1) * 1e5));
  return out;
}

// A row of "Histórico longo de cada ETF" from a whole series, as the page shows it (columns 3 to 8): first month, return
// a year (compound), volatility (monthly returns, n - 1, times the square root of 12), worst fall from a high until
// the high is back, the worst calendar year and the next two (years whose rounded returns are equal go together).
export function longoLinha(points) {
  const P = points, n = P.length - 1;
  const pc = (x, d) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const lab = (ym) => ym.slice(5) + '/' + ym.slice(0, 4);
  const anos = (k) => { const y = Math.floor(k / 12), m = k % 12; return [y ? y + (y === 1 ? ' ano' : ' anos') : '', m ? m + (m === 1 ? ' mês' : ' meses') : ''].filter(Boolean).join(' e ') || 'menos de um mês'; };
  const cagr = Math.pow(P[n][1] / P[0][1], 12 / n) - 1;
  const r = [];
  for (let i = 1; i <= n; i++) r.push(P[i][1] / P[i - 1][1] - 1);
  const med = r.reduce((a, b) => a + b, 0) / r.length;
  const vol = Math.sqrt((r.reduce((a, b) => a + (b - med) ** 2, 0) / (r.length - 1)) * 12);
  let topo = 0, pior = 0, de = 0, fundo = 0;
  for (let i = 0; i <= n; i++) {
    if (P[i][1] > P[topo][1]) topo = i;
    const d = P[i][1] / P[topo][1] - 1;
    if (d < pior) { pior = d; de = topo; fundo = i; }
  }
  let volta = -1;
  for (let i = fundo; i <= n; i++) if (P[i][1] >= P[de][1]) { volta = i; break; }
  const dd = pior < 0 ? pc(pior, 1) + ' (' + lab(P[de][0]) + (volta < 0 ? ', ainda abaixo do pico)' : ' a ' + lab(P[volta][0]) + ', ' + anos(volta - de) + ')') : '0,0%';
  const dez = new Map(P.filter((p) => p[0].endsWith('-12')).map((p) => [Number(p[0].slice(0, 4)), p[1]]));
  const ys = [...dez.keys()].filter((y) => dez.has(y - 1)).map((y) => [y, pc(dez.get(y) / dez.get(y - 1) - 1, 1), dez.get(y) / dez.get(y - 1) - 1]).sort((a, b) => a[2] - b[2]);
  const grupos = [];
  for (const y of ys) { const g = grupos[grupos.length - 1]; if (g && g.t === y[1]) g.y.push(y[0]); else grupos.push({ t: y[1], y: [y[0]] }); }
  const g = (x) => { const y = x.y.sort((a, b) => a - b); return (y.length > 1 ? y.slice(0, -1).join(', ') + ' e ' : '') + y[y.length - 1] + ': ' + x.t; };
  return [lab(P[0][0]), pc(cagr, 2), pc(vol, 2), dd, grupos[0] ? g(grupos[0]) : '–', grupos.slice(1, 3).map(g).join('; ') || '–'];
}

// Eurostat's JSON-stat answer: the HICP from the month `desde` on, times 100 and rounded (as the page keeps it), while
// the months follow one another.
export function hicpLer(j, desde) {
  const idx = j && j.dimension && j.dimension.time && j.dimension.time.category && j.dimension.time.category.index, val = j && j.value;
  if (!idx || !val) return null;
  const out = [];
  for (let m = mOf(desde); ; m++) {
    const i = idx[ymOf(m)], v = i === undefined ? NaN : Number(val[i]);
    if (!(v > 0 && isFinite(v))) break;
    out.push(Math.round(v * 100));
  }
  return out;
}

async function curvo(deps, id) {
  if (!SOURCES.includes(new URL(CURVO).hostname)) return { erro: 'fonte não permitida' };
  try {
    const r = await deps.fetch(CURVO, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_series', arguments: { id, currency: 'EUR' } } }),
    });
    if (!r.ok) return { erro: 'Curvo respondeu ' + r.status };
    return curvoLer(await r.text());
  } catch { return { erro: 'Curvo sem resposta' }; }
}

// One run: at most one call. deps: { fetch, now }.
export async function colherHist(env, deps) {
  const kv = env && env.FOLIO_KV;
  if (!kv) return 'config';
  const H = await kv.get(KV_HIST, 'json');
  if (!H || !H.r || !H.fontes) return 'sem séries';
  const now = deps.now(), hoje = now.toISOString().slice(0, 10), cur = hoje.slice(0, 7);
  const ks = Object.keys(H.r), N = H.r[ks[0]].length, prox = ymOf(H.m0 + N + 1), proxH = ymOf(H.m0 + H.h.length);
  const ids = H.longoIds || [];
  let T = (await kv.get(KV_HTAREFA, 'json')) || {};
  if (T.mes !== prox) T = { mes: prox, r: {}, longo: {}, tent: {}, tentH: T.tentH };
  // An ETF of the long history that no series covers (its own row, from its own series).
  const extras = ids.filter((id) => id && !ks.some((k) => H.fontes[k] === id));

  if (prox < cur) {
    const falta = ks.filter((k) => !T.r[k]).map((k) => ['r', k, H.fontes[k]]).concat(extras.filter((id) => !(id in T.longo)).map((id) => ['l', id, id]));
    const q = falta.find((x) => T.tent[x[1]] !== hoje);
    if (q) {
      const [tipo, k, id] = q;
      T.tent[k] = hoje;
      const a = await curvo(deps, id);
      if (!a.erro) {
        if (tipo === 'r') { const rr = retornos(a.points, prox); if (rr.length) T.r[k] = rr; }
        if (ids.includes(id)) T.longo[id] = longoLinha(a.points);
      } else if (tipo === 'l') T.longo[id] = null; // its row stays as published
      if (ks.every((x) => T.r[x]) && extras.every((x) => x in T.longo)) {
        const L = Math.min(...ks.map((x) => T.r[x].length));
        ks.forEach((x) => { H.r[x] = H.r[x].concat(T.r[x].slice(0, L)); });
        H.longo = H.longo.map((row, i) => { const novo = ids[i] && T.longo[ids[i]]; return novo ? [row[0], row[1], ...novo] : row; });
        H.recolha = hoje;
        H.versao = now.toISOString();
        await kv.put(KV_HIST, JSON.stringify(H));
        await kv.put(KV_HTAREFA, JSON.stringify({ tentH: T.tentH }));
        return 'séries até ' + histAte(H);
      }
      await kv.put(KV_HTAREFA, JSON.stringify(T));
      return 'curvo ' + k + (a.erro ? ': ' + a.erro : T.r[k] || tipo === 'l' ? '' : ': ainda sem ' + prox);
    }
  }

  if (proxH < cur && T.tentH !== hoje) {
    T.tentH = hoje;
    await kv.put(KV_HTAREFA, JSON.stringify(T));
    const r = await source(deps, EUROSTAT + proxH);
    const v = r.json ? hicpLer(r.json, proxH) : null;
    if (!v || !v.length) return 'eurostat' + (r.erro ? ': ' + r.erro : ': ainda sem ' + proxH);
    H.h = H.h.concat(v);
    const last = ymOf(H.m0 + H.h.length - 1);
    H.hicpAte = last.slice(5) + '/' + last.slice(0, 4);
    H.versao = now.toISOString();
    await kv.put(KV_HIST, JSON.stringify(H));
    return 'inflação até ' + H.hicpAte;
  }
  return 'em dia';
}

// The scheduled task: the ETF figures first; once they are done (or cannot be done), the series of Histórico.
export async function tarefa(env, deps) {
  const a = await colher(env, deps);
  return ['em dia', 'sem lista', 'config'].includes(a) ? a + '; ' + (await colherHist(env, deps)) : a;
}

export async function handle(request, env = {}, deps = {}) {
  const url = new URL(request.url);
  deps = { fetch: (...a) => fetch(...a), cache: null, ...deps };
  if (url.pathname === API) return refresh(request, env, deps);
  if (url.pathname === API_REF) return serveRef(request, env, deps);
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
  for (const [k, v] of Object.entries(SEGURANCA)) if (k === 'Content-Security-Policy') out.append(k, v); else out.set(k, v); // GitHub's error pages have a policy of their own: both apply
  const location = out.get('Location');
  if (location) out.set('Location', publicLocation(location, url.origin));
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export default {
  fetch: (request, env) => handle(request, env, { cache: typeof caches !== 'undefined' ? caches.default : null }),
  // The Cron Trigger (once an hour, for example "17 * * * *"): one call to a source at a time.
  scheduled: (controller, env, ctx) => ctx.waitUntil(tarefa(env, { fetch: (...a) => fetch(...a), now: () => new Date(controller.scheduledTime) })),
};
