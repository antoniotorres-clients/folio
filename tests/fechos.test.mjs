// The monthly closes (evolucao-mercado): what the page asks, what the Worker brings from EODHD, what is kept, the
// report, and Evolução at market value. Fictional portfolio, fictional closes and answers in EODHD's shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, r2 } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { evoVM, renderEvo, mktAt } from '../site/js/evolucao.js';
import { histAsk, askBody, nextMkt, checkMkt, reportVM, EMPTY, MAX_HIST } from '../site/js/refresh.js';
import { handle, readEod, SOURCES, sha256hex } from '../worker/site.js';

const SXR8 = 'IE00B5BMR087', VWCE = 'IE00BK5BQT80', IWDA = 'IE00B4L5Y983', XEON = 'LU0290358497', NONE = 'IE0000000006';
const { model: M, fechos: F } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});
const C = calc(M, inst);

// ---------- Evolução ----------
test('the demo: the last 12 whole months at market value, older ones at cost, today unchanged', () => {
  const v = evoVM(M, C, inst, F), base = evoVM(M, C, inst);
  const byBase = (b) => v.rows.filter((r) => r.base === b).map((r) => r.ym);
  assert.deepEqual(byBase('mercado'), ['2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06', '2026-05', '2026-04', '2026-03', '2026-02', '2026-01', '2025-12']);
  assert.equal(v.rows[0].base, 'custo'); // the month not over yet
  assert.deepEqual(v.hojeRow, { ...base.hojeRow, g: v.hojeRow.g, base: 'mercado', desde: v.hojeRow.desde }); // the closes add only the gain since the last month end
  assert.equal(v.mDots.length, 12);
  assert.match(v.pMkt, /^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+){12}$/); // 12 month ends and today
  assert.equal(v.mercado, 'Os meses de dez. 2025 a nov. 2026 aparecem a valor de mercado, ao fecho de cada mês (EODHD); os outros 14 aparecem ao custo de compra.');
  // Units held at the end of November times the month's closes.
  const nov = v.rows.find((r) => r.ym === '2026-11');
  const un = {};
  M.tx.forEach((t) => { if (t.d <= '2026-11-30') un[t.isin] = (un[t.isin] || 0) + t.un; });
  assert.equal(nov.tit, r2(Object.entries(un).reduce((a, [i, u]) => a + u * F[i]['2026-11'], 0)));
  assert.equal(nov.tot, r2(nov.tit + nov.din));
  assert.equal(nov.g, r2(nov.tot - nov.dep));
});

test('without closes, or with one ETF missing, a month stays at cost; the page says nothing of market value', () => {
  const v = evoVM(M, C, inst);
  assert.ok(v.rows.every((r) => r.base !== 'mercado'));
  assert.equal(v.pMkt, '');
  const el = { innerHTML: '' };
  renderEvo(el, v);
  assert.doesNotMatch(el.innerHTML, /Face aos depósitos|a custo<\/span>|l-mkt/);
  const noX = { ...F, [XEON]: { ...F[XEON], '2026-06': undefined } };
  const w = evoVM(M, C, inst, noX);
  assert.equal(w.rows.find((r) => r.ym === '2026-06').base, 'custo');
  assert.match(w.pMkt, / M/); // the line breaks at the missing month
  assert.equal(mktAt(C.tx, '2026-06', noX), null);
  renderEvo(el, w);
  assert.match(el.innerHTML, /Face aos depósitos/);
  assert.match(el.innerHTML, /<span class="acusto">a custo<\/span>/);
});

// ---------- What the page asks and keeps ----------
test('the page asks, per ETF held at the end of a whole month of the last year, the oldest month without a close', () => {
  const h = histAsk(C.tx, EMPTY, '2026-12-14');
  assert.deepEqual(h, { [SXR8]: '2025-12', [VWCE]: '2025-12', [IWDA]: '2025-12', [XEON]: '2025-12' });
  // With the demo's closes nothing is missing; with one month gone, only that ETF from that month.
  assert.deepEqual(histAsk(C.tx, { ...EMPTY, fechos: F }, '2026-12-14'), {});
  const less = { ...F, [VWCE]: Object.fromEntries(Object.entries(F[VWCE]).filter(([m]) => m !== '2026-03')) };
  assert.deepEqual(histAsk(C.tx, { ...EMPTY, fechos: less }, '2026-12-14'), { [VWCE]: '2026-03' });
  // Already asked this month: not again until next month.
  assert.deepEqual(histAsk(C.tx, { ...EMPTY, fechos: less, pedidos: { [VWCE]: '2026-12' } }, '2026-12-14'), {});
  // Next month: asked again, with December, now whole, for every ETF.
  assert.deepEqual(histAsk(C.tx, { ...EMPTY, fechos: less, pedidos: { [VWCE]: '2026-12' } }, '2027-01-02'), { [VWCE]: '2026-03', [SXR8]: '2026-12', [IWDA]: '2026-12', [XEON]: '2026-12' });
  assert.equal(MAX_HIST, 10);
});

