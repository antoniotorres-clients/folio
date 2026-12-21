// The "Atualizar" button (site/js/refresh.js): what is sent, how the answer changes the prices, what is kept, and the
// report in words. Fictional portfolio and fictional answers in the Worker's shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askBody, mergeEtf, ask, askRef, refRows, applyQuotes, nextMkt, reportVM, failVM, renderReport, whenLab, lisbon, checkMkt, loadMkt, saveMkt, clearToken, EMPTY, MKT_KEY, TOKEN_KEY, API, REF_API, SEM_ACESSO } from '../site/js/refresh.js';
import { demoModel } from '../site/js/demo.js';
import { norm } from '../site/js/recomendacoes.js';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';

const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const SXR8 = 'IE00B5BMR087', VWCE = 'IE00BK5BQT80', IWDA = 'IE00B4L5Y983', XEON = 'LU0290358497';
const TS = Date.UTC(2026, 11, 15, 9, 53) / 1000; // 15/12/2026 09:53 in Lisbon (winter: UTC)
const model = () => {
  const { model: M } = demoModel(new Date(Date.UTC(2026, 11, 15)));
  return { ...M, precos: { ...M.precos, [SXR8]: { p: 700, d: '2026-12-12', src: 'escrito por ti' }, [VWCE]: { p: 160, d: '2026-12-12', src: 'escrito por ti' }, [IWDA]: { p: 80, d: '2026-12-10', src: 'escrito por ti' }, [XEON]: { p: 151, d: '2026-12-16', src: 'escrito por ti' } } };
};
const ANS = {
  ok: true, tickers: { [SXR8]: 'SXR8.XETRA', [VWCE]: 'VWCE.XETRA', [IWDA]: 'EUNL.XETRA', [XEON]: 'XEON.XETRA' },
  precos: { [SXR8]: { p: 707.58, ts: TS, bolsa: 'XETRA' }, [VWCE]: { p: 163.48, ts: TS, bolsa: 'XETRA' }, [IWDA]: { p: 125.65, ts: TS, bolsa: 'XETRA' }, [XEON]: { p: 151.12, ts: TS, bolsa: 'XETRA' } },
  falhas: {}, bce: { taxa: 2.5, data: '2026-12-15' }, bceErro: null,
};

test('Lisbon time of a quote, in winter and in summer', () => {
  assert.deepEqual(lisbon(TS), { d: '2026-12-15', h: '09:53' });
  assert.deepEqual(lisbon(Date.UTC(2026, 6, 1, 8, 5) / 1000), { d: '2026-07-01', h: '09:05' });
  assert.deepEqual(lisbon(Date.UTC(2026, 11, 31, 23, 30) / 1000), { d: '2026-12-31', h: '23:30' });
});

test('only ISINs and known tickers are sent, never units or amounts', () => {
  const b = askBody([SXR8, VWCE, SXR8, 'nada'], { tickers: { [VWCE]: 'VWCE.XETRA', [IWDA]: 'EUNL.XETRA' } });
  assert.deepEqual(b, { isins: [SXR8, VWCE], tickers: { [VWCE]: 'VWCE.XETRA' } });
});

test('the request goes to the page\'s own address with the login\'s key, and a refusal comes back as a status', async () => {
  let seen;
  const KEY = 'f6'.repeat(32); // fictional
  const ok = await ask({ isins: [SXR8] }, KEY, async (url, init) => { seen = { url, init }; return new Response(JSON.stringify(ANS)); });
  assert.ok(ok.ok);
  assert.equal(seen.url, API);
  assert.ok(!/^https?:/.test(API) && !/^https?:/.test(REF_API));
  assert.equal(seen.init.headers.Authorization, 'Bearer ' + KEY);
  assert.deepEqual(JSON.parse(seen.init.body), { isins: [SXR8] });
  assert.deepEqual(await ask({}, 'x', async () => new Response('{"ok":false,"erro":"codigo"}', { status: 401 })), { ok: false, status: 401, erro: 'codigo' });
  assert.equal((await ask({}, 'x', async () => new Response('<html>', { status: 404 }))).status, 404);
  assert.deepEqual(await ask({}, 'x', async () => { throw new TypeError('offline'); }), { ok: false, status: 0 });
  // The reference data: the versions kept, nothing else.
  await askRef({ etf: 'v1', hist: undefined, outro: 1 }, KEY, async (url, init) => { seen = { url, init }; return new Response('{"ok":true}'); });
  assert.equal(seen.url, REF_API);
  assert.deepEqual(JSON.parse(seen.init.body), { etf: 'v1', hist: null });
});

