// The Recomendações tab (site/js/recomendacoes.js), on the fictional demo portfolio and a fictional ETF base (the real
// base is third-party data and is not in git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check } from '../site/js/settings.js';
import { norm, parse, analyse, recoVM, recoNum, renderReco } from '../site/js/recomendacoes.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});
const C = calc(M, inst);
const TODAY = '2026-12-14';

// Fictional funds: the numbers only need to be plausible.
const etf = (isin, ticker, categoria, o) => ({ isin, ticker, nome: 'Fundo ' + ticker, categoria, foco: 'Ações', ter: 0.2, dimensao_meur: 2000, lancamento: '2015-01-01', domicilio: 'IE', politica: 'acumulacao', replicacao: 'Física (integral)', posicoes: 1000, top10: 20, eua: 60, ret_1a: 10, ret_3a: 40, ret_5a: 60, ret_2022: -12, vol_1a: 13, vol_3a: 14, vol_5a: 15, mdd_3a: -18, mdd_5a: -20, mdd_max: -30, ...o });
const ROOT = { fonte: 'justETF', data: '2026-12-01', hora: '10:00', data_ref: '2026-11-30', etfs: [
  etf('IE0000000AA1', 'REF1', 'ref', { eua: 97, vol_5a: 18, mdd_5a: -23, vol_3a: 16, mdd_3a: -22 }),
  etf('IE0000000AB2', 'NUC1', 'nucleo', { ter: 0.12, dimensao_meur: 50000 }),
  etf('IE0000000AC3', 'NUC2', 'nucleo', { ter: 0.18 }),
  etf('IE00B4L5Y983', 'IWDA', 'nucleo', { ter: 0.1, dimensao_meur: 90000 }), // held by the demo, outside the plan
  etf('DE0000000AD4', 'NUC3', 'nucleo', { domicilio: 'DE' }),
  etf('IE0000000AE5', 'DIV1', 'diversificar', { eua: 0 }),
  etf('IE0000000AF6', 'DIV2', 'diversificar', { eua: 0, politica: 'distribuicao' }),
  etf('IE0000000AG7', 'DEG1', 'degrau', { eua: 0, ter: 0.4, vol_5a: 19 }),
  etf('LU0000000AH8', 'DEG2', 'degrau', { eua: 0, vol_5a: 30 }),
  etf('IE0000000AJ9', 'NEW1', 'nucleo', { lancamento: '2025-06-01', dimensao_meur: 200 }),
]};
const R = norm(ROOT, null);
const RB = { raw: ROOT, base: R.ds, fonte: 'Fonte fictícia.' };
const UI0 = { ds: null, msgs: [], ter: false, rest: false, txt: '', txtConta: '', txtPrazo: '', valor: null, conta: 0, prazo: 0, mau: '', incl: false, sat: true };

test('a base is read with both decimal conventions, and bad lines are named', () => {
  assert.equal(recoNum('1.234,5'), 1234.5);
  assert.equal(recoNum('12,5%'), 12.5);
  assert.equal(recoNum('0.07'), 0.07);
  assert.ok(R.ok);
  assert.equal(R.ds.etfs.length, 10);
  const p = parse('aqui vai: {"etfs":[{"isin":"XX1"},{"isin":"IE0000000AB2","dimensao_meur":"1.500","mdd_5a":"20"},{"isin":"IE0000000AB2"}]} fim', ROOT);
  assert.ok(p.ok);
  assert.equal(p.ds.etfs[0].cat, 'nucleo', 'the category of a known ISIN comes from the base');
  assert.equal(p.ds.etfs[0].aum, 1500);
  assert.equal(p.ds.etfs[0].m5, -20);
  assert.deepEqual(p.msgs.map((m) => m.tone), ['bad', 'warn', 'warn']);
  assert.equal(parse('nada', null).ok, false);
});

