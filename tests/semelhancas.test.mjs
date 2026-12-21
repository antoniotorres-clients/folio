// The Semelhanças tab (site/js/semelhancas.js): what the equity ETFs have in common, by the regions of each kind of
// index, and what selling one into another costs and gives. On the fictional demo portfolio and on lots made by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, fmt, sg, dt, excl, addY, IRS } from '../site/js/engine.js';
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

test('the demo: three pairs, the most alike first, the plan\'s equity ETF as the one to join into, and the decision first', () => {
  const v = semVM(C, M, S, inst, null, null, UI);
  assert.equal(v.falta, '');
  assert.deepEqual(v.pares.map((p) => p.a + '+' + p.b), ['VWCE+IWDA', 'SXR8+IWDA', 'SXR8+VWCE']);
  assert.equal(v.pares[1].o, '70,8%');
  assert.equal(v.pares[0].st, 'quase o mesmo fundo');
  assert.equal(v.dest.isin, VWCE);
  assert.deepEqual(v.dests.map((d) => [d.tk, d.sel, d.plano]), [['SXR8', false, false], ['VWCE', true, true], ['IWDA', false, false]]);
  // The SXR8 (0,07%) into the VWCE (0,14%) is dearer; the IWDA (0,20%) saves too little to pay the tax.
  assert.deepEqual(v.linhas.map((l) => [l.tk, l.st, l.tone]), [['SXR8', 'mantém', ''], ['IWDA', 'mantém', '']]);
  assert.equal(v.decisao.tone, 'bad');
  assert.equal(v.decisao.frase, 'Não vendas para juntar no VWCE: mantém o SXR8 e o IWDA.');
  assert.equal(v.decisao.linhas[1], 'O VWCE é mais caro do que o SXR8; no IWDA a poupança não paga o imposto em 30 anos.');
  assert.equal(v.decisao.linhas[2], 'Ao fim de 10 anos, juntar face a manter, depois de IRS: ' + v.linhas.map((l) => l.tk + ' ' + l.delta + ' €').join('; ') + '.');
  assert.match(v.decisao.linhas[3], /^Para simplificar sem pagar IRS: deixa de reforçar o SXR8 e o IWDA e reforça só o VWCE\./);
  assert.equal(v.decisao.linhas.length, 4); // the plan's ETF is the one chosen: nothing to say of the plan
  assert.deepEqual(v.tiles.map((t) => t.fig), ['88%', fmt(v.linhas.reduce((a, l) => a + l.m.irs0, 0)) + ' €', sg(v.linhas.reduce((a, l) => a + l.m.poupTer, 0)) + ' €']);
  assert.match(v.umSo, /^Juntas, as tuas ações são \d+,\d% iguais a um só /);
  assert.equal(v.conjunto, ''); // two gains: the rows add up to the whole
});

test('the IRS of joining is the sale of every lot of the ETF today, as Fiscalidade counts it, and when it costs less', () => {
  const v = semVM(C, M, S, inst, null, null, UI);
  for (const l of v.linhas) {
    const p = C.posBy[l.x.isin];
    let tr = 0;
    p.lots.forEach((L) => { tr += (L.valor - L.custo) * (1 - excl(L.d, C.av)); });
    assert.equal(l.irs, fmt(Math.max(0, IRS * tr), 2));
    assert.equal(l.valor, fmt(p.valor, 2));
    // The days on which the sale alone costs less: each lower than today, and each the sale with the exclusion of that day.
    const q = v.quando.filter((x) => x.tk === l.tk);
    assert.deepEqual(q.map((x) => x.d), l.m.datas.slice(0, 2).map((x) => dt(x.d)));
    for (const x of l.m.datas.slice(0, 2)) {
      let t = 0;
      p.lots.forEach((L) => { t += (L.valor - L.custo) * (1 - excl(L.d, x.d)); });
      near(x.irs, Math.max(0, IRS * t));
      assert.ok(x.irs < l.m.irsSo);
    }
  }
  // The two together are the tile and the first line of the decision.
  const soma = v.linhas.reduce((a, l) => a + l.m.irs0, 0);
  assert.equal(v.tiles[1].fig, fmt(soma) + ' €');
  assert.ok(v.decisao.linhas[0].startsWith('Juntar hoje o SXR8 e o IWDA custa ' + fmt(soma, 2) + ' € de IRS e ainda sobe o TER em '));
  assert.equal(v.pagar, 'Uma venda em 2026 declara-se no IRS de 2026, até 30/06/2027 (o anexo está na Fiscalidade), e paga-se com a nota de cobrança, em regra até 31/08/2027. Na venda não há retenção.');
});

