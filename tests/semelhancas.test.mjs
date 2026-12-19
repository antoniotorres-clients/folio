// The Semelhanças tab (site/js/semelhancas.js): what the equity ETFs have in common, by the regions of each kind of
// index, and what selling one into another costs and gives. On the fictional demo portfolio and on lots made by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, fmt, excl, addY, IRS } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { EQUITY } from '../site/js/instruments.js';
import { prepare } from '../site/js/historico.js';
import { universoDe, regioes, comum, nivel, fichas, fusao, semVM, renderSem, UNIVERSOS, ORDEM, MAX_ANOS, ANOS } from '../site/js/semelhancas.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({}), C = calc(M, inst);
const SXR8 = 'IE00B5BMR087', VWCE = 'IE00BK5BQT80', IWDA = 'IE00B4L5Y983';
const UI = { dest: null, anos: 10 };
const tot = (v) => Object.values(v).reduce((a, b) => a + b, 0);
// A portfolio made by hand: buys ([day, ISIN, units, amount with costs]) and today's prices, all fictional.
const mk = (av, buys, precos, nomes = {}) => ({ ref: av, nomes, mov: [], tx: buys.map(([d, isin, un, amt]) => ({ d, t: 'B', isin, un, amt, fee: 1, tax: 0 })), precos: Object.fromEntries(Object.entries(precos).map(([k, p]) => [k, { p, d: av, src: 'teste' }])) });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, a + ' is not ' + b);

test('every equity ETF of the public list has a kind of index and regions that add up to the fund', () => {
  for (const e of EQUITY) {
    const u = universoDe(e.foco);
    assert.ok(UNIVERSOS[u], e.tk + ': ' + e.foco);
    const v = regioes(u, e.eua, /inclui small caps|todas as dimensões/.test(e.foco));
    assert.ok(v, e.tk);
    // An index of US companies only leaves out the few that are not American; every other one adds up to 100.
    if (u === 'us') near(tot(v), e.eua); else near(tot(v), 100);
  }
  assert.equal(universoDe('Ações, EUA'), 'us');
  assert.equal(universoDe('Ações, mundo desenvolvido sem EUA'), 'xus');
  assert.equal(universoDe('Ações, mundo (desenvolvidos e emergentes)'), 'gl');
  assert.equal(universoDe('Ações, mercados emergentes (inclui small caps)'), 'em');
  assert.equal(universoDe('Ações, small caps da Europa'), 'sce');
  assert.equal(universoDe(''), null);
  for (const u of Object.values(UNIVERSOS)) if (Object.keys(u.resto).length) assert.equal(tot(u.resto), 100, u.nome);
});

test('a focus the page does not know is no kind of index: a sector, a single country, a note of its own', () => {
  for (const f of ['Ações, EUA, tecnologia', 'Ações, EUA (Nasdaq 100)', 'Ações, Japão', 'Ações, mundo desenvolvido (dividendos)', 'Ações, Europa, bancos', 'Ações', '', null, 'Obrigações, mundo']) assert.equal(universoDe(f), null, String(f));
  assert.equal(universoDe('Ações, EUA'), 'us');
  assert.equal(universoDe('Ações, mundo (desenvolvidos e emergentes)'), 'gl');
  assert.equal(universoDe('Ações, mercados emergentes (inclui small caps)'), 'em');
  assert.equal(universoDe('constructor'), null);
});

test('in common: the smaller weight of each region, the same both ways, all of a fund with itself, nothing across regions', () => {
  const v = (tk) => { const e = EQUITY.find((x) => x.tk === tk); return regioes(universoDe(e.foco), e.eua, /inclui small caps|todas as dimensões/.test(e.foco)); };
  near(comum(v('SXR8'), v('IWDA')).o, 70.81); // all the S&P 500 is in the MSCI World: its US weight
  near(comum(v('SXR8'), v('VWCE')).o, 60.33);
  near(comum(v('IWDA'), v('VWCE')).o, comum(v('VWCE'), v('IWDA')).o);
  near(comum(v('IWDA'), v('IWDA')).o, 100);
  assert.equal(comum(v('EUNK'), v('IS3N')).o, 0); // Europe and the emerging markets
  assert.equal(comum(v('SXR8'), v('EUNK')).o, 0);
  assert.equal(comum(v('IWDA'), v('IUSN')).o, 0); // large and mid caps against small caps
  assert.ok(comum(v('SPYI'), v('IUSN')).o > 5); // an index of every size holds the small caps too
  near(comum(v('EUNK'), v('EXUS')).o, 57);
  assert.equal(comum(v('IWDA'), null), null);
  assert.equal(regioes('dm', null, false), null); // an index with US companies needs their weight
  assert.deepEqual([null, 90, 60, 20, 5].map((o) => nivel(o).lab), ['por classificar', 'quase o mesmo fundo', 'muito parecidos', 'parecidos em parte', 'diferentes']);
});