test('the filters leave out what the user does not want, and the exception opens the riskier category', () => {
  const F = { terMax: 0.25, terRisco: 0.45, aumMin: 500, anosMin: 3, acumulacao: true, domicilios: ['IE', 'LU'] };
  const a = analyse(R.ds, F, false, { IE00B4L5Y983: 'Fora do plano.' }, null, TODAY);
  const why = Object.fromEntries(a.items.map((it) => [it.tk, it.why.join(' ')]));
  assert.equal(a.ref.tk, 'REF1');
  assert.equal(why.IWDA, 'Fora do plano.');
  assert.match(why.NUC3, /^Domicílio DE: só Irlanda ou Luxemburgo\./);
  assert.match(why.DIV2, /Não é de acumulação/);
  assert.match(why.DEG1, /TER 0,40% acima de 0,25%/);
  assert.match(why.DEG2, /Volatilidade 30,0% acima do limite desta categoria \(22,0%\)/);
  assert.match(why.NEW1, /abaixo de 500 M€\. Menos de 3 anos de histórico\./);
  assert.deepEqual(a.picks.map((p) => p.best && p.best.tk), ['NUC1', 'DIV1', null]);
  const b = analyse(R.ds, F, true, {}, null, TODAY);
  assert.equal(b.picks[2].best.tk, 'DEG1');
  assert.ok(b.picks[0].best.score >= 0 && b.picks[0].best.score <= 100);
});

test('the view on the demo: three picks, the plan\'s amount, the plan named, nothing of the owner', () => {
  const v = recoVM(C, M, S, inst, RB, UI0, TODAY);
  assert.equal(v.falta, undefined);
  assert.equal(v.picks.length, 3);
  assert.equal(v.amount, 800);
  assert.equal(recoVM(C, M, S, inst, RB, { ...UI0, txt: '5000', valor: 5000 }, TODAY).amount, 5000, 'the amount asked about is the one each ETF is tried with');
  assert.match(v.escolhas, /^Os melhores para os teus filtros: NUC1 \(base global\) e DIV1 \(diversificar\)\. Nenhum passou em «diversificar com mais risco»\.$/);
  assert.match(v.cen.frase.t, /^Escreve quanto tens para investir/);
  assert.match(v.antes, /O plano reforça as ações em VWCE/);
  assert.ok(v.rest.some((r) => r.tk === 'IWDA' && /fora do plano/.test(r.why)));
  assert.match(v.filtros, /^Os teus filtros \(página Dados\): UCITS, domicílio na Irlanda ou no Luxemburgo, acumulação, TER até 0,25%/);
  assert.match(v.filtros, /Limite de hoje em «[^»]+», a [35] anos: volatilidade de \d+,\d% e queda máxima de -\d+,\d%\.$/);
  const all = JSON.stringify(v);
  assert.doesNotMatch(all, /KB \d|regra 2|Regra 2|Investimentos TR/);
  assert.equal(v.terToggle.on, false);
});

test('what is missing is named: the base, the filters', () => {
  assert.match(recoVM(C, M, S, inst, { raw: null, base: null, fonte: '' }, UI0, TODAY).falta, /A base de ETF ainda não chegou do servidor da página/);
  assert.match(recoVM(C, M, { ...S, filtros: undefined }, inst, RB, UI0, TODAY).falta, /define em Dados os teus filtros/);
  const pasted = recoVM(C, M, S, inst, { raw: null, base: null, fonte: '' }, { ...UI0, ds: R.ds }, TODAY);
  assert.equal(pasted.picks.length, 3, 'a pasted base works without the embedded one');
});

