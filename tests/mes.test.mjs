// What changed in the month (Evolução and Resumo): the money put in apart from the gain, on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, r2, fmt } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { evoVM, renderEvo } from '../site/js/evolucao.js';

const { model: M, fechos: F } = demoModel(new Date('2026-12-21T12:00:00Z')), inst = makeInst({});
const ver = (m = M, f = F) => evoVM(m, calc(m, inst), inst, f), de = (v, ym) => v.rows.find((r) => r.ym === ym);
const copia = (fn) => { const m = structuredClone(M); fn(m); return m; };
const VWCE = 'IE00BK5BQT80';

test('the change of each month is the money put in plus the gain, and the gains add up to the cumulative one', () => {
  const v = ver(), com = v.rows.filter((r) => r.mes);
  const a = de(v, '2025-12'), nov = de(v, '2026-11');
  const ano = com.filter((r) => r.ym >= '2026-01');
  assert.equal(ano.length, 11);
  for (const r of ano) {
    const p = v.rows[v.rows.indexOf(r) + 1], no = (t) => r2(M.mov.filter((x) => x.d.startsWith(r.ym) && t(x)).reduce((s, x) => s + x.v, 0));
    assert.equal(r.mes.total, r2(r.tot - p.tot));
    assert.equal(r.mes.put, no((x) => x.t !== 'JUR' && x.t !== 'DIV'));
    assert.equal(r2(r.mes.put + r.mes.gain), r.mes.total);
    assert.equal(r2(r.mes.mkt + r.mes.jur + r.mes.div), r.mes.gain);
  }
  assert.equal(r2(ano.reduce((s, r) => s + r.mes.gain, 0)), r2(nov.g - a.g));
  // February went up only because of the deposit.
  assert.ok(de(v, '2026-02').mes.total > 0 && de(v, '2026-02').mes.gain < 0);
});

test('no gain between a month at cost and one at market value, nor in the month still running', () => {
  const v = ver();
  assert.equal(de(v, '2025-12').base, 'mercado');
  assert.equal(de(v, '2025-12').mes, null);
  assert.equal(de(v, '2025-11').mes, null);
  assert.equal(v.rows[0].mes, null);
  const g = structuredClone(F);
  delete g[VWCE]['2026-06'];
  const w = ver(M, g);
  assert.deepEqual(w.rows.filter((r) => r.ym >= '2026-01' && !r.mes).map((r) => r.ym), ['2026-12', '2026-07', '2026-06']);
});

test('the gain is the prices\' alone: a dividend, a sale and a withdrawal do not change it', () => {
  const base = de(ver(), '2026-11').mes, un = 1, px = F[VWCE]['2026-11'];
  // Sold at the month's close, less 1 € of cost; the money taken out the same day.
  const s = de(ver(copia((m) => { m.tx.push({ d: '2026-11-30', t: 'S', isin: VWCE, un, amt: px, fee: 1, tax: 0 }); m.mov.push({ d: '2026-11-30', t: 'LEV', v: -100 }); })), '2026-11').mes;
  assert.equal(s.gain, r2(base.gain - 1));
  assert.equal(s.put, r2(base.put - 100));
  const d = de(ver(copia((m) => m.mov.push({ d: '2026-11-15', t: 'DIV', v: 12.34, tax: 0 }))), '2026-11').mes;
  assert.deepEqual([d.div, d.gain, d.mkt], [12.34, r2(base.gain + 12.34), base.mkt]);
});

test('since the last month end: today\'s gain less that month\'s, only with newer prices', () => {
  const v = ver(), C = calc(M, inst);
  assert.equal(v.hojeRow.desde.d, '2026-11-30');
  assert.equal(v.hojeRow.desde.gain, r2(C.T - C.depLiq - de(v, '2026-11').g));
  const velho = { ...C, pos: C.pos.map((p, i) => (i ? p : { ...p, pd: '2026-11-30' })) };
  assert.equal(evoVM(M, velho, inst, F).hojeRow.desde, null);
});

test('the note of the Resumo names the parts, and says nothing without a month to tell', () => {
  const v = ver(), m = de(v, '2026-11').mes, s = (x) => (x >= 0 ? '+' : '') + fmt(x, 2) + ' €';
  assert.equal(v.mes, 'Em nov. 2026 a carteira subiu ' + fmt(m.total, 2) + ' €: depósitos líquidos de ' + s(m.put) + ', juros de ' + s(m.jur) + ' e mercado de ' + s(m.mkt) + '. O ganho do mês foi de ' + s(m.gain) + '. Desde 30/11/2026, o ganho é de ' + s(v.hojeRow.desde.gain) + '.');
  assert.equal(ver(M, {}).mes, '');
  // The last whole month without a close: nothing about an older one.
  const g = structuredClone(F); delete g[VWCE]['2026-11'];
  assert.equal(ver(M, g).mes, '');
  // Only the first month with closes: the gain since its end, but none of the month.
  const h = Object.fromEntries(Object.entries(F).map(([k, x]) => [k, { '2026-11': x['2026-11'] }]));
  assert.match(ver(M, h).mes, /^Desde 30\/11\/2026, o ganho é de /);
  assert.equal(ver(M, h).temMes, false);
});

test('a portfolio that started this year has its first month too: before it there was nothing', () => {
  const m = { ...M, ref: '2026-12-10', mov: [{ d: '2026-10-05', t: 'DEP', v: 1000 }, { d: '2026-12-10', t: 'JUR', v: 1 }], tx: [{ d: '2026-11-10', t: 'B', isin: VWCE, un: 2, amt: 300, fee: 1, tax: 0 }] };
  const v = ver(m);
  assert.deepEqual(de(v, '2026-10').mes, { total: 1000, put: 1000, gain: 0, jur: 0, div: 0, mkt: 0 }); // only money in the account
  assert.equal(de(v, '2026-11').mes.gain, r2(2 * F[VWCE]['2026-11'] - 300));
});

test('the table: one more column with the gain, n/d where there is none, and none at all without two month ends', () => {
  const html = (v) => { const el = {}; renderEvo(el, v); return el.innerHTML; };
  const a = html(ver()), b = html(ver(M, null));
  assert.match(a, /<th class="r">Ganho do mês<\/th>/);
  assert.match(a, /desde 30\/11<\/span>/);
  const linhas = a.match(/<tr class="[^]*?<\/tr>/g).filter((r) => r.includes('data-l="Mês"'));
  assert.ok(linhas.length > 20 && linhas.every((r) => (r.match(/<td/g) || []).length === 7));
  assert.match(linhas.at(-1), />n\/d<\/td>/);
  assert.doesNotMatch(b, /Ganho do mês/);
});