test('the demo: three pairs, the most alike first, and the plan\'s equity ETF as the one to join into', () => {
  const v = semVM(C, M, S, inst, null, null, UI);
  assert.equal(v.falta, '');
  assert.deepEqual(v.pares.map((p) => p.a + '+' + p.b), ['VWCE+IWDA', 'SXR8+IWDA', 'SXR8+VWCE']);
  assert.equal(v.pares[1].o, '70,8%');
  assert.equal(v.pares[0].st, 'quase o mesmo fundo');
  assert.equal(v.dest.isin, VWCE);
  assert.deepEqual(v.dests.map((d) => [d.tk, d.sel, d.plano]), [['SXR8', false, false], ['VWCE', true, true], ['IWDA', false, false]]);
  assert.deepEqual(v.linhas.map((l) => l.tk), ['SXR8', 'IWDA']);
  assert.equal(v.regRows.length, 3);
  assert.equal(v.regTot.peso, '100%');
  assert.match(v.umSo, /^Juntas, as tuas ações são \d+,\d% iguais a um só /);
  assert.equal(v.resumo.length, 4);
  assert.equal(v.notas.length, 4);
  assert.equal(v.hist, null);
  assert.ok(v.semHist);
});

test('the IRS of joining is the sale of every lot of the ETF today, as Fiscalidade counts it', () => {
  const v = semVM(C, M, S, inst, null, null, UI);
  for (const l of v.linhas) {
    const p = C.posBy[l.x.isin];
    let tr = 0;
    p.lots.forEach((L) => { tr += (L.valor - L.custo) * (1 - excl(L.d, C.av)); });
    assert.equal(l.irs, fmt(Math.max(0, IRS * tr), 2));
    assert.equal(l.valor, fmt(p.valor, 2));
  }
  // The two together are the tile and the note.
  const soma = v.linhas.reduce((a, l) => a + l.m.irs0, 0);
  assert.equal(v.tiles[2].fig, fmt(soma) + ' €');
  assert.ok(v.notas[0][1].includes(fmt(soma, 2) + ' € de IRS'));
  assert.match(v.notas[0][1], /declaras a venda no IRS de 2026, até 30\/06\/2027 \(o anexo e o quadro estão na Fiscalidade\), e pagas com a nota de cobrança, em regra até 31\/08\/2027/);
});

test('a dearer ETF to join into never pays, a cheaper one says from which year, and the visitor chooses both', () => {
  const v = semVM(C, M, S, inst, null, null, UI);
  const sx = v.linhas.find((l) => l.tk === 'SXR8'), iw = v.linhas.find((l) => l.tk === 'IWDA');
  assert.equal(sx.st, 'não compensa'); // 0,07% into 0,14%
  assert.match(sx.txt, /^O VWCE não é mais barato/);
  assert.ok(iw.m.poupTer > 0);
  near(iw.m.poupTer, iw.m.V * (0.20 - 0.14) / 100);
  assert.equal(iw.m.delta, iw.m.junta - iw.m.fica);
  // Into the cheapest one, the S&P 500 at 0,07%.
  const w = semVM(C, M, S, inst, null, null, { dest: SXR8, anos: 20 });
  assert.equal(w.dest.isin, SXR8);
  assert.equal(w.anos, 20);
  assert.deepEqual(w.linhas.map((l) => l.tk), ['VWCE', 'IWDA']);
  assert.ok(w.linhas.every((l) => l.m.poupTer > 0));
  assert.match(w.notas[3][1], /O teu plano reforça as ações no VWCE: juntar no SXR8 é uma mudança ao plano/);
  // A horizon the page does not offer falls back to 10 years; an ETF that is not held, to the plan's.
  const z = semVM(C, M, S, inst, null, null, { dest: 'XX0000000000', anos: 7 });
  assert.equal(z.anos, 10);
  assert.equal(z.dest.isin, VWCE);
  assert.deepEqual(ANOS, [5, 10, 15, 20]);
});