test('a base built by Folio keeps its name and, in each ETF\'s tip, where each figure comes from', () => {
  const fontes = { custos: 'Xetra, 16/12/2026', risco: 'Folio, fechos semanais da Alpha Vantage até 30/11/2026', ficha: 'Emitente, 01/12/2026' };
  const root = { ...ROOT, fonte: 'Folio', metodo: 'folio', data: '2026-12-15', hora: '09:30', fontes: { xetra: '2026-12-16', fechos: 'Alpha Vantage', frequencia: 'semanal' }, etfs: ROOT.etfs.map((e) => ({ ...e, fontes })) };
  const r = norm(root, null);
  assert.equal(r.ds.folio, true);
  assert.equal(r.ds.xetra, '2026-12-16');
  assert.deepEqual(r.ds.etfs[0].fontes, fontes);
  assert.deepEqual(norm({ ...root, etfs: [{ ...root.etfs[0], fontes: { custos: 7, risco: ' ', outra: 'x' } }] }, null).ds.etfs[0].fontes, {});
  const v = recoVM(C, M, S, inst, { raw: root, base: r.ds, fonte: 'Base de ETF do Folio.' }, UI0, TODAY);
  assert.match(v.dataLab, /^Dados do Folio: fecho de 30\/11\/2026 · calculados a 15\/12\/2026, 09:30/);
  assert.match(v.meta, /^Dados do Folio: /);
  assert.doesNotMatch(JSON.stringify(v), /justETF/);
  const tipLines = v.picks[0].tip.lines.map((l) => l[0] + ': ' + l[1]);
  assert.ok(tipLines.includes('Custos e réplica: Xetra, 16/12/2026'), tipLines.join(' | '));
  assert.ok(tipLines.includes('Retornos e risco: Folio, fechos semanais da Alpha Vantage até 30/11/2026'));
  assert.ok(tipLines.includes('Dimensão, posições, EUA: Emitente, 01/12/2026'));
  // Closes of another ISIN are named in the tip; closes that start years after the launch date the worst fall.
  const proxy = { ...root, etfs: root.etfs.map((e) => (e.ticker === 'NUC1' ? { ...e, fechos_de: { isin: 'IE0000000ZZ0', ticker: 'NUCX' }, desde: '2021-03-05' } : e)) };
  const vp = recoVM(C, M, S, inst, { raw: proxy, base: norm(proxy, null).ds, fonte: 'Base de ETF do Folio.' }, UI0, TODAY);
  const nuc1 = vp.picks.find((p) => p.tk === 'NUC1');
  assert.ok(nuc1, JSON.stringify(vp.picks.map((p) => p.tk)));
  const pl = nuc1.tip.lines.map((l) => l[0] + ': ' + l[1]);
  assert.ok(pl.includes('Retornos e risco: Folio, fechos semanais da Alpha Vantage até 30/11/2026; fechos do NUCX (IE0000000ZZ0), outro ISIN'), pl.join(' | '));
  assert.ok(nuc1.stats.some((s) => s[0] === 'Queda máx. desde 2021'), JSON.stringify(nuc1.stats));
  assert.match(JSON.stringify(nuc1), /Pior queda desde o primeiro fecho \(2021\)/);
  // A justETF base keeps its words.
  const old = recoVM(C, M, S, inst, RB, UI0, TODAY);
  assert.match(old.dataLab, /^Dados do justETF: fecho de 30\/11\/2026 · recolhidos a 01\/12\/2026/);
});