test('quotes replace the prices in use, with date, time and source; a jump or an older quote is left out', () => {
  const M = model();
  const { M: N, res } = applyQuotes(M, ANS, [SXR8, VWCE, IWDA, XEON]);
  assert.deepEqual(N.precos[SXR8], { p: 707.58, d: '2026-12-15', h: '09:53', src: 'EODHD, Xetra' });
  assert.deepEqual(res[VWCE], { ok: true, d: '2026-12-15', h: '09:53', bolsa: 'XETRA' });
  assert.deepEqual(res[IWDA], { why: 'salto', pct: 57 }, '80 to 125,65 within 30 days is a wrong listing more likely than the market');
  assert.deepEqual(N.precos[IWDA], M.precos[IWDA]);
  assert.deepEqual(res[XEON], { why: 'mais antiga' });
  assert.equal(N.tx, M.tx, 'the movements are untouched');
  assert.equal(M.precos[SXR8].p, 700, 'the portfolio given is not changed');
  const C = calc(N, makeInst({}));
  assert.equal(C.pos.find((p) => p.isin === SXR8).ph, '09:53');
});

test('an old price is replaced even after a big move, and a missing quote keeps the price with its reason', () => {
  const M = model();
  M.precos[IWDA] = { p: 80, d: '2026-09-01', src: 'escrito por ti' };
  const ans = { ...ANS, precos: { [IWDA]: ANS.precos[IWDA] }, falhas: { [SXR8]: 'sem cotação em euros' } };
  const { M: N, res } = applyQuotes(M, ans, [SXR8, IWDA]);
  assert.equal(N.precos[IWDA].p, 125.65);
  assert.deepEqual(res[SXR8], { why: 'sem cotação em euros' });
  assert.equal(N.precos[SXR8], M.precos[SXR8]);
});

test('what is kept: tickers merged, the rate (or the one before), the time; checked like a backup part', () => {
  const before = { ...EMPTY, tickers: { [SXR8]: 'SXR8.XETRA' }, bce: { taxa: 2.25, data: '2026-10-01' } };
  const k = nextMkt(before, ANS, '2026-12-15T09:55:00.000Z');
  assert.equal(Object.keys(k.tickers).length, 4);
  assert.deepEqual(k.bce, { taxa: 2.5, data: '2026-12-15' });
  assert.deepEqual(nextMkt(before, { ...ANS, bce: null }, '2026-12-15T09:55:00.000Z').bce, before.bce);
  assert.deepEqual(checkMkt(k), []);
  assert.equal(checkMkt({ v: 2 }).length, 1);
  assert.match(checkMkt({ ...k, tickers: { [SXR8]: 'sxr8 xetra' } })[0], /tickers/);
  const s = memory();
  assert.deepEqual(loadMkt(s), EMPTY);
  assert.ok(saveMkt(k, s));
  assert.deepEqual(loadMkt(s), k);
  s.setItem(MKT_KEY, '{nope');
  assert.deepEqual(loadMkt(s), EMPTY);
});

test('the refresh code of before the login became the key is removed', () => {
  const s = memory();
  s.setItem(TOKEN_KEY, 'x'.repeat(26)); // fictional
  clearToken(s);
  assert.equal(s.getItem(TOKEN_KEY), null);
});

test('the line under the button', () => {
  const now = Date.UTC(2026, 11, 15, 14, 40);
  assert.match(whenLab({ demo: true, key: '', mkt: EMPTY, now }), /demonstração/);
  assert.match(whenLab({ demo: false, key: '', mkt: EMPTY, now }), /Sai e entra outra vez/);
  assert.equal(whenLab({ demo: false, key: 'k', mkt: EMPTY, now }), 'Ainda não atualizado neste navegador.');
  assert.equal(whenLab({ demo: false, key: 'k', mkt: EMPTY, now, semAcesso: true }), 'Esta entrada não recebe os dados do servidor.');
  assert.equal(whenLab({ demo: false, key: 'k', mkt: { ...EMPTY, ultima: '2026-12-15T14:32:00.000Z' }, now }), 'Última atualização: hoje às 14:32');
  assert.equal(whenLab({ demo: false, key: 'k', mkt: { ...EMPTY, ultima: '2026-12-14T18:05:00.000Z' }, now }), 'Última atualização: ontem às 18:05');
  assert.equal(whenLab({ demo: false, key: 'k', mkt: { ...EMPTY, ultima: '2026-12-10T09:10:00.000Z' }, now }), 'Última atualização: a 10/12/2026 às 09:10');
});

