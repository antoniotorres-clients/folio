// The plan's execution (planExec in engine.js) and how Plano, Resumo and Calendário tell it: who follows the plan reads
// so, in every phase, and who does not reads the difference. Fictional portfolios at steady prices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, planExec } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { DEMO } from '../site/js/settings.js';
import { planoVM } from '../site/js/plano.js';
import { resumoVM } from '../site/js/resumo.js';
import { calVM } from '../site/js/calendario.js';

const A = 'IE00BK5BQT80', D = 'LU0290358497', X = 'IE00B5BMR087', P = { [A]: 140, [D]: 146, [X]: 600 };
const inst = makeInst({});
const perfil = { acoes: { alvo: 55, min: 45, max: 65 }, defensivo: { alvo: 30, min: 20, max: 40 }, liquidez: { alvo: 15, min: 5, max: 25 } };
const buy = (d, isin, amt) => ({ d, t: 'B', isin, un: amt / P[isin], amt, fee: 0, tax: 0 });

// Shares and defensive held before the plan, then the buys of each month: { 'YYYY-MM-DD': { [isin]: euros } }.
function run({ eq, df, ref, buys, plano = {}, pf = perfil }) {
  const M = { v: 1, ref, nomes: {}, precos: Object.fromEntries(Object.keys(P).map((i) => [i, { p: P[i], d: ref, src: 'teste' }])),
    tx: [buy('2025-06-02', A, eq), buy('2025-06-02', D, df)], mov: [{ d: '2025-06-01', t: 'DEP', v: eq + df + 6000 }, { d: ref, t: 'JUR', v: 1 }] };
  for (const [d, b] of Object.entries(buys)) { M.mov.push({ d, t: 'DEP', v: 800 }); for (const i in b) M.tx.push(buy(d, i, b[i])); }
  const S = { ...structuredClone(DEMO), perfil: pf || undefined, plano: { inicio: '2026-10-01', mensal: 800, defIsin: D, acoesIsin: A, fase1: true, ...plano }, revisao: { desde: '2026-10-15', freq: 3 } };
  const C = calc(M, inst);
  return { M, S, C, r: planExec(C, M, S.plano, inst, pf), v: planoVM(C, M, S, inst, ref, 0).exec };
}
const all = { [D]: 800 }, split = { [A]: 440, [D]: 240 };
const months = (list, b) => Object.fromEntries(list.map((m) => [m + '-08', b]));
const Q = ['2026-10', '2026-11', '2026-12'];

test('phase 1 under the target: all to the defensive ETF is in line', () => {
  const { r, v } = run({ eq: 30000, df: 4000, ref: '2026-12-16', buys: months(Q, all) });
  assert.deepEqual([r.ok, r.def, r.prev, r.prevEq], [true, 2400, 2400, 0]);
  assert.deepEqual([v.chip, v.tone], ['em linha com a fase 1', 'ok']);
  assert.equal(v.txt, 'Desde 01/10/2026 (3 meses iniciados): 2.400,00 € em XEON, para 2.400,00 € previstos na fase 1. Depósitos no período: 2.400,00 €.');
});

test('a plan without phase 1: the split by the targets is in line, and each class has its own amount', () => {
  const { r, v } = run({ eq: 24000, df: 12000, ref: '2026-12-16', buys: months(Q, split), plano: { fase1: false } });
  assert.deepEqual([r.ok, r.def, r.prev, r.eqTot, r.prevEq], [true, 720, 720, 1320, 1320]);
  assert.equal(v.chip, 'em linha com o plano');
  assert.equal(v.txt, 'Desde 01/10/2026 (3 meses iniciados): 720,00 € em XEON, para 720,00 € previstos; 1.320,00 € em ações (VWCE 1.320,00 €), para 1.320,00 € previstos em VWCE. Depósitos no período: 2.400,00 €.');
});

test('phase 1 done before the plan started: the split is in line, in the three pages', () => {
  const { M, S, C, r, v } = run({ eq: 20000, df: 16000, ref: '2026-12-16', buys: months(Q, split) });
  assert.deepEqual([r.ok, r.prev, r.prevEq], [true, 720, 1320]);
  assert.equal(v.chip, 'em linha com o plano');
  assert.match(v.txt, /Contam 3 meses com o reforço dividido pelos alvos\./);
  assert.ok(resumoVM(C, M, S, inst, '2026-12-16').notes.some((n) => /para 720,00 € previstos; 1\.320,00 €/.test(n[1])));
  assert.ok(!calVM(C, M, S, inst).cal.some((c) => /o que fazer com a execução/.test(c.texto)));
});

