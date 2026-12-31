// The page Empresas (site/js/empresas.js) and what it keeps (empresas-precos.js), with fictional companies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEDIDAS, aoLado, empVM, ladoVM, lucroAnos, lugar, notaEstado, pede, prepara, procura, proxima, renderEmp } from '../site/js/empresas.js';
import { EMP_KEY, MAX_NOTA, checkEmp, loadEmp, saveEmp } from '../site/js/empresas-precos.js';
import { EMPRESAS, HOJE } from './fixtures/empresas.mjs';
import { FUNDOS } from './fixtures/fundos.mjs';
import { prepara as preparaFundos } from '../site/js/radar.js';

const B = prepara(EMPRESAS), ver = (t, mais = {}) => empVM(B, { t, ret: 10, precos: {}, ...mais }, HOJE), linha = (vm, n) => vm.linhas.find((l) => l[0] === n), com = (p, d = HOJE) => ({ precos: { EXA: { p, d } } });
const html = (vm) => { const el = { innerHTML: '' }; renderEmp(el, vm); return el.innerHTML; };

test('the figures of twelve months, in words and in millions of the currency of the accounts', () => {
  const vm = ver('EXA');
  assert.equal(vm.frase.t, 'Em 12 meses, a Exemplo Azul vendeu 1,2 mil M$, 20,0% mais do que nos 12 anteriores, e teve um lucro de 120 M$.');
  assert.deepEqual(vm.linhas.map((l) => [l[0], l[2], l[3]]), [['Vendas', '1,2 mil M$', '1,0 mil M$'], ['Margem líquida', '10,0%', '9,0%'], ['Lucro por ação', '2,00 $', '1,50 $'], ['Caixa livre', '150 M$', '120 M$'], ['Dívida', '300 M$', ''], ['Dividendo por ação', '0,50 $', '']]);
  assert.match(linha(vm, 'Dívida')[1], /para a pagar: 2,0\./);
  assert.match(linha(vm, 'Dividendo por ação')[1], /É 25% do lucro/);
  assert.deepEqual(vm.avisos, []);
});