test('the scenarios come first; the picks are a topic, side by side, with all their figures in another', () => {
  const el = { innerHTML: '' };
  renderReco(el, recoVM(C, M, S, inst, RB, { ...UI0, txt: '50000', valor: 50000 }, TODAY));
  const [topo, resto] = el.innerHTML.split('<section class="mais"');
  const linhas = (h) => [...h.split('</table>')[0].matchAll(/<th scope="row">([^<]+)</g)].map((x) => x[1]);
  const topico = (id) => resto.slice(resto.indexOf('id="recomendacoes-' + id + '"'));
  assert.equal((topo.match(/<th scope="col">/g) || []).length, 4, 'what the money is for, then one column per scenario');
  assert.deepEqual(linhas(topo), ['Ações: base global', 'Ações: diversificar', 'Defensivo', 'Conta', 'Ações depois', 'EUA nas ações', 'Pior queda desde 1999', 'Como entrar', 'Vais seguir um?']);
  assert.match(topo, /Com 50\.000\s€, o cenário moderado/);
  assert.match(topo, /<b>DIV1<\/b> Fundo DIV1<\/p>.*?<p class="cp3"><span class="state ok">cumpre os teus filtros<\/span>/, 'the fund to diversify with is the pick of the base, checked against the filters');
  assert.match(topo, /domicílio: Irlanda · acumulação · TER 0,20% · 2\.000 M€ · desde 2015 · réplica física \(integral\) · EUA 0,0%/);
  assert.deepEqual([...resto.matchAll(/<details class="mt" id="recomendacoes-(\w+)"/g)].map((x) => x[1]), ['cenarios', 'produtos', 'antes', 'outros', 'etf', 'porque', 'numeros', 'tabela']);
  assert.equal((topico('etf').split('</table>')[0].match(/<th scope="col">/g) || []).length, 4, 'the figures, then one column per pick');
  assert.deepEqual(linhas(topico('etf')), ['Nota', 'TER', 'EUA', 'Queda máx. 5a', 'Antes de comprar']);
  assert.equal(linhas(topico('numeros')).length, 10);
  assert.match(el.innerHTML, /<tr class="nota">/);
  assert.doesNotMatch(el.innerHTML, /rcard|rstats/);
  assert.doesNotMatch(el.innerHTML, /[\u2013\u2014]/);
  // Without an amount the page asks for one, and the picks are still there.
  const semValor = { innerHTML: '' };
  renderReco(semValor, recoVM(C, M, S, inst, RB, UI0, TODAY));
  assert.match(semValor.innerHTML, /<form id="rcForm">/);
  assert.doesNotMatch(semValor.innerHTML.split('<section class="mais"')[0], /<table/);
  assert.match(semValor.innerHTML, /id="recomendacoes-etf"/);
});

test('a missing base draws its message and the scenarios all the same, with the plan\'s ETF', () => {
  const empty = { innerHTML: '' };
  renderReco(empty, recoVM(C, M, S, inst, { raw: null, base: null, fonte: '' }, { ...UI0, txt: '50000', valor: 50000 }, TODAY));
  assert.match(empty.innerHTML, /A base de ETF ainda não chegou do servidor da página/);
  assert.match(empty.innerHTML, /Até lá, os cenários usam os ETF do teu plano e a lista pública de ETF\./);
  assert.match(empty.innerHTML, /<b>EXUS<\/b> Xtrackers MSCI World ex USA UCITS ETF 1C/);
  assert.match(empty.innerHTML, /ISIN <span class="n" data-nomask>IE0006WW1TQ4<\/span> · novo na carteira/);
  assert.deepEqual([...empty.innerHTML.matchAll(/<details class="mt" id="recomendacoes-(\w+)"/g)].map((x) => x[1]), ['cenarios', 'produtos', 'antes', 'outros']);
  const semPerfil = { innerHTML: '' }, { perfil, filtros, ...s0 } = S;
  renderReco(semPerfil, recoVM(C, M, s0, inst, RB, UI0, TODAY));
  assert.match(semPerfil.innerHTML, /Falta o teu perfil para dividir o dinheiro em cenários/);
  assert.doesNotMatch(semPerfil.innerHTML, /id="rcForm"/);
});

test('the filters are checked', () => {
  assert.deepEqual(check({ filtros: { terMax: 0.3, aumMin: 500, anosMin: 3, acumulacao: true, domicilios: ['IE'] } }), []);
  assert.equal(check({ filtros: { terMax: 0.3, aumMin: 0, anosMin: 3, acumulacao: true, domicilios: [] } }).length, 1);
  assert.equal(check({ filtros: { terMax: 0.3, aumMin: 500, anosMin: 3, acumulacao: true, domicilios: ['Irlanda'] } }).length, 1);
  assert.equal(check({ filtros: { terMax: 0.3, terRisco: -1, aumMin: 500, anosMin: 3, acumulacao: true, domicilios: [] } }).length, 1);
});
