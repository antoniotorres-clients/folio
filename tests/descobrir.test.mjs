// The page Descobrir (site/js/descobrir.js), what it keeps (descobrir-escolhas.js) and the sectors (tools/setores.mjs), with
// fictional companies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEDS, descVM, estadoPreco, medeTudo, renderEscolhas, renderLista } from '../site/js/descobrir.js';
import { BANCA, DESC_KEY, PADRAO, checkDesc, loadDesc, saveDesc } from '../site/js/descobrir-escolhas.js';
import { SEM, prepara } from '../site/js/empresas.js';
import { setor } from '../tools/setores.mjs';
import { EMPRESAS, HOJE } from './fixtures/empresas.mjs';

const muda = (E, pesos = {}, min = {}, setor = '') => ({ pesos: { ...E.pesos, ...pesos }, min: { ...E.min, ...min }, setor }), P = PADRAO();
const SETOR = { EXA: 'Tecnologia', EXV: 'Tecnologia', BEX: 'Finanças', OUR: 'Consumo básico' };
const com = (mais = []) => prepara({ ...EMPRESAS, empresas: EMPRESAS.empresas.map((c) => (SETOR[c.t] ? { ...c, setor: SETOR[c.t] } : c)).concat(mais) });
const COT = { v: 1, dia: { d: '2026-12-29', p: { EXA: 50, EXV: 10, BEX: 30, OUR: 20 }, falta: [] }, desd: [], meses: {} };
const B = com(), T = medeTudo(B, COT), x = (t, de = T) => de.L.find((l) => l.c.t === t), ts = (vm) => vm.linhas.map((l) => l.t);

test('the place of each measure, by hand: the more the better, but for the debt and the price', () => {
  assert.deepEqual(T.L.map((l) => l.c.t), ['EXA', 'EXV', 'BEX', 'OUR'], 'no European one');
  // Price over profit: 50 / 2 = 25, a loss, none (no profit per share), 20 / 2 = 10. Of the three, OUR is the cheapest.
  assert.deepEqual(T.L.map((l) => l.v.preco), [25, SEM, null, 10]);
  assert.deepEqual(T.L.map((l) => l.p.preco), [50, 17, null, 83]);
  // Debt: 300 / 150 = 2 years; no free cash; not for a bank; not in the accounts.
  assert.deepEqual(T.L.map((l) => l.v.divida), [2, SEM, null, null]);
  assert.deepEqual(T.L.map((l) => l.p.divida), [75, 25, null, null]);
  // Margin: 10, -4.4, 10 and 30%.
  assert.deepEqual(T.L.map((l) => l.p.margem), [50, 13, 50, 88]);
  assert.deepEqual([x('EXA').v.cresc.toFixed(1), x('OUR').v.cresc], ['20.0', 100]);
});

test('a company without one of the figures in use leaves the list, and is counted; it comes back when the measure does not count', () => {
  const vm = descVM(T, P);
  assert.deepEqual(ts(vm), ['EXA', 'EXV'], 'OUR has no debt in its accounts');
  assert.match(vm.conta, /^Passam 2 de 3 empresas\. Falta 1, por não ter um dos números que contam\.$/);
  assert.deepEqual(vm.fora.map((f) => [f.nome, f.L]), [['Dívida', ['O’Ouro & Filhos']]]);
  assert.deepEqual(ts(descVM(T, muda(P, { divida: 0 }))), ['OUR', 'EXA', 'EXV']);
  assert.deepEqual(ts(descVM(T, muda(P, { divida: 0 }, { divida: 25 }))), ['EXA', 'EXV'], 'a filter also needs the figure');
  assert.equal(descVM(T, muda(P, { divida: 0 })).linhas[0].cel.find((c) => c.nome === 'Dívida').v, 'n/d');
});

