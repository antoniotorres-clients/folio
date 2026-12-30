// Shares of companies: how they are told from funds, by the asset class of the export, and what they stay out of. On
// fictional files and on the demo with shares (site/js/demo-acoes.js); the expected euros were worked out by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { demoAcoes } from '../site/js/demo-acoes.js';
import { csvParse, merge, preview } from '../site/js/csv.js';
import { checkData } from '../site/js/store.js';
import { check } from '../site/js/settings.js';
import { fichas, semVM } from '../site/js/semelhancas.js';
import { doCsv } from '../site/js/sugestao.js';
import { norm, recoVM } from '../site/js/recomendacoes.js';
import { calcVM, renderCalculos } from '../site/js/calculos.js';

const APPLE = 'US0378331005', SAP = 'DE0007164600', ACCENTURE = 'IE00B4BNMY34', GALP = 'PTGAL0AM0009', VWCE = 'IE00BK5BQT80', NOVO = 'IE00TEST0001';
const TODAY = '2026-12-30', AGORA = new Date(TODAY + 'T12:00:00Z');
const { model: M, settings: S, fechos: F } = demoAcoes(AGORA), inst = makeInst({}, M.classes), C = calc(M, inst);

test('a share is told by the class in the export: short name, country of its ISIN, no TER', () => {
  const i = makeInst({}, { [APPLE]: 'STOCK', [SAP]: 'stock' }), a = i(APPLE, 'Apple Inc.'), s = i(SAP, 'SAP SE');
  assert.deepEqual([a.tk, a.nome, a.classe, a.acao, a.eua, a.ter, a.terN], ['Apple', 'Apple Inc.', 'Ações', true, 100, 'não tem', null]);
  assert.deepEqual([s.tk, s.acao, s.eua], ['SAP', true, 0]);
  assert.equal(i(APPLE).tk, APPLE, 'without a name, the ISIN');
  // A name that has a word of a fund does not make it one.
  assert.equal(i(APPLE, 'Cash Converters plc').classe, 'Ações');
});

test('the short name leaves out the legal form, never the company', () => {
  const nome = (n) => makeInst({}, { X: 'STOCK' })('X', n).tk;
  for (const [de, para] of [
    ['Coca-Cola Co.', 'Coca-Cola'], ['The Coca-Cola Company', 'Coca-Cola'], ['JPMorgan Chase & Co.', 'JPMorgan Chase'], ['Eli Lilly and Company', 'Eli Lilly'],
    ['Novo Nordisk A/S', 'Novo Nordisk'], ['Banco Santander S.A.', 'Banco Santander'], ['AB InBev SA/NV', 'AB InBev'], ['ASML Holding N.V.', 'ASML'], ['UBS Group AG', 'UBS'],
    ['Alphabet Inc. Class C', 'Alphabet'], ['Salesforce, Inc.', 'Salesforce'], ['Galp Energia, SGPS, S.A.', 'Galp Energia'], ['EDP - Energias de Portugal, S.A.', 'EDP'],
    ['Group 1 Automotive', 'Group 1 Automotive'], ['3M', '3M'], ['Costco', 'Costco'], ['LVMH Moët Hennessy Louis Vuitton SE', 'LVMH Moët Hennessy Louis'], ['Inc.', 'Inc.'], [', Inc.', ', Inc.'],
  ]) assert.equal(nome(de), para, de);
});

