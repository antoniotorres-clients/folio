// The Histórico tab (site/js/historico.js). The index series stay out of the repository, so these tests use an
// fictional series of the same shape: 335 months from 01/1999.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { prepare, stats, mix, histMap, allocTable, histVM, atraso, lab, dur } from '../site/js/historico.js';

const N = 335;
// Shares: +1% a month with a 40% fall over 2008; the overnight rate +0,1% a month; bonds flat. HICP +0,2% a month.
const eqR = Array.from({ length: N }, (_, i) => (i >= 108 && i < 120 ? -0.0417 : 0.01));
const raw = {
  m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026',
  r: { sp: eqR, aw: eqR, wd: eqR, eu: eqR, ca: Array(N).fill(0.001), ob: Array(N).fill(0) },
  h: Array.from({ length: N }, (_, i) => Math.round(7000 * Math.pow(1.002, i))),
  longo: [['SXR8', 'S&P 500', '02/1992', '1,00%', '1,00%', '-1,0%', '2002: -1,0%', '2008: -1,0%']],
};
raw.r = Object.fromEntries(Object.entries(raw.r).map(([k, a]) => [k, a.map((x) => Math.round(x * 1e5))]));
const D = () => prepare(raw);

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({}), C = calc(M, inst);
const ctx = { crash: 35, lossE: C.AC * 0.35, lossP: C.AC * 35 / C.T };

test('months, durations and the yearly-rebalanced path', () => {
  const d = D();
  assert.equal(lab(d, 0), '12/1998');
  assert.equal(lab(d, N), '11/2026');
  assert.equal(dur(14), '1 ano e 2 meses');
  assert.equal(dur(0), '0 meses');
  const st = stats(d, { ca: 1 });
  assert.ok(Math.abs(st.cagr - (Math.pow(1.001, 12) - 1)) < 1e-12);
  assert.equal(st.mdd.dd, 0);
  const eq = stats(d, { aw: 1 });
  assert.equal(eq.mdd.p, 108);
  assert.equal(eq.mdd.t, 120);
  assert.ok(eq.mdd.dd < -0.39 && eq.mdd.dd > -0.41);
});

test('series of each holding, and a mix with the liquidity of the profile', () => {
  assert.deepEqual(histMap('IE00BK5BQT80', 'Ações', 'VWCE'), { k: 'aw', own: true });
  assert.deepEqual(histMap('XX0000000001', 'Ações', 'Some shares'), { k: 'aw', own: false });
  assert.deepEqual(histMap('XX0000000002', 'Defensivo', 'Euro Government Bond'), { k: 'ob', own: false });
  assert.deepEqual(histMap('XX0000000003', 'Defensivo', 'Euro Overnight Return'), { k: 'ca', own: false });
  const w = mix({ sp: 0.5, aw: 0.5 }, 60, 'ob', 0.15);
  assert.equal(w.sp, 0.3);
  assert.ok(Math.abs(w.ob - 0.25) < 1e-12);
  assert.equal(w.ca, 0.15);
});

test('shares and liquidity never pass 100%: no negative weight, the slider and the table stop there', () => {
  assert.ok(Object.values(mix({ aw: 1 }, 80, 'ob', 0.25)).every((x) => x >= 0));
  assert.equal(allocTable(D(), { aw: 1 }, 0.4, null).rows.map((r) => r.a).join(','), '40,45,50,55,60');
  const S2 = { ...S, perfil: { ...S.perfil, liquidez: { ...S.perfil.liquidez, alvo: 25 } } };
  const v = histVM(C, S2, inst, D(), { prof: 'pers', eq: 80, def: 'ob' }, ctx);
  assert.equal(v.persMax, 75);
  assert.equal(v.persEq, 75);
});

test('the share of shares that fits the limits, and no verdict without them', () => {
  const d = D();
  // The fictional 2008 takes about 38,5% of the shares, all in one calendar year: 40% of shares lose 15,3%, 50% lose
  // 19,4% and 55% lose 21,5%. With 20% for both limits, up to 50% fits.
  const T = allocTable(d, { aw: 1 }, 0.15, { max: 0.20, ano: 0.20 });
  assert.equal(T.rows.length, 6);
  assert.equal(T.best.ca, 50);
  assert.equal(T.rows[3].ca.ok, false);
  assert.equal(allocTable(d, { aw: 1 }, 0.15, { max: 0.25, ano: 0.15 }).best.ca, null);
  assert.equal(allocTable(d, { aw: 1 }, 0.15, null).rows[0].ca.ok, null);
  assert.deepEqual(allocTable(d, { aw: 1 }, 0.15, null).best, { ca: null, ob: null });
});

test('the view takes the target and limits from the settings, and leaves them out when not set', () => {
  const v = histVM(C, S, inst, D(), { prof: 'alvo', eq: 50, def: 'ca' }, ctx);
  assert.equal(v.selLab, 'Alvo ' + S.perfil.acoes.alvo + '/' + S.perfil.defensivo.alvo + '/' + S.perfil.liquidez.alvo);
  assert.equal(v.profs.length, 4);
  assert.match(v.kpis[1].tip.note, new RegExp('de ' + S.risco.min + ' a ' + S.risco.max + '%'));
  assert.match(v.risco, /Dentro dos dois limites do perfil/);
  assert.doesNotMatch(JSON.stringify(v), /KB \d|regra 1|60\/25\/15/);

  const bare = { ...S, perfil: undefined, risco: undefined, cenario: undefined };
  const b = histVM(C, bare, inst, D(), { prof: 'alvo', eq: 50, def: 'ca' }, ctx);
  assert.equal(b.sel, 'atual'); // no target without a profile
  assert.equal(b.profs.length, 3);
  assert.equal(b.limY, null);
  assert.equal(b.anosChip, '');
  assert.match(b.allocMsg, /^Define em Dados/);
  assert.equal(b.crises[0].ta, '');
  assert.equal(b.proj[0].proj, 'por definir');
  assert.doesNotMatch(b.risco, /alvo|limites/);
});

test('late: only when a month that should be there is missing, and the page says it', () => {
  const s = (ate, hoje) => atraso(ate, '10/2099', hoje).series, h = (hicp, hoje) => atraso('2099-01', hicp, hoje).inflacao;
  assert.equal(s('2026-11', '2026-12-21'), '');
  assert.equal(s('11/2026', '2027-01-09'), '', 'until the 10th the server is still collecting');
  assert.equal(s('11/2026', '2027-01-10'), '12/2026');
  assert.equal(s('10/2026', '2027-01-02'), '11/2026');
  assert.equal(h('10/2026', '2026-12-31'), '', 'Eurostat has the last month only in the middle of the next');
  assert.equal(h('10/2026', '2027-01-04'), '');
  assert.equal(h('10/2026', '2027-01-05'), '11/2026');
  const vm = (hoje) => histVM(C, S, inst, D(), { prof: 'alvo', eq: 50, def: 'ca' }, { ...ctx, hoje }).lateMsg;
  assert.equal(vm('2026-12-14'), '');
  assert.equal(vm(undefined), '');
  assert.match(vm('2027-01-12'), /^As séries vão até 11\/2026 e já deviam incluir 12\/2026.* A inflação vai até 10\/2026 e já devia incluir 11\/2026/);
});