test('the mean is the one of the row, with the weights of the user', () => {
  const E = muda(P, { cresc: 0, margem: 1, livre: 0, divida: 0, preco: 3 }), vm = descVM(T, E);
  // OUR: (88 + 3 × 83) / 4 = 84.25; EXA: (50 + 3 × 50) / 4 = 50; EXV: (13 + 3 × 17) / 4 = 16.
  assert.deepEqual(vm.linhas.map((l) => [l.n, l.t, l.media]), [[1, 'OUR', '84'], [2, 'EXA', '50'], [3, 'EXV', '16']]);
  assert.equal(vm.frase.t, 'Com as tuas escolhas, vêm primeiro: O’Ouro & Filhos, Exemplo Azul e Exemplo Verde.');
  assert.deepEqual(vm.linhas[0].cel.map((c) => c.conta), [false, true, false, false, true]);
  // The same mean: by name.
  const iguais = medeTudo(com([{ ...EMPRESAS.empresas[0], t: 'EXB', nome: 'Exemplo Abril' }]), null);
  assert.deepEqual(ts(descVM(iguais, muda(P, { divida: 0 }))).filter((t) => /^EX[AB]$/.test(t)), ['EXB', 'EXA']);
});

test('the filters: from that place up, and which one shuts out the most', () => {
  const E = muda(P, { divida: 0 }, { margem: 50 }), vm = descVM(T, E);
  assert.deepEqual(ts(vm), ['OUR', 'EXA'], 'the place asked for is enough');
  assert.match(vm.conta, /O filtro que mais aperta é «Margem líquida»: sem ele, passava mais 1\./);
  assert.equal(descVM(T, muda(P, { divida: 0 }, { margem: 90, preco: 90 })).frase.t, 'Nenhuma empresa passa com estas escolhas.');
  assert.doesNotMatch(descVM(T, muda(P, { divida: 0 }, { margem: 90, preco: 90 })).conta, /aperta/, 'two filters at once shut them out: neither alone');
  const um = descVM(T, muda(P, { divida: 0 }, { margem: 75 }));
  assert.deepEqual([um.frase.t, um.titulo], ['Com as tuas escolhas, passa uma empresa: O’Ouro & Filhos.', 'A que passa']);
  const zero = descVM(T, { ...P, pesos: Object.fromEntries(Object.keys(P.pesos).map((k) => [k, 0])) });
  assert.deepEqual([zero.linhas.length, zero.resto], [0, 0]);
  assert.match(zero.frase.t, /^Escolhe pelo menos uma medida/);
});

test('one sector, and the banks apart with three measures', () => {
  const vm = descVM(T, muda(P, { divida: 0 }, {}, 'Tecnologia'));
  assert.deepEqual([ts(vm), vm.setores], [['EXA', 'EXV'], ['Consumo básico', 'Tecnologia']]);
  assert.equal(vm.linhas[0].cel.find((c) => c.nome === 'Margem líquida').p, 50, 'the place is still among all of them');
  assert.equal(descVM(T, muda(P, {}, {}, 'Outro')).setor, '', 'a sector that is gone is all of them');
  const b = descVM(medeTudo(B, null), muda(P, {}, { divida: 90, livre: 90 }, BANCA));
  assert.deepEqual([ts(b), b.linhas[0].cel.map((c) => c.nome)], [['BEX'], ['Crescimento', 'Margem líquida']], 'what does not apply neither counts nor filters');
  assert.equal(descVM(T, muda(P, {}, {}, BANCA)).n, 0, 'the bank has no profit per share');
});

test('without prices the price does not count, and the page says why', () => {
  const S = medeTudo(B, null), vm = descVM(S, muda(P, {}, { preco: 90 }));
  assert.equal(S.comPreco, false);
  assert.deepEqual([ts(vm), vm.ha.includes('preco')], [['EXA', 'EXV'], false]);
  const diz = (D) => estadoPreco(D, HOJE), sem = { cot: { dia: null } };
  assert.equal(diz({ cot: COT, cotE: {} }), 'Preços de fecho de 29/12/2026.');
  assert.match(diz({ cot: COT, cotE: { erro: 'rede' } }), /mais recentes não chegaram/);
  assert.doesNotMatch(diz({ cot: COT, cotE: { erro: 'rede', dia: true } }), /não chegaram/, 'only months of the chart are missing');
  assert.match(diz({ cot: COT, cotE: { fase: 'pede' } }), /A pedir/);
  assert.match(estadoPreco({ cot: COT, cotE: {} }, '2027-01-10'), /Já têm 12 dias/);
  for (const [cotE, re] of [[{ fase: 'demo' }, /Na demonstração/], [{ fase: 'chave' }, /entra outra vez/], [{ fase: 'pede' }, /A pedir/], [{ erro: 'codigo' }, /Esta entrada/], [{ erro: 'rede' }, /não chegaram/], [{ erro: 'config' }, /não chegaram/]]) { assert.match(diz({ ...sem, cotE }), re); assert.match(diz({ ...sem, cotE }), /«Preço» não conta\.$/); }
});

