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
import { posVM, renderPos } from '../site/js/posicoes.js';
import { linhasIrs, vendasIrsVM } from '../site/js/vendasirs.js';
import { fiscVM } from '../site/js/fiscalidade.js';
import { evoVM, renderEvo } from '../site/js/evolucao.js';
import { calVM, renderCal } from '../site/js/calendario.js';
import { applyQuotes, reportVM } from '../site/js/refresh.js';

const APPLE = 'US0378331005', SAP = 'DE0007164600', ACCENTURE = 'IE00B4BNMY34', GALP = 'PTGAL0AM0009', VWCE = 'IE00BK5BQT80', NOVO = 'IE00TEST0001';
const TODAY = '2026-12-30', AGORA = new Date(TODAY + 'T12:00:00Z');
const { model: M, settings: S, fechos: F } = demoAcoes(AGORA), inst = makeInst({}, M.classes), C = calc(M, inst);

test('a share is told by the class in the export: short name, country of its ISIN, no TER', () => {
  const i = makeInst({}, { [APPLE]: 'STOCK', [SAP]: 'stock' }), a = i(APPLE, 'Apple Inc.'), s = i(SAP, 'SAP SE');
  assert.deepEqual([a.tk, a.nome, a.classe, a.acao, a.eua, a.ter, a.terN], ['Apple', 'Apple Inc.', 'Ações', true, 100, 'sem', null]);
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

test('the demo dev opens with has Apple alone, about 3% of the whole', () => {
  for (const day of ['2026-12-30', '2027-03-31', '2028-02-29']) {
    const d = demoAcoes(new Date(day + 'T12:00:00Z'), [APPLE]), c = calc(d.model, makeInst({}, d.model.classes));
    // 39.867,00 of the plain demo + 1.380,00 in shares + 799,00 of the sale + 1,95 of the dividend.
    assert.equal(c.T, 42047.95, day);
    assert.deepEqual([checkData(d.model), c.short, c.pos.filter((x) => x.acao).map((x) => x.tk), Object.keys(d.model.classes)], [[], [], ['Apple'], [APPLE]], day);
  }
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

test('Posições: a share by its name in the wide column, no TER asked for, and sentences about positions', () => {
  const v = posVM(C, M, S, inst), a = v.rows.find((r) => r.isin === APPLE), html = {};
  assert.deepEqual([a.curto, a.classe, a.ter, a.eua], ['Apple', 'Ação de uma empresa', 'sem', '100%']);
  assert.equal(v.frase.t, 'As tuas posições valem 3.713,40 € mais do que pagaste (+10,8%). A perder: Accenture e Galp Energia.');
  assert.deepEqual([v.semTer, v.semEua], [[], []]);
  // The yearly cost is that of the funds alone, the same as in the plain demo; the commissions are of the 19 orders, 1 € each.
  const X = demoModel(AGORA), x = posVM(calc(X.model, makeInst({})), X.model, X.settings, makeInst({}));
  assert.equal(v.ano, x.ano);
  assert.match(v.custos, /Em comissões de ordens pagaste 19,00 €, em 19 ordens/);
  renderPos(html, v);
  assert.match(html.innerHTML, /aria-label="Apple: detalhe"><span class="tk" style="[^"]+"><\/span><span class="tx"><span class="nm">Apple<\/span><small>Ação de uma empresa</);
  assert.match(html.innerHTML, /<small>US0378331005 · Ação<\/small>/, 'short beside the ISIN: the whole table has 9 columns');
  assert.match(html.innerHTML, /8 posições[\s\S]*Quanto custa a carteira/);
  // A share alone, and one that is the largest position.
  const so = { ...M, tx: M.tx.filter((t) => t.isin === GALP) }, g = posVM(calc(so, inst), so, S, inst);
  assert.equal(g.frase.t, 'A tua posição vale 551,00 € menos do que pagaste (-55,0%).');
  assert.deepEqual(g.stats.slice(0, 2).map((s) => s[1]), ['das ações estão em Galp Energia, a maior posição', 'do património em Galp Energia']);
});

test('the line under the title of Posições comes back when there is no share', () => {
  const intro = { textContent: 'Cada fundo que tens.' }, el = { parentElement: { querySelector: () => intro } }, X = demoModel(AGORA);
  renderPos(el, posVM(C, M, S, inst));
  assert.match(intro.textContent, /^Cada posição que tens/);
  renderPos(el, posVM(calc(X.model, makeInst({})), X.model, X.settings, makeInst({})));
  assert.equal(intro.textContent, 'Cada fundo que tens.');
});

test('the sale of a share goes in the return with code G01, in either annex, and its IRS is right', () => {
  const op = (t, d, un, amt) => ({ d, t, isin: APPLE, un, amt, fee: 1, tax: 0 });
  // 10 bought at 140 € and 1 € of commission; 4 sold at 200 €: 799 - 4 x 140,10 = 238,60 € of gain.
  const uma = (venda) => ({ ref: '2026-12-01', nomes: { [APPLE]: 'Apple Inc.' }, classes: { [APPLE]: 'STOCK' }, precos: {}, mov: [{ d: '2023-03-01', t: 'DEP', v: 5000 }], tx: [op('B', '2023-03-03', 10, 1401), op('S', venda, 4, 800)] });
  for (const [venda, anexo, contra] of [['2026-09-10', 'G', '620'], ['2026-01-10', 'J', '276']]) {
    const m = uma(venda), s = { ...S, sucursal: '2026-02-01' }, i = makeInst({}, m.classes), c = calc(m, i), [l] = linhasIrs(c, m, s, i);
    assert.deepEqual([l.tk, l.anexo, l.codigo, l.aberto, l.contra, l.fonte, l.rea, l.aq, l.desp], ['Apple', anexo, 'G01', 'Sim', contra, '840', 800, 560, 1.4]);
    assert.ok(!/não reconhece/.test(JSON.stringify(vendasIrsVM(c, m, s, i, {}))));
    // More than 2 years: 10% left out. 238,60 x 0,9 x 28% = 60,13 €.
    assert.match(fiscVM(c, m, s, { tax: 0 }).frase.t, /60,13 €/);
  }
});

test('Fiscalidade says the code of shares next to those of the funds, also after the last one is sold', () => {
  const diz = (m, i) => JSON.stringify(fiscVM(calc(m, i), m, S, { tax: 0 })), G01 = /Estes códigos são os dos fundos: a venda de ações de uma empresa leva o código G01/;
  assert.match(diz(M, inst), G01);
  // Through the German entity, the countries listed next to code G20 are those of the funds only.
  const alema = JSON.stringify(fiscVM(C, { ...M, mig: [] }, { ...S, sucursal: 'alema' }, { tax: 0 }));
  assert.match(alema, /\(código G20; país da fonte 372 para SXR8, VWCE, IWDA; 442 para XEON\)/);
  const vendida = { ...M, tx: M.tx.filter((t) => !M.classes[t.isin] || t.isin === APPLE).concat({ d: M.ref, t: 'S', isin: APPLE, un: 6, amt: 1380, fee: 1, tax: 0 }) };
  assert.ok(!calc(vendida, inst).pos.some((p) => p.acao));
  assert.match(diz(vendida, inst), G01);
  assert.doesNotMatch(diz(demoModel(AGORA).model, makeInst({})), /G01/);
});

test('a quote refused for a share says that it may be a split; for a fund, the message is the same as ever', () => {
  const r = applyQuotes({ ...M, precos: { [APPLE]: { p: 200, d: '2026-12-28' }, [VWCE]: { p: 100, d: '2026-12-28' } } },
    { precos: { [APPLE]: { p: 100, ts: Date.parse('2026-12-29T16:00:00Z') / 1000, bolsa: 'XETRA' }, [VWCE]: { p: 50, ts: Date.parse('2026-12-29T16:00:00Z') / 1000, bolsa: 'XETRA' } } }, [APPLE, VWCE]);
  const h = reportVM({ isins: [APPLE, VWCE], res: r.res, ans: { precos: {}, falhas: {} }, tk: (i) => inst(i, M.nomes[i]).tk, acao: (i) => !!inst(i).acao, old: () => undefined, ref: M.ref, today: TODAY, h: '10:00' }).rows[0].html;
  assert.match(h, /<b>Apple<\/b>: a cotação está 50% longe do preço anterior e não foi aplicada: numa ação, pode ser um dia de resultados ou um desdobramento\. Confirma na app as unidades e o preço, e escreve-o em Dados\./);
  assert.match(h, /<b>VWCE<\/b>: a cotação está 50% longe do preço anterior e não foi aplicada: confirma o preço em Dados\./);
});

test('Evolução and Calendário speak of securities when there are shares, and of ETFs when there are none', () => {
  const X = demoModel(AGORA), i0 = makeInst({}), c0 = calc(X.model, i0), txt = (f) => { const el = {}; f(el); return el.innerHTML; };
  const evo = (m, c, i) => txt((el) => renderEvo(el, evoVM(m, c, i))), cal = (m, c, i) => txt((el) => renderCal(el, calVM(c, m, S, i)));
  assert.match(evo(M, C, inst), /fechos mensais de cada título, até um ano/);
  assert.match(cal(M, C, inst), /leva o nome do título, a data/);
  assert.match(evo(X.model, c0, i0), /fechos mensais de cada ETF, até um ano/);
  assert.match(cal(X.model, c0, i0), /leva o nome do ETF, a data/);
});

test('the Ficha Técnica says what changes with shares, all of it marked', () => {
  const el = { innerHTML: '' };
  renderCalculos(el, calcVM(AGORA));
  assert.match(el.innerHTML, /<section class="cs" data-acoes aria-labelledby="cs-acoes">/);
  const sem = el.innerHTML.replace(/<section class="cs" data-acoes[\s\S]*?<\/section>/, '').replace(/<li data-acoes>.*?<\/li>/, '');
  assert.ok(!/data-acoes|cs-acoes/.test(sem));
});
