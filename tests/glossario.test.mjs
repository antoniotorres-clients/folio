// The Glossário (site/js/glossario.js): what each word needs, the search, and that no page keeps a definition of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRUPOS, glossVM, lista, outros, palavra, renderGloss } from '../site/js/glossario.js';
import { PALAVRAS } from '../site/js/calculos.js';
import { palavras } from '../site/js/empresas.js';
import { EMPRESAS } from './fixtures/empresas.mjs';

const T = GRUPOS.flatMap((g) => g.L), nomes = (q) => glossVM(q, PALAVRAS).grupos.flatMap((g) => g.L.map((x) => x[0]));

test('each word once, with the English one and a sentence of its own', () => {
  assert.equal(new Set(T.map((x) => x[0].toLowerCase())).size, T.length);
  assert.equal(new Set(GRUPOS.map((g) => g.id)).size, GRUPOS.length);
  for (const [p, en, d] of T) {
    assert.ok(p && en, p);
    assert.match(d, /^[A-ZÀ-Ý].{25,260}\.$/, p + ': ' + d.length);
    assert.doesNotMatch(d, /—|!|  /, p);
  }
});

test('the words of every page are there: the ones of the accounts, of the price and of the portfolio', () => {
  const v = glossVM('', PALAVRAS);
  assert.deepEqual([v.n, v.total, v.txt], [T.length + PALAVRAS.length, T.length + PALAVRAS.length, T.length + PALAVRAS.length + ' palavras.']);
  assert.deepEqual(v.grupos.map((g) => g.id), ['contas', 'preco', 'investir', 'carteira']);
  for (const g of v.grupos) assert.deepEqual(g.L.map((x) => x[0]), g.L.map((x) => x[0]).sort((a, b) => a.localeCompare(b, 'pt')), g.t);
  assert.deepEqual(glossVM('', [['Lucro', 'other'], ['Lote', 'uma compra']]).grupos.at(-1).L, [['Lote', '', 'uma compra']], 'a word in both is shown once');
});

test('the search: with no accents, in English, by the name before what the definition says', () => {
  assert.deepEqual(nomes('DIVIDA'), ['Dívida']);
  assert.deepEqual(nomes('p/e'), ['Vezes o lucro']);
  assert.deepEqual(nomes(' buyback '), ['Compra de ações próprias']);
  assert.deepEqual(nomes('10-k'), ['Relatório anual e trimestral']);
  assert.deepEqual(nomes('10 q'), ['Relatório anual e trimestral']);
  assert.deepEqual(nomes('frança'), ['Empresa de imóveis'], 'only in a definition');
  for (const [q, p] of [['recompra', 'Compra de ações próprias'], ['capitalização', 'Valor em bolsa'], ['fluxo de caixa', 'Caixa livre'], ['20-F', 'Relatório anual e trimestral'], ['faturação', 'Vendas']]) assert.deepEqual(nomes(q), [p], q);
  assert.ok(nomes('PER').includes('Vezes o lucro'));
  outros.forEach((p) => palavra(p));
  assert.deepEqual(nomes('lote'), ['Lote'], 'not the definitions that mention it');
  assert.equal(glossVM('ebitda').txt, '1 palavra.');
  const nada = glossVM('xyz <b>', PALAVRAS);
  assert.deepEqual([nada.n, renderGloss(nada)], [0, '']);
  assert.match(nada.txt, /^Nenhuma palavra com «xyz <b>»\./);
});

test('the page Empresas shows the words as they are here, in the order of its table', () => {
  const x = { mm: String, num: String, margem: null, livre: null, per: null, prox: null }, L = palavras(EMPRESAS.empresas[0], x);
  assert.equal(L.length, 12);
  for (const [p, en, d] of L) assert.deepEqual([p, en, d], palavra(p));
  assert.throws(() => palavra('Lucros'), /not in the glossary/);
});

test('the text is never HTML, and a word with no English has no empty line for it', () => {
  assert.equal(lista([['A <b>', '', 'x & y']]), '<dl class="cs-words epw"><div><dt>A &lt;b&gt;</dt><dd>x &amp; y</dd></div></dl>');
  assert.match(renderGloss(glossVM('Balanço')), /<dt>Balanço<small lang="en">balance sheet<\/small><\/dt>/);
});

test('the figures in the examples are right', () => {
  const d = (p) => palavra(p)[2];
  assert.match(d('Inflação'), new RegExp('Com 3%.*100 €.*' + Math.round(100 / 1.03) + ' €'));
  assert.match(d('Taxa de desconto'), new RegExp('A 10%.*' + Math.round(100 * 1.1) + ' €.*100 €'));
  assert.match(d('Margem de segurança'), new RegExp('100 €.*70 €.*' + (1 - 70 / 100).toFixed(2).slice(2) + '%'));
  assert.match(d('Alavancagem'), new RegExp('metade.*10% leva ' + 10 / 0.5 + '%'));
  assert.match(d('Desdobramento'), new RegExp('10 por 1.*500 \\$.*' + 500 / 10 + ' \\$'));
});