test('a figure that is missing says so, and never counts as zero', () => {
  assert.equal(linha(ver('OUR'), 'Dívida')[2], 'n/d');
  assert.match(linha(ver('OUR'), 'Dívida')[1], /Não está nas contas/);
  assert.deepEqual([linha(ver('EUX'), 'Vendas')[2], linha(ver('EUX'), 'Margem líquida')[2], linha(ver('EUX'), 'Vendas')[4]], ['n/d', 'n/d', '']);
  assert.equal(linha(ver('EXV'), 'Dividendo por ação')[2], 'nenhum');
  assert.equal(linha(ver('BEX'), 'Dividendo por ação')[2], 'n/d');
  for (const c of EMPRESAS.empresas) for (const precos of [{}, { [c.t]: { p: 20, d: '2026-12-01' } }]) assert.doesNotMatch(html(ver(c.t, { precos })), /NaN|undefined|null|Infinity|\[object/, c.t);
});

test('the place among the others: only among the American ones, and never 0 or 100%', () => {
  assert.equal(B.n, 4);
  assert.equal(B.U.margem.length, 4, 'the European one is not in it');
  assert.equal(B.U.livre.length, 3, 'nor is the bank, in what does not apply to it');
  assert.deepEqual([lugar([1, 2, 3, 4], 3), lugar([1, 1, 1, 1], 1), lugar([1], 5), lugar([5], 1), lugar([], 1), lugar([1], null)], [63, 50, 99, 1, null, null]);
  assert.equal(linha(ver('OUR'), 'Vendas')[4], 'cresce mais do que 88% delas');
  assert.equal(linha(ver('EXV'), 'Margem líquida')[4], 'menor do que 87% delas');
  // With no free cash to pay it, the debt is the heaviest, and not left out.
  assert.ok(MEDIDAS.divida(B.E.get('EXV')) > MEDIDAS.divida(B.E.get('EXA')));
  assert.match(linha(ver('EXV'), 'Dívida')[4], /mais pesada do que/);
});

test('in a bank, free cash and debt do not apply', () => {
  const vm = ver('BEX');
  assert.deepEqual([linha(vm, 'Caixa livre')[2], linha(vm, 'Dívida')[2], linha(vm, 'Caixa livre')[4]], ['não se aplica', 'não se aplica', '']);
  assert.doesNotMatch(html(vm), /<figcaption>Caixa livre|<th class="r">Caixa livre/);
});

test('what to know before trusting the figures', () => {
  const t = (x) => ver(x).avisos.map((a) => a[0]);
  assert.deepEqual(t('EXV'), ['Contas atrasadas', 'Gastou mais do que gerou', 'Capital próprio negativo', 'Dívida por confirmar']);
  assert.match(ver('EXV').avisos[0][1], /31\/03\/2026, há 9 meses/);
  assert.deepEqual(t('OUR'), ['O lucro tem ganhos de fora do negócio']);
  assert.deepEqual(ver('EUX').avisos.map((a) => [a[0], a[2]]), [['Só contas anuais', false]], 'known and nothing to act on, however old');
  assert.match(html(ver('BEX')), /Antes de 2021, a cor clara/);
});

test('the price: euros into the currency of the accounts, over the profit of one share', () => {
  const vm = ver('EXA', com(40)), q = vm.cota; // 40 € are 50 $, 25 times the profit of 2 $
  assert.deepEqual([q.per, q.por100, q.div100], ['25,0', '4,00 €', '1,00 €']);
  assert.match(vm.frase.t, /uma ação custa 25 vezes o lucro do ano\.$/);
  assert.match(q.cambio, /24\/12\/2026: 1 € = 1,2500 \$/);
  assert.equal(ver('EUX', { precos: { EUX: { p: 40, d: HOJE } } }).cota.per, '10,0', 'accounts in euros need no rate');
  assert.equal(ver('EUX', { precos: { EUX: { p: 40, d: HOJE } } }).cota.cambio, '');
  assert.deepEqual(vm.vistas, [{ t: 'EXA', nome: 'Exemplo Azul', sel: true }]);
  assert.equal(ver('EXA').cota.pede, null, 'nothing without a price');
});

test('what the price asks for: with that growth the return is exactly the one wanted', () => {
  for (const [per, ret, fim] of [[25, 10, 20], [60, 8, 15], [12, 12, 30]]) {
    const g = pede(per, ret, fim) / 100, preco = per * 1, depois = fim * (1 + g) ** 5;
    assert.ok(Math.abs((depois / preco) ** (1 / 5) - 1 - ret / 100) < 1e-12);
  }
  assert.equal(pede(20, 10, 20).toFixed(6), '10.000000', 'with the same price over profit, the profit grows as much as the share');
  assert.deepEqual(ver('EXA', com(40)).cota.pede.map((x) => x.fim), [15, 20, 25, 30]);
  assert.equal(ver('EXA', com(40)).cota.pede[2].g, '10,0%');
  assert.equal(ver('EXA', com(40)).cota.c5, 'cresceu 10,0%');
  assert.equal(ver('BEX').cota.c5, '', 'not across a business that was split off');
});

test('no calculation where it would mean nothing, and a warning for a price that cannot be', () => {
  assert.match(ver('BEX').cota.sem, /não trazem o lucro por ação/);
  assert.match(ver('EXV').cota.sem, /não teve lucro/);
  for (const t of ['BEX', 'EXV']) assert.doesNotMatch(html(ver(t)), /epPreco/);
  assert.match(ver('EXA', com(4)).cota.estranho, /2,5 vezes o lucro/);
  assert.match(ver('EXA', com(4000)).cota.estranho, /Confirma o preço/);
  assert.equal(ver('EXA', com(40)).cota.estranho, '');
  assert.match(ver('EXA', com(40, '2026-12-20')).cota.velho, /10 dias/);
  assert.equal(ver('EXA', com(40, '2026-12-24')).cota.velho, '');
});

// Side by side.
const lado = (t, outras, mais = {}) => ladoVM(B, { t, ret: 10, precos: {}, lado: outras, ...mais }, HOJE), fila = (L, n) => L.linhas.find((l) => l.nome === n).cel, visto = (x) => x.v || x.nil;
const htmlLado = (t, outras, mais) => { const el = { innerHTML: '' }; renderEmp(el, ver(t), lado(t, outras, mais)); return el.innerHTML; };

test('side by side: each figure is the one of the page of that company', () => {
  const L = lado('EXA', ['OUR', 'BEX']);
  assert.deepEqual(L.cols.map((c) => c.t), ['EXA', 'OUR', 'BEX']);
  for (const [i, t] of ['EXA', 'OUR', 'BEX'].entries()) for (const [a, b] of [['Vendas', 'Vendas'], ['Margem líquida', 'Margem líquida']]) assert.equal(visto(fila(L, a)[i]), linha(ver(t), b)[2], t + ' ' + a);
  assert.deepEqual(L.linhas.map((l) => [l.nome, visto(l.cel[0])]), [['Vendas', '1,2 mil M$'], ['Crescimento', '+20,0%'], ['Margem líquida', '10,0%'], ['Caixa livre', '12,5%'], ['Dívida', '2,0'], ['Lucro em 5 anos', '+10,0%'], ['Dividendo', '25%'], ['Preço', 'sem preço'], ['Contas até', '09/2026']]);
  // The place is the one of the page too; in the debt, the other way round: fuller is owing less.
  assert.equal(fila(L, 'Crescimento')[1].p, 88);
  assert.equal(fila(L, 'Dívida')[0].p, 100 - lugar(B.U.divida, 2));
  assert.equal(fila(lado('EXV', []), 'Crescimento')[0].v, '-10,0%');
});

test('side by side: a figure that is missing, or does not apply, has no bar and no place', () => {
  assert.deepEqual(['Caixa livre', 'Dívida', 'Preço', 'Lucro em 5 anos'].map((n) => fila(lado('EXA', ['BEX']), n)[1]), [{ nil: 'não se aplica' }, { nil: 'não se aplica' }, { nil: 'n/d' }, { nil: 'n/d' }]);
  assert.deepEqual(fila(lado('EXA', ['OUR']), 'Dívida')[1], { nil: 'n/d' });
  for (const c of EMPRESAS.empresas) for (const l of lado(c.t, EMPRESAS.empresas.map((x) => x.t)).linhas) for (const x of l.cel) if (['n/d', 'não se aplica', 'sem preço', 'sem lucro'].includes(x.nil)) assert.equal(x.p, undefined, c.t + ' ' + l.nome);
  // A debt with no free cash to pay it is behind the others, never ahead; negative equity is a warning, not a figure.
  const [a, b] = fila(lado('EXA', ['EXV']), 'Dívida');
  assert.deepEqual([b.nil, b.p < a.p], ['sem caixa livre', true]);
  assert.match(lado('EXA', ['EXV']).saber.find((x) => x.nome === 'Exemplo Verde').t, /^contas atrasadas; .*capital próprio negativo/);
  assert.deepEqual(lado('EXA', ['EXV']).saber.map((x) => x.nome), ['Exemplo Verde'], 'only the ones with something to know');
});

test('side by side: with two currencies the sales are in euros; the price over the profit is one of each company', () => {
  const L = lado('EXA', ['EUX'], { precos: { EXA: { p: 40, d: HOJE }, EUX: { p: 40, d: '2026-12-01' } } });
  assert.equal(fila(L, 'Vendas')[0].v, '960 M€'); // 1.200 M$ at 1,25
  assert.match(L.linhas[0].sub, /em euros/);
  assert.deepEqual(fila(L, 'Preço').map(visto), ['25,0', '10,0']);
  assert.deepEqual(fila(L, 'Dividendo por 100 €').map(visto), ['1,00 €', '1,25 €']);
  assert.match(L.saber[0].t, /só contas anuais; preço escrito há mais de 7 dias/);
  assert.match(lado('EXA', [], { precos: { EXA: { p: 4, d: HOJE } } }).saber[0].t, /^preço por confirmar$/);
  // Without a price there is a way to write it, but not where it would serve for nothing.
  assert.deepEqual(fila(lado('EXA', ['EXV', 'BEX']), 'Preço'), [{ nil: 'sem preço', escreve: 'EXA', nome: 'Exemplo Azul' }, { nil: 'sem lucro' }, { nil: 'n/d' }]);
});

test('side by side: four at most, none twice, and none that left the list', () => {
  assert.deepEqual(aoLado(B, { lado: ['GONE', 'OUR', 'EXA', 'OUR'] }, 'EXA'), ['EXA', 'OUR']);
  assert.deepEqual(aoLado(B, {}, 'EXA'), ['EXA']);
  const cheio = lado('EXA', ['OUR', 'BEX', 'EXV', 'EUX']);
  assert.deepEqual([cheio.cols.length, cheio.cheio], [4, true]);
  assert.doesNotMatch(htmlLado('EXA', ['OUR', 'BEX', 'EXV']), /id="epJ"/);
  assert.deepEqual(lado('EXA', ['OUR'], { precos: { EXA: { p: 1, d: HOJE }, OUR: { p: 1, d: HOJE }, EXV: { p: 1, d: HOJE } } }).sugere, [{ t: 'EXV', nome: 'Exemplo Verde' }]);
  assert.match(htmlLado('EXA', []), /Comparar com outras empresas/);
  assert.match(htmlLado('EXA', ['OUR', 'EXV']), /Lado a lado com O’Ouro &amp; Filhos e Exemplo Verde/);
  assert.doesNotMatch(htmlLado('EXA', []), /<table class="n"><thead><tr><th scope/);
  for (const c of EMPRESAS.empresas) assert.doesNotMatch(htmlLado(c.t, ['EXA', 'EXV', 'BEX', 'OUR', 'EUX'], com(20)), /NaN|undefined|null|Infinity|\[object/, c.t);
});

test('the growth of the profit: only between two years with a profit, five apart, of the same company', () => {
  const c = B.E.get('EXA'), anos = (f) => ({ ...c, anos: c.anos.map(f) });
  assert.equal(lucroAnos(c).toFixed(6), '10.000000');
  assert.equal(lucroAnos(anos((a, i) => (i === 4 ? { ...a, lucro: -1 } : a))), null);
  assert.equal(lucroAnos(anos((a, i) => (i === 9 ? { ...a, lucro: 0 } : a))), null);
  assert.equal(lucroAnos({ ...c, anos: c.anos.filter((a, i) => i !== 6) }), null, 'a year is missing in between');
  assert.equal(lucroAnos({ ...c, quebra: '2022-12-31' }), null);
  assert.equal(lucroAnos({ ...c, anos: [] }), null);
});

// The next results, the words and the notes.
test('the next results: the day of a year ago, 52 weeks later, for the first that has not come', () => {
  const c = B.E.get('EXA'), de = (...anuncios) => ({ ...c, anuncios });
  assert.deepEqual(proxima(c, HOJE), { d: '2027-01-28', passou: false }); // a Thursday, like 29/01/2026
  assert.deepEqual(proxima(de('2025-10-23', '2026-01-29', '2026-10-28'), HOJE).d, '2027-01-28', 'the one of October came, five days later than expected');
  assert.deepEqual(proxima(de('2025-10-23', '2026-01-29'), HOJE), { d: '2026-10-22', passou: true }, 'expected in October and not in the file');
  assert.deepEqual(proxima(c, '2027-01-28').passou, false, 'on the day itself it can still come');
  assert.deepEqual([proxima(de(), HOJE), proxima({ ...c, anuncios: undefined }, HOJE)], [null, null], 'a file made before the dates');
  assert.equal(ver('EXA').prox, 'Próximos resultados: por volta de 28/01/2027.');
  assert.equal(ver('EUX').prox, 'Próximas contas anuais: por volta de 24/02/2027.');
  assert.match(html(ver('EXA')), /28\/01\/2027\. <span class="state none">estimativa/);
  const outro = (mais) => { const b = prepara({ ...EMPRESAS, empresas: [{ ...EMPRESAS.empresas[0], ...mais }] }); return empVM(b, { t: 'EXA', ret: 10, precos: {} }, HOJE); };
  assert.match(outro({ anuncios: ['2025-10-23', '2026-01-29'] }).prox, /deviam sair por volta de 22\/10\/2026 e ainda não estão aqui/);
  const sem = outro({ anuncios: undefined });
  assert.equal(sem.prox, '');
  assert.doesNotMatch(html(sem), /epprox|undefined/);
  // Announced after the accounts in the file: said, whether these are old or not.
  assert.deepEqual(outro({ entregue: '2026-10-19' }).avisos.map((a) => a[0]), ['Há resultados mais recentes']);
  const velha = outro({ ate: '2026-03-31', entregue: '2026-04-23' }).avisos;
  assert.deepEqual(velha.map((a) => a[0]), ['Contas atrasadas']);
  assert.match(velha[0][1], /já anunciou outros resultados a 20\/10\/2026: procura-os no site dela/);
});

test('accounts that stopped being renewed: said after two weeks', () => {
  const em = (hoje) => empVM(B, { t: 'EXA', ret: 10, precos: {} }, hoje); // read on 28/12/2026
  assert.equal(em('2027-01-11').parado, '');
  assert.match(em('2027-01-12').parado, /lidas há 15 dias e deviam renovar-se todas as semanas/);
  assert.match(html(em('2027-01-12')), /hmsg warn">As contas desta página/);
  assert.doesNotMatch(html(em(HOJE)), /deviam renovar-se/);
});

test('the companies followed, with a price or a note: a shortcut to each, by name, and their dates in Calendário', () => {
  const vm = ver('EXA', { precos: { EUX: { p: 40, d: HOJE } }, notas: { EXA: { x: 'a', d: HOJE } } });
  assert.deepEqual(vm.vistas.map((x) => x.t), ['EUX', 'EXA'], 'the shortcuts, by name');
  assert.match(html(vm), /href="#calendario\/resultados">Ver as outras no Calendário/);
});

test('the words of the page: with the figure of the company, only where there is one', () => {
  const de = (t, mais) => Object.fromEntries(ver(t, mais).palavras.map(([p, en, q, ex]) => { assert.ok(en && q.length > 20, p); return [p, ex]; }));
  const a = de('EXA', com(40));
  assert.deepEqual([a.Vendas, a['Margem líquida'], a['Caixa livre'], a['Vezes o lucro'], a.Resultados], ['Na Exemplo Azul: 1,2 mil M$.', 'Na Exemplo Azul: 10,0%.', 'Na Exemplo Azul: 150 M$.', 'Na Exemplo Azul: 25,0 vezes, ao preço que escreveste.', 'Na Exemplo Azul: os próximos devem sair por volta de 28/01/2027.']);
  const b = de('BEX');
  assert.deepEqual([b['Caixa livre'], b['Dívida'], b['Lucro por ação'], b['Vezes o lucro'], b.Dividendo], ['', '', '', '', '']);
  assert.deepEqual([de('EUX').Vendas, de('EXV').Dividendo], ['', '']);
});

test('the funds that have it: a line and a topic, and nothing without the file or without any', () => {
  const F = preparaFundos(FUNDOS), h = html(ver('EXA', { fundos: F })), so = html(ver('BEX', { fundos: F }));
  assert.match(h, /id="epFundos">3 dos 4 fundos do Radar tinham esta ação [^<]*<a class="soecra" href="#empresas\/fundos">/);
  assert.match(h, /id="empresas-fundos"[^]*<span class="mv n">3 têm-na<\/span>[^]*href="#radar\/alfa"/);
  assert.match(so, /id="epFundos">Nenhum dos 4 fundos do Radar tinha esta ação no último trimestre que declarou\.<\/p>/);
  assert.match(html(ver('EXV', { fundos: F })), /id="epFundos">Nenhum dos 4[^<]*<a [^]*<span class="mv n">nenhum a tem<\/span>[^]*<td>Já não aparece<\/td>/);
  assert.doesNotMatch(so, /empresas-fundos|#empresas\/fundos/);
  assert.doesNotMatch(html(ver('EXA')), /epFundos|empresas-fundos/);
});

test('a note: shown as it was written, never as HTML, and on paper only when there is one', () => {
  const x = 'Linha 1\nLinha 2 </textarea><script>', vm = ver('EXA', { notas: { EXA: { x, d: '2026-12-15' } } });
  assert.match(html(vm), /<textarea[^>]*>Linha 1\nLinha 2 &lt;\/textarea&gt;&lt;script&gt;<\/textarea>/);
  assert.match(html(vm), /class="hcard epn" id="empresas-nota"/);
  assert.match(html(ver('EXA')), /class="hcard epn soecra" id="empresas-nota"/);
  assert.equal(notaEstado(vm), 'Guardada só neste navegador, a 15/12/2026. Vai na cópia de segurança.');
  assert.match(notaEstado(ver('EXA', { demo: true, notas: { EXA: { x, d: HOJE } } })), /^Na demonstração/);
  assert.equal(notaEstado(ver('EXA')), '');
});

test('the search: the symbol, how the name starts, a word of it, without accents or signs', () => {
  const p = (q) => procura(B.lista, q).map((c) => c.t);
  assert.deepEqual([p('exa')[0], p('exv')[0], p('verde'), p('oouro'), p('O’Ouro'), p('  '), p('zzz')], ['EXA', 'EXV', ['EXV'], ['OUR'], ['OUR'], [], []]);
  assert.deepEqual(p('Exemplo'), ['EXA', 'EXV', 'BEX', 'EUX']);
  assert.deepEqual([p('zul'), p('ex')], [['EXA'], ['EXA', 'EXV', 'BEX', 'EUX']], 'the middle of a word only when there is nothing better');
  assert.equal(procura(B.lista, 'e', 2).length, 2);
});

test('a file that is not one, or a company that left it', () => {
  for (const j of [null, {}, { v: 2, empresas: [1] }, { v: 1, empresas: [], cambio: {} }, { v: 1, empresas: [{}] }]) assert.equal(prepara(j), null);
  assert.equal(ver('GONE').t, 'EXA', 'the first of the list');
});

test('text from the file is never read as HTML', () => {
  const mau = prepara({ ...EMPRESAS, empresas: [{ ...EMPRESAS.empresas[0], nome: '<img src=x onerror=1>', oficial: '"><script>', t: 'EXA' }, { ...EMPRESAS.empresas[1], nome: '<img src=y>' }] }), ui = { t: 'EXA', ret: 10, precos: com(40).precos, lado: ['EXV'] }, el = { innerHTML: '' };
  renderEmp(el, empVM(mau, ui, HOJE), ladoVM(mau, ui, HOJE));
  assert.doesNotMatch(el.innerHTML, /<img|<script/);
});

test('what is kept: read back as it was, and nothing when it is not good', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, o = { t: 'EXA', ret: 12, precos: com(40).precos, lado: ['OUR', 'BEX'], notas: { EXA: { x: 'Uma\nnota', d: HOJE } } }, nada = { t: '', ret: 10, precos: {}, lado: [], notas: {} };
  assert.deepEqual(loadEmp(store), nada);
  assert.ok(saveEmp({ ...o, txt: '40', erro: 'x' }, store));
  assert.deepEqual(JSON.parse(m.get(EMP_KEY)), { v: 1, ...o });
  assert.deepEqual(loadEmp(store), o);
  const { lado: _, notas: __, ...antes } = o; // as it was kept before there was a side by side, or notes
  m.set(EMP_KEY, JSON.stringify({ v: 1, ...antes }));
  assert.deepEqual(loadEmp(store), { ...antes, lado: [], notas: {} });
  for (const mau of [{ ...o }, { v: 1, ...o, ret: 9 }, { v: 1, ...o, t: '<b>' }, { v: 1, ...o, precos: { 'a b': { p: 1, d: HOJE } } }, { v: 1, ...o, precos: { EXA: { p: 0, d: HOJE } } }, { v: 1, ...o, precos: { EXA: { p: 1, d: 'ontem' } } }, { v: 1, ...o, precos: [] }, { v: 1, ...o, lado: 'OUR' }, { v: 1, ...o, lado: ['OUR', 'OUR'] }, { v: 1, ...o, lado: ['<b>'] }, { v: 1, ...o, lado: [1] }, { v: 1, ...o, lado: null }, { v: 1, ...o, lado: ['A', 'B', 'C', 'D'] }, { v: 1, ...o, notas: [] }, { v: 1, ...o, notas: null }, { v: 1, ...o, notas: { EXA: 'texto' } }, { v: 1, ...o, notas: { EXA: { x: '', d: HOJE } } }, { v: 1, ...o, notas: { EXA: { x: 'a'.repeat(MAX_NOTA + 1), d: HOJE } } }, { v: 1, ...o, notas: { EXA: { x: 'a', d: 'ontem' } } }, { v: 1, ...o, notas: { '<b>': { x: 'a', d: HOJE } } }]) {
    assert.ok(checkEmp(mau).length, JSON.stringify(mau));
    m.set(EMP_KEY, JSON.stringify(mau));
    assert.deepEqual(loadEmp(store), nada);
  }
  loadEmp(store).precos.X = 1;
  loadEmp(store).lado.push('X');
  loadEmp(store).notas.X = 1;
  assert.deepEqual(loadEmp(store), nada, 'the empty one is never shared');
  assert.equal(saveEmp(o, { setItem: () => { throw new Error('full'); } }), false);
});
