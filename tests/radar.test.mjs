// The page Radar de Fundos (site/js/radar.js) and what it keeps (radar-escolhas.js), with fictional funds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comunsVM, fundosDe, fundosTabela, movimento, prazo, prepara, radarVM, renderRadar, seguinte } from '../site/js/radar.js';
import { RAD_KEY, checkRad, loadRad, saveRad } from '../site/js/radar-escolhas.js';
import { FUNDOS } from './fixtures/fundos.mjs';

const HOJE = '2026-12-31', B = prepara(FUNDOS), ver = (f, o = {}, hoje = HOJE) => radarVM(B, { f, segue: [], todas: false, ...o }, hoje);
const html = (vm, segue = []) => { const el = {}; renderRadar(el, vm, comunsVM(B, segue), B); return el.innerHTML; };

test('the day to declare: 45 days, and the next working day, as the SEC wrote them', () => {
  assert.deepEqual(['2026-12-31', '2027-03-31', '2027-06-30', '2027-09-30', '2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'].map(prazo), ['2027-02-16', '2027-05-17', '2027-08-16', '2027-11-15', '2026-02-17', '2026-05-15', '2026-08-14', '2026-11-16']);
  assert.deepEqual(['2026-09-30', '2026-12-31', '2027-03-31', '2027-06-30'].map(seguinte), ['2026-12-31', '2027-03-31', '2027-06-30', '2027-09-30']);
});

test('a change is told by the shares, whatever the weight says', () => {
  const m = (n, n0, duvida = 0, comp = true) => movimento(['', '', 0, 1, n, 1, n0, duvida], comp).t;
  assert.deepEqual([m(5, 0), m(0, 5), m(100, 100), m(1009, 1000), m(991, 1000), m(1010, 1000), m(990, 1000), m(120, 100), m(40, 100), m(4, 1000), m(1100, 100), m(1099, 100)],
    ['Nova', 'Já não aparece', 'Manteve', 'Manteve', 'Manteve', 'Reforçou 1%', 'Reduziu 1%', 'Reforçou 20%', 'Reduziu 60%', 'Reduziu quase tudo', 'Reforçou, mais de 10 vezes', 'Reforçou 999%']);
  assert.deepEqual([m(5, 9, 1), m(5, 9, 2), m(9, 5, 2), m(5, 5, 0, false)], ['Por confirmar', 'Reduziu', 'Reforçou', 'n/d']);
});

test('a fund: what it has, what it had, and the figures at the top', () => {
  const vm = ver('alfa');
  assert.equal(vm.frase.t, 'Alfa Exemplo: 3 posições a 30/09/2026.');
  assert.deepEqual(vm.kv.map((x) => x[1]), ['1,0 mil M$', '1', '1', '1', '1']);
  assert.deepEqual(vm.L.map((x) => [x.nome, x.m.t, x.peso, x.antes]), [['Exemplo Azul', 'Reforçou 20%', 60, 40], ['O’Ouro & Filhos', 'Reduziu 50%', 30, 50], ['Fora da Lista', 'Nova', 10, 0]]);
  assert.deepEqual(vm.sairam.map((x) => [x.nome, x.antes]), [['Exemplo Verde', 10]]);
  assert.match(vm.quando, /^Entregue a 13\/11\/2026, 44 dias depois do fim do trimestre\. O trimestre seguinte sai até 16\/02\/2027\.$/);
  const b = ver('beta');
  assert.match(b.frase.t, /20 posições a 30\/09\/2026, e as 5 maiores pesam 49%/);
  assert.deepEqual([b.L.length, b.resto, ver('beta', { todas: true }).L.length, b.duvida], [15, 5, 20, 1]);
  assert.equal(b.kv[0][1], '3 M$');
});