test('a dearer ETF to join into never pays, a cheaper one says from which year, and the visitor chooses both', () => {
  const v = semVM(C, M, S, inst, null, null, UI);
  const sx = v.linhas.find((l) => l.tk === 'SXR8'), iw = v.linhas.find((l) => l.tk === 'IWDA');
  assert.equal(sx.porque, 'o VWCE é mais caro do que o SXR8');
  assert.equal(sx.poupTone, 'bad');
  assert.ok(iw.m.poupTer > 0);
  near(iw.m.poupTer, iw.m.V * (0.20 - 0.14) / 100);
  assert.equal(iw.m.delta, iw.m.junta - iw.m.fica);
  assert.equal(iw.m.be, null);
  // Into the cheapest one, the S&P 500 at 0,07%, at 20 years.
  const w = semVM(C, M, S, inst, null, null, { dest: SXR8, anos: 20 });
  assert.equal(w.dest.isin, SXR8);
  assert.equal(w.anos, 20);
  assert.deepEqual(w.linhas.map((l) => l.tk), ['VWCE', 'IWDA']);
  assert.ok(w.linhas.every((l) => l.m.poupTer > 0));
  const wi = w.linhas.find((l) => l.tk === 'IWDA');
  assert.ok(wi.m.be > 20);
  assert.equal(wi.st, 'só a partir do ano ' + wi.m.be);
  assert.equal(wi.tone, 'warn');
  assert.equal(w.decisao.frase, 'A 20 anos, não vendas para juntar no SXR8: mantém o VWCE e o IWDA.');
  assert.equal(w.decisao.linhas[w.decisao.linhas.length - 1], 'O teu plano reforça o VWCE: juntar no SXR8 obriga a mudar o plano.');
  assert.equal(w.tiles[2].fig, sg(w.linhas.reduce((a, l) => a + l.m.poupTer, 0)) + ' €');
  assert.match(w.tiles[2].p, /É o que juntar poupa todos os anos\.$/);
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
  assert.ok(v.linhas.every((l) => l.delta === 'n/d' && l.m.be === null && l.st === 'falta o cenário'));
  assert.equal(v.decisao.tone, 'none');
  assert.equal(v.decisao.frase, 'Falta o cenário base para decidir se juntar compensa.');
  assert.ok(!v.decisao.linhas.some((t) => t.startsWith('Ao fim de')));
  const el = { innerHTML: '' };
  renderSem(el, v);
  assert.match(el.innerHTML, /falta o cenário base/);
  assert.match(el.innerHTML, /<a href="#perfil" data-setup="falta">/);
  const w = semVM(C, M, { ...S, plano: undefined }, inst, null, null, UI);
  assert.equal(w.dest.isin, IWDA); // the one the whole equity part is closest to
  assert.ok(!w.decisao.linhas.some((t) => /plano/.test(t)));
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
  assert.match(v.semTipo, /^IE00XXXXXXX1 fica fora da comparação/);
  assert.ok(!/peso dos EUA/.test(v.semTipo)); // nothing the visitor could indicate would classify it
  const lx = v.linhas.find((l) => l.tk === X);
  assert.equal(lx.st, 'por classificar');
  assert.equal(lx.tone, 'none');
  assert.ok(v.avisos.includes('IE00XXXXXXX1: sem o tipo de índice, a página não compara.'));
  assert.equal(v.decisao.frase, 'Não vendas para juntar no VWCE: mantém o SXR8 e o IWDA.'); // the unknown one is no part of it
  assert.match(v.umSo, /^Sem contar o IE00XXXXXXX1, as tuas ações são /);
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
  const c = semVM(calc(M, meu), M, S, meu, null, null, UI).linhas.find((l) => l.tk === 'IWDA');
  near(c.m.poupTer, c.m.V * (0.05 - 0.14) / 100);
  assert.equal(c.porque, 'o VWCE é mais caro do que o IWDA');
  assert.equal(fichas(calc(M, meu), M, meu, null).find((x) => x.isin === IWDA).ter, 0.05);
});

