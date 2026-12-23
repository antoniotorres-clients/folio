// Printing (site/js/imprimir.js): the name of the PDF and the count of the parts. The sheet itself is tested in a real
// browser (browser/print.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nomePdf, conta } from '../site/js/imprimir.js';

test('the PDF is named after the pages in it and the day', () => {
  assert.equal(nomePdf(['Resumo'], '2026-12-23'), 'Folio, Resumo, 2026-12-23');
  assert.equal(nomePdf(['Resumo', 'Fiscalidade'], '2026-12-23'), 'Folio, Resumo e Fiscalidade, 2026-12-23');
  assert.equal(nomePdf(['Resumo', 'Risco', 'Plano'], '2026-12-23'), 'Folio, 3 páginas, 2026-12-23');
});

test('the count says how much of a page is picked, and nothing for a page of one part', () => {
  assert.deepEqual([conta(6, 6), conta(2, 6), conta(0, 6), conta(1, 1)], ['6 partes', '2 de 6 partes', '0 de 6 partes', '']);
});

test('the dark theme and the narrow layouts are for the screen only: paper is light, and as wide as a phone', () => {
  const css = readFileSync(new URL('../site/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /@media screen \{\s*html\[data-theme="dark"\] \{/);
  assert.equal(css.match(/html\[data-theme="dark"\]/g).length, 1);
  assert.doesNotMatch(css, /@media \(max-width/);
});