test('what it warns of: late, old, with a secret, and with nothing to compare', () => {
  assert.match(ver('velho').quando, /tinha de ser entregue até 16\/11\/2026 e ainda não está aqui/);
  assert.match(ver('velho', {}, '2026-11-16').quando, /sai até 16\/11\/2026/);
  assert.equal(ver('alfa', {}, '2027-01-11').velho, '');
  assert.match(ver('alfa', {}, '2027-01-12').velho, /lidos a 28\/12\/2026/);
  assert.match(html(ver('beta')), /pediu sigilo/);
  const g = html(ver('berkshire'));
  assert.match(g, /Falta o trimestre anterior/);
  assert.match(g, /<td>n\/d<\/td><td class="r">100,0%<\/td><td class="r">n\/d<\/td>/);
  assert.doesNotMatch(g, /Novas|pediu sigilo|O movimento é/);
  assert.doesNotMatch(html(ver('alfa')), /pediu sigilo|Falta o trimestre|Por confirmar/);
});

test('the fund that opens: the last one seen, the first followed, or Berkshire', () => {
  assert.deepEqual([ver('beta').id, ver('', { segue: ['foi', 'velho', 'alfa'] }).id, ver('foi').id, radarVM(prepara({ ...FUNDOS, fundos: FUNDOS.fundos.slice(0, 2) }), { f: '', segue: [] }, HOJE).id], ['beta', 'velho', 'berkshire', 'alfa']);
  assert.deepEqual([ver('alfa', { segue: ['alfa'] }).segue, ver('alfa', { segue: ['beta'] }).segue], [true, false]);
});

test('in more than one fund: all, or those followed, and only those that gave the last quarter', () => {
  const C = comunsVM(B, ['alfa']), n = (L, k) => L.map((c) => c.nome + ' ' + c[k].length);
  assert.deepEqual([C.meus, C.n, C.fora, C.fim], [false, 3, 1, '30/09/2026']);
  assert.deepEqual([n(C.comuns, 'tem'), n(C.compradas, 'compram'), n(C.vendidas, 'vendem')], [['Exemplo Azul 2', 'O’Ouro & Filhos 2'], ['Exemplo Azul 2'], []]);
  const M = comunsVM(B, ['alfa', 'berkshire', 'velho']);
  assert.deepEqual([M.meus, M.n, M.fora, n(M.comuns, 'tem'), M.comuns[0].tem], [true, 2, 1, ['O’Ouro & Filhos 2'], ['Alfa Exemplo', 'Gama Exemplo']]);
  assert.match(html(ver('alfa'), ['alfa', 'berkshire', 'velho']), /Entre os 2 que segues, a 30\/09\/2026\. 1 ainda não entregou este trimestre\./);
});

test('the page: a way to Empresas only for those it has, the options apart, and no text read as HTML', () => {
  const h = html(ver('alfa'));
  assert.match(h, /<a href="#empresas\/EXA">Exemplo Azul<\/a> <span class="ind">EXA<\/span>/);
  assert.match(h, /<td class="wrap">Fora da Lista<\/td><td>Nova<\/td><td class="r">10,0%<\/td><td class="r"><\/td>/);
  assert.match(h, /Opção de venda: ganha se descer<\/td><td class="r">5 M\$/);
  assert.match(html(ver('beta')), /id="rdMais">Mostrar mais 5</);
  const x = '<img src=x>', mau = prepara({ ...FUNDOS, fundos: [{ ...FUNDOS.fundos[0], nome: x, L: [[x, x, 1, 5, 5, 5, 5, 0], [x + 1, x, 0, 0, 0, 5, 5, 0]], fora: [[x, x, x, 5]] }, { ...FUNDOS.fundos[1], nome: x, L: [[x, x, 1, 5, 5, 0, 0, 0]] }] }), el = {};
  renderRadar(el, radarVM(mau, { f: 'alfa', segue: [] }, HOJE), comunsVM(mau, []), mau);
  assert.doesNotMatch(el.innerHTML, /<img/);
  assert.doesNotMatch(h + html(ver('beta')) + html(ver('velho')), /NaN|undefined|Infinity/);
});