test('what is not a share is read as before, whatever the class says of a known ETF', () => {
  const antes = makeInst({}), i = makeInst({}, { [VWCE]: 'STOCK', [NOVO]: 'FUND' });
  assert.deepEqual(i(VWCE, 'x'), antes(VWCE, 'x'));
  for (const [isin, nome] of [[NOVO, 'Fictional World ETF Acc'], [APPLE, 'Apple Inc.'], [SAP, 'Fictional Bond']]) assert.deepEqual(i(isin, nome), antes(isin, nome), nome);
  assert.deepEqual([antes(APPLE, 'Apple Inc.').tk, antes(APPLE).eua, antes(APPLE).acao], [APPLE, null, undefined], 'a share without a class: data of an old reading');
  // The user's own corrections come last, and do not turn a share into a fund.
  const meu = makeInst({ [APPLE]: { eua: 40, tk: 'AAPL' } }, { [APPLE]: 'STOCK' })(APPLE, 'Apple Inc.');
  assert.deepEqual([meu.tk, meu.eua, meu.acao, meu.auto], ['AAPL', 40, true, 'definido por ti']);
});

const H = 'datetime,date,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id';
const FICHEIRO = [H,
  '2025-01-03T10:00Z,2025-01-03,CASH,CUSTOMER_INBOUND,,,,,,3000.00,,,EUR,a1',
  '2025-01-06T10:00Z,2025-01-06,TRADING,BUY,STOCK,Apple Inc.,US0378331005,10,140,-1400.00,-1.00,,EUR,a2',
  '2025-01-07T10:00Z,2025-01-07,TRADING,BUY,FUND,Vanguard FTSE All-World,IE00BK5BQT80,5,120,-600.00,-1.00,,EUR,a3',
  '2025-05-15T10:00Z,2025-05-15,CASH,DIVIDEND,STOCK,Apple Inc.,US0378331005,10,,2.30,,-0.35,EUR,a4',
  '2025-06-01T10:00Z,2025-06-01,CASH,INTEREST_PAYMENT,,,,,,1.00,,,EUR,a5'].join('\n');

test('the first import already shows a share by its name, before anything is kept', () => {
  const v = preview(FICHEIRO, 'f.csv', null, makeInst({}), TODAY);
  assert.equal(v.ok, true);
  const txt = JSON.stringify(v);
  assert.match(txt, /Apple: produto novo, ação de uma empresa, com o país pelo ISIN \(Ações\)\. Confirma a classe e o peso dos EUA/);
  assert.ok(!/US0378331005: produto novo|pelo nome/.test(txt));
});

test('a dividend keeps the ISIN of what paid it, and interest has none', () => {
  const P = csvParse(FICHEIRO), D = merge(null, P, 'f.csv', TODAY);
  assert.deepEqual(D.mov.filter((m) => m.t !== 'DEP'), [{ d: '2025-05-15', t: 'DIV', v: 1.95, tax: 0.35, isin: APPLE }, { d: '2025-06-01', t: 'JUR', v: 1, tax: 0 }]);
  assert.deepEqual(checkData(D), []);
  const c = calc(D, makeInst({}, D.classes));
  assert.deepEqual(c.pos.map((p) => [p.tk, p.acao]), [['Apple', true], ['VWCE', false]]);
  assert.equal(c.div, 1.95);
});

test('the demo with shares adds up, on any day, and leaves the plain demo as it was', () => {
  const simples = JSON.stringify(demoModel(AGORA));
  // 39.867,00 of the plain demo + 4.590,00 in shares + 799,00 of the sale + 17,30 + 1,95 of dividends.
  for (const day of ['2026-12-30', '2027-02-28', '2027-03-31', '2028-02-29']) {
    const d = demoAcoes(new Date(day + 'T12:00:00Z')), c = calc(d.model, makeInst({}, d.model.classes));
    assert.equal(c.T, 45275.25, day);
    assert.deepEqual([checkData(d.model), check(d.settings), c.short], [[], [], []], day);
  }
  assert.equal(JSON.stringify(demoModel(AGORA)), simples);
  const p = C.posBy;
  assert.deepEqual([APPLE, SAP, ACCENTURE, GALP].map((i) => [p[i].tk, p[i].un, p[i].valor, p[i].custo]),
    [['Apple', 6, 1380, 840.6], ['SAP', 8, 1920, 881], ['Accenture', 4, 840, 1121], ['Galp Energia', 50, 450, 1001]]);
  assert.deepEqual([C.AC, C.DV, C.CASH], [29391, 8766, 7118.25]);
  assert.equal(C.pos.filter((x) => x.acao).length, 4);
  for (const i of [APPLE, SAP, ACCENTURE, GALP]) assert.equal(Object.keys(F[i]).length, 12);
});