test('with the series of Histórico, the tip of each pair compares the indices behind the ETFs', () => {
  const N = 335, r = (a) => Array.from({ length: N }, (_, i) => Math.round((a + 0.02 * Math.sin(i)) * 1e5));
  const D = prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', h: Array.from({ length: N }, (_, i) => Math.round(7000 * Math.pow(1.002, i))), longo: [],
    r: { sp: r(0.009), aw: r(0.007), wd: r(0.008), eu: r(0.005), ca: Array(N).fill(100), ob: Array(N).fill(0) } });
  const v = semVM(C, M, S, inst, null, D, UI);
  const lin = (a, b) => Object.fromEntries(v.pares.find((p) => p.a === a && p.b === b).tip.lines.map((q) => [q[0], q[1]]));
  const sw = lin('SXR8', 'IWDA');
  assert.equal(sw['Correlação mensal desde 01/1999'], '1,00');
  assert.equal(sw['Períodos de 10 anos em que o S&P 500 rendeu mais'], '216 de 216');
  assert.match(sw['Retorno por ano'], /^S&P 500 \d+,\d% · MSCI World \d+,\d%$/);
  assert.equal(Object.keys(lin('VWCE', 'IWDA')).filter((k) => /^Correlação/.test(k)).length, 1);
  // Without the series, the tips hold the regions only; the decision is the same.
  const s = semVM(C, M, S, inst, null, null, UI);
  assert.ok(s.pares.every((p) => !p.tip.lines.some((q) => /^Correlação/.test(q[0]))));
  assert.deepEqual(s.decisao, v.decisao);
});

