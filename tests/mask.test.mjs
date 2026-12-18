// Hiding the amounts and the units (site/js/mask.js): what the text pass finds, on fictional numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hideText, HIDDEN } from '../site/js/mask.js';

const H = HIDDEN;

test('amounts in euros, with sign, decimals, thousands, ranges and "por mês"', () => {
  assert.equal(hideText('Depósito de 800,00 €.'), `Depósito de ${H} €.`);
  assert.equal(hideText('-8.680 € e +3.367,00 €'), `${H} € e ${H} €`);
  assert.equal(hideText('800 €/mês em XEON'), `${H} €/mês em XEON`);
  assert.equal(hideText('banda de 15.000 a 20.000 €'), `banda de ${H} a ${H} €`);
  assert.equal(hideText('12424€'), `${H}€`);
});

test('the axes in thousands, and the units of a sale, a purchase or a line with "un."', () => {
  assert.equal(hideText('45 mil'), `${H} mil`);
  assert.equal(hideText('1,5 mil'), `${H} mil`);
  assert.equal(hideText('Compra de 5,517241 XEON por 800,00 € com custos'), `Compra de ${H} XEON por ${H} € com custos`);
  assert.equal(hideText('Venda de 3 SXR8 (1.200,00 € líquidos)'), `Venda de ${H} SXR8 (${H} € líquidos)`);
  assert.equal(hideText('VWCE, 12,5000 un.'), `VWCE, ${H} un.`);
});

test('percentages, dates, years, counts and fund sizes stay', () => {
  for (const s of ['+9,2% sobre depósitos líquidos', '14/12/2026', 'dez. 2036', 'Ano 10', '14 lotes', '300 M€', 'TER 0,07%', 'Lote 3']) assert.equal(hideText(s), s);
});

test('a hidden text stays as it is: the pass can run again', () => {
  const once = hideText('Valor 39.867,00 € em 2026, 45 mil');
  assert.equal(hideText(once), once);
});