// The reference data as main.js sums them up after asking the server (refRows).
const REFE = { ok: true, hist: { ate: '2026-11', hicpAte: '10/2026' }, reco: { n: 35, ref: '2026-11-27', mes: { completo: false, feitos: 7, total: 34 } } };
const ctx = (over = {}) => {
  const M = model(), isins = [SXR8, VWCE, IWDA, XEON], out = applyQuotes(M, ANS, isins), inst = makeInst({});
  return { isins, res: out.res, ans: ANS, tk: (i) => inst(i).tk, old: (i) => M.precos[i], conta: 2, ref: '2026-12-12', refe: REFE, today: '2026-12-15', h: '09:55', ...over };
};

test('the report: prices with venue and time, what was left out and why, the ECB rate against the account\'s', () => {
  const vm = reportVM(ctx());
  assert.equal(vm.title, 'Atualizado hoje às 09:55');
  assert.deepEqual(vm.rows.map((r) => r.k), ['Preços', 'Taxa do BCE', 'Movimentos', 'Histórico', 'Recomendações']);
  const [px, bce, mov, hist, reco] = vm.rows;
  assert.equal(px.st, '2 de 4');
  assert.equal(px.tone, 'warn');
  assert.match(px.html, /<b>Xetra às 09:53<\/b>, pelo EODHD, com 15 a 20 min de atraso: o servidor guarda cada preço até ao fecho da bolsa/);
  assert.match(px.html, /<b>IWDA<\/b>: a cotação está 57% longe do preço anterior e não foi aplicada: confirma o preço em Dados; fica o preço de 10\/12\/2026\./);
  assert.match(px.html, /<b>XEON<\/b>: a cotação é mais antiga do que o preço em uso/);
  assert.match(px.html, /LS Exchange/);
  assert.equal(bce.st, 'diferente');
  assert.match(bce.html, /<b>2,50%<\/b> a 15\/12\/2026 .*A taxa da tua conta em Dados é 2,00%\./);
  assert.match(mov.html, /CSV até 12\/12\/2026 \(há 3 dias\)/);
  assert.match(hist.html, /<b>Séries até 11\/2026<\/b> \(Curvo Backtest\) e inflação de Portugal até 10\/2026/);
  assert.match(reco.html, /<b>35 ETF, retornos e risco até 27\/11\/2026<\/b>.*7 de 34 prontos/);
  assert.match(vm.foot, /no máximo dois pedidos ao EODHD por dia/);
  assert.equal(vm.tone, 'warn');
  assert.equal(vm.chip, '2 avisos');
});

test('the report when everything came, when the rate equals the account\'s, and when EODHD refused', () => {
  const M = model();
  M.precos[IWDA] = { p: 125, d: '2026-12-12', src: 'x' };
  M.precos[XEON] = { p: 151, d: '2026-12-12', src: 'x' };
  const isins = [SXR8, VWCE, IWDA, XEON], out = applyQuotes(M, ANS, isins);
  const vm = reportVM(ctx({ res: out.res, old: (i) => M.precos[i], conta: 2.5 }));
  assert.equal(vm.rows[0].st, '4 de 4');
  assert.equal(vm.rows[1].st, 'igual à tua');
  assert.equal(vm.tone, 'ok');
  assert.equal(vm.chip, 'tudo o que dá para atualizar');
  const refused = { ...ANS, precos: {}, falhas: { [SXR8]: 'EODHD respondeu 402' } };
  const r = applyQuotes(M, refused, [SXR8]);
  const v2 = reportVM(ctx({ isins: [SXR8], res: r.res, ans: refused, old: (i) => M.precos[i], conta: undefined }));
  assert.equal(v2.tone, 'bad');
  assert.match(v2.rows[0].html, /limite diário do plano gratuito/);
  assert.equal(v2.rows[1].st, 'sem taxa tua');
});

test('an account that follows the ECB says that its rate followed, and from what', () => {
  const t = ANS.bce.taxa;
  const mudou = reportVM(ctx({ conta: t - 0.25, segue: true })).rows[1];
  assert.equal(mudou.st, 'mudou');
  assert.equal(mudou.tone, 'ok');
  assert.match(mudou.html, /A taxa da tua conta segue-a: passou de .*% para .*%\./);
  const igual = reportVM(ctx({ conta: t, segue: true })).rows[1];
  assert.equal(igual.st, 'a mesma');
  assert.match(igual.html, /segue-a\.$/);
});