test('the body sends ISINs, known tickers and months only, never units or amounts', () => {
  const b = askBody([VWCE], { tickers: { [VWCE]: 'VWCE.XETRA', [IWDA]: 'EUNL.XETRA' } }, { [IWDA]: '2026-01', bad: '2026-01', [XEON]: '2026-13' });
  assert.deepEqual(b, { isins: [VWCE], tickers: { [VWCE]: 'VWCE.XETRA', [IWDA]: 'EUNL.XETRA' }, hist: { [IWDA]: '2026-01' } });
  assert.deepEqual(askBody([VWCE], {}, {}), { isins: [VWCE], tickers: {} });
});

test('the closes that came are merged with those kept, with the month they came in, and checked like a backup part', () => {
  const kept = { ...EMPTY, fechos: { [VWCE]: { '2025-12': 130, '2026-01': 131 } } };
  const n = nextMkt(kept, { fechos: { [VWCE]: { '2026-01': 132, '2026-02': 133, x: 1 }, bad: { '2026-01': 1 } } }, '2026-12-15T10:00:00Z', '2026-12-15');
  assert.deepEqual(n.fechos, { [VWCE]: { '2025-12': 130, '2026-01': 132, '2026-02': 133 } });
  assert.deepEqual(n.pedidos, { [VWCE]: '2026-12' });
  assert.deepEqual(checkMkt(n), []);
  assert.equal(checkMkt({ ...n, fechos: { [VWCE]: { '2026-1': 3 } } }).length, 1);
  assert.equal(checkMkt({ ...n, fechos: { [VWCE]: { '2026-01': -3 } } }).length, 1);
  assert.equal(checkMkt({ ...n, pedidos: { [VWCE]: 'ontem' } }).length, 1);
  assert.deepEqual(checkMkt({ v: 1 }), []); // what browsers kept before
});

test('the report says how many closes came, of which ETFs, and why the others did not', () => {
  const base = { isins: [], res: {}, tk: (i) => inst(i).tk, old: () => undefined, ref: '2026-12-13', reco: null, today: '2026-12-15', h: '10:00' };
  const vm = reportVM({ ...base, hist: { [VWCE]: '2025-12', [XEON]: '2025-12' }, ans: { bce: null, fechos: { [VWCE]: { '2025-12': 1, '2026-01': 2 } }, fechosFalhas: { [XEON]: 'EODHD respondeu 429' } } });
  const r = vm.rows.find((x) => x.k === 'Fechos mensais');
  assert.equal(r.st, '1 de 2');
  assert.equal(r.tone, 'warn');
  assert.match(r.html, /^<b>2 fechos<\/b> de VWCE, pelo EODHD: a <a href="#evolucao">Evolução<\/a>/);
  assert.match(r.html, /<b>XEON<\/b>: o EODHD recusou: o limite diário do plano gratuito pode ter acabado\./);
  assert.equal(reportVM({ ...base, ans: { bce: null } }).rows.some((x) => x.k === 'Fechos mensais'), false);
  // A Worker from before the closes answers without the field: the page says the Worker is missing, not EODHD.
  const old = reportVM({ ...base, hist: { [VWCE]: '2025-12' }, ans: { bce: null } }).rows.find((x) => x.k === 'Fechos mensais');
  assert.equal(old.st, 'sem fechos');
  assert.equal(old.tone, 'bad');
  assert.match(old.html, /^O servidor ainda não traz fechos mensais: falta colar o Worker novo/);
  assert.doesNotMatch(old.html, /EODHD/);
});

