// The page Mapa (site/js/mapa.js) with fictional companies: the rectangles, what each period compares, and what the page says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseDe, conjunto, contasVM, desenha, encaixa, mapaVM, passo, quadros, renderMapa } from '../site/js/mapa.js';
import { mesesAntes } from '../site/js/cotacoes.js';

const HOJE = '2026-12-31', M = mesesAntes(HOJE), perto = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, a + ' and ' + b);
const emp = (t, acoes, setor = 'Tecnologia', mais = {}) => ({ t, nome: 'Empresa ' + t, acoes, setor, ...mais });
const B = { lista: [emp('A', 100), emp('B', 50), emp('C', 30, 'Saúde'), emp('D', 20, 'Saúde'), emp('SA', null, 'Saúde'), emp('SP', 5, 'Saúde'), emp('EU', 900, 'Saúde', { europa: true }), emp('E', 10, '')] };
const f = (d, A, B, C, D, E = 10) => ({ d, p: { A, B, C, D, E, SA: 9, EU: 9 }, falta: ['SP'] });
const COT = { v: 1, dia: f('2026-12-30', 110, 90, 10, 10), antes: f('2026-12-29', 100, 100, 10, 10.004), desd: [], meses: { '2026-11': f('2026-11-30', 55, 90, 10, 10), '2025-12': f('2025-12-31', 220, 90, 10, 10) } };
const ver = (ui = {}, cot = COT, b = B) => mapaVM(b, cot, { setor: '', per: 'dia', max: 100, ...ui }, HOJE);
const pagina = (vm, W = 1000, estado = '') => { const el = { innerHTML: '' }; renderMapa(el, vm, W, estado); return el.innerHTML; };

test('the rectangles: areas in the proportion of the values, inside the frame, none over another, near to squares', () => {
  const itens = Array.from({ length: 60 }, (_, i) => ({ t: i, cap: 5000 / (i + 1) ** 1.1 })), total = itens.reduce((s, i) => s + i.cap, 0);
  for (const [w, h] of [[1000, 620], [350, 620]]) {
    const R = encaixa(itens, 10, 20, w, h);
    assert.equal(R.length, 60);
    for (const r of R) { perto(r.w * r.h, r.i.cap / total * w * h, 1e-3); assert.ok(r.x >= 10 - 1e-6 && r.y >= 20 - 1e-6 && r.x + r.w <= 10 + w + 1e-6 && r.y + r.h <= 20 + h + 1e-6); }
    for (const [i, a] of R.entries()) for (const b of R.slice(i + 1)) assert.ok(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) < 1e-6 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) < 1e-6, a.i.t + ' over ' + b.i.t);
    assert.ok(R.every((r) => Math.max(r.w / r.h, r.h / r.w) < 2.5));
  }
  assert.deepEqual([encaixa([], 0, 0, 10, 10), encaixa(itens, 0, 0, 0, 10)], [[], []]);
});

test('what each period compares with, and nothing while it is not there', () => {
  assert.deepEqual(['dia', 'mes', 'ano'].map((p) => baseDe(COT, p, HOJE).d), ['2026-12-29', '2026-11-30', '2025-12-31']);
  assert.equal(M[11], '2025-12');
  const sem = { ...COT, antes: null, meses: { '2026-10': COT.meses['2026-11'] } };
  assert.deepEqual(['dia', 'mes', 'ano'].map((p) => baseDe(sem, p, HOJE)), [null, null, null], 'October does not stand in for November');
  // On the first of the month the last close is still of the month before.
  assert.equal(baseDe({ ...COT, dia: f('2026-12-31', 1, 1, 1, 1), meses: { ...COT.meses, '2026-12': f('2026-12-31', 1, 1, 1, 1) } }, 'mes', '2027-01-01').d, '2026-11-30');
});