test('fusao by hand: the tax of the sale, the year\'s other sales, and the dates on which it costs less', () => {
  const av = '2026-12-14';
  // One lot of three years: 10% of the gain is excluded.
  const l3 = [{ d: addY(av, -3), valor: 1500, custo: 1000 }];
  const a = fusao(l3, 0.20, 0.10, { av });
  near(a.irs0, 0.28 * 500 * 0.9);
  near(a.poupTer, 1500 * 0.10 / 100);
  assert.equal(a.delta, null); // no return, no projection
  assert.deepEqual(a.datas.map((x) => x.d), [addY(l3[0].d, 5), addY(l3[0].d, 8)]);
  near(a.datas[0].irs, 0.28 * 500 * 0.8);
  near(a.datas[1].irs, 0.28 * 500 * 0.7);
  assert.equal(a.curtos, 0);
  // A loss made earlier in the year lowers the tax the sale adds; a loss sold lowers the year's tax.
  near(fusao(l3, 0.20, 0.10, { av, trAno: -200 }).irs0, 0.28 * 250);
  const perda = [{ d: addY(av, 0, -30), valor: 800, custo: 1000 }];
  assert.equal(fusao(perda, 0.20, 0.10, { av }).irs0, 0);
  near(fusao(perda, 0.20, 0.10, { av, trAno: 500 }).irs0, -0.28 * 200);
  assert.equal(fusao(perda, 0.20, 0.10, { av }).curtos, 1);
  assert.equal(fusao(perda, 0.20, 0.10, { av }).ate365, addY(perda[0].d, 0, 365));
  assert.equal(fusao(l3, null, 0.10, { av, r: 7 }).dTer, null);
});

test('fusao by hand: keeping against joining at the horizon', () => {
  const av = '2026-12-14';
  // Bought today at cost, the same TER: joining only loses the two orders, so it never pays.
  const hoje = [{ d: av, valor: 10000, custo: 10000 }];
  const igual = fusao(hoje, 0.20, 0.20, { av, r: 5, anos: 10 });
  assert.equal(igual.irs0, 0);
  assert.equal(igual.be, null);
  const g = Math.pow(1.05, 10), fica = 10000 * g - 0.28 * (10000 * g - 10000) * 0.7;
  near(igual.fica, fica);
  const compra = 10000 - ORDEM, fim = (compra - ORDEM) * g;
  near(igual.junta, fim - 0.28 * (fim - compra) * 0.7);
  assert.ok(igual.delta < 0 && igual.delta > -5);
  // Without a gain and into an ETF half a point cheaper, it pays from the first year.
  const barato = fusao(hoje, 0.60, 0.10, { av, r: 5, anos: 10 });
  assert.equal(barato.be, 1);
  assert.ok(barato.delta > 0);
  // A large gain taxed today against a saving of 0,05 points a year: not in 30 years.
  const ganho = [{ d: addY(av, -1), valor: 20000, custo: 10000 }];
  const caro = fusao(ganho, 0.15, 0.10, { av, r: 5, anos: 10 });
  near(caro.irs0, 2800);
  assert.equal(caro.be, null);
  assert.ok(caro.delta < 0);
  assert.equal(MAX_ANOS, 30);
});

test('without the base scenario only today\'s figures; without the plan, the closest ETF', () => {
  const v = semVM(C, M, { ...S, cenario: undefined }, inst, null, null, UI);
  assert.equal(v.temCenario, false);
  assert.ok(v.linhas.every((l) => l.delta === 'n/d' && l.m.be === null));
  assert.equal(v.linhas.find((l) => l.tk === 'IWDA').st, 'falta o cenário');
  const el = { innerHTML: '' };
  renderSem(el, v);
  assert.match(el.innerHTML, /falta o cenário base/);
  const w = semVM(C, M, { ...S, plano: undefined }, inst, null, null, UI);
  assert.equal(w.dest.isin, IWDA); // the one the whole equity part is closest to
  assert.match(w.notas[3][1], /Sem plano definido/);
});