test('ten first, and the others when asked for', () => {
  const muitas = medeTudo(com(Array.from({ length: 30 }, (_, i) => ({ ...EMPRESAS.empresas[0], t: 'M' + i, nome: 'Muitas ' + i, vendas: 1200 + i }))), null), E = muda(P);
  const dez = descVM(muitas, E), mais = descVM(muitas, E, { mostra: 30 });
  assert.deepEqual([dez.linhas.length, dez.titulo, dez.resto], [10, 'As tuas 10 primeiras', 22]);
  assert.deepEqual([mais.linhas.length, mais.titulo, mais.resto], [30, 'As tuas 30 primeiras', 2]);
  assert.deepEqual(ts(mais).slice(0, 10), ts(dez));
});

test('drawn: links to the companies, warnings, names escaped, and nothing broken in any choice', () => {
  const el = { innerHTML: '' }, mau = medeTudo(com([{ ...EMPRESAS.empresas[0], t: 'MAU', nome: '<img src=x>', setor: '<b>' }]), { ...COT, dia: { ...COT.dia, p: { ...COT.dia.p, MAU: 50 } } });
  for (const E of [P, muda(P, { divida: 0 }), muda(P, {}, { margem: 90, cresc: 90 }), muda(P, {}, {}, BANCA), muda(P, {}, {}, 'Tecnologia')]) for (const t of [T, mau, medeTudo(B, null)]) {
    const vm = descVM(t, E, { saber: () => 'gastou mais do que gerou' });
    renderLista(el, vm);
    assert.doesNotMatch(el.innerHTML + renderEscolhas(vm), /NaN|undefined|null|Infinity|\[object|<img|<b>"/);
    assert.match(el.innerHTML, /id="descobrir-mais"/, 'the way in from the top always leads somewhere');
  }
  renderLista(el, descVM(mau, P)); assert.match(el.innerHTML, /<b>&lt;img src=x&gt;<\/b>/);
  renderLista(el, descVM(T, P, { saber: (c) => (c.t === 'EXV' ? 'gastou mais do que gerou' : '') }));
  assert.match(el.innerHTML, /href="#empresas\/EXA"/);
  assert.equal(el.innerHTML.split('Atenção: gastou mais do que gerou').length, 2);
  assert.match(el.innerHTML, /sem lucro/);
  assert.equal(MEDS.divida.txt(1), '1,0 ano');
});

test('what is kept: read back, and refused when it is not whole', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }, E = muda(P, { preco: 3 }, { margem: 75 }, 'Serviços públicos');
  assert.deepEqual(loadDesc(store), PADRAO());
  assert.equal(saveDesc(E, store), true);
  assert.deepEqual(loadDesc(store), E);
  assert.equal(DESC_KEY, 'money.descobrir.v1');
  const bom = { v: 1, ...E };
  assert.deepEqual(checkDesc(bom), []);
  for (const o of [null, [], { ...bom, v: 2 }, { ...bom, setor: 5 }, { ...bom, setor: 'a<b' }, { ...bom, min: { ...E.min, preco: 10 } }, { ...bom, pesos: { ...E.pesos, outro: 1 } }, { ...bom, pesos: undefined }]) assert.equal(checkDesc(o).length, 1);
  store.setItem(DESC_KEY, '{'); assert.deepEqual(loadDesc(store), PADRAO());
  assert.equal(saveDesc(E, { setItem: () => { throw new Error('full'); } }), false);
});

test('the sector: by the code of the activity, and by name where the code says little', () => {
  assert.deepEqual([setor(3674, 'NVDA'), setor(2834, 'LLY'), setor(4911, 'NEE'), setor(6798, 'PLD'), setor(6021, 'JPM'), setor(1311, 'EOG'), setor(5331, 'WMT')], ['Tecnologia', 'Saúde', 'Serviços públicos', 'Imobiliário', 'Finanças', 'Energia', 'Consumo básico']);
  assert.deepEqual([setor(7389, 'V'), setor(7389, 'UBER'), setor(7389, 'EBAY'), setor(3827, 'KLAC'), setor(7370, 'GOOGL')], ['Finanças', 'Indústria', 'Consumo discricionário', 'Tecnologia', 'Comunicações']);
  assert.equal(setor(NaN, 'X'), null);
});