test('the funds that have one company: by weight, with what each did, and without the ones far behind', () => {
  const v = fundosDe(B, 'EXA');
  assert.deepEqual(v.linhas.map((l) => [l.id, l.tem, Math.round(l.peso), l.m, l.fim]), [['velho', true, 100, 'Manteve', '30/06/2026'], ['alfa', true, 60, 'Reforçou 20%', '30/09/2026'], ['beta', true, 34, 'Nova', '30/09/2026']]);
  assert.equal(v.frase, '3 dos 4 fundos do Radar tinham esta ação no último trimestre que declararam. Onde pesa mais: Velho Exemplo, 100,0%; Alfa Exemplo, 60,0%; Beta Exemplo, 34,0%.');
  assert.deepEqual(v.fora, ['Alfa Exemplo (opção de venda: ganha se descer)']);
  assert.match(fundosTabela(v), /<a href="#radar\/alfa">Alfa Exemplo<\/a><\/td><td>Reforçou 20%<\/td><td class="r">60,0%<\/td><td>30\/09\/2026<\/td>[^]*Opções e dívida, que não contam aqui: Alfa Exemplo/);
  // Two quarters behind the others: left out, also of the count. All of the same day: the day is said once.
  const atras = prepara({ ...FUNDOS, fundos: FUNDOS.fundos.map((f) => (f.id === 'velho' ? { ...f, fim: '2026-03-31' } : f)) });
  assert.equal(fundosDe(atras, 'EXA').frase, '2 dos 3 fundos do Radar tinham esta ação a 30/09/2026. Onde pesa mais: Alfa Exemplo, 60,0%; Beta Exemplo, 34,0%.');
  assert.doesNotMatch(fundosTabela(fundosDe(atras, 'EXA')), /Trimestre/);
  assert.equal(fundosDe(atras, 'M0').frase, '1 dos 3 fundos do Radar tinha esta ação a 30/09/2026: Beta Exemplo, onde pesa 3,8%.');
  // Sold by the only one that had it, and never held by any.
  const s = fundosDe(atras, 'EXV');
  assert.deepEqual([s.n, s.frase, s.linhas.map((l) => [l.tem, l.m])], [0, 'Nenhum dos 3 fundos do Radar tinha esta ação a 30/09/2026.', [[false, 'Já não aparece']]]);
  assert.match(fundosTabela(s), /<td>Já não aparece<\/td><td class="r"><\/td>/);
  assert.equal(fundosTabela(fundosDe(atras, 'NADA')), '');
  assert.equal(fundosDe(null, 'EXA'), null);
  const x = '<img src=x>';
  assert.doesNotMatch(fundosTabela(fundosDe(prepara({ ...FUNDOS, fundos: [{ ...FUNDOS.fundos[0], id: x, nome: x }] }), 'EXA')), /<img/);
});

test('a file that is not one', () => {
  const [f] = FUNDOS.fundos;
  for (const j of [null, {}, { v: 2, fundos: [f] }, { v: 1, fundos: [] }, { v: 1, fundos: [{ ...f, fim: '2026-09-29' }] }, { v: 1, fundos: [{ ...f, L: [] }, null] }]) assert.equal(prepara(j), null);
});

test('what is kept: read back as it was, and nothing when it is not good', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, o = { f: 'beta', segue: ['alfa', 'foi'] };
  assert.equal(RAD_KEY, 'money.radar.v1');
  assert.deepEqual(loadRad(store), { f: '', segue: [] });
  assert.ok(saveRad({ ...o, todas: true }, store));
  assert.deepEqual([JSON.parse(m.get(RAD_KEY)), loadRad(store)], [{ v: 1, ...o }, o]);
  for (const mau of [null, o, { v: 1 }, { v: 1, f: '<b>', segue: [] }, { v: 1, f: '', segue: 'alfa' }, { v: 1, f: '', segue: ['a b'] }, { v: 1, f: '', segue: ['a', 'a'] }, { v: 1, f: '', segue: Array.from({ length: 101 }, (_, i) => 'a' + i) }]) {
    assert.ok(checkRad(mau).length, JSON.stringify(mau));
    m.set(RAD_KEY, JSON.stringify(mau)); assert.deepEqual(loadRad(store), { f: '', segue: [] });
  }
  loadRad(store).segue.push('x'); assert.deepEqual(loadRad(store).segue, [], 'the empty one is never shared');
  assert.equal(saveRad(o, { setItem: () => { throw new Error('full'); } }), false);
});