test('Semelhanças compares funds only', () => {
  const X = demoModel(AGORA), c = calc(X.model, makeInst({})), so = (l) => l.map((x) => x.tk).sort();
  assert.deepEqual(so(fichas(C, M, inst, null)), so(fichas(c, X.model, makeInst({}), null)));
  assert.ok(!/Apple|SAP|Accenture|Galp/.test(JSON.stringify(semVM(C, M, S, inst, null, null, { dest: null, anos: 10 }))));
});

test('the ETF that the profile reads from the movements is never a share', () => {
  // The largest of all by far.
  const rico = { ...M, precos: { ...M.precos, [APPLE]: { p: 90000, d: TODAY } } }, c = calc(rico, inst);
  assert.equal(c.pos.slice().sort((a, b) => b.valor - a.valor)[0].isin, APPLE);
  assert.equal(doCsv(c, rico, TODAY).acoesIsin, VWCE);
  const so = { ...M, tx: M.tx.filter((t) => M.classes[t.isin]) };
  assert.equal(doCsv(calc(so, inst), so, TODAY).acoesIsin, undefined);
});

test('Recomendações never takes a share for an ETF: not the one that diversifies, nor one left out by the plan', () => {
  const etf = (isin, ticker, categoria, o) => ({ isin, ticker, nome: 'Fundo ' + ticker, categoria, foco: 'Ações', ter: 0.2, dimensao_meur: 2000, lancamento: '2015-01-01', domicilio: 'IE', politica: 'acumulacao', replicacao: 'Física', eua: 60, ret_1a: 10, ret_3a: 40, ret_5a: 60, vol_1a: 13, vol_3a: 14, vol_5a: 16, mdd_1a: -10, mdd_3a: -18, mdd_5a: -25, ...o });
  const raw = { fonte: 'justETF', data: '2026-12-01', hora: '10:00', data_ref: '2026-11-30', etfs: [
    etf('IE0000000AA1', 'REF1', 'ref', { eua: 97 }), etf('IE0000000AB2', 'NUC1', 'nucleo', { ter: 0.12, dimensao_meur: 50000 }),
    etf('IE0000000AE5', 'DIV1', 'diversificar', { eua: 0 }), etf('IE0000000AG7', 'DEG1', 'degrau', { eua: 0 })] };
  const L = { ...S, risco: { min: 25, max: 40 } }, ui = { ds: null, msgs: [], ter: false, rest: false, txt: '50000', txtConta: '', valor: 50000, conta: 0, mau: '', sat: true };
  const v = recoVM(C, M, L, inst, { raw, base: norm(raw, null).ds, fonte: 'Fonte fictícia.' }, ui, TODAY);
  assert.ok(v.cen.produtos.some((q) => q.tk === 'DIV1'), 'the European fund of the base diversifies, although SAP is held and has no US weight');
  assert.ok(!v.cen.produtos.some((q) => M.classes[q.isin]));
  assert.ok(!/(Apple|SAP|Accenture|Galp Energia)[^.]* de fora: já/.test(JSON.stringify(v)));
});

test('the Ficha Técnica says what changes with shares, all of it marked', () => {
  const el = { innerHTML: '' };
  renderCalculos(el, calcVM(AGORA));
  assert.match(el.innerHTML, /<section class="cs" data-acoes aria-labelledby="cs-acoes">/);
  const sem = el.innerHTML.replace(/<section class="cs" data-acoes[\s\S]*?<\/section>/, '').replace(/<li data-acoes>.*?<\/li>/, '');
  assert.ok(!/data-acoes|cs-acoes/.test(sem));
});