test('a refused or failed request says why, and nothing changed', () => {
  assert.match(failVM({ noKey: true }, '10:00').rows[0].html, /sai e entra outra vez/);
  // A login the server does not allow (or one that changed): it says so, and what to do, never only "log in again".
  const sem = failVM({ status: 401 }).rows[0];
  assert.equal(sem.html, SEM_ACESSO);
  assert.equal(sem.st, 'sem acesso');
  assert.match(sem.html, /só as entradas autorizadas/);
  assert.match(sem.html, /escrever os preços em Dados/);
  assert.match(failVM({ status: 404 }).rows[0].html, /antoniotorres\.eu\/folio/);
  assert.match(failVM({ status: 503 }).rows[0].html, /EODHD_KEY e FOLIO_ACESSOS/);
  assert.match(failVM({ status: 0 }).rows[0].html, /Sem ligação/);
  assert.equal(failVM({ status: 500 }).chip, 'nada mudou');
});

test('the report is drawn with its states and escapes what came from outside', () => {
  const html = renderReport({ title: 'Atualizado hoje às 09:55', tone: 'ok', chip: 'ok', rows: [{ k: '<x>', st: 'a&b', tone: 'ok', html: '<b>ok</b>' }], foot: 'pé' });
  assert.match(html, /&lt;x&gt;/);
  assert.match(html, /a&amp;b/);
  assert.match(html, /data-act="repClose"/);
  assert.match(reportVM(ctx({ tk: () => '<img src=x>' })).rows[0].html, /&lt;img src=x&gt;/);
});

// ---------- The ETF base of Recomendações ----------
// A base in the shape tools/etf-base.mjs writes, and the Worker's part of the answer (worker/site.js, etfAnswer).
const FIG = { ret_1a: 10, ret_3a: 30, ret_5a: 80, ret_2022: -12, vol_1a: 14, vol_3a: 15, vol_5a: 16, mdd_3a: -10, mdd_5a: -20, mdd_max: -33 };
const baseFolio = () => ({
  fonte: 'Folio', metodo: 'folio', data: '2026-12-02', hora: '10:00', data_ref: '2026-10-30', fontes: { xetra: '2026-12-01', fechos: 'Alpha Vantage', frequencia: 'semanal' },
  etfs: [
    { isin: SXR8, ticker: 'SXR8', simbolo: 'SXR8.DEX', ter: 0.07, ...FIG, ret_1a: 1, fontes: { custos: 'Xetra, 01/12/2026', risco: 'Folio, fechos semanais da Alpha Vantage até 30/10/2026' } },
    { isin: VWCE, ticker: 'VWCE', simbolo: 'VWCE.DEX', ter: 0.22, ...FIG, ret_1a: 2 },
    { isin: XEON, ticker: 'XEON', ter: 0.1, ...FIG, ret_1a: 3 },
  ],
});

test('the refresh sends no list of the ETF base: the server has it', () => {
  const b = askBody([SXR8], { tickers: {} }, {});
  assert.deepEqual(b, { isins: [SXR8], tickers: {} });
  assert.ok(!JSON.stringify(b).match(/ter|ret_|units|valor|etfs/), 'only identifiers go');
});

test('the month\'s figures replace those of the base; an ETF the month did not bring keeps its own, said why', () => {
  const ans = { completo: true, feitos: 2, total: 2, ref: '2026-11-27', calc: '2026-12-03', m: { [SXR8]: { data_ref: '2026-11-27', desde: '2010-06-04', ...FIG } }, falhas: { [VWCE]: 'símbolo desconhecido' } };
  const raw = baseFolio(), g = mergeEtf(raw, ans);
  assert.equal(g.n, 1);
  assert.equal(g.total, 3);
  assert.deepEqual(g.fora, [{ tk: 'VWCE', why: 'a Alpha Vantage não conhece o símbolo' }, { tk: 'XEON', why: 'sem símbolo' }]);
  assert.equal(g.base.data_ref, '2026-11-27');
  assert.equal(g.base.data, '2026-12-03');
  assert.equal(g.base.hora, undefined);
  assert.equal(g.base.etfs[0].ret_1a, 10);
  assert.equal(g.base.etfs[0].desde, '2010-06-04', 'the first close comes with the figures');
  assert.equal(g.base.etfs[0].ter, 0.07, 'the costs stay');
  assert.deepEqual(g.base.etfs[0].fontes, { custos: 'Xetra, 01/12/2026', risco: 'Folio, fechos semanais da Alpha Vantage até 27/11/2026' });
  assert.equal(g.base.etfs[1].ret_1a, 2);
  assert.equal(raw.etfs[0].ret_1a, 1, 'the base given is not changed');
  const ds = norm(g.base, null);
  assert.ok(ds.ok);
  assert.equal(ds.ds.dataRef, '2026-11-27');
  assert.equal(ds.ds.etfs[0].fontes.risco, 'Folio, fechos semanais da Alpha Vantage até 27/11/2026');
  // Closes that stop before the month's end; nothing newer; half a month; a justETF base.
  assert.deepEqual(mergeEtf(baseFolio(), { ...ans, m: { ...ans.m, [VWCE]: { data_ref: '2026-10-30', ...FIG } } }).fora[0], { tk: 'VWCE', why: 'os fechos param a 30/10/2026' });
  assert.equal(mergeEtf({ ...baseFolio(), data_ref: '2026-11-27' }, ans), null);
  assert.equal(mergeEtf(baseFolio(), { ...ans, completo: false }), null);
  assert.equal(mergeEtf({ ...baseFolio(), metodo: undefined }, ans), null);
  assert.equal(mergeEtf(baseFolio(), { ...ans, m: {} }), null, 'nothing renewed, nothing changed');
});

