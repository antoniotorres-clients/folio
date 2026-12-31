// The results of the companies in Calendário (site/js/resultados.js), with fictional companies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepara } from '../site/js/empresas.js';
import { renderCal, renderCalEmpty, calVM } from '../site/js/calendario.js';
import { renderRes, resVM, resultados } from '../site/js/resultados.js';
import { EMP_KEY, segue } from '../site/js/empresas-precos.js';
import { addY, calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { eventos } from '../site/js/ics.js';
import { EMPRESAS } from './fixtures/empresas.mjs';

const [A] = EMPRESAS.empresas, HOJE = '2026-12-30', P = { p: 40, d: HOJE };
// A company whose next results are expected on dia: it gave the ones of a year ago 52 weeks before.
const de = (t, dia, mais = {}) => ({ ...A, t, nome: 'Empresa ' + t, anuncios: [addY(dia, 0, -364)], ...mais });
const base = (...L) => prepara({ ...EMPRESAS, empresas: L });
const ui = (precos = {}, notas = {}) => ({ precos, notas });
const cal = (res) => { const el = {}, { model: M, settings: S } = demoModel(new Date('2026-12-30T12:00:00Z')), inst = makeInst({}); renderCal(el, calVM(calc(M, inst), M, S, inst), res); return el.innerHTML; };

test('by week, from Monday to Friday, in order, with the largest first and the day of each', () => {
  const v = resVM(base(de('A', '2027-01-28'), de('B', '2027-02-01'), de('C', '2027-01-25'), de('D', '2027-01-28'), de('E', '2027-01-29')), ui(), HOJE);
  assert.deepEqual(v.semanas.map((s) => [s.t, s.n, s.nomes.join()]), [['25/01 a 29/01/2027', 4, 'Empresa A,Empresa C,Empresa D,Empresa E'], ['01/02 a 05/02/2027', 1, 'Empresa B']]);
  assert.deepEqual(v.semanas[0].dias.map((d) => [d.t, d.L.map((x) => x.t).join()]), [['Segunda, 25/01', 'C'], ['Quinta, 28/01', 'A,D'], ['Sexta, 29/01', 'E']]);
  assert.deepEqual(v.cheia, { t: '25/01 a 29/01/2027', n: 4 });
});

test('a week over two years, three months ahead to the day, and what is left after them', () => {
  const v = resVM(base(de('A', '2026-12-31'), de('B', '2027-03-28'), de('C', '2027-03-29'), de('D', '2027-06-01')), ui(), HOJE);
  assert.deepEqual(v.semanas.map((s) => s.t), ['28/12/2026 a 01/01/2027', '22/03 a 26/03/2027']);
  assert.deepEqual([v.ate, v.depois, v.cheia], ['28/03/2027', 2, null]);
  assert.match(renderRes(v).topico.html, /Depois de 28\/03\/2027 há mais 2\./);
});

test('today still counts; a day that went by without the results is said and is in no week', () => {
  const B = base(de('A', HOJE), de('B', '2026-12-29')), v = resVM(B, ui({ B: P }), HOJE);
  assert.deepEqual([v.semanas.map((s) => s.n), v.passaram.map((x) => x.t)], [[1], ['B']]);
  const r = renderRes(v);
  assert.match(r.sec, /Empresa B<\/a><\/td><td class="r">29\/12\/2026 <small>já passou<\/small>/);
  assert.match(r.topico.html, /O dia já passou<\/b><span>1 empresa<\/span>[\s\S]*a última a 28\/12\/2026/);
});

test('the ones followed, by a price or a note, by date; one without a date is left out', () => {
  const B = base(de('A', '2027-02-10'), de('B', '2027-01-20'), de('C', '2027-01-05'), { ...A, t: 'D', anuncios: [] });
  const v = resVM(B, ui({ A: P, D: P }, { B: { x: 'nota', d: HOJE } }), HOJE);
  assert.deepEqual(v.segues.map((x) => [x.t, x.d]), [['B', '20/01/2027'], ['A', '10/02/2027']]);
  assert.match(renderRes(v).sec, /<a href="#empresas\/B">Empresa B<\/a>/);
  assert.deepEqual([segue(ui({ A: P }), 'A'), segue(ui({}, { A: { x: 'a' } }), 'A'), segue({ precos: {} }, 'A')], [true, true, false]);
});

test('following none: how to, and in the demo that there is none; no accounts: said, with no topic', () => {
  const B = base(de('A', '2027-01-28'));
  assert.match(renderRes(resVM(B, ui(), HOJE)).sec, /Ainda não segues nenhuma empresa\. Guarda um preço ou uma nota/);
  assert.match(renderRes(resVM(B, null, HOJE)).sec, /Na demonstração não segues nenhuma empresa/);
  const sem = renderRes(null);
  assert.match(sem.sec, /As contas das empresas não chegaram/);
  assert.equal(sem.topico, null);
  assert.equal(renderRes(resVM(base({ ...A, anuncios: undefined }), ui(), HOJE)).topico, null, 'a file made before the dates');
});

test('a name is never HTML, and a European one says that its accounts are of the year', () => {
  const r = renderRes(resVM(base(de('A', '2027-01-28', { nome: 'O’Ouro <b> & Filhos' }), de('E', '2027-01-28', { europa: true })), ui({ A: P }), HOJE)), t = r.sec + r.topico.html;
  assert.ok(!t.includes('<b> &') && t.split('O’Ouro &lt;b&gt; &amp; Filhos').length === 4);
  assert.match(r.topico.html, /Empresa E<\/a> <small>contas anuais/);
});

test('what this browser keeps is read by the page, and not in the demo', async () => {
  const B = base(de('A', '2027-01-28')), store = { getItem: (k) => (k === EMP_KEY ? JSON.stringify({ v: 1, t: 'A', ret: 10, precos: { A: P } }) : null) };
  assert.match((await resultados(Promise.resolve({ B }), HOJE, { store })).sec, /As que segues/);
  assert.match((await resultados(Promise.resolve({ B }), HOJE, { store, demo: true })).sec, /Na demonstração/);
  assert.match((await resultados(Promise.resolve(null), HOJE, { store })).sec, /não chegaram/);
});

test('in Calendário: the block before the rest and the topic first in it; without them the page is the one of /folio', () => {
  const r = renderRes(resVM(base(de('A', '2027-01-28')), ui(), HOJE)), com = cal(r), sem = cal(null);
  assert.match(com, /id="calendario-empresas"[\s\S]*Informação complementar/);
  assert.match(com, /id="calendario-resultados" data-acoes data-mais="calendario\/resultados"/);
  assert.doesNotMatch(sem, /data-acoes|Resultados das/);
  const el = {}; renderCalEmpty(el, r);
  assert.match(el.innerHTML, /Ainda sem dados[\s\S]*calendario-empresas[\s\S]*calendario-resultados/);
  renderCalEmpty(el); assert.doesNotMatch(el.innerHTML, /calendario-/);
  const { model: M, settings: S } = demoModel(new Date('2026-12-30T12:00:00Z'));
  assert.ok(!eventos(calc(M, makeInst({})), S, null, HOJE).some((e) => /resultados/i.test(e.t)), 'an estimate stays out of the file');
});