test('one equity ETF, or one the page does not know, is said and not guessed', () => {
  const m1 = { ...M, tx: M.tx.filter((t) => t.isin !== VWCE && t.isin !== IWDA) };
  const um = semVM(calc(m1, inst), m1, S, inst, null, null, UI);
  assert.match(um.falta, /^Só tens um ETF de ações \(SXR8\)/);
  const el = { innerHTML: '' };
  renderSem(el, um);
  assert.match(el.innerHTML, /class="empty"/);
  // An equity ETF outside the public list: its pairs are left unclassified, and the page says why.
  const X = 'IE00XXXXXXX1', m2 = JSON.parse(JSON.stringify(M));
  m2.tx.push({ d: m2.ref, t: 'B', isin: X, un: 10, amt: 1000, fee: 1, tax: 0 });
  m2.nomes[X] = 'Some Equity Fund';
  const v = semVM(calc(m2, inst), m2, S, inst, null, null, UI);
  assert.equal(v.pares.length, 6);
  assert.equal(v.pares.filter((p) => p.st === 'por classificar').length, 3);
  assert.equal(v.pares[v.pares.length - 1].o, 'n/d');
  assert.match(v.semTipo, /^IE00XXXXXXX1 fica fora da estimativa/);
  assert.ok(!/peso dos EUA/.test(v.semTipo)); // nothing the visitor could indicate would classify it
  const lx = v.linhas.find((l) => l.tk === X);
  assert.equal(lx.st, 'por classificar');
  assert.match(lx.txt, /Sem o TER dos dois ETF.*a página não estima quanto têm em comum\. A conta supõe que os dois rendem o mesmo antes de custos/);
  assert.match(v.umSo, /^Sem contar o IE00XXXXXXX1, as tuas ações são /);
  assert.match(v.tiles[1].p, /todas juntas \(sem o IE00XXXXXXX1\)/);
  // The kind of index is known and only the US weight is missing: the page says what to indicate.
  const semPeso = semVM(calc(m2, inst), m2, S, inst, { etfs: [{ isin: X, foco: 'Ações, mundo desenvolvido', eua: null, ter: 0.12 }] }, null, UI);
  assert.match(semPeso.semTipo, /Ao IE00XXXXXXX1 só falta o peso dos EUA: indica-o em Dados/);
  // A focus that is not a broad index is not taken for one.
  const setor = semVM(calc(m2, inst), m2, S, inst, { etfs: [{ isin: X, foco: 'Ações, EUA (Nasdaq 100)', eua: 100, ter: 0.3 }] }, null, UI);
  assert.equal(setor.pares.filter((q) => q.st === 'por classificar').length, 3);
  // The ETF base of Recomendações gives what the public list lacks.
  const base = { etfs: [{ isin: X, foco: 'Ações, Europa desenvolvida', eua: 0, ter: 0.12 }] };
  const b = semVM(calc(m2, inst), m2, S, inst, base, null, UI);
  assert.equal(b.semTipo, '');
  assert.ok(b.pares.every((p) => p.o !== 'n/d'));
  // The user's own correction of the cost is the one compared.
  const meu = makeInst({ [IWDA]: { ter: 0.05 } });
  const c = semVM(calc(M, meu), M, S, meu, null, null, UI);
  assert.equal(c.linhas.find((l) => l.tk === 'IWDA').ter, '0,05% para 0,14%');
  assert.equal(fichas(calc(M, meu), M, meu, null).find((x) => x.isin === IWDA).ter, 0.05);
});

test('with the series of Histórico, the indices behind the ETFs are compared', () => {
  const N = 335, r = (a) => Array.from({ length: N }, (_, i) => Math.round((a + 0.02 * Math.sin(i)) * 1e5));
  const D = prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', h: Array.from({ length: N }, (_, i) => Math.round(7000 * Math.pow(1.002, i))), longo: [],
    r: { sp: r(0.009), aw: r(0.007), wd: r(0.008), eu: r(0.005), ca: Array(N).fill(100), ob: Array(N).fill(0) } });
  const v = semVM(C, M, S, inst, null, D, UI);
  assert.equal(v.semHist, false);
  assert.equal(v.hist.desde, '01/1999');
  assert.deepEqual(v.hist.rows.map((h) => [h.nome, h.tks]), [['S&P 500', 'SXR8'], ['FTSE All-World', 'VWCE'], ['MSCI World', 'IWDA']]);
  assert.equal(v.hist.pares.length, 3);
  assert.match(v.hist.pares.join(' '), /S&P 500 e MSCI World: correlação mensal de 1,00; o S&P 500 rendeu mais em 216 dos 216 períodos de 10 anos\./);
  const el = { innerHTML: '' };
  renderSem(el, v);
  assert.match(el.innerHTML, /Os índices por trás, desde 01\/1999/);
});

