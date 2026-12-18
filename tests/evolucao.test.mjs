// The Evolução tab (site/js/evolucao.js), on the fictional demo portfolio: every number of the past comes from the
// movements, so the last month must agree with the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, r2 } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { evoVM } from '../site/js/evolucao.js';

const { model: M } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});

test('one row a month from the first movement, newest first, and the last month agrees with the engine', () => {
  const C = calc(M, inst), v = evoVM(M, C, inst);
  assert.equal(v.rows.length, 27); // the demo starts 26 months back
  const last = v.rows[0];
  assert.equal(last.lab, 'até ' + C.ref.split('-').reverse().join('/'));
  assert.equal(last.din, C.CASH);
  assert.equal(last.tit, r2(C.pos.reduce((a, p) => a + p.custo, 0)));
  assert.equal(last.dep, C.depLiq);
  assert.equal(v.hojeRow.tot, C.T);
  assert.equal(v.rows[26].tit > 0, true);
  assert.ok(v.rows.every((r, i) => i === 0 || r.ym < v.rows[i - 1].ym));
});

test('card payments and other movements of the account count as money taken out, not as a loss', () => {
  const m = JSON.parse(JSON.stringify(M));
  m.mov.push({ d: m.ref, t: 'OUT', v: -300, orig: 'CARD_TRANSACTION' });
  const C = calc(m, inst), v = evoVM(m, C, inst);
  assert.equal(C.depLiq, r2(calc(M, inst).depLiq - 300));
  assert.equal(v.rows[0].dep, C.depLiq);
  assert.equal(r2(C.T - C.depLiq), r2(calc(M, inst).T - calc(M, inst).depLiq)); // the return does not move
});

test('a sale takes the cost of its FIFO lots out of the securities at cost', () => {
  const m = JSON.parse(JSON.stringify(M));
  // SXR8: 5 units for 2.400 € first, then 4 for 2.200 €; selling 6 takes the first lot and one unit of the second.
  m.tx.push({ d: m.ref, t: 'S', isin: 'IE00B5BMR087', un: 6, amt: 3800, fee: 1, tax: 0 });
  const before = evoVM(M, calc(M, inst), inst).rows[0].tit;
  const C = calc(m, inst), after = evoVM(m, C, inst).rows[0];
  assert.equal(r2(before - after.tit), 2950); // 2.400 + 2.200 / 4
  assert.equal(after.din, C.CASH);
});

test('deposits, buys and today are points with tips, and the interest bars add up', () => {
  const C = calc(M, inst), v = evoVM(M, C, inst);
  const nDep = new Set(M.mov.filter((x) => x.t === 'DEP' || x.t === 'LEV').map((x) => x.d)).size;
  const nBuy = new Set(M.tx.filter((x) => x.t === 'B').map((x) => x.d)).size;
  assert.equal(v.hot.length, nDep + nBuy + 1);
  assert.equal(v.hot[v.hot.length - 1].tip.lines[0][0], 'Património total');
  assert.equal(v.juros.length, C.jurMes.length);
  assert.equal(v.jurTot, 'Total 400,00 €');
  assert.ok(v.hot.every((h) => h.l >= 0 && h.l <= 100 && h.t >= 0 && h.t <= 100));
});
