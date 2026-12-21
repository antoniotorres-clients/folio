// The check of the portfolio kept in the browser (site/js/store.js): what the page cannot calculate with is refused in
// words, and what any import has produced passes. Fictional data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkData, readData } from '../site/js/store.js';
import { demoModel } from '../site/js/demo.js';

const { model } = demoModel();
const B = { d: '2026-01-05', t: 'B', isin: 'IE00BK5BQT80', un: 2, amt: 201, fee: 1, tax: 0 };
const DEP = { d: '2026-01-02', t: 'DEP', v: 500 };
const M = (patch = {}) => ({ v: 1, fonte: 'csv', ref: '2026-01-05', nomes: {}, precos: {}, tx: [B], mov: [DEP], ...patch });

test('a good portfolio passes, with or without what older imports did not keep', () => {
  assert.deepEqual(checkData(model), []);
  assert.deepEqual(checkData(M()), []);
  const { fee, tax, ...old } = B;
  assert.deepEqual(checkData({ v: 1, ref: '2026-01-05', tx: [old], mov: [DEP] }), []);
  assert.deepEqual(checkData({ v: 1, ref: null, tx: [], mov: [] }), []);
  assert.deepEqual(checkData(M({ mig: [{ d: '2026-01-03', isin: B.isin, px: null }], csv: { nome: 'x.csv', em: '2026-01-06', de: '2026-01-02', ate: '2026-01-05' } })), []);
});

test('each thing the calculations read is checked, and the message says where', () => {
  const says = (m, re) => assert.match(checkData(m)[0], re);
  for (const m of [null, [], 'x', {}, { v: 2, tx: [], mov: [] }, { v: 1, tx: 'x', mov: [] }]) says(m, /forma de uma carteira/);
  says(M({ tx: [B, {}] }), /^compra ou venda nº 2: falta o dia/);
  says(M({ tx: [null] }), /^compra ou venda nº 1: falta o conteúdo/);
  says(M({ tx: [{ ...B, d: '2026-13-01' }] }), /o dia/);
  says(M({ tx: [{ ...B, t: 'X' }] }), /o tipo/);
  says(M({ tx: [{ ...B, isin: '' }] }), /o ISIN/);
  says(M({ tx: [{ ...B, un: 0 }] }), /unidades/);
  says(M({ tx: [{ ...B, amt: '201' }] }), /falta o valor ou/);
  says(M({ tx: [{ ...B, fee: 'x' }] }), /custos/);
  says(M({ mov: [DEP, { ...DEP, v: null }] }), /^movimento da conta nº 2: falta o valor/);
  says(M({ ref: undefined }), /data de referência/);
  says(M({ precos: { [B.isin]: { p: 'x', d: '2026-01-05' } } }), /preços/);
  says(M({ nomes: { [B.isin]: 3 } }), /nomes/);
  says(M({ mig: [{ d: '2026-01-03' }] }), /sucursal/);
  says(M({ csv: { em: '2026-01-06' } }), /último ficheiro/);
});

test('what is kept in the browser: nothing, a portfolio, or why it cannot be used', () => {
  assert.deepEqual(readData(null), { M: null, problem: '' });
  assert.deepEqual(readData(JSON.stringify(M())), { M: M(), problem: '' });
  assert.match(readData('{"v":1,"tx":[').problem, /incompleto ou estragado/);
  const r = readData(JSON.stringify(M({ tx: [{}] })));
  assert.equal(r.M, null);
  assert.match(r.problem, /nº 1/);
});