test('the page is drawn whole: the choices as buttons, no stray value, no long dash', () => {
  const el = { innerHTML: '' };
  renderSem(el, semVM(C, M, S, inst, null, null, UI));
  const h = el.innerHTML;
  assert.equal([...h.matchAll(/data-dest="/g)].length, 3);
  assert.equal([...h.matchAll(/data-anos="/g)].length, ANOS.length);
  assert.match(h, /data-dest="IE00BK5BQT80" aria-pressed="true">VWCE \(plano\)</);
  assert.match(h, /data-anos="10" aria-pressed="true">/);
  assert.ok(!/NaN|undefined|Infinity|\bnull\b/.test(h));
  assert.ok(!/[\u2013\u2014]/.test(h));
  assert.match(h, /estimativa, não é aconselhamento financeiro/);
});

test('the year from which joining pays is the one after which it always does, and the horizon is said as it is', () => {
  // One lot of 2 years and 9 months: at 5 years the new lot reaches the 20% of the one kept, at 6 the one kept is at
  // 30% and the new one is not, at 8 both are.
  const av = '2026-12-14', lots = [{ d: '2024-03-10', custo: 13785, valor: 14104 }], o = { av, r: 6.5 };
  const d = (H) => fusao(lots, 0.53, 0.30, { ...o, anos: H }).delta;
  assert.ok(d(4) < 0 && d(5) > 0 && d(6) < 0 && d(8) > 0);
  for (let H = 8; H <= MAX_ANOS; H++) assert.ok(d(H) >= 0, 'year ' + H);
  const be = fusao(lots, 0.53, 0.30, o).be;
  assert.ok(be > 6 && be <= 8);
  assert.ok(d(be - 1) < 0);
  // On the page: 5 years is a year in which it pays, but not for good.
  const X = 'IE00XXXXXXX1', Y = 'IE00YYYYYYY2';
  const m = mk(av, [['2024-03-10', X, 100, 13785], ['2026-12-01', Y, 100, 10000]], { [X]: 141.04, [Y]: 100 }, { [X]: 'Fundo X', [Y]: 'Fundo Y' });
  const base = { etfs: [{ isin: X, foco: 'Ações, mundo desenvolvido', eua: 71, ter: 0.53 }, { isin: Y, foco: 'Ações, mundo desenvolvido', eua: 71, ter: 0.30 }] };
  const c = calc(m, inst);
  near(c.posBy[X].valor, 14104, 0.01);
  near(c.posBy[X].custo, 13785, 0.01);
  const v5 = semVM(c, m, { cenario: { acoes: 6.5, defensivo: 2 } }, inst, base, null, { dest: Y, anos: 5 }).linhas[0];
  assert.equal(v5.st, 'só a partir do ano ' + be);
  assert.equal(v5.tone, 'warn');
  assert.match(v5.txt, /juntar vale sempre mais do que manter: ao fim de 5 anos dá mais [\d.,]+ €, mas volta a dar menos nos anos seguintes\./);
  assert.ok(!/menos -|mais -/.test(v5.txt));
  const v10 = semVM(c, m, { cenario: { acoes: 6.5, defensivo: 2 } }, inst, base, null, { dest: Y, anos: 10 }).linhas[0];
  assert.equal(v10.st, 'compensa a partir do ano ' + be);
  const v4 = semVM(c, m, { cenario: { acoes: 6.5, defensivo: 2 } }, inst, base, null, { dest: Y, anos: 5 });
  assert.match(v4.resumo[2], /A 5 anos, não compensa\./);
});

test('funds that are not much alike get no verdict from the costs', () => {
  // Emerging markets at 0,18% into the S&P 500 at 0,07%: cheaper, and another exposure altogether.
  const EM = 'IE00BTJRMP35', av = '2026-12-14';
  const m = mk(av, [['2020-01-10', EM, 500, 5000], ['2021-01-10', SXR8, 50, 5000]], { [EM]: 10.1, [SXR8]: 110 });
  const c = calc(m, inst);
  assert.equal(c.pos.length, 2);
  const v = semVM(c, m, { cenario: { acoes: 7, defensivo: 2 } }, inst, null, null, { dest: SXR8, anos: 10 });
  const l = v.linhas[0];
  assert.equal(l.comum, '0,0%');
  assert.ok(l.m.poupTer > 0 && l.m.be !== null && l.m.be <= 10); // by the costs alone it would say that it pays
  assert.equal(l.st, 'outra exposição');
  assert.equal(l.tone, 'none');
  assert.match(l.txt, /Só 0,0% em comum com o SXR8: não é juntar dois fundos iguais, é trocar de exposição \(EUA nas ações de .* para .*\)\. A conta supõe que os dois rendem o mesmo antes de custos, o que só vale entre fundos parecidos: essa escolha é do teu perfil, não dos custos\.$/);
  assert.match(v.resumo[2], /^Impostos: nenhum dos outros ETF tem mais de 50% em comum com o SXR8/);
});

test('a loss lowers the year\'s IRS only as far as the year has gains, and the rows are each sale alone', () => {
  const A = 'IE00B4L5Y983', B = 'IE00BFY0GT14', D = 'IE00B5BMR087', av = '2026-12-14'; // IWDA, SPPW, SXR8
  const m = mk(av, [['2026-01-10', A, 100, 10000], ['2026-01-10', B, 100, 10000], ['2026-01-10', D, 100, 10000]], { [A]: 110, [B]: 95, [D]: 100 });
  const c = calc(m, inst), s = { cenario: { acoes: 7, defensivo: 2 } };
  const v = semVM(c, m, s, inst, null, null, { dest: A, anos: 10 });
  const lb = v.linhas.find((l) => l.tk === 'SPPW');
  // No other sale in the year: the loss of the SPPW abates nothing by itself.
  assert.equal(lb.irs, '0,00');
  assert.match(lb.txt, /sem IRS agora/);
  assert.match(lb.txt, /A menos-valia do SPPW só abate mais-valias de vendas do mesmo ano/);
  // Into the SXR8, the IWDA (a gain) and the SPPW (a loss) are sold in the same year: the tile nets them, the rows do not.
  const w = semVM(c, m, s, inst, null, null, { dest: D, anos: 10 });
  const ga = c.posBy[A].valor - c.posBy[A].custo, gb = c.posBy[B].valor - c.posBy[B].custo;
  assert.ok(ga > 0 && gb < 0);
  assert.equal(w.linhas.find((l) => l.tk === 'IWDA').irs, fmt(IRS * ga, 2));
  assert.equal(w.linhas.find((l) => l.tk === 'SPPW').irs, '0,00');
  assert.equal(w.tiles[2].fig, fmt(IRS * (ga + gb)) + ' €');
  // Sold together into the IWDA, the SPPW and the SXR8 are a loss: said as one, with no sign after the word.
  const x = semVM(calc(mk(av, [['2026-01-10', A, 100, 10000], ['2026-01-10', B, 100, 10000], ['2026-01-10', D, 100, 10000]], { [A]: 110, [B]: 95, [D]: 98 }), inst), m, s, inst, null, null, { dest: A, anos: 10 });
  assert.match(x.notas[0][1], /Vender hoje o SPPW e o SXR8 \(19\.300,00 €, menos-valia de 700,00 €\): sem IRS\./);
  assert.match(w.simNota, new RegExp('^Cada linha é a venda desse ETF sozinha \\(vendidos no mesmo ano, o IWDA e o SPPW somam as mais e as menos-valias com as do ano: ' + fmt(IRS * (ga + gb), 2).replace('.', '\\.') + ' € de IRS no conjunto\\)\\. Pressupostos'));
  // On the demo the rows add up to the tile, and the note says no more than that.
  assert.match(semVM(C, M, S, inst, null, null, UI).simNota, /^Cada linha é a venda desse ETF sozinha\. Pressupostos/);
});

test('a fund that distributes joined into one that accumulates: the tax on the dividends is said, not counted', () => {
  const X = 'IE00XXXXXXX1', av = '2026-12-14';
  const m = mk(av, [['2025-01-10', X, 100, 10000], ['2025-01-10', IWDA, 100, 10000]], { [X]: 110, [IWDA]: 100 }, { [X]: 'Some World UCITS ETF USD (Dist)' });
  const base = { etfs: [{ isin: X, foco: 'Ações, mundo desenvolvido', eua: 70, ter: 0.3 }] };
  const v = semVM(calc(m, inst), m, { cenario: { acoes: 7, defensivo: 2 } }, inst, base, null, { dest: IWDA, anos: 10 });
  assert.match(v.linhas[0].txt, /O IE00XXXXXXX1 distribui dividendos e o IWDA acumula: deixas de pagar 28% de IRS sobre os dividendos em cada ano, o que a conta não inclui\./);
  const w = semVM(calc(m, inst), m, { cenario: { acoes: 7, defensivo: 2 } }, inst, base, null, { dest: X, anos: 10 });
  assert.match(w.linhas[0].txt, /O IE00XXXXXXX1 distribui dividendos e o IWDA acumula: os dividendos pagam 28% de IRS no ano em que chegam/);
});