test('the report says where the reference data stand', () => {
  const rows = (refe) => refRows(refe, '2026-12-15');
  const by = (refe, k) => rows(refe).find((r) => r.k === k);
  assert.deepEqual(rows(null), []);
  // The server refused or could not be reached: one row, nothing changed.
  for (const [status, re] of [[401, /só as entradas autorizadas/], [503, /FOLIO_ACESSOS/], [0, /Sem ligação/], [500, /respondeu 500/]]) {
    const r = rows({ ok: false, status });
    assert.equal(r.length, 1);
    assert.equal(r[0].tone, 'warn');
    assert.match(r[0].html, re);
  }
  // Nothing published yet; this installation's own files.
  assert.equal(by({ ok: true, hist: null, reco: null }, 'Histórico').st, 'por publicar');
  assert.match(by({ ok: true, hist: null, reco: null }, 'Recomendações').html, /etf-base\.mjs publicar/);
  assert.equal(by({ ok: true, hist: { inst: true }, reco: { inst: true } }, 'Recomendações').st, 'ficheiro local');
  // Histórico: on time, or late with what is missing.
  const hist = (ate, hicpAte) => by({ ok: true, hist: { ate, hicpAte }, reco: null }, 'Histórico');
  assert.equal(hist('2026-11', '10/2026').st, 'em dia');
  assert.equal(hist('2026-10', '09/2026').st, 'atrasado');
  assert.equal(hist('2026-10', '09/2026').tone, 'warn');
  assert.match(hist('2026-10', '09/2026').html, /Séries até 10\/2026.*Já devia ter as séries de 11\/2026 e a inflação de 10\/2026\./);
  assert.match(hist('2026-11', '09/2026').html, /Já devia ter a inflação de 10\/2026\./);
  // The month: not configured, half done, done.
  const reco = (o) => by({ ok: true, hist: { ate: '2026-11', hicpAte: '10/2026' }, reco: { n: 35, ref: '2026-11-27', ...o } }, 'Recomendações');
  let r = reco({ mes: { config: true } });
  assert.equal(r.st, 'por configurar');
  assert.match(r.html, /chave da Alpha Vantage/);
  r = reco({ mes: { completo: false, feitos: 7, total: 33 } });
  assert.equal(r.st, '7 de 33');
  assert.match(r.html, /um ETF por hora: 7 de 33 prontos/);
  r = reco({ mes: { completo: true } });
  assert.equal(r.st, 'em dia');
  assert.match(r.html, /<b>35 ETF, retornos e risco até 27\/11\/2026<\/b>, o último fecho de mês/);
  // A month that came now and was merged.
  const mg = { n: 32, total: 33, ref: '2026-11-27', fora: [{ tk: '<b>', why: 'sem símbolo' }] };
  r = reco({ mes: { completo: true }, mg, kept: true });
  assert.equal(r.st, 'renovada');
  assert.equal(r.tone, 'warn');
  assert.match(r.html, /<b>Retornos e risco até 27\/11\/2026<\/b>.*32 de 33 ETF\. <b>&lt;b&gt;<\/b>: sem símbolo; ficam os números anteriores\./);
  assert.equal(reco({ mes: { completo: true }, mg: { ...mg, n: 33, total: 33, fora: [] }, kept: true }).tone, 'ok');
  assert.match(reco({ mes: { completo: true }, mg: { ...mg, fora: [] }, kept: false }).html, /vale só para esta visita/);
});