test('the size is the price times the shares, and the change is the one of the period', () => {
  const vm = ver();
  assert.deepEqual(vm.L.map((x) => [x.t, x.cap]), [['A', 11000], ['B', 4500], ['C', 300], ['D', 200], ['E', 100]], 'the largest first, without the European one');
  assert.deepEqual(vm.L.map((x) => Math.round(x.v * 10) / 10 + 0), [10, -10, 0, 0, 0]);
  assert.deepEqual(vm.L.map((x) => x.p + 0), [3, -3, 0, 0, 0]);
  assert.deepEqual([ver({ per: 'mes' }).L[0].v, ver({ per: 'ano' }).L[0].v].map(Math.round), [100, -50]);
  assert.deepEqual(ver({ max: 2 }).L.map((x) => x.t), ['A', 'B']);
  assert.deepEqual([vm.setores, vm.L[4].setor], [['Outros', 'Saúde', 'Tecnologia'], 'Outros']);
  assert.deepEqual(ver({ setor: 'Saúde', max: 1 }).L.map((x) => x.t), ['C', 'D'], 'all of a sector');
  assert.equal(ver({ setor: 'Não há' }).n, 5);
  assert.deepEqual([ver({}, null), ver({}, { ...COT, dia: null })], [null, null]);
});

test('together: each with what it weighed at the start', () => {
  perto(conjunto([{ cap: 110, v: 10 }, { cap: 100, v: -50 }, { cap: 999, v: null }]), -30); // 100 + 200 then, 210 now
  assert.equal(conjunto([{ cap: 1, v: null }]), null);
  assert.equal(ver().frase.t, 'A 30/12/2026, as 5 maiores empresas dos EUA subiram 3,2% em conjunto: 1 subiu e 1 desceu.');
  assert.equal(ver({ per: 'mes', setor: 'Saúde' }).frase.t, 'Desde 30/11/2026, as 2 empresas de Saúde ficaram na mesma em conjunto: 0 subiram e 0 desceram.');
  assert.equal(ver({ max: 1, per: 'ano' }).frase.t, 'Desde 31/12/2025, a maior empresa dos EUA desceu 50,0%.');
  assert.match(ver({}, { ...COT, antes: null }).frase.t, /ainda falta o fecho/);
});

test('the strength of the colour, on both sides alike', () => {
  assert.deepEqual([-9, -3, -1, -0.2, -0.1, 0, 0.19, 0.2, 2.9, 3].map((v) => passo(v, [0.2, 1, 3]) + 0), [-3, -3, -2, -1, 0, 0, 0, 1, 2, 3]);
  assert.equal(passo(null, [0.2, 1, 3]), null);
});

test('the companies left out are named, with the reason', () => {
  assert.deepEqual(ver().fora.map((x) => [x.nome, x.porque]), [['Empresa SA', 'as contas só dão as ações por tipo, sem um total'], ['Empresa SP', 'sem preço de fecho']]);
  assert.deepEqual(ver().porSetor.map((x) => [x.s, x.n, x.cap]), [['Tecnologia', 2, 15500], ['Saúde', 2, 500], ['Outros', 1, 100]]);
});

test('no company is left without the name of its sector over it, at any width', () => {
  const L = Array.from({ length: 100 }, (_, i) => emp('T' + i, 4000 / (i + 1), 'Setor número ' + (i % 11))), cot = { ...COT, dia: { d: '2026-12-30', p: Object.fromEntries(L.map((c, i) => [c.t, i % 11 ? 10 / (i % 11) ** 2 : 40])), falta: [] } };
  for (const W of [280, 350, 700, 1000]) {
    const vm = ver({}, cot, { lista: L }), { S, Q } = quadros(vm, W);
    assert.equal(Q.length, 100);
    for (const q of Q) {
      const s = S.find((x) => q.x >= x.x - 1e-6 && q.x + q.w <= x.x + x.w + 1e-6 && q.y >= x.y + x.h - 1e-6 && !S.some((o) => o !== x && o.y > x.y + 1e-6 && o.y < q.y && o.x < q.x + q.w - 1e-6 && q.x < o.x + o.w - 1e-6));
      assert.ok(s && (s.nome === q.setor || s.nome === 'Outros setores'), q.t + ' at ' + W);
    }
  }
});