test('phase 1 ends along the way: the months before it count whole, the months after it split', () => {
  // 30% of the total is reached with the second buy: 11.300 of 40.600 is 27,8% before it, 12.900 of 42.200 is 30,6% after.
  const buys = { ...months(['2026-08', '2026-09'], all), ...months(Q, split) };
  const { r, v } = run({ eq: 23300, df: 11300, ref: '2026-12-16', buys, plano: { inicio: '2026-08-01' } });
  assert.deepEqual([r.ok, r.prev, r.prevEq], [true, 1600 + 720, 1320]);
  assert.match(v.txt, /Contam 2 meses da fase 1 e 3 com o reforço dividido pelos alvos\./);
});

test('the month under way counts only once its buy shows', () => {
  const buys = months(Q.slice(0, 2), all);
  const { M, S, C, r, v } = run({ eq: 30000, df: 4000, ref: '2026-12-02', buys });
  assert.deepEqual([r.ok, r.nMes, r.conta, r.prev], [true, 3, 2, 1600]);
  assert.equal(v.chip, 'em linha com a fase 1');
  assert.match(v.txt, /para 1\.600,00 € previstos na fase 1\. O reforço de dez\. 2026 ainda não aparece no CSV\./);
  assert.ok(!calVM(C, M, S, inst).cal.some((c) => /o que fazer com a execução/.test(c.texto)));
  // One of the two buys of the month: only its class counts.
  const half = run({ eq: 24000, df: 12000, ref: '2026-12-04', buys: { ...months(Q.slice(0, 2), split), '2026-12-03': { [A]: 440 } }, plano: { fase1: false } });
  assert.deepEqual([half.r.ok, half.r.prev, half.r.prevEq], [true, 480, 1320]);
  // Nothing yet in the first month.
  const none = run({ eq: 30000, df: 4000, ref: '2026-10-03', buys: {} });
  assert.deepEqual([none.r.conta, none.v.chip, none.v.tone], [0, 'por começar', 'none']);
});

test('a plan that starts in the middle of a month does not count that month without a buy', () => {
  const { r } = run({ eq: 30000, df: 4000, ref: '2026-12-16', buys: months(Q.slice(1), all), plano: { inicio: '2026-10-20' } });
  assert.deepEqual([r.ok, r.prev], [true, 1600]);
});

test('cents of rounding and the cost of an order are not a deviation', () => {
  const { r } = run({ eq: 24000, df: 12000, ref: '2026-12-16', buys: months(Q, { [A]: 441, [D]: 239.99 }), plano: { fase1: false } });
  assert.equal(r.ok, true);
});

test('who does not follow the plan still reads so', () => {
  const ends = { ref: '2026-12-16' };
  const off = (o) => run({ ...ends, ...o });
  // A month with nothing, in phase 1: the review asks about it.
  const gap = off({ eq: 30000, df: 4000, buys: months(['2026-10', '2026-12'], all) });
  assert.deepEqual([gap.r.ok, gap.r.def, gap.r.prev, gap.v.chip], [false, 1600, 2400, 'diferente da fase 1']);
  assert.ok(calVM(gap.C, gap.M, gap.S, inst).cal.some((c) => /execução da fase 1 \(1\.600,00 € em XEON para 2\.400,00 € previstos\)/.test(c.texto)));
  // The split too early, with the defensive class far from its target.
  assert.equal(off({ eq: 30000, df: 4000, buys: months(Q, split) }).v.chip, 'diferente da fase 1');
  // Still all to the defensive ETF long after the target; or with no phase 1.
  const late = off({ eq: 20000, df: 16000, buys: months(Q, all) });
  assert.equal(late.v.chip, 'diferente do plano');
  assert.match(late.v.txt, /0,00 € em ações, para 1\.320,00 € previstos em VWCE\. Contam 3 meses com o reforço dividido pelos alvos\. Depósitos/); // the month's money is all spent
  assert.equal(off({ eq: 24000, df: 12000, buys: months(Q, all), plano: { fase1: false } }).v.chip, 'diferente do plano');
  // Twice the shares; shares in another ETF.
  assert.equal(off({ eq: 24000, df: 12000, buys: months(Q, { [A]: 880, [D]: 240 }), plano: { fase1: false } }).r.ok, false);
  const other = off({ eq: 24000, df: 12000, buys: months(Q, { [A]: 440, [D]: 240, [X]: 100 }), plano: { fase1: false } });
  assert.equal(other.r.ok, false);
  assert.match(other.v.txt, /para 1\.320,00 € previstos em VWCE; SXR8 fora do ETF de reforço\./);
});

test('without a profile there is no split to compare with', () => {
  const { r, v } = run({ eq: 24000, df: 12000, ref: '2026-12-16', buys: months(Q, split), plano: { fase1: false }, pf: null });
  assert.deepEqual([r.ok, r.prev], [null, null]);
  assert.deepEqual([v.chip, v.tone], ['perfil por definir', 'none']);
  assert.match(v.txt, /720,00 € em XEON; 1\.320,00 € em ações \(VWCE 1\.320,00 €\)\. Define o perfil em Dados para ver o previsto\./);
});