// ---------- The Worker ----------
// A login's key (login.js accessKey) and the secret with its SHA-256; fictional.
const KEY = 'e5'.repeat(32);
const ENV = { EODHD_KEY: 'k'.repeat(24), FOLIO_ACESSOS: await sha256hex(KEY) };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const NOW = () => new Date('2026-12-15T10:00:00Z');
function sources({ eodStatus = 200 } = {}) {
  const calls = [], store = new Map();
  const search = { [VWCE]: [{ Code: 'VWCE', Exchange: 'XETRA', Currency: 'EUR' }], [IWDA]: [{ Code: 'EUNL', Exchange: 'XETRA', Currency: 'EUR' }], [NONE]: [] };
  const fetch = async (u) => {
    calls.push(u);
    const url = new URL(u);
    if (url.hostname === 'data-api.ecb.europa.eu') return json({});
    if (url.pathname.startsWith('/api/search/')) return json(search[url.pathname.split('/').pop()] || []);
    if (url.pathname.startsWith('/api/real-time/')) return json({ code: 'VWCE.XETRA', timestamp: 1797328380, close: 163.48 });
    if (url.pathname.startsWith('/api/eod/')) {
      if (eodStatus !== 200) return json({ error: 'limit' }, eodStatus);
      // Monthly rows from the month asked to the current one, as EODHD gave them on 2026-12-15.
      const rows = [];
      for (let m = url.searchParams.get('from').slice(0, 7); m <= '2026-12'; m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 7)) rows.push({ date: m + '-01', open: 1, high: 1, low: 1, close: 100 + +m.slice(5, 7), adjusted_close: 1, volume: 1 });
      return json(rows);
    }
    return new Response('not here', { status: 404 });
  };
  const cache = { match: async (k) => (store.has(k.url) ? new Response(store.get(k.url)) : undefined), put: async (k, r) => { store.set(k.url, await r.text()); } };
  return { calls, deps: { fetch, cache, now: NOW } };
}
const ask = (body) => new Request('https://antoniotorres.eu/folio/api/atualizar', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('the Worker brings the whole months asked, one call per ETF, at most a year back, also for an ETF no longer held', async () => {
  const s = sources();
  const r = await handle(ask({ isins: [VWCE], hist: { [VWCE]: '2026-10', [IWDA]: '2024-01' } }), ENV, s.deps);
  const text = await r.text(), o = JSON.parse(text);
  assert.equal(r.status, 200);
  assert.ok(!text.includes(ENV.EODHD_KEY));
  assert.deepEqual(o.fechos[VWCE], { '2026-10': 110, '2026-11': 111 }); // December is not over
  assert.deepEqual(Object.keys(o.fechos[IWDA]), ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
  const eod = s.calls.filter((u) => u.includes('/eod/'));
  assert.equal(eod.length, 2);
  assert.match(eod[1], /\/eod\/EUNL\.XETRA\?period=m&from=2025-12-01&to=2026-12-15&/);
  assert.equal(s.calls.filter((u) => u.includes('/real-time/')).length, 1);
  assert.ok(!s.calls.find((u) => u.includes('/real-time/')).includes('EUNL'), 'no quote for an ETF no longer held');
  assert.ok(s.calls.every((u) => SOURCES.includes(new URL(u).hostname)));
  // A second click the same day asks EODHD nothing for the closes.
  const n = s.calls.filter((u) => u.includes('/eod/')).length;
  const o2 = await (await handle(ask({ isins: [VWCE], hist: { [VWCE]: '2026-10' } }), ENV, s.deps)).json();
  assert.equal(s.calls.filter((u) => u.includes('/eod/')).length, n);
  assert.deepEqual(o2.fechos[VWCE], { '2026-10': 110, '2026-11': 111 });
});

test('a refused, empty or unlisted history is told per ETF; a malformed one is refused before any source is asked', async () => {
  const s = sources({ eodStatus: 429 });
  const o = await (await handle(ask({ isins: [], hist: { [VWCE]: '2026-10', [NONE]: '2026-10' } }), ENV, s.deps)).json();
  assert.equal(o.fechosFalhas[VWCE], 'EODHD respondeu 429');
  assert.equal(o.fechosFalhas[NONE], 'sem cotação em euros');
  assert.deepEqual(o.falhas, {});
  const t = sources();
  for (const hist of [[VWCE], { [VWCE]: '2026-13' }, { bad: '2026-01' }, Object.fromEntries(Array.from({ length: 11 }, (_, i) => ['IE' + String(i).padStart(9, '0') + '0', '2026-01']))]) {
    assert.equal((await handle(ask({ isins: [], hist }), ENV, t.deps)).status, 400, JSON.stringify(hist).slice(0, 40));
  }
  assert.equal(t.calls.length, 0);
  assert.deepEqual(readEod([{ date: '2026-11-02', close: 5 }, { date: '2026-12-01', close: 6 }, { date: 'x', close: 1 }, { date: '2026-10-01', close: 'NA' }], '2026-12'), { '2026-11': 5 });
  assert.equal(readEod({ error: 1 }, '2026-12'), null);
});