test('drawn: sectors with their name, companies as links, the text only where it fits, and the fall not by colour alone', () => {
  const vm = ver(), { S, Q } = quadros(vm, 1000), h = desenha(vm, 1000);
  assert.deepEqual([Q.length, S.map((s) => s.nome)], [5, ['Tecnologia']], 'the rest is too thin here even together');
  for (const q of Q) assert.ok(!S.some((s) => q.x < s.x + s.w - 1e-6 && s.x < q.x + q.w - 1e-6 && q.y < s.y + s.h - 1e-6 && s.y < q.y + q.h - 1e-6), 'no company under the name of a sector');
  assert.deepEqual([quadros(ver({ setor: 'Saúde' }), 1000).S, h.match(/href="#empresas\/A"/g).length], [[], 1]);
  assert.match(h, /class="mq p3 gr" href="#empresas\/A".*?<b>A<\/b><span>\+10,0%<\/span>/s);
  assert.match(h, /class="mq m3 desce gr" href="#empresas\/B"/);
  assert.match(h, /class="mq z" href="#empresas\/D"/, 'a fall written as 0,0% has no hatching');
  assert.doesNotMatch(desenha(vm, 1000, 40), /<b>D<\/b>/, 'no room');
  assert.match(desenha(ver({}, { ...COT, antes: null }), 1000), /class="mq nd[^>]*>(<b>A<\/b>)<span>n\/d<\/span>/);
});

test('the page: the same in a table, the limits of the colours, and what it says without prices', () => {
  const h = pagina(ver(), 1000, 'A recolher.');
  assert.match(h, /Fechos de 30\/12\/2026, comparados com os de 29\/12\/2026\. A recolher\./);
  assert.match(h, /<td><a href="#empresas\/B">Empresa B<\/a><\/td><td class="r">-10,0%<\/td><td class="r">5<\/td><td>Tecnologia<\/td>/);
  assert.match(h, /-0,2% a -1%.*\+0,2% a \+1%/s);
  assert.match(pagina(ver({ per: 'ano' })), /\+15% a \+40%/);
  assert.doesNotMatch(pagina(ver({ setor: 'Saúde' })), /Cada setor em conjunto/);
  const sem = pagina(null, 1000, 'Na demonstração não há preços.');
  assert.match(sem, /O mapa faz-se com os preços de fecho, que não estão aqui.*Na demonstração não há preços/s);
  assert.doesNotMatch(sem, /class="mapa"/);
  const mau = pagina(ver({}, COT, { lista: [emp('A', 1, '<i>x</i>', { nome: '<img src=x>"\'' })] }));
  assert.doesNotMatch(mau, /<img|<i>x/);
});

// Without prices (the demo): profit and sales of the accounts.
const conta = (t, lucro, vendas, vendas0, setor = 'Tecnologia', mais = {}) => ({ t, nome: 'Empresa ' + t, setor, moeda: 'USD', lucro, vendas, vendas0, ...mais });
const BC = { cambio: { USD: 1.2, CAD: 1.5 }, lista: [conta('A', 50000, 200, 100), conta('B', 100000, 104, 100), conta('C', 10000, 90, 100, 'Saúde', { moeda: 'CAD' }), conta('P', -5, 9, 8), conta('S', 5, 9, null), conta('EU', 9e6, 9, 8, 'Saúde', { europa: true })] };

test('without prices: the size is the profit in dollars and the colour the change in sales', () => {
  const vm = contasVM(BC, { setor: '', max: 100 }), h = pagina(vm, 1000, 'Na demonstração não há preços de fecho.');
  assert.deepEqual(vm.L.map((x) => [x.t, Math.round(x.cap), Math.round(x.v), x.p + 0]), [['B', 100000, 4, 0], ['A', 50000, 100, 3], ['C', 8000, -10, -1]]);
  assert.equal(vm.frase.t, 'As 3 empresas dos EUA com mais lucro ganharam 158 mil milhões de dólares num ano. As vendas cresceram em 2 delas.');
  assert.deepEqual(vm.fora.map((x) => [x.nome, x.porque]), [['Empresa P', 'não teve lucro nestes 12 meses'], ['Empresa S', 'faltam números para comparar']]);
  assert.equal(contasVM(BC, { setor: 'Saúde', max: 1 }).frase.t, 'A empresa de Saúde com lucro ganhou 8,0 mil milhões de dólares num ano. As vendas não cresceram.');
  assert.deepEqual([contasVM(BC, { setor: '', max: 1 }).n, contasVM({ ...BC, lista: [] }, { setor: '', max: 9 })], [1, null]);
  perto(vm.porSetor.find((x) => x.s === 'Tecnologia').v, 52);
  assert.match(h, /Não são os pesos de um ETF.*Lucro \(mil M\$\)/s);
  assert.match(h, /-5% a -15%.*\+15% a \+30%/s);
  assert.match(h, /Na demonstração não há preços de fecho\./);
  assert.doesNotMatch(h, /[Vv]alor em bolsa<|O tamanho é o valor em bolsa|No dia|NaN|undefined/);
});