test('the page is drawn whole: the decision first, the choices as buttons, no stray value, no long dash', () => {
  const el = { innerHTML: '' };
  renderSem(el, semVM(C, M, S, inst, null, null, UI));
  const h = el.innerHTML;
  assert.match(h, /^<p class="hhead">[^]*?<div class="ess"><p class="verdict bad">Não vendas para juntar no VWCE: mantém o SXR8 e o IWDA\.<\/p><p class="hint">Para simplificar sem pagar IRS/);
  assert.deepEqual([...h.matchAll(/<summary><h3>([^<]+)<\/h3>/g)].map((x) => x[1]), ['O que se repete, par a par', 'Juntar no VWCE ou manter, ETF a ETF', 'Quando pagas, e quando custa menos']);
  const v = semVM(C, M, S, inst, null, null, UI); // every line of the decision is on the page once, in one level or the other
  for (const t of v.decisao.linhas) assert.equal(h.split('<p class="hint">' + t + '</p>').length, 2, t);
  const dias = v.quando.map((q) => q.d.split('/').reverse().join('-')).sort();
  assert.equal(v.proxima, dias[0].split('-').reverse().join('/'), 'the first date a rate comes down, whatever the ETF');
  assert.ok(h.indexOf('data-dest=') < h.indexOf('class="mais"'), 'the choices change the conclusion: they stay in sight');
  assert.equal([...h.matchAll(/data-dest="/g)].length, 3);
  assert.equal([...h.matchAll(/data-anos="/g)].length, ANOS.length);
  assert.match(h, /data-dest="IE00BK5BQT80" aria-pressed="true">VWCE \(plano\)</);
  assert.match(h, /data-anos="10" aria-pressed="true">/);
  assert.ok(!/NaN|undefined|Infinity|\bnull\b/.test(h));
  assert.ok(!/[\u2013\u2014]/.test(h));
  assert.match(h, /estimativa, não é aconselhamento financeiro/);
  // Every euro figure ends in "€", so the mask hides it.
  assert.ok(!/<td class="r[^"]*">[+-]?[\d.]+,\d\d<\/td>/.test(h));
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
  const c = calc(m, inst), s = { cenario: { acoes: 6.5, defensivo: 2 } };
  near(c.posBy[X].valor, 14104, 0.01);
  near(c.posBy[X].custo, 13785, 0.01);
  const v5 = semVM(c, m, s, inst, base, null, { dest: Y, anos: 5 });
  assert.equal(v5.linhas[0].st, 'só a partir do ano ' + be);
  assert.equal(v5.linhas[0].tone, 'warn');
  assert.equal(v5.linhas[0].deltaTone, 'ok');
  assert.equal(v5.decisao.frase, 'A 5 anos, não vendas para juntar no IE00YYYYYYY2: mantém o IE00XXXXXXX1.');
  assert.ok(v5.avisos.includes('IE00XXXXXXX1: ao fim de 5 anos juntar dá mais, mas volta a dar menos nos anos seguintes; só compensa de vez a partir do ano ' + be + '.'));
  assert.ok(!/menos -|mais -/.test(JSON.stringify(v5)));
  const v10 = semVM(c, m, s, inst, base, null, { dest: Y, anos: 10 });
  assert.equal(v10.linhas[0].st, 'junta');
  assert.equal(v10.linhas[0].tone, 'ok');
  assert.equal(v10.decisao.tone, 'ok');
  assert.equal(v10.decisao.frase, 'Junta o IE00XXXXXXX1 no IE00YYYYYYY2.');
  assert.equal(v10.decisao.linhas[1], 'No IE00XXXXXXX1 compensa a partir do ano ' + be + '.');
  assert.ok(!v10.decisao.linhas.some((t) => t.startsWith('Para simplificar'))); // nothing left to keep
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
  assert.ok(v.avisos.includes(l.tk + ': só 0,0% em comum com o SXR8. Juntar é trocar de exposição, não juntar fundos iguais: decide pelo teu perfil, não pelos custos.'));
  assert.equal(v.decisao.frase, 'Nada a juntar: os teus ETF de ações não se repetem.');
  assert.equal(v.decisao.tone, 'ok');
  assert.equal(v.tiles.length, 2); // nothing to join: what is in common, and the whole against one fund
  // Two funds much alike elsewhere, and none like the one chosen: the page says to choose another.
  const w = semVM(C, M, S, inst, null, null, { dest: SXR8, anos: 10 });
  assert.ok(w.linhas.every((x) => x.parecido)); // on the demo all three are alike: the case needs a fund apart
  const m3 = mk(av, [['2020-01-10', EM, 500, 5000], ['2021-01-10', SXR8, 50, 5000], ['2021-01-10', IWDA, 50, 5000]], { [EM]: 10.1, [SXR8]: 110, [IWDA]: 110 });
  const e = semVM(calc(m3, inst), m3, { cenario: { acoes: 7, defensivo: 2 } }, inst, null, null, { dest: EM, anos: 10 });
  assert.equal(e.decisao.frase, 'Nenhum dos outros ETF se parece com o ' + l.tk + ': escolhe abaixo outro ETF onde juntar.');
  assert.equal(e.decisao.tone, 'none');
});

test('a loss lowers the year\'s IRS only as far as the year has gains, and the rows are each sale alone', () => {
  const A = 'IE00B4L5Y983', B = 'IE00BFY0GT14', D = 'IE00B5BMR087', av = '2026-12-14'; // IWDA, SPPW, SXR8
  const m = mk(av, [['2026-01-10', A, 100, 10000], ['2026-01-10', B, 100, 10000], ['2026-01-10', D, 100, 10000]], { [A]: 110, [B]: 95, [D]: 100 });
  const c = calc(m, inst), s = { cenario: { acoes: 7, defensivo: 2 } };
  const v = semVM(c, m, s, inst, null, null, { dest: A, anos: 10 });
  const lb = v.linhas.find((l) => l.tk === 'SPPW');
  // No other sale in the year: the loss of the SPPW abates nothing by itself.
  assert.equal(lb.irs, '0,00');
  assert.ok(v.avisos.includes('SPPW: a menos-valia só abate mais-valias do mesmo ano; o resto só passa para os anos seguintes com englobamento.'));
  // Into the SXR8, the IWDA (a gain) and the SPPW (a loss) are sold in the same year: the tile nets them, the rows do not.
  const w = semVM(c, m, s, inst, null, null, { dest: D, anos: 10 });
  const ga = c.posBy[A].valor - c.posBy[A].custo, gb = c.posBy[B].valor - c.posBy[B].custo;
  assert.ok(ga > 0 && gb < 0);
  assert.equal(w.linhas.find((l) => l.tk === 'IWDA').irs, fmt(IRS * ga, 2));
  assert.equal(w.linhas.find((l) => l.tk === 'SPPW').irs, '0,00');
  assert.equal(w.tiles[1].fig, fmt(IRS * (ga + gb)) + ' €');
  assert.ok(w.decisao.linhas[0].startsWith('Juntar hoje o IWDA e o SPPW custa ' + fmt(IRS * (ga + gb), 2) + ' € de IRS'));
  assert.equal(w.conjunto, 'Cada linha é a venda desse ETF sozinha; vendidos no mesmo ano, o IWDA e o SPPW somam as mais e as menos-valias: ' + fmt(IRS * (ga + gb), 2) + ' € de IRS no conjunto.');
  // Sold together into the IWDA, the SPPW and the SXR8 are a loss: no IRS, and no day on which it costs less.
  const m4 = mk(av, [['2026-01-10', A, 100, 10000], ['2026-01-10', B, 100, 10000], ['2026-01-10', D, 100, 10000]], { [A]: 110, [B]: 95, [D]: 98 });
  const x = semVM(calc(m4, inst), m4, s, inst, null, null, { dest: A, anos: 10 });
  assert.ok(x.decisao.linhas[0].startsWith('Juntar hoje o SPPW e o SXR8 custa 0 € de IRS'));
  assert.equal(x.tiles[1].fig, '0 €');
  assert.deepEqual(x.quando, []);
  assert.equal(x.pagar, '');
});

test('a fund that distributes joined into one that accumulates: the tax on the dividends is said, not counted', () => {
  const X = 'IE00XXXXXXX1', av = '2026-12-14';
  const m = mk(av, [['2025-01-10', X, 100, 10000], ['2025-01-10', IWDA, 100, 10000]], { [X]: 110, [IWDA]: 100 }, { [X]: 'Some World UCITS ETF USD (Dist)' });
  const base = { etfs: [{ isin: X, foco: 'Ações, mundo desenvolvido', eua: 70, ter: 0.3 }] };
  const v = semVM(calc(m, inst), m, { cenario: { acoes: 7, defensivo: 2 } }, inst, base, null, { dest: IWDA, anos: 10 });
  assert.ok(v.avisos.includes('IE00XXXXXXX1: distribui dividendos e o IWDA acumula; deixas de pagar 28% de IRS sobre eles em cada ano. A conta não o inclui.'));
  const w = semVM(calc(m, inst), m, { cenario: { acoes: 7, defensivo: 2 } }, inst, base, null, { dest: X, anos: 10 });
  assert.ok(w.avisos.includes('IWDA: o IE00XXXXXXX1 distribui dividendos, que pagam 28% de IRS no ano em que chegam. A conta não o inclui.'));
});
