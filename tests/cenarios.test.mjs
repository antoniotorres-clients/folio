// The three scenarios of Recomendações and the two bolder ones (site/js/cenarios.js) on the fictional demo portfolio: the weights each one
// looks for, the split against Plano's one-off reinforcement and the engine, the limits that are the user's (the drop
// accepted, the horizon, the emergency fund, the ETF filters), the product of each buy, each scenario on a fictional
// history, the entry in parts and what is recorded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check } from '../site/js/settings.js';
import { NIVEIS } from '../site/js/sugestao.js';
import { pontualVM, PEQUENA } from '../site/js/pontual.js';
import { prepare, stats } from '../site/js/historico.js';
import { EQUITY } from '../site/js/instruments.js';
import { CENARIOS, MAIS, FASEAR, EUA_MUNDO, piorQueda, acoesDaQueda, alvosDe, cenario, cenariosVM, renderCenarios, factos, filtra, daLista, lePergunta, GARANTIA, duasQuedas, usVisto } from '../site/js/cenarios.js';

const D = '2026-12-21', inst = makeInst({}), { model: M, settings: S } = demoModel(new Date(D + 'T12:00:00Z')), C = calc(M, inst);
const LARGO = { ...S, risco: { min: 25, max: 40 } }; // a drop accepted that leaves room above the profile's target
const ver = (X, s = S, o = {}) => cenariosVM(C, M, s, inst, null, { txt: X === null ? '' : String(X), valor: X, sat: true, ...o }, D);
const soma = (c) => Object.values(c.v).reduce((a, b) => a + b, 0);
// A fictional analysis of an ETF base: one pick for each category, none of them held.
const fundo = (isin, tk, cat, foco, o = {}) => ({ isin, tk, nome: 'Fundo ' + tk, cat, foco, ter: 0.2, aum: 2000, inicio: '2015-01-01', dom: 'IE', acc: true, repl: 'Física (integral)', eua: 0, r1: 10, r3: 40, r5: 60, v1: 13, v3: 14, v5: 15, m3: -18, m5: -20, mmax: -30, desde: null, ...o });
const ITEMS = [fundo('IE0000000AB2', 'NUC1', 'nucleo', 'Ações, mundo', { eua: 60 }), fundo('IE0000000AE5', 'DIV1', 'diversificar', 'Ações, Europa desenvolvida'), fundo('IE0000000AG7', 'DEG1', 'degrau', 'Ações, mercados emergentes', { v5: 19 })];
const AN = { items: ITEMS, picks: ITEMS.map((best) => ({ best })) };
const comBase = (X, s = S, o = {}, O = {}) => cenariosVM(C, M, s, inst, AN, { txt: String(X), valor: X, sat: true, ...o }, D, O);
// A fictional history of the shape of Histórico's: 335 months from 01/1999, shares +1% a month with a 40% fall over
// 2008 (Europe nine tenths of it), the overnight rate +0,1% a month, prices +0,2% a month.
const NM = 335, eqR = Array.from({ length: NM }, (_, i) => (i >= 108 && i < 120 ? -0.0417 : 0.01)), int = (a) => a.map((x) => Math.round(x * 1e5));
const HD = () => prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(eqR), aw: int(eqR), wd: int(eqR), eu: int(eqR.map((x) => x * 0.9)), ca: int(Array(NM).fill(0.001)), ob: int(Array(NM).fill(0)) },
  h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.002, i))), longo: [['VWCE', 'FTSE All-World', '02/1994', '7,00%', '14,00%', '-50,0%', '2008: -38,0%', '2002: -30,0%']] });

test('the worst drop is read between the model profiles, both ways', () => {
  for (const n of NIVEIS) { assert.equal(piorQueda(n.a[0]), n.queda); assert.equal(acoesDaQueda(n.queda), n.a[0]); }
  assert.equal(piorQueda(0), 0);
  assert.equal(piorQueda(50), 26); // halfway between 40% (-20) and 60% (-32)
  assert.equal(piorQueda(100), 56); // past the last profile, on the same slope
  assert.equal(acoesDaQueda(100), 100);
  for (let w = 1; w <= 100; w++) { assert.ok(piorQueda(w) > piorQueda(w - 1)); assert.ok(Math.abs(acoesDaQueda(piorQueda(w)) - w) < 1e-9); }
});

test('each scenario looks for weights inside the bands, and the drop accepted holds the shares', () => {
  const pf = S.perfil;
  assert.deepEqual(alvosDe(pf, 'prudente'), [50, 35, 15]);
  assert.deepEqual(alvosDe(pf, 'moderado'), [55, 30, 15]);
  assert.deepEqual(alvosDe(pf, 'dinamico'), [57.5, 27.5, 15]);
  assert.deepEqual(alvosDe(pf, 'prudente', 40), [45, 40, 15], 'down to the minimum of the band, no further');
  assert.deepEqual(alvosDe(pf, 'dinamico', 40), [55, 30, 15], 'never under the target');
  assert.deepEqual(alvosDe(pf, 'dinamico', 56), [56, 29, 15]);
  for (const n of NIVEIS) {
    const p = { acoes: { alvo: n.a[0], min: n.a[1], max: n.a[2] }, defensivo: { alvo: n.d[0], min: n.d[1], max: n.d[2] }, liquidez: { alvo: n.l[0], min: n.l[1], max: n.l[2] } };
    for (const c of CENARIOS.concat(MAIS)) for (const teto of [Infinity, 30]) {
      const t = alvosDe(p, c.k, teto);
      assert.ok(Math.abs(t[0] + t[1] + t[2] - 100) < 1e-9);
      [p.acoes, p.defensivo, p.liquidez].forEach((b, i) => assert.ok(t[i] >= b.min - 1e-9 && t[i] <= b.max + 1e-9, `${n.nome} ${c.k} ${i}: ${t[i]}`));
    }
  }
});

test('the moderate scenario is Plano\'s one-off reinforcement, and every euro of every scenario has a place', () => {
  for (const [X, naConta] of [[500, false], [5000, false], [10000, false], [50000, false], [3000, true], [6000, true]]) {
    const v = ver(X, S, naConta ? { valor: 0, conta: X } : {}), p = pontualVM(C, M, S, inst, { txt: String(X), valor: X, naConta }), mod = v.cols[1];
    assert.deepEqual([mod.G, mod.v.def, mod.v.conta], p.linhas.map((l) => l.v), `${X}`);
    for (const c of v.cols) { assert.ok(Math.abs(soma(c) - X) < 0.005, `${X} ${c.k}`); assert.ok(Object.values(c.v).every((x) => x >= 0)); }
    assert.ok(v.cols[0].G <= v.cols[1].G && v.cols[1].G <= v.cols[2].G, 'shares grow from the prudent to the bolder');
  }
});

test('the weights after are the ones the engine gives for the recorded buys', () => {
  for (const X of [5000, 20000, 50000]) {
    const v = ver(X), c = v.cols[0], r = v.registos[0];
    const tx = r.lista.flatMap((q) => Object.entries(q.compras).map(([isin, amt]) => ({ d: D, t: 'B', isin, un: (amt - 1) / C.posBy[isin].preco, amt, fee: 1, tax: 0 })));
    const c2 = calc({ ...M, ref: D > M.ref ? D : M.ref, mov: [...M.mov, { d: D, t: 'DEP', v: X }], tx: [...M.tx, ...tx] }, inst);
    [c2.AC, c2.DV, c2.CASH].forEach((x, i) => assert.ok(Math.abs(x / c2.T * 100 - c.w[i]) < 0.01, `${X} ${i}: ${c.w[i]}`));
    assert.equal(r.lista.reduce((a, q) => a + q.v, 0), c.G + c.v.def);
  }
});

test('the demo: the drop accepted is under the profile\'s target, so nothing goes above it and it is said', () => {
  const v = ver(50000), [pru, mod, arr] = v.cols;
  assert.deepEqual([pru.t[0], mod.t[0], arr.t[0]], [45, 55, 55]);
  assert.deepEqual([pru.teto, mod.teto, arr.teto], ['queda', '', 'queda']);
  assert.equal(arr.v.sat, 0);
  assert.equal(arr.nao.sat, 'queda');
  assert.equal(v.satLigavel, false);
  assert.ok(v.cols.every((c) => c.queda.tone === 'bad'));
  assert.equal(v.frase.tone, 'warn');
  assert.equal(v.frase.t, 'Com 50.000 €, o cenário moderado, o que segue os alvos do teu perfil, compra 19.701 € de VWCE, 4.925 € de EXUS e 18.194 € de XEON e deixa 7.180 € na conta. O prudente compra menos 8.987 € de ações. Nenhum dos três cabe nos 22% de queda que aceitas: até o prudente, o de menos ações, teria caído cerca de 23,0% na pior queda desde 1999. Pelas carteiras-modelo, só com cerca de 43% de ações é que cabia, e a tua banda começa em 45%. Decide primeiro, no Perfil, se aceitas mais queda ou se queres menos ações.');
  // The words under each name are true for the amounts shown: the bold scenario has no more shares than the target here.
  assert.deepEqual(v.cols.map((c) => c.lema), ['menos ações do que o alvo', 'os alvos do teu perfil', 'as ações do alvo, entrada de uma vez']);
  assert.match(v.antes.find((x) => x.k === 'risco').t, /^Depois das compras do moderado, o cenário que segue os alvos do teu perfil, a carteira fica com 55,0% de ações e teria caído cerca de 29,0% .* Nenhum dos três cenários cabe nesse limite\./);
  assert.equal(v.antes.find((x) => x.k === 'risco').tone, 'warn');
  assert.equal(v.agir, 2);
  // With 5.000 €, shares already weigh more than any scenario looks for.
  assert.match(ver(5000).frase.t, /Nenhum dos três compra ações/);
});

test('with room in the drop accepted, the bolder scenario takes more shares, a riskier part and the satellite', () => {
  const v = comBase(50000, LARGO), [pru, mod, arr] = v.cols;
  assert.deepEqual([pru.t[0], mod.t[0], arr.t[0]], [50, 55, 57.5]);
  assert.ok(pru.G < mod.G && mod.G < arr.G);
  assert.deepEqual([pru.v.div, pru.v.deg, pru.v.sat], [0, 0, 0], 'the prudent one buys the global base only');
  assert.equal(mod.v.div, Math.round(0.2 * mod.G));
  assert.deepEqual([mod.v.deg, mod.v.sat], [0, 0]);
  assert.equal(arr.v.deg, Math.round(0.2 * arr.G));
  assert.equal(arr.v.sat, Math.round(0.05 * arr.G));
  assert.ok(arr.v.sat <= 0.05 * arr.G + 0.5);
  // Diversifying stops where the shares have as much of the US as a world index.
  assert.ok(Math.abs(arr.eua - EUA_MUNDO) < 0.05 && arr.v.div < 0.25 * arr.G, `${arr.eua}`);
  assert.ok(mod.eua > EUA_MUNDO && mod.eua < C.usac / C.AC * 100);
  assert.ok(v.cols.every((c) => c.queda.tone === 'warn' && c.queda.pct <= 40));
  assert.equal(v.frase.tone, 'ok');
  assert.equal(v.satLigavel, true);
  assert.deepEqual(v.linhas.map((l) => l.k), ['nuc', 'div', 'deg', 'sat', 'def', 'conta']);
  assert.deepEqual(v.linhas.map((l) => l.onde), ['VWCE', 'DIV1', 'DEG1', 'Bitcoin, na app da Trade Republic (opcional)', 'XEON', 'fica na conta']);
  // The satellite counts as lost whole in the drop.
  const sem = comBase(50000, LARGO, { sat: false }).cols[2];
  assert.equal(sem.v.sat, 0);
  assert.equal(sem.G, arr.G);
  assert.equal(sem.nao.sat, 'desligado');
  assert.ok(arr.queda.eur > sem.queda.eur);
  assert.equal(comBase(50000, LARGO, { sat: false }).satLigavel, true, 'the switch stays to bring it back');
});

test('the satellite and the extra shares need the user\'s own limits', () => {
  const sat = (s) => comBase(50000, s).cols[2];
  const { risco, ...semRisco } = S;
  assert.equal(sat(semRisco).nao.sat, 'risco');
  assert.equal(sat(semRisco).queda.tone, 'none');
  const curto = sat({ ...LARGO, sobre: { ...S.sobre, prazo: 'p5' } });
  assert.equal(curto.nao.sat, 'prazo');
  assert.equal(curto.t[0], 55, 'with a short horizon, no more shares than the target');
  assert.equal(curto.teto, 'prazo');
  const { fundo, ...semFundo } = LARGO;
  assert.equal(sat(semFundo).nao.sat, 'semfundo');
  // A fund the account cannot fill even with the amount: 60.000 € needed in the account.
  const falta = comBase(50000, { ...LARGO, fora: [], fundo: { despesas: 10000, meses: 6 } });
  assert.equal(falta.cols[2].nao.sat, 'fundo');
  assert.ok(falta.cols.every((c) => c.G === 0 && c.v.def === 0 && c.v.conta === 50000), 'the fund comes first in the three');
  assert.equal(falta.antes.find((x) => x.k === 'fundo').tone, 'warn');
  assert.equal(sat({ ...LARGO, risco: { min: 20, max: 30 } }).nao.sat, 'queda');
  assert.equal(ver(50000, { ...LARGO, fora: [{ nome: 'Crédito', tipo: 'divida', v: 4000 }] }).antes.find((x) => x.k === 'dividas').tone, 'warn');
});

test('share buys go in by parts only when they weigh in the portfolio, never in parts too small', () => {
  const v = comBase(50000, LARGO), [pru, mod, arr] = v.cols;
  assert.deepEqual([pru.n, mod.n, arr.n], [6, 3, 1]);
  assert.equal(Math.round(pru.parte * pru.n), pru.Ge);
  const peq = comBase(12000, LARGO).cols;
  for (const c of peq) assert.ok(c.n === 1 || c.Ge > FASEAR / 100 * (C.T + 12000), `${c.k}: ${c.n}`);
  for (const X of [9000, 14000, 20000, 30000]) for (const c of comBase(X, LARGO).cols) {
    const etfs = [c.v.nuc, c.v.div, c.v.deg].filter((x) => x > 0);
    etfs.forEach((x) => assert.ok(x >= PEQUENA && x / c.n >= PEQUENA, `${X} ${c.k}: ${x} in ${c.n}`));
  }
});

test('what is said without a profile, without an amount, and with an amount that cannot be', () => {
  const { perfil, ...semPerfil } = S, v0 = ver(null, semPerfil);
  assert.equal(v0.semPerfil, true);
  assert.match(v0.frase.t, /^Falta o teu perfil/);
  assert.equal(v0.cols, null);
  const v1 = ver(null);
  assert.match(v1.frase.t, /^Escreve quanto tens para investir: .* Dinheiro novo vai primeiro para o defensivo, a classe mais abaixo do alvo \(22,0% para um alvo de 30%\)\.$/);
  assert.equal(v1.cols, null);
  assert.equal(cenariosVM(C, M, S, inst, null, { txt: 'abc', valor: null, mau: 'novo', sat: true }, D).erro, 'Escreve um valor em euros em «Por depositar», ou deixa o campo vazio.');
  assert.match(ver(7000, S, { valor: 0, conta: 7000 }).erro, /^A conta só tem 6\.300,00 €/);
  assert.equal(ver(3000, S, { valor: 0, conta: 3000 }).cols[1].v.conta, 1243);
});

test('a scenario is recorded as one-off reinforcements, one a month, only with an ETF for every buy', () => {
  const v = comBase(50000, LARGO);
  assert.deepEqual(v.registos.map((r) => r.lista.length), [6, 3, 1]);
  const pru = v.registos[0], c = v.cols[0];
  assert.deepEqual(pru.lista.map((r) => r.d), ['2026-12-21', '2027-01-21', '2027-02-21', '2027-03-21', '2027-04-21', '2027-05-21']);
  assert.equal(pru.lista.reduce((a, r) => a + (r.compras[S.plano.acoesIsin] || 0), 0), c.v.nuc);
  assert.equal(pru.lista[0].compras[S.plano.defIsin], c.v.def);
  assert.ok(pru.lista.slice(1).every((r) => Object.keys(r.compras).length === 1));
  const arr = v.registos[2].lista[0];
  assert.deepEqual(Object.keys(arr.compras).sort(), ['IE0000000AE5', 'IE0000000AG7', S.plano.acoesIsin, S.plano.defIsin].sort());
  assert.equal(arr.v, v.cols[2].Ge + v.cols[2].v.def, 'the satellite is not a buy Folio follows');
  const S2 = { ...LARGO, pontuais: pru.lista };
  assert.deepEqual(check(S2), []);
  assert.deepEqual(comBase(50000, S2).registos.map((r) => r.feito), [true, false, false]);
  // Without the base the fund to diversify with is the public list's, and can be recorded. Without a plan, nothing is.
  const lista = ver(50000, LARGO);
  assert.deepEqual(lista.registos.map((r) => !!r), [true, true, true]);
  assert.ok(lista.registos[1].lista.every((r) => r.compras.IE0006WW1TQ4 > 0));
  const { plano, ...semPlano } = LARGO;
  assert.deepEqual(ver(50000, semPlano).registos, [null, null, null]);
});

test('one scenario alone, from its recipe', () => {
  const P = { V: [10000, 5000, 5000], X: 20000, pf: S.perfil, falta: 0, usac: 9000, R: { min: 30, max: 45 }, curto: false, satNao: '', us: { nuc: 0.6, div: 0, deg: null } };
  const arr = cenario(CENARIOS[2], P);
  assert.deepEqual(arr.t, [57.5, 27.5, 15]);
  assert.equal(arr.nao.deg, 'sem');
  assert.equal(arr.v.deg, 0);
  assert.equal(arr.v.sat, Math.round(0.05 * arr.G));
  assert.equal(arr.v.nuc + arr.v.div + arr.v.sat, arr.G);
  assert.equal(soma(arr), 20000);
  // Shares with no more of the US than a world index: nothing to diversify.
  const neutro = cenario(CENARIOS[1], { ...P, usac: 5000 });
  assert.equal(neutro.v.div, 0);
  assert.equal(neutro.nao.div, 'neutro');
});

test('the page parts: the question, one column a scenario, why, what to see first and the other investments', () => {
  const K = renderCenarios(comBase(50000, LARGO));
  assert.equal((K.topo.match(/<th scope="col">/g) || []).length, 4);
  assert.deepEqual([...K.topo.matchAll(/<th scope="row">([^<]+)</g)].map((x) => x[1]), ['Ações: base global', 'Ações: diversificar', 'Ações: mais risco', 'Satélite de alto risco', 'Defensivo', 'Conta', 'Ações depois', 'EUA nas ações', 'Pior queda desde 1999', 'Como entrar', 'Vais seguir um?']);
  assert.equal((K.topo.match(/data-rcreg="/g) || []).length, 3);
  assert.match(K.topo, /id="rcSat" aria-pressed="true"/);
  assert.match(K.topo, /<form id="rcForm">/);
  assert.match(K.topo, /data-rcv="50000" aria-pressed="true"/);
  assert.equal((K.porque.match(/<section>/g) || []).length, 5);
  assert.match(K.antes, /<ul class="cant">/);
  assert.match(K.outros, /Bitcoin, comprado na app da Trade Republic/);
  const vazio = renderCenarios(ver(null));
  assert.doesNotMatch(vazio.topo, /<table/);
  assert.match(vazio.porque, /Escreve um valor no topo da página/);
  const erro = renderCenarios(cenariosVM(C, M, S, inst, null, { txt: 'x', valor: null, mau: 'novo', sat: true }, D));
  assert.match(erro.topo, /id="rcAmt"[^>]*aria-describedby="rcErr" aria-invalid="true">/);
  const { perfil, ...semPerfil } = S;
  assert.equal(renderCenarios(ver(null, semPerfil)).topo, '');
  for (const h of [K, vazio]) assert.doesNotMatch(Object.values(h).join(''), /[\u2013\u2014]/);
});

test('what is known of a product, and the user\'s filters against it', () => {
  const F = S.filtros, vwce = factos('IE00BK5BQT80', inst('IE00BK5BQT80'), null, D);
  assert.deepEqual([vwce.tk, vwce.dom, vwce.acc, vwce.ter, vwce.aum, vwce.anos, vwce.origem, vwce.hist], ['VWCE', 'IE', true, 0.14, null, null, 'lista', null]);
  assert.deepEqual(filtra(vwce, F), { tone: 'none', t: 'cumpre o que a lista pública mostra; por confirmar: a dimensão e os anos de histórico', falha: [], falta: ['a dimensão', 'os anos de histórico'] });
  const b = factos('IE0000000AE5', inst('IE0000000AE5'), ITEMS[1], D);
  assert.deepEqual([b.tk, b.nome, b.origem, b.aum, Math.floor(b.anos), b.eua], ['DIV1', 'Fundo DIV1', 'base', 2000, 11, 0]);
  assert.deepEqual([b.hist.per, Math.round(b.hist.cagr * 10) / 10, b.hist.v, b.hist.m, b.hist.mmax, b.hist.desde], [5, 9.9, 15, -20, -30, '2015']);
  assert.equal(filtra(b, F).t, 'cumpre os teus filtros');
  const mau = { ...b, dom: 'DE', acc: false, ter: 0.4, aum: 100, anos: 1 };
  assert.equal(filtra(mau, F).t, 'fora dos teus filtros: domicílio na Alemanha, não é de acumulação, TER de 0,40%, acima de 0,25%, dimensão de 100 M€, abaixo de 300 M€ e menos de 3 anos de histórico');
  assert.equal(filtra(mau, F).tone, 'warn');
  assert.equal(filtra({ ...b, ter: 0.4 }, F, 0.45).tone, 'ok', 'the exception for the riskier category');
  assert.equal(filtra(b, null).t, 'filtros por definir em Dados');
  const outro = factos('FR0000000001', inst('FR0000000001', 'Fundo qualquer'), null, D);
  assert.deepEqual([outro.origem, outro.acc, outro.ter], ['extrato', null, null]);
  assert.match(filtra(outro, F).t, /^fora dos teus filtros: domicílio na França$/);
});

test('without the ETF base, the product of a part is the cheapest of the public list that fails no filter', () => {
  const F = S.filtros;
  assert.equal(daLista('div', F).tk, 'EXUS', 'the world without the US before Europe');
  assert.equal(daLista('div', { ...F, terMax: 0.12 }).tk, 'LYP6', 'then the cheapest fund of Europe');
  assert.equal(daLista('div', { ...F, terMax: 0.12, domicilios: ['IE'] }).tk, 'VWCG');
  assert.equal(daLista('div', { ...F, terMax: 0.05 }), null);
  assert.equal(daLista('nuc', F).tk, 'SPYY');
  assert.equal(daLista('nuc', F, ['IE00B44Z5B48']).tk, 'VWCE');
  assert.equal(daLista('def', F).isin.slice(0, 2), 'LU');
  assert.equal(daLista('def', { ...F, domicilios: ['IE'] }), null);
  assert.ok(daLista('div', null), 'without filters every fund of the focus may come');
  // Every fund the list can give passes what the list shows, whatever the filters.
  for (const terMax of [0.07, 0.15, 0.3]) for (const k of ['nuc', 'div']) { const e = daLista(k, { ...F, terMax }); if (e) assert.ok(e.ter <= terMax && e.politica === 'acumulacao' && /^(IE|LU)/.test(e.isin) && EQUITY.includes(e)); }
  // The demo, without the base: the plan's two funds and the list's fund to diversify with, each with its ISIN.
  const v = ver(50000);
  assert.deepEqual(v.produtos.map((q) => [q.k, q.tk, q.isin, q.estado]), [['nuc', 'VWCE', 'IE00BK5BQT80', 'já tens, é o do teu plano'], ['div', 'EXUS', 'IE0006WW1TQ4', 'novo na carteira'], ['def', 'XEON', 'LU0290358497', 'já tens, é o do teu plano']]);
  assert.deepEqual(v.produtos[1].carac, ['domicílio: Irlanda', 'acumulação', 'TER 0,15%', 'EUA 0,0%']);
  assert.ok(v.produtos.every((q) => q.filtros.tone === 'none' && q.origem === 'dados da lista pública' && q.hist === ''));
  // Without a plan the base and the defensive fund are the list's too; filters no fund passes leave the part out.
  const { plano, ...semPlano } = S, sp = ver(50000, semPlano);
  assert.deepEqual(sp.linhas.map((l) => l.onde).slice(0, 2), ['SPYY', 'EXUS']);
  assert.equal(sp.produtos.find((q) => q.k === 'nuc').estado, 'novo na carteira');
  const aperto = ver(50000, { ...S, filtros: { ...F, terMax: 0.05 } });
  assert.equal(aperto.cols[1].v.div, 0);
  assert.equal(aperto.cols[1].nao.div, 'sem');
  assert.equal(aperto.produtos[0].filtros.t, 'fora dos teus filtros: TER de 0,14%, acima de 0,05%', 'the plan\'s fund stays, with the warning');
});

test('with the ETF base, every product has its figures and the filters are checked whole', () => {
  const v = comBase(50000, LARGO, {}, { ds: { data: D, etfs: ITEMS } });
  assert.deepEqual(v.produtos.map((q) => q.tk), ['VWCE', 'DIV1', 'DEG1', 'XEON', 'Bitcoin']);
  const div = v.produtos[1];
  assert.deepEqual(div.carac, ['domicílio: Irlanda', 'acumulação', 'TER 0,20%', '2.000 M€', 'desde 2015', 'réplica física (integral)', 'EUA 0,0%']);
  assert.equal(div.hist, 'A 5 anos: +9,9% por ano, volatilidade de 15,0%, queda máxima de -20,0%. Pior queda desde 2015: -30,0%.');
  assert.deepEqual([div.filtros.tone, div.origem, div.papel], ['ok', 'dados da base de ETF', 'Ações: diversificar']);
  assert.deepEqual(v.produtos[4].v, [0, 0, v.cols[2].v.sat]);
  assert.equal(v.produtos[4].filtros.tone, 'warn');
  assert.match(v.frase.t, /compra 19\.701 € de VWCE, 4\.925 € de DIV1 e 18\.194 € de XEON e deixa 7\.180 € na conta/);
  assert.equal(v.porque[0].ordens, 'No primeiro mês: 3.358 € de VWCE e 22.687 € de XEON. Nos 5 meses seguintes: 3.355 € de VWCE por mês. Ficam na conta 7.180 €, mais o que espera pelas partes seguintes.');
  assert.match(v.porque[2].ordens, /^De uma vez: [\d.]+ € de VWCE, [\d.]+ € de DIV1, [\d.]+ € de DEG1 e [\d.]+ € de XEON\. Opcional: [\d.]+ € de Bitcoin\. Ficam na conta 7\.180 €\.$/);
});

test('with the series of Histórico, each scenario is measured on its own history', () => {
  const Hd = HD(), s = { ...LARGO, risco: { min: 25, max: 40, ano: 20 } }, v = comBase(50000, s, {}, { D: Hd }), [pru, mod, arr] = v.cols;
  assert.deepEqual(v.indic.map((r) => r.k), ['acoes', 'eua', 'retorno', 'queda', 'recupera', 'ano', 'entrada']);
  assert.equal(v.indic[2].nome, 'Retorno desde 1999');
  assert.match(v.chip, /^histórico de 01\/1999 a 11\/2026/);
  assert.ok(pru.hist.cagr < mod.hist.cagr && mod.hist.cagr < arr.hist.cagr, 'more shares earned more in this history');
  assert.ok(pru.hist.dd > mod.hist.dd && mod.hist.dd > arr.hist.dd, 'and fell more');
  assert.deepEqual([mod.hist.de, mod.hist.ate, mod.hist.ano], ['12/2007', '12/2008', 2008]);
  // The drop is the series' own, not the model profiles': the moderate scenario, by hand.
  const eur0 = {}, sK = { IE00B5BMR087: 'sp', IE00BK5BQT80: 'aw', IE00B4L5Y983: 'wd', LU0290358497: 'ca' };
  C.pos.forEach((q) => { eur0[sK[q.isin]] = (eur0[sK[q.isin]] || 0) + q.valor; });
  eur0.aw += mod.v.nuc; eur0.eu = mod.v.div; eur0.ca += mod.v.def + mod.dep[2];
  const t = Object.values(eur0).reduce((a, b) => a + b, 0), w = Object.fromEntries(Object.entries(eur0).map(([k, x]) => [k, x / t]));
  assert.ok(Math.abs(mod.queda.pct + stats(Hd, w).mdd.dd * 100) < 1e-9, `${mod.queda.pct}`);
  assert.ok(Math.abs(mod.queda.pct - piorQueda(mod.w[0])) > 1, 'far from the estimate, in this fictional history');
  // The satellite counts as lost on top of the history, and the worst year is held against the loss accepted in a year.
  assert.ok(arr.v.sat > 0 && arr.queda.pct > -arr.hist.dd);
  const ano = v.indic.find((r) => r.k === 'ano');
  assert.deepEqual(ano.cel.map((x) => x.chip.tone), [pru, mod, arr].map((c) => (-c.hist.anoR > 20.05 ? 'bad' : 'ok')));
  assert.equal(ano.sub, 'aceitas até 20%');
  const tip = v.indic.find((r) => r.k === 'queda').cel[2].tip;
  assert.match(tip.note, /Sem série própria: DIV1 \(usa o STOXX Europe 600\) e DEG1 \(usa o FTSE All-World\)\. O satélite não entra aqui\.$/);
  assert.match(v.porque[1].linhas.join(' '), /De 01\/1999 a 11\/2026, uma carteira assim rendeu \+\d,\d% por ano \(\+\d,\d% acima da inflação\); a pior queda foi de -\d+,\d%, de 12\/2007 a 12\/2008, e voltou ao pico \d anos? e \d+ mes(es)? depois dele; o pior ano foi 2008/);
  assert.equal(v.produtos[0].longo, 'O índice desde 02/1994: 7,00% por ano, pior queda de -50,0%.');
  // A limit this history breaks takes the satellite out, as the estimate would.
  assert.equal(comBase(50000, { ...LARGO, risco: { min: 10, max: 22 } }, {}, { D: Hd }).cols[2].nao.sat, 'queda');
  // Without the series, the rows of the history are not there.
  assert.deepEqual(comBase(50000, s).indic.map((r) => r.k), ['acoes', 'eua', 'queda', 'entrada']);
  assert.match(comBase(50000, s).chip, /^pior queda estimada/);
});

test('the products are drawn under the scenarios, with ISIN and filters, and one by one in a topic', () => {
  const K = renderCenarios(comBase(50000, LARGO, {}, { ds: { data: D, etfs: ITEMS }, D: HD() }));
  assert.equal((K.topo.match(/<li><p class="cp1">/g) || []).length, 5);
  assert.match(K.topo, /<b>VWCE<\/b> Vanguard FTSE All-World UCITS ETF \(USD\) Accumulating<\/p>/);
  assert.match(K.topo, /ISIN <span class="n" data-nomask>IE00BK5BQT80<\/span> · já tens, é o do teu plano/);
  assert.match(K.topo, /<b>Bitcoin<\/b> comprado na app da Trade Republic, opcional<\/p>.*?<span class="state warn">fora dos teus filtros: não é um ETF<\/span>/);
  assert.match(K.porque, /<b>As ordens\.<\/b> No primeiro mês: /);
  assert.equal((K.produtos.match(/<tr><td class="wrap">/g) || []).length, 5);
  assert.match(K.produtos, /A 5 anos: \+9,9% por ano/);
  assert.match(K.produtos, /Sem números deste fundo: só a base de ETF os tem\./);
  assert.match(renderCenarios(ver(null)).produtos, /Escreve um valor no topo da página/);
  assert.doesNotMatch(Object.values(K).join(''), /[\u2013\u2014]/);
});

test('the two amounts are read as typed: an empty field is zero, and the first that is not an amount is named', () => {
  assert.deepEqual(lePergunta({ txt: '75.000', txtConta: '8000' }), { valor: 75000, conta: 8000, mau: '' });
  assert.deepEqual(lePergunta({ txt: '', txtConta: ' ' }), { valor: null, conta: 0, mau: '' });
  assert.deepEqual(lePergunta({ txt: '', txtConta: '500,50' }), { valor: 0, conta: 500.5, mau: '' });
  for (const [k, q] of [['novo', { txt: 'x' }], ['conta', { txt: '1', txtConta: '-5' }], ['conta', { txtConta: '1e99' }]]) {
    const r = lePergunta(q);
    assert.deepEqual([r.valor, r.mau], [null, k]);
  }
  assert.match(ver(0).erro, /^Escreve quanto tens para investir/);
});

test('money still to come in and money in the account are divided together, and the account\'s buys first', () => {
  const v = ver(47000, S, { conta: 3000 }), so = ver(50000);
  assert.equal(v.valor, 50000);
  assert.match(v.frase.t, /^Com 50\.000 € \(47\.000 € por depositar e 3\.000 € na conta\)/);
  v.cols.forEach((c) => assert.ok(Math.abs(soma(c) - 50000) < 0.01));
  // The 3.000 € were in the portfolio already: the total after is that much smaller than with 50.000 € of new money.
  assert.ok(Math.abs(so.cols[1].T1 - v.cols[1].T1 - 3000) < 5);
  // The account without them is 3.300 €, and what it lacks for the emergency fund comes out of them first.
  const row = v.indic.find((r) => r.k === 'hoje');
  assert.equal(row.nome, 'Comprar já');
  assert.equal(so.indic.some((r) => r.k === 'hoje'), false, 'only with money in both places');
  // The demo has shares above every scenario's and the defensive class under it: the account's money buys the defensive ETF.
  const sem = { ...S, fundo: { ...S.fundo, despesas: 1 } }, w = ver(47000, sem, { conta: 3000 });
  assert.deepEqual(w.indic.find((r) => r.k === 'hoje').cel.map((x) => x.t), ['3.000 €', '3.000 €', '3.000 €']);
  assert.match(w.porque[2].ordens, /^Hoje, com o que já está na conta: 3\.000 € de XEON\. Quando os 47\.000 € entrarem: [\d.]+ € de XEON, [\d.]+ € de VWCE/);
  // The two parts of the first month add up to it.
  const n = (t) => Number(t.replace(/\./g, '')), [, a, b] = w.porque[2].ordens.match(/: ([\d.]+) € de XEON\. .*?: ([\d.]+) € de XEON/);
  assert.equal(n(a) + n(b), w.cols[2].v.def);
  // With shares further under what the scenario looks for than the defensive class, shares come first.
  const baixo = { ...sem, perfil: { acoes: { alvo: 80, min: 70, max: 90 }, defensivo: { alvo: 12, min: 5, max: 20 }, liquidez: { alvo: 8, min: 3, max: 13 } }, risco: { min: 35, max: 45 } };
  assert.match(ver(47000, baixo, { conta: 3000 }).porque[1].ordens, /^Hoje, com o que já está na conta: 3\.000 € de VWCE\./);
  // The records of the plan do not change with where the money is.
  assert.deepEqual(w.registos[2].lista[0].compras[S.plano.acoesIsin], w.cols[2].v.nuc);
});

test('more in the bank than the deposit guarantee covers is said, with the balance added', () => {
  const g = (v) => v.antes.find((x) => x.k === 'garantia');
  assert.equal(GARANTIA, 100000);
  assert.equal(g(ver(50000)), undefined);
  assert.equal(g(ver(90000, S, { conta: 3000 })), undefined, '6.300 + 90.000: the money in the account counts once');
  assert.match(g(ver(98000)).t, /^Quando os 98\.000 € entrarem, ficas com 104\.300 € em depósitos/);
});

test('recovery times that hardly differ come with the reason and the euros that do', () => {
  const v = comBase(50000, LARGO, {}, { D: HD() }), rec = v.cols.map((c) => c.hist.rec);
  assert.ok(Math.max(...rec) - Math.min(...rec) <= 18, `${rec}`);
  assert.match(v.notas[0], /^O tempo até recuperar muda pouco entre os cenários porque/);
  assert.match(renderCenarios(v).topo, /<p class="hint cnota">O tempo até recuperar muda pouco/);
  assert.deepEqual(ver(50000).notas, [], 'nothing to explain without the series');
});

// ---------- A plan whose equity ETF is not a fund of the whole world, a small drop accepted and two crises in a row ----------
const SP = 'IE00B5BMR087', EUA = { ...S, plano: { ...S.plano, acoesIsin: SP }, risco: { min: 6, max: 12 } };
// Shares fall from 08/2000 to 03/2003, rise for a time and fall again from 04/2007: the US series rises less in between.
const duas = (up) => Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 51 ? -0.0215 : i < 100 ? up : i < 121 ? -0.029 : 0.0105));
const HD2 = () => prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(duas(0.0088)), aw: int(duas(0.0125)), wd: int(duas(0.0088)), eu: int(duas(0.0125)), ca: int(Array(NM).fill(0.0022)), ob: int(Array(NM).fill(0)) },
  h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.0017, i))), longo: [] });
const UI2 = { txt: '60000', txtConta: '4000', valor: 60000, conta: 4000, sat: true };

test('a base that is not a world fund is not called global, and it is said before investing', () => {
  const v = cenariosVM(C, M, EUA, inst, AN, UI2, D), demo = comBase(50000);
  assert.deepEqual([v.linhas[0].nome, v.linhas[0].onde], ['Ações: ETF do plano', 'SXR8 · só EUA']);
  assert.deepEqual([demo.linhas[0].nome, demo.linhas[0].onde], ['Ações: base global', 'VWCE']);
  assert.equal(v.produtos[0].papel, 'Ações: ETF do plano');
  const a = v.antes.find((x) => x.k === 'base');
  assert.equal(a.tone, 'warn');
  assert.equal(a.t, 'O ETF de ações do teu plano (SXR8) segue só uma parte do mundo (EUA), com 97,4% em empresas dos EUA: não é uma base global. Os cenários compram-no porque é o teu plano, e juntam-lhe o que é preciso para o peso dos EUA nas tuas ações não subir. Trocar de base é uma mudança ao plano, que se faz em Dados.');
  // Before an amount is written nothing is promised about what the scenarios will do.
  assert.equal(ver(null, EUA).antes.find((x) => x.k === 'base').t, 'O ETF de ações do teu plano (SXR8) segue só uma parte do mundo (EUA), com 97,4% em empresas dos EUA: não é uma base global. Os cenários compram-no porque é o teu plano. Trocar de base é uma mudança ao plano, que se faz em Dados.');
  // A plan with no equity ETF written does not break the page.
  assert.doesNotThrow(() => cenariosVM(C, M, { ...S, plano: { ...S.plano, acoesIsin: undefined } }, inst, AN, UI2, D));
  assert.equal(demo.antes.some((x) => x.k === 'base'), false);
  assert.equal(ver(null, EUA).antes.some((x) => x.k === 'base'), true, 'said before any amount is written');
  v.porque.forEach((p) => assert.ok(p.linhas.includes('A base é o ETF de ações do teu plano (SXR8), de foco «EUA»: não é um fundo do mundo inteiro.')));
  assert.doesNotMatch(JSON.stringify(v.porque), /base global|o mais espalhado/);
  // The orders and the sentence keep the plain ticker.
  assert.match(v.frase.t, /compra [\d.]+ € de SXR8, /);
  // A plan in a fund of Europe is not a world base either, and has no US weight to speak of.
  const eu = ver(null, { ...S, plano: { ...S.plano, acoesIsin: 'LU0908500753' } }).antes.find((x) => x.k === 'base');
  assert.equal(eu.t, 'O ETF de ações do teu plano (LYP6) segue só uma parte do mundo (Europa): não é uma base global. Os cenários compram-no porque é o teu plano. Trocar de base é uma mudança ao plano, que se faz em Dados.');
  // A fund the public list does not know: nothing is claimed about it.
  const ZZ = 'IE0000000ZZ9', comZZ = { ...S, plano: { ...S.plano, acoesIsin: ZZ } };
  const novo = cenariosVM(C, M, comZZ, inst, null, UI2, D);
  assert.equal(novo.linhas[0].nome, 'Ações: ETF do plano');
  assert.equal(novo.antes.some((x) => x.k === 'base'), false);
  // The ETF base knows it: its focus counts, in the warning as in the row, and a focus the page cannot read claims nothing.
  const naBase = (foco) => cenariosVM(C, M, comZZ, inst, { items: ITEMS.concat(fundo(ZZ, 'ZZZ1', 'ref', foco, { eua: 99 })), picks: AN.picks }, UI2, D);
  const eua = naBase('Ações, EUA');
  assert.equal(eua.linhas[0].onde, 'ZZZ1 · só EUA');
  assert.match(eua.antes.find((x) => x.k === 'base').t, /^O ETF de ações do teu plano \(ZZZ1\) segue só uma parte do mundo \(EUA\), com 99,0% em empresas dos EUA: não é uma base global\./);
  const tema = naBase('Ações, EUA (Nasdaq 100)');
  assert.deepEqual([tema.linhas[0].nome, tema.linhas[0].onde, tema.antes.some((x) => x.k === 'base')], ['Ações: ETF do plano', 'ZZZ1', false]);
  assert.doesNotMatch(JSON.stringify(tema.porque), /base global|o mais espalhado/);
  assert.ok(tema.cols.every((c) => !c.sobe), 'and its US weight still counts');
  const mundo = naBase('Ações, mundo desenvolvido');
  assert.deepEqual([mundo.linhas[0].nome, mundo.antes.some((x) => x.k === 'base')], ['Ações: base global', false]);
});

test('no scenario raises the US weight of the shares above today\'s and the world\'s', () => {
  const v = cenariosVM(C, M, EUA, inst, AN, UI2, D), [pru, mod, arr] = v.cols, us0 = C.usac / C.AC * 100;
  assert.ok(us0 > EUA_MUNDO);
  // The prudent scenario has no diversifying part in its recipe, and still buys what keeps the US weight where it is.
  assert.deepEqual([pru.divPor, mod.divPor, arr.divPor], ['manter', 'manter', 'receita']);
  for (const c of [pru, mod]) {
    assert.ok(c.v.div > CENARIOS.find((x) => x.k === c.k).div * c.G, 'more than the recipe alone');
    assert.ok(c.euaSem > us0 + 5, 'the base alone would raise it');
    assert.ok(c.eua <= us0 + 1e-9 && c.eua > us0 - 0.05, `${c.k}: ${c.eua} against ${us0}`);
    assert.equal(c.sobe, false);
    assert.ok(Math.abs(soma(c) - 64000) < 0.01);
  }
  assert.ok(arr.eua < us0 - 5, 'the recipe of the bold scenario goes further, towards the world');
  assert.match(v.porque[0].linhas.join(' '), /vão para fora dos EUA \(DIV1: Europa desenvolvida\): sem esta parte, as tuas ações passavam de 75,6% para [\d,]+% em empresas dos EUA\. Assim ficam com 75,6%: este cenário não aumenta o peso dos EUA\./);
  assert.equal(v.indic.find((r) => r.k === 'eua').sub, 'hoje 75,6% · índice mundial 60,3%');
  assert.ok(v.indic.find((r) => r.k === 'eua').cel.every((x) => !x.chip));
  // With a world fund as the base the rule changes nothing: the demo's amounts are the ones of the recipe.
  const demo = comBase(50000);
  assert.deepEqual(demo.cols.map((c) => c.divPor), ['', 'receita', 'receita']);
  assert.equal(demo.cols[0].v.div, 0);
  // Shares with less of the US than the world: the base may take them up to the world's weight, no further.
  const pouco = cenario(CENARIOS[0], { V: [20000, 10000, 5000], X: 60000, pf: S.perfil, usac: 2000, us: { nuc: 0.9743, div: 0, deg: null } });
  // (a little under it here: the part grows to what each of the six months needs)
  assert.ok(pouco.eua <= EUA_MUNDO + 1e-9 && pouco.eua > EUA_MUNDO - 1.5, `${pouco.eua}`);
  assert.deepEqual([pouco.divPor, pouco.n, pouco.v.div >= 6 * PEQUENA], ['manter', 6, true]);
  // No fund to diversify with: the weight rises, and the page says so instead of hiding it.
  const semDiv = cenariosVM(C, M, EUA, inst, { items: ITEMS, picks: [{ best: ITEMS[0] }, { best: null }, { best: null }] }, UI2, D);
  assert.ok(semDiv.cols.every((c) => c.v.div === 0));
  assert.ok(semDiv.cols.every((c) => c.sobe));
  assert.deepEqual(semDiv.indic.find((r) => r.k === 'eua').cel.map((x) => x.chip && x.chip.t), ['sobe', 'sobe', 'sobe']);
  assert.match(semDiv.porque[0].linhas.join(' '), /As compras em SXR8 sobem o peso dos EUA nas tuas ações de 75,6% para [\d,]+%: não há um fundo sem EUA que passe os teus filtros para o evitar\./);
  assert.deepEqual(semDiv.cols.map((c) => c.sobePor), ['sem', 'sem', 'sem']);
  assert.match(semDiv.antes.find((x) => x.k === 'base').t, /Os cenários compram-no porque é o teu plano, e nos três cenários as compras sobem o peso dos EUA nas tuas ações \(linha «EUA nas ações»\)\. Trocar/);
  // The reasons a weight still rises, each with its own words: a part too small to buy, a fund with no less US.
  const P0 = { V: [50000, 20000, 10000], pf: S.perfil, usac: 37500 };
  const peq = cenario(CENARIOS[0], { ...P0, V: [20000, 30000, 30000], usac: 15000, X: 400, us: { nuc: 0.9743, div: 0, deg: null } });
  assert.deepEqual([peq.v.nuc > 0, peq.v.div, peq.sobe, peq.sobePor], [true, 0, true, 'pequena']);
  const igual = cenario(CENARIOS[1], { ...P0, V: [20000, 30000, 30000], usac: 15000, X: 30000, us: { nuc: 0.9743, div: 0.98, deg: null } });
  assert.deepEqual([igual.v.div, igual.sobe, igual.sobePor], [0, true, 'igual']);
  // Shares with less of the US than the world, or no shares at all: the words do not speak of a rise from today's.
  const menos = { ...M, tx: M.tx.filter((t) => t.isin !== 'IE00B5BMR087' && t.isin !== 'IE00B4L5Y983') }, inst40 = makeInst({ IE00BK5BQT80: { eua: 40 } }), Cm = calc(menos, inst40);
  if (Cm.AC > 0 && Cm.usac / Cm.AC * 100 < EUA_MUNDO) {
    const vv = cenariosVM(Cm, menos, EUA, inst40, AN, { txt: '60000', txtConta: '', valor: 60000, conta: 0, sat: true }, D);
    vv.cols.forEach((c) => assert.ok(c.eua <= EUA_MUNDO + 0.05, `${c.k} ${c.eua}`));
    assert.match(JSON.stringify(vv.porque), /sem esta parte, as tuas ações ficavam com [\d,]+% em empresas dos EUA, mais do que um índice mundial \(60,3%\)\. Assim ficam com [\d,]+%, sem passar de um índice mundial \(60,3%\)\./);
    assert.doesNotMatch(JSON.stringify(vv.porque), /não aumenta o peso|as tuas ações têm 40,0% em empresas dos EUA, mais do que/);
    // Whatever the amount, shares with less of the US than the world are never said to have more.
    for (let x = 5000; x <= 9000; x += 5) assert.doesNotMatch(JSON.stringify(cenariosVM(Cm, menos, EUA, inst40, AN, { txt: String(x), txtConta: '', valor: x, conta: 0, sat: true }, D).porque), /as tuas ações têm 40,0% em empresas dos EUA, mais do que/, String(x));
    assert.match(vv.antes.find((x) => x.k === 'base').t, /o que é preciso para as tuas ações não ficarem com mais EUA do que um índice mundial \(60,3%\)\./);
  } else assert.fail('the fictional case no longer has shares under the world\'s US weight');
});

test('two falls in a row are found between a peak and the month a portfolio is back at it', () => {
  //            peak  low        high (2% under)  second low      back
  const V = [100, 120, 90, 80, 100, 117.6, 100, 85, 95, 110, 121, 125];
  assert.deepEqual(duasQuedas(V, 1, 10), { h: 5, dist: 2.0000000000000018, queda: (1 - 85 / 117.6) * 100 });
  assert.equal(duasQuedas([100, 120, 90, 80, 100, 121, 100], 1, 5), null, 'back at the peak before the next fall');
  assert.equal(duasQuedas([100, 120, 100, 95, 99, 93, 100, 121], 1, 7), null, 'a rally that recovers less than half of the fall');
  assert.equal(duasQuedas([100, 120, 90, 80, 100, 117, 110, 121], 1, 7), null, 'a dip of less than 10% on the way up');
  // Never back: searched to the last month.
  assert.equal(duasQuedas([100, 120, 80, 115, 90, 95], 1, 5).h, 3);
  // The nearest high to the peak is the one given.
  assert.equal(duasQuedas([100, 120, 80, 105, 90, 118, 100, 121], 1, 7).h, 5);
});

test('a scenario caught by a second fall just under its peak says so, with the dates', () => {
  const v = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: HD2() }), [pru, mod, arr] = v.cols;
  // The moderate one was 0,4% under its peak when shares fell again; the other two had just made it back.
  assert.deepEqual([pru.hist.seg, arr.hist.seg], [null, null]);
  assert.deepEqual([mod.hist.de, mod.hist.volta, mod.hist.seg.alto], ['08/2000', '09/2012', '04/2007']);
  assert.ok(mod.hist.seg.dist < 0.5 && mod.hist.seg.queda > 20, JSON.stringify(mod.hist.seg));
  assert.ok(mod.hist.rec > pru.hist.rec + 60 && mod.hist.rec > arr.hist.rec + 60);
  const row = v.indic.find((r) => r.k === 'recupera');
  assert.deepEqual(row.cel.map((x) => [x.t, x.sub, x.chip && x.chip.t]), [['6 anos e 3 meses', 'de 08/2000 a 11/2006', null], ['12 anos e 1 mês', 'de 08/2000 a 09/2012', 'duas quedas seguidas'], ['6 anos e 7 meses', 'de 08/2000 a 03/2007', null]]);
  assert.equal(v.notas[0], 'O moderado estava a 0,4% do pico de 08/2000 em 04/2007, quando veio outra queda, de 25,5%: só voltou a esse pico em 09/2012, 12 anos e 1 mês depois. O prudente e o dinâmico já tinham voltado ao pico nessa altura: a diferença no tempo até recuperar vem dessa segunda queda.');
  assert.match(v.porque[1].linhas.join(' '), /Duas quedas seguidas: em 04\/2007 a carteira estava a 0,4% do pico de 08\/2000 quando caiu outra vez, 25,5%\./);
  assert.doesNotMatch(v.porque[0].linhas.join(' '), /Duas quedas/);
  // A fund measured on another index is named under the table, not only in a tip.
  assert.equal(v.notas[1], 'No histórico, DIV1 conta como o STOXX Europe 600, por não ter série própria.');
  const K = renderCenarios(v);
  assert.match(K.topo, />12 anos e 1 mês<small>de 08\/2000 a 09\/2012<\/small><span class="state none">duas quedas seguidas<\/span><\/td>/);
  assert.equal((K.topo.match(/<p class="hint cnota">/g) || []).length, 2);
  // A deeper second fall: the others' worst drop is then the second one, from a later peak, and the note says the
  // times do not measure the same fall instead of guessing.
  const fundo2 = (up) => Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 51 ? -0.0215 : i < 100 ? up : i < 121 ? -0.037 : 0.0105));
  const HD3 = prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(fundo2(0.0088)), aw: int(fundo2(0.0125)), wd: int(fundo2(0.0088)), eu: int(fundo2(0.0125)), ca: int(Array(NM).fill(0.0022)), ob: int(Array(NM).fill(0)) }, h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.0017, i))), longo: [] });
  const u = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: HD3 });
  assert.deepEqual(u.cols.map((c) => [c.hist.de, !!c.hist.seg]), [['04/2007', false], ['08/2000', true], ['04/2007', false]]);
  assert.match(u.notas[0], /^O moderado estava a 0,4% do pico de 08\/2000 em 04\/2007, quando veio outra queda, de 31,3%: só voltou a esse pico em 09\/2013, 13 anos e 1 mês depois\. No prudente \(pico em 04\/2007\) e no dinâmico \(pico em 04\/2007\) a pior queda é a segunda: os tempos não contam desde o mesmo pico\.$/);
  assert.doesNotMatch(u.notas[0], /já tinham voltado/);
  // The cells carry the dates that tell the two falls apart: the moderate and the bold scenarios are back in the same
  // month, with twice the time for the one whose count starts at the earlier peak.
  assert.deepEqual(u.indic.find((r) => r.k === 'recupera').cel.map((x) => [x.t, x.sub]), [['5 anos e 10 meses', 'de 04/2007 a 02/2013'], ['13 anos e 1 mês', 'de 08/2000 a 09/2013'], ['6 anos e 5 meses', 'de 04/2007 a 09/2013']]);
  // When the three missed the peak together nothing sets them apart: no mark, and the note on times that hardly differ.
  const cedo = prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(duas(0.0083)), aw: int(duas(0.0083)), wd: int(duas(0.0083)), eu: int(duas(0.0083)), ca: int(Array(NM).fill(0.0022)), ob: int(Array(NM).fill(0)) }, h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.0017, i))), longo: [] });
  const t = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: cedo });
  assert.ok(t.cols.every((c) => c.hist.recI > 121 && duasQuedas(c.hist.V, c.hist.pI, c.hist.recI)), 'each one alone has two falls');
  assert.ok(t.cols.every((c) => !c.hist.seg));
  assert.match(t.notas[0], /^O tempo até recuperar muda pouco entre os cenários porque/);
});

test('the drop accepted against the three scenarios: none fits, only some fit, all fit', () => {
  const frase = (s, o) => cenariosVM(C, M, s, inst, AN, UI2, D, o).frase.t;
  // None, on the scenarios' own history: the sentence gives the prudent one's drop, as the table has it.
  const v = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: HD2() });
  assert.match(v.frase.t, new RegExp('Nenhum dos três cabe nos 12% de queda que aceitas: até o prudente, o de menos ações, caiu ' + String(Math.round(v.cols[0].queda.pct * 10) / 10).replace('.', ',') + '% na pior queda desde 1999\\. Pelas carteiras-modelo, só com cerca de 28% de ações é que cabia, e a tua banda começa em 45%\\. Decide primeiro, no Perfil'));
  assert.match(v.antes.find((x) => x.k === 'risco').t, /^Depois das compras do moderado, .* e caiu [\d,]+% na pior queda desde 1999: mais do que os 12% que aceitas\. Nenhum dos três cenários cabe nesse limite\./);
  // Only the prudent one fits: the sentence speaks of the moderate one, as before.
  const meio = { ...EUA, risco: { min: 10, max: 24 } }, m = cenariosVM(C, M, meio, inst, AN, UI2, D);
  assert.deepEqual(m.cols.map((c) => c.queda.tone), ['warn', 'bad', 'bad']);
  assert.match(m.frase.t, /Uma carteira assim teria caído cerca de [\d,]+% na pior queda desde 1999, mais do que os 24% que aceitas\.$/);
  assert.doesNotMatch(m.frase.t, /Nenhum dos três cabe/);
  // The profile's target is over the limit on the model portfolios, but the moderate scenario, on its own history, is
  // not: the point before investing gives both figures, each with its source, and stays a point to see.
  const calmo = prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(Array(NM).fill(0.006)), aw: int(Array(NM).fill(0.006)), wd: int(Array(NM).fill(0.006)), eu: int(Array(NM).fill(0.006)), ca: int(Array(NM).fill(0.0022)), ob: int(Array(NM).fill(0)) }, h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.0017, i))), longo: [] });
  const semQ = cenariosVM(C, M, EUA, inst, AN, { ...UI2, sat: false }, D, { D: calmo }), rq = semQ.antes.find((x) => x.k === 'risco');
  assert.equal(ver(null, EUA).antes.find((x) => x.k === 'risco').tone, 'warn', 'without an amount, the estimate for the target');
  assert.deepEqual([rq.tone, rq.t], ['warn', 'Pelas carteiras-modelo do Perfil, uma carteira com 55% de ações, o alvo do teu perfil, caiu 29,0% na pior queda desde 1999: mais do que os 12% que aceitas. Depois das compras do moderado, o cenário que segue os alvos do teu perfil, a carteira fica com 55,0% de ações e caiu 0,0% na pior queda desde 1999: dentro desse limite. Decide primeiro se aceitas mais queda ou se queres menos ações no alvo.']);
  assert.doesNotMatch(semQ.frase.t, /queda/);
  // All fit: nothing is said, and the point before investing is in order.
  const largo = { ...EUA, risco: { min: 25, max: 45 } };
  assert.doesNotMatch(frase(largo), /queda/);
  assert.equal(cenariosVM(C, M, largo, inst, AN, UI2, D).antes.find((x) => x.k === 'risco').tone, 'ok');
});

test('the words under each scenario follow the shares it looks for', () => {
  const lemas = (s, an = AN) => cenariosVM(C, M, s, inst, an, UI2, D).cols.map((c) => c.lema);
  assert.deepEqual(lemas(LARGO), ['menos ações do que o alvo', 'os alvos do teu perfil', 'mais ações, dentro da banda']);
  assert.deepEqual(lemas(EUA), ['menos ações do que o alvo', 'os alvos do teu perfil', 'as ações do alvo, entrada de uma vez']);
  assert.deepEqual(lemas(EUA, null), ['menos ações do que o alvo', 'os alvos do teu perfil', 'as ações do alvo, entrada de uma vez']);
  const semFolga = { ...LARGO, perfil: { ...S.perfil, acoes: { alvo: 55, min: 55, max: 55 } } };
  // With the satellite bought, the bold scenario still takes more risk than the target's; without it, it only enters at once.
  assert.deepEqual(lemas(semFolga, null), ['as ações do alvo, sem partes de mais risco', 'os alvos do teu perfil', 'as ações do alvo, compras com mais risco']);
  assert.deepEqual(lemas({ ...semFolga, risco: undefined }, null), ['as ações do alvo, sem partes de mais risco', 'os alvos do teu perfil', 'as ações do alvo, entrada de uma vez']);
});

// ---------- Invariants, over every fund of the public list as the plan's equity ETF ----------
test('every fund of the public list as the plan\'s ETF: the euros add up, nothing is claimed that is not so', () => {
  const Hd = HD2(), world = (e) => /^Ações, mundo/.test(e.foco) && !/sem EUA/.test(e.foco);
  let n = 0;
  for (const e of EQUITY) for (const risco of [S.risco, { min: 5, max: 10 }, { min: 25, max: 45 }, undefined]) for (const [novo, conta] of [[500, 0], [0, 4000], [20000, 3000], [250000, 6000]]) for (const an of [AN, null]) for (const O of [{}, { D: Hd }]) {
    const s = { ...S, plano: { ...S.plano, acoesIsin: e.isin }, risco }, X = novo + conta, tag = `${e.tk} ${X} ${risco ? risco.max : '-'} ${an ? 'base' : 'lista'} ${O.D ? 'D' : ''}`;
    const v = cenariosVM(C, M, s, inst, an, { txt: String(novo), txtConta: String(conta), valor: novo, conta, sat: true }, D, O);
    assert.equal(v.erro, '', tag);
    assert.equal(v.linhas[0].nome === 'Ações: base global', world(e), tag);
    assert.equal(v.antes.some((x) => x.k === 'base'), !world(e), tag);
    const us0 = C.usac / C.AC * 100, lim = Math.max(us0, EUA_MUNDO);
    const B = v.mais, todos = v.cols.concat(B.cols);
    for (const c of todos) {
      const livre = B.cols.includes(c);
      assert.ok(Math.abs(soma(c) - X) < 0.01, tag + ' sum ' + soma(c));
      assert.ok(Object.values(c.v).every((x) => x >= 0), tag + ' ' + JSON.stringify(c.v));
      assert.ok(Math.abs(c.w[0] + c.w[1] + c.w[2] - 100) < 1e-6, tag);
      assert.ok(c.n >= 1 && Math.abs(c.parte * c.n - c.Ge) < 1e-6, tag);
      // The US weight: never above today's and the world's, unless the page flags it; diversifying never raises it.
      if (c.Ge > 0) { assert.equal(c.sobe, usVisto(c.eua) > usVisto(lim), tag); assert.ok(c.eua <= c.euaSem + 1e-9, tag); }
      if (c.sobe) assert.ok(!v.etfs.div || c.v.nuc < PEQUENA || c.euaSem - c.eua < 1 || c.G < 2 * PEQUENA, tag + ' rises with a fund to avoid it: ' + c.eua + ' ' + JSON.stringify(c.v));
      // The words under the name.
      if (/^mais ações/.test(c.lema)) assert.ok(c.t[0] > s.perfil.acoes.alvo, tag);
      if (/^menos ações/.test(c.lema)) assert.ok(c.t[0] < s.perfil.acoes.alvo, tag);
      // The satellite never takes the drop above what is accepted.
      if (!livre && c.v.deg && risco) assert.ok(Math.round(c.queda.pct * 10) / 10 <= risco.max, tag);
      if (c.v.sat) assert.ok(risco && (livre || Math.round(c.queda.pct * 10) / 10 <= risco.max), tag);
      if (O.D) assert.ok(c.hist.rec === null || c.hist.rec > 0, tag);
    }
    // The two bolder ones: the band's maximum whatever the drop accepted, the first with broad funds only, the second
    // only when it adds something; neither buys fewer shares than the dynamic one.
    assert.equal(B.por, '', tag);
    assert.ok(B.cols.length === 1 || B.cols.length === 2, tag);
    assert.deepEqual(B.cols.map((c) => c.k), ['arrojado', 'agressivo'].slice(0, B.cols.length), tag);
    for (const c of B.cols) {
      assert.ok(c.t[0] <= s.perfil.acoes.max && c.t[0] > v.cols[2].t[0] - 1e-9, tag);
      assert.equal(c.teto, c.t[0] < s.perfil.acoes.max ? 'bandas' : '', tag);
      assert.ok(c.nao.deg !== 'queda' && c.nao.sat !== 'queda', tag);
      // Neither the defensive class nor the account under its band because of them; the words say what was reached.
      assert.ok(c.fora[1] !== 'abaixo' && c.fora[2] !== 'abaixo', tag + ' ' + c.fora);
      assert.equal(/^procura /.test(c.lema), Math.abs(c.w[0] - c.t[0]) >= 0.05, tag + c.lema);
    }
    assert.ok(B.cols[0].t[0] > v.cols[2].t[0] + 0.05, tag);
    assert.equal(/não para/.test(B.intro), !!risco && B.cols.some((c) => c.queda.tone === 'bad'), tag + B.intro);
    assert.deepEqual([B.cols[0].v.deg, B.cols[0].v.sat], [0, 0], tag);
    if (B.cols[1]) assert.ok(B.cols[1].v.deg > 0 || B.cols[1].v.sat > 0, tag);
    assert.equal(!B.falta, B.cols.length === 2, tag);
    assert.equal(B.pesar.length, B.cols.length, tag);
    assert.equal(/^Mais ações do que o moderado/.test(B.pesar[0].pro[0] || ''), Math.round(B.cols[0].w[0] * 10) > Math.round(v.cols[1].w[0] * 10), tag);
    const r1x = (x) => Math.round(x * 10) / 10, maisA = r1x(B.cols[0].w[0]) > r1x(v.cols[1].w[0]);
    assert.equal(B.pesar[0].con.some((t) => /^A pior queda/.test(t)), maisA && r1x(B.cols[0].queda.pct) > r1x(v.cols[1].queda.pct), tag);
    if (B.cols[1]) assert.equal(B.pesar[1].con.some((t) => /mais peso dos EUA/.test(t)), usVisto(B.cols[1].eua) > usVisto(B.cols[0].eua), tag);
    assert.ok(B.pesar.every((x) => x.pro.length + x.con.length > 0), tag);
    if (O.D) for (const c of B.cols) {
      const marca = B.indic.find((r) => r.k === 'recupera').cel[B.cols.indexOf(c)].chip;
      assert.equal(!!c.hist.seg, !!marca, tag);
      assert.equal(!!c.hist.seg, B.notas.some((t) => t.startsWith('O ' + c.nome.toLowerCase() + ' estava ')), tag);
    }
    assert.equal(v.porque.length, todos.length, tag);
    const K = renderCenarios(v);
    assert.ok(((K.topo + K.mais).match(/id="rcSat"/g) || []).length <= 1, tag);
    assert.equal((K.mais.match(/<th scope="col">/g) || []).length, 1 + B.cols.length, tag);
    // What is bought today is never more than the account has, and the orders name every euro of the first month.
    const hj = v.indic.find((r) => r.k === 'hoje');
    if (hj) hj.cel.forEach((x) => assert.ok(x.t === 'nada' || Number(x.t.replace(/[^\d]/g, '')) <= conta, tag));
    for (const r of [hj, B.indic.find((x) => x.k === 'hoje')]) if (r) r.cel.forEach((x) => assert.ok(x.t === 'nada' || Number(x.t.replace(/[^\d]/g, '')) <= conta, tag));
    todos.forEach((c, i) => { if (c.sobe) assert.doesNotMatch(v.porque[i].linhas.join(' '), /não aumenta o peso|sem passar de/, tag); else assert.doesNotMatch(v.porque[i].linhas.join(' '), /sobem o peso|deixam as tuas ações com/, tag); });
    const ab = v.antes.find((x) => x.k === 'base');
    if (ab && v.cols.some((c) => c.sobe)) assert.doesNotMatch(ab.t, /não subir|não ficarem com mais/, tag);
    assert.doesNotMatch(JSON.stringify(v.porque), /nenhum cenário|passavam de ([\d,]+%) para \1/, tag);
    const html = Object.values(K).join('') + JSON.stringify(v.porque) + v.frase.t + JSON.stringify(v.antes) + JSON.stringify(v.notas) + JSON.stringify([B.intro, B.pesar, B.notas, B.falta]);
    assert.doesNotMatch(html, /\bNaN\b|undefined|\bnull\b|Infinity|\[object|[\u2013\u2014]/, tag);
    if (!world(e)) assert.doesNotMatch(html, /base global \(|o mais espalhado/, tag);
    n++;
  }
  assert.equal(n, EQUITY.length * 4 * 4 * 2 * 2);
});

// ---------- Cases found by an independent review of the rules above ----------
const serieDe = (ret, o = {}) => prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(o.sp || ret), aw: int(o.aw || ret), wd: int(o.wd || ret), eu: int(o.eu || ret), ca: int(Array(NM).fill(0.0022)), ob: int(Array(NM).fill(0)) },
  h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.0017, i))), longo: [] });

test('one fall with rallies inside it is not two falls in a row', () => {
  assert.equal(duasQuedas([100, 120, 119.9, 119.95, 90, 80, 100, 121], 1, 7), null, 'a dip of less than 10% before the fall');
  assert.equal(duasQuedas([100, 120, 106, 113, 90, 80, 100, 121], 1, 7), null, 'a rally that stays more than 5% under the peak');
  assert.deepEqual(duasQuedas([100, 120, 106, 115, 90, 80, 100, 121], 1, 7), { h: 3, dist: (1 - 115 / 120) * 100, queda: (1 - 80 / 115) * 100 });
  // A bear market of three years that zigzags down, then a steady rise: every scenario has one fall, and the page says
  // what it always said about times that hardly differ.
  const zig = [-0.05, 0.03, -0.04, -0.03, 0.01, -0.035], urso = Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 51 ? zig[(i - 20) % 6] : 0.01));
  const v = cenariosVM(C, M, LARGO, inst, AN, UI2, D, { D: serieDe(urso) });
  assert.ok(v.cols.every((c) => !c.hist.seg), JSON.stringify(v.cols.map((c) => c.hist.seg)));
  assert.ok(v.indic.find((r) => r.k === 'recupera').cel.every((x) => !x.chip));
  assert.match(v.notas[0], /^O tempo até recuperar muda pouco entre os cenários porque/);
  assert.doesNotMatch(JSON.stringify(v.porque) + JSON.stringify(v.notas), /[Dd]uas quedas/);
});

test('what is said of the other scenarios in a note on two falls is what their own months show', () => {
  // Europe starts to fall two months before the rest: the bold scenario's peak is earlier, but its worst fall is the
  // same one and it was back at its peak before the second fall.
  const eu = duas(0.0125).map((x, i) => (i === 18 || i === 19 ? -0.12 : x));
  const v = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: serieDe(duas(0.0125), { sp: duas(0.0088), wd: duas(0.0088), eu }) }), nota = v.notas[0];
  v.cols.forEach((c) => {
    const dito = { voltou: new RegExp('(O|e o|, o) ' + c.nome.toLowerCase() + '[^.]*já tinham? voltado').test(nota), segunda: new RegExp('o ' + c.nome.toLowerCase() + ' \\(pico em[^.]*a pior queda é a segunda').test(nota) };
    if (dito.voltou) assert.ok(!c.hist.seg && c.hist.recI !== null && c.hist.recI <= v.cols.find((x) => x.hist.seg).hist.seg.h, c.k);
    if (dito.segunda) assert.ok(c.hist.pI >= v.cols.find((x) => x.hist.seg).hist.seg.h, c.k);
  });
  assert.doesNotMatch(nota, /a pior queda é a segunda/, 'every worst fall here starts in 2000');
  // Two falls of near size, and the peak reached again between them: the US fell more in the first, the others in the
  // second, so the scenarios' worst falls are not the same one, and it is said as it is.
  const s2 = (f1, f2) => Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 51 ? f1 : i < 105 ? 0.016 : i < 136 ? f2 : 0.0105));
  const w = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: serieDe(s2(-0.019, -0.025), { sp: s2(-0.022, -0.018), wd: s2(-0.022, -0.018) }) });
  assert.deepEqual(w.cols.map((c) => [c.hist.de, !!c.hist.seg]), [['08/2000', false], ['08/2000', false], ['09/2007', false]]);
  assert.equal(w.notas[0], 'A pior queda não é a mesma em todos os cenários: no prudente começa em 08/2000, no moderado começa em 08/2000 e no dinâmico começa em 09/2007. Os tempos até recuperar não contam desde o mesmo pico.');
  assert.doesNotMatch(JSON.stringify(w.notas), /muda pouco/);
  // Less than a twentieth of a point under the peak is not written as 0,0%, which would read as being at it.
  const x = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: serieDe(duas(0.0125), { sp: duas(0.009), wd: duas(0.009) }) });
  assert.ok(x.cols[1].hist.seg.dist < 0.05);
  assert.match(x.notas[0], /^O moderado estava a menos de 0,1% do pico de 08\/2000 em 04\/2007/);
  assert.match(x.porque[1].linhas.join(' '), /a carteira estava a menos de 0,1% do pico/);
  assert.match(JSON.stringify(x.indic.find((r) => r.k === 'recupera').cel[1].tip), /\(a menos de 0,1% do pico\)/);
  assert.doesNotMatch(JSON.stringify([x.notas, x.porque, x.indic]), /a 0,0% do pico/);
});

test('each scenario speaks for itself about the US weight, and a rise too small to count buys nothing', () => {
  // An amount so small that the prudent scenario cannot buy the part that would hold the weight.
  const v = cenariosVM(C, M, EUA, inst, AN, { txt: '15500', txtConta: '', valor: 15500, conta: 0, sat: true }, D);
  assert.doesNotMatch(JSON.stringify(v.porque), /nenhum cenário/);
  v.cols.forEach((c, i) => { const t = v.porque[i].linhas.join(' '); if (c.sobe) assert.doesNotMatch(t, /não aumenta o peso/, c.k); if (/este cenário não aumenta o peso dos EUA/.test(t)) assert.ok(usVisto(c.eua) <= usVisto(C.usac / C.AC * 100), c.k); });
  assert.deepEqual(v.cols.map((c) => c.sobe), [true, false, false]);
  assert.match(v.porque[1].linhas.join(' '), /este cenário não aumenta o peso dos EUA/);
  assert.match(v.antes.find((x) => x.k === 'base').t, /e no prudente as compras sobem o peso dos EUA nas tuas ações \(linha «EUA nas ações»\)/);
  // A rise that does not change the weight shown is not one: no second order in a new fund for it.
  // (Here the part that would hold it exactly is over 100 €, so only the rule stops it.)
  const c = cenario(CENARIOS[0], { V: [400000, 360000, 140000], X: 750, pf: S.perfil, usac: 400000 * 0.752, us: { nuc: 0.9743, div: 0, deg: null } });
  assert.ok(c.G * (0.9743 - 0.752) / 0.9743 > PEQUENA && c.euaSem > 75.2);
  assert.deepEqual([c.v.nuc, c.v.div, c.sobe], [750, 0, false]);
  // The riskier part is not blamed on the base: the sentence speaks of the part, not of the fund.
  const soMundo = { ...M, tx: M.tx.filter((t) => t.isin === 'IE00BK5BQT80' || t.isin === 'LU0290358497') }, Cw = calc(soMundo, inst);
  const arr = cenariosVM(Cw, soMundo, { ...LARGO, plano: { ...S.plano, acoesIsin: 'IE00BK5BQT80' } }, inst, { items: ITEMS.slice(0, 2).concat(fundo('IE0000000AH8', 'DEG9', 'degrau', 'Ações, EUA', { eua: 100 })), picks: [{ best: ITEMS[0] }, { best: ITEMS[1] }, { best: fundo('IE0000000AH8', 'DEG9', 'degrau', 'Ações, EUA', { eua: 100 }) }] }, { txt: '30000', txtConta: '', valor: 30000, conta: 0, sat: true }, D);
  assert.doesNotMatch(JSON.stringify(arr.porque), /só com ele/);
});

test('the part that holds the US weight does not cost the prudent scenario its months', () => {
  // A portfolio without the S&P 500 fund, a plan in a developed-world fund (more US than the shares have today).
  const sem = { ...M, tx: M.tx.filter((t) => t.isin !== 'IE00B5BMR087') }, Cs = calc(sem, inst), s = { ...LARGO, plano: { ...S.plano, acoesIsin: 'IE00B4L5Y983' } };
  for (const x of [6000, 10000, 20000]) {
    const pru = cenariosVM(Cs, sem, s, inst, AN, { txt: String(x), txtConta: '', valor: x, conta: 0, sat: true }, D).cols[0];
    assert.deepEqual([pru.divPor, pru.n], ['manter', 6], `${x}`);
    // The months of the same buys with the base alone.
    const so = cenario(CENARIOS[0], { V: [Cs.AC, Cs.DV, Cs.CASH], X: x, pf: s.perfil, falta: 0, usac: Cs.usac, R: s.risco, us: { nuc: 0.7081, div: null, deg: null } });
    assert.equal(so.n, 6, 'the comparison is worked out');
    assert.ok(pru.n >= Math.min(so.n, Math.floor(pru.G / 2 / PEQUENA)), `${x}: ${pru.n} against ${so.n}`);
    assert.ok(pru.v.div >= pru.n * PEQUENA && (pru.v.nuc === 0 || pru.v.nuc >= pru.n * PEQUENA), JSON.stringify(pru.v));
    assert.ok(usVisto(pru.eua) <= usVisto(Cs.usac / Cs.AC * 100));
  }
});

test('the profile\'s target over the limit stays a point to see when the amount is small', () => {
  // Only the defensive ETF held: 2.000 € do not take the portfolio anywhere near the target.
  const soDef = { ...M, tx: M.tx.filter((t) => t.isin === 'LU0290358497') }, Cd = calc(soDef, inst);
  const antes = (ui) => cenariosVM(Cd, soDef, S, inst, AN, ui, D), a0 = antes({ txt: '' }), a1 = antes({ txt: '2000', txtConta: '', valor: 2000, conta: 0, sat: true });
  assert.equal(a0.antes.find((x) => x.k === 'risco').tone, 'warn');
  const r1 = a1.antes.find((x) => x.k === 'risco');
  assert.equal(r1.tone, 'warn');
  assert.match(r1.t, /^Pelas carteiras-modelo do Perfil, uma carteira com 55% de ações, o alvo do teu perfil, caiu 29,0% na pior queda desde 1999: mais do que os 22% que aceitas\. Depois das compras do moderado, .* dentro desse limite\./);
  assert.ok(a1.agir >= a0.agir);
});

test('thousands of fictional portfolios: every euro placed, no order too small, a rise always marked', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = (a) => a[Math.floor(rnd() * a.length)];
  let n = 0, manter = 0, sobe = 0, livres = 0, baixou = 0;
  const tagL = (c) => JSON.stringify({ t: c.t, w: c.w, fora: c.fora });
  for (let i = 0; i < 50000; i++) {
    const alvo = pick([40, 55, 60, 70, 80]), dA = pick([12, 20, 30]), lq = 100 - alvo - dA;
    if (lq < 0) continue;
    const pf = { acoes: { alvo, min: alvo - pick([0, 5, 10]), max: alvo + pick([0, 5, 10]) }, defensivo: { alvo: dA, min: Math.max(0, dA - 10), max: dA + 10 }, liquidez: { alvo: lq, min: 0, max: lq + 10 } };
    const V = [pick([0, 500, 8000, 25000, 120000]) * rnd(), pick([0, 3000, 20000]) * rnd(), pick([0, 2000, 9000]) * rnd()], X = Math.round(pick([150, 800, 3000, 12000, 60000, 300000]) * (0.3 + rnd()));
    const usac = V[0] * pick([0, 0.3, 0.6033, 0.7, 0.97]), us = { nuc: pick([0, 0.6033, 0.7081, 0.9743, 1]), div: pick([null, 0, 0, 0, 0.3, 0.6, 1]), deg: pick([null, 0, 0, 0.59, 1]) };
    const def = pick(CENARIOS.concat(MAIS)), R = pick([null, { min: 5, max: 10 }, { min: 15, max: 25 }, { min: 30, max: 45 }]), P0 = { V, X, pf, falta: pick([0, 0, 1500]), usac, R, us, curto: rnd() < 0.1, satNao: rnd() < 0.5 ? 'x' : '' }, c = cenario(def, P0);
    if (R && c.v.deg && !def.livre) assert.ok(Math.round(c.queda.pct * 10) / 10 <= R.max, 'a riskier part over the drop accepted ' + JSON.stringify(c.v));
    if (def.livre) {
      // The band's maximum, or the most shares under it, in half points, that leave no other class under its band.
      const sob = (x) => x.fora[1] === 'abaixo' || x.fora[2] === 'abaixo', topo = alvosDe(pf, def.k)[0];
      assert.ok(c.t[0] <= topo + 1e-9 && c.t[0] >= pf.acoes.alvo - 1e-9, tagL(c));
      assert.equal(c.teto, c.t[0] < topo - 1e-9 ? 'bandas' : '', tagL(c));
      assert.ok(!sob(c) || c.t[0] <= pf.acoes.alvo + 1e-9, 'another class under its band ' + tagL(c));
      if (c.teto) assert.ok(sob(cenario(def, { ...P0, topo: c.t[0] + 0.5 })), 'half a point more fits ' + tagL(c));
      assert.equal(/^procura /.test(c.lema), Math.abs(c.w[0] - c.t[0]) >= 0.05, c.lema + tagL(c));
      assert.equal(/máximo da banda/.test(c.lema), !c.teto, c.lema);
      assert.ok(c.nao.deg !== 'queda' && c.nao.sat !== 'queda');
      if (def.k === 'arrojado') assert.deepEqual([c.v.deg, c.v.sat], [0, 0]);
      livres++; if (c.teto) baixou++;
    }
    const v = c.v, tag = JSON.stringify({ k: def.k, V: V.map(Math.round), X, usac: Math.round(usac), us, v, n: c.n });
    assert.ok(Math.abs(soma(c) - X) < 0.01, 'sum ' + tag);
    assert.ok(Object.values(v).every((x) => x >= 0 && Number.isFinite(x)), tag);
    assert.ok([v.div, v.deg, v.sat].every((x) => !x || x >= PEQUENA), 'an order under a small buy ' + tag);
    if (c.n > 1) assert.ok([v.nuc, v.div, v.deg].every((x) => !x || Math.floor(x / c.n) >= PEQUENA), 'a monthly part under a small buy ' + tag);
    if (c.divPor === 'manter') assert.ok(!v.nuc || v.nuc >= PEQUENA, 'the base under a small buy ' + tag);
    const teto = Math.max(EUA_MUNDO, V[0] > 0 ? usac / V[0] * 100 : EUA_MUNDO);
    if (c.Ge > 0) {
      assert.equal(c.sobe, usVisto(c.eua) > usVisto(teto), 'a rise not marked ' + tag);
      assert.equal(!!c.sobePor, c.sobe, tag);
      assert.ok(c.eua <= c.euaSem + 1e-9, 'diversifying raises the weight ' + tag);
      // With a fund without US companies and no riskier part above the ceiling, the weight only rises for want of a part worth buying.
      if (c.sobe && us.div === 0 && us.nuc > 0 && (us.deg || 0) * 100 <= teto) assert.equal(c.sobePor, 'pequena', tag);
    }
    n++; if (c.divPor === 'manter') manter++; if (c.sobe) sobe++;
  }
  assert.ok(n > 40000 && manter > 3000 && sobe > 1500 && livres > 15000 && baixou > 300, `${n} ${manter} ${sobe} ${livres} ${baixou}`);
});

test('over the drop accepted the bold scenario has no riskier part, and its euros do not go to the US', () => {
  const arr = (s, an = AN) => { const v = cenariosVM(C, M, s, inst, an, UI2, D); return { c: v.cols[2], t: v.porque[2].linhas.join(' '), v }; }; // the dynamic scenario, the bold one of the three
  const fora = arr(EUA), dentro = arr({ ...EUA, risco: { min: 25, max: 45 } }), semLimite = arr({ ...EUA, risco: undefined });
  // Within the limit, or with no limit set, the part stays.
  for (const x of [dentro, semLimite]) assert.ok(x.c.v.deg > 0 && x.c.nao.deg === '');
  assert.deepEqual([fora.c.v.deg, fora.c.v.sat, fora.c.nao.deg, fora.c.nao.sat], [0, 0, 'queda', 'queda']);
  assert.ok(Math.abs(soma(fora.c) - 64000) < 0.01);
  assert.match(fora.t, /Sem parte de mais risco: com ela, a pior queda passava do que aceitas \(12%\)\. O valor dela vai para diversificar, até ao peso dos EUA de um índice mundial, e o resto para a base\./);
  assert.equal(fora.v.linhas.some((l) => l.k === 'deg'), false);
  assert.equal(fora.v.produtos.some((q) => q.tk === 'DEG1'), false);
  // The base buys what it would have bought with the part (no limit, no satellite), not more: the US weight stays.
  const com = cenario(CENARIOS[2], { V: [C.AC, C.DV, C.CASH - 4000], X: 64000, pf: S.perfil, usac: C.usac, us: { nuc: 0.9743, div: 0, deg: 0 }, curto: true, satNao: 'x' });
  assert.ok(com.v.deg > 0);
  assert.deepEqual([fora.c.v.nuc, fora.c.v.div], [com.v.nuc, com.v.div + com.v.deg]);
  assert.equal(usVisto(fora.c.eua), usVisto(com.eua));
  // With a world fund as the base the part stops at the world's weight: diversifying never goes past it.
  const mundo = arr({ ...EUA, plano: S.plano }).c;
  assert.equal(mundo.nao.deg, 'queda');
  assert.ok(mundo.eua >= EUA_MUNDO - 0.01, `${mundo.eua}`);
  // No fund to diversify with: the words do not promise one.
  const semDiv = arr(EUA, { items: ITEMS, picks: [{ best: ITEMS[0] }, { best: null }, { best: ITEMS[2] }] });
  assert.match(semDiv.t, /passava do que aceitas \(12%\)\. O valor dela vai para a base\./);
});

test('a rally inside one long fall marks no scenario, however near the peak it comes', () => {
  // A fall, a rally of four months, the same fall going on, one steady rise. By the size of the rally, only some of the
  // scenarios come within 5% of the peak: that line alone must not tell them apart.
  let so = 0;
  for (let k = 0.02; k <= 0.0501; k += 0.0005) {
    const urso = Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 26 ? -0.04 : i < 30 ? k : i < 51 ? -0.022 : 0.0125));
    const v = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: serieDe(urso) }), tag = k.toFixed(4);
    const sozinhos = v.cols.filter((c) => duasQuedas(c.hist.V, c.hist.pI, c.hist.recI)).length;
    if (sozinhos > 0 && sozinhos < 3) so++;
    if (new Set(v.cols.map((c) => c.hist.pI)).size > 1) continue; // the rally reached the peak in some of them
    assert.ok(v.cols.every((c) => !c.hist.seg), tag);
    assert.ok(v.indic.find((r) => r.k === 'recupera').cel.every((x) => !x.chip), tag);
    assert.match(v.notas[0], /^O tempo até recuperar muda pouco entre os cenários porque/, tag);
    assert.doesNotMatch(JSON.stringify(v.porque), /Duas quedas/, tag);
  }
  assert.ok(so > 0, 'the case was reached: only some of the scenarios within 5%');
  // The bold scenario's worst fall starts in 2007 and has a rally inside. The other two were back in 2005 from another
  // fall, the one of 2000: that says nothing about this one, so there is no mark, and the falls are said to be others.
  const s3 = (f1, f2) => Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 51 ? f1 : i < 105 ? 0.016 : i < 111 ? -0.04 : i < 117 ? 0.036 : i < 140 ? f2 : 0.0105));
  const w = cenariosVM(C, M, EUA, inst, AN, UI2, D, { D: serieDe(s3(-0.019, -0.045), { sp: s3(-0.022, -0.018), wd: s3(-0.022, -0.018) }) }), h2 = w.cols[2].hist;
  assert.deepEqual(w.cols.map((c) => c.hist.de), ['08/2000', '08/2000', '09/2007']);
  assert.ok(duasQuedas(h2.V, h2.pI, h2.recI) && w.cols[0].hist.recI < h2.pI);
  assert.ok(w.cols.every((c) => !c.hist.seg));
  assert.match(w.notas[0], /^A pior queda não é a mesma em todos os cenários/);
  // conta: only the highs asked for.
  const V = [100, 120, 80, 115, 90, 117, 95, 121];
  assert.equal(duasQuedas(V, 1, 7).h, 5);
  assert.equal(duasQuedas(V, 1, 7, (h) => h < 5).h, 3);
  assert.equal(duasQuedas(V, 1, 7, () => false), null);
});

// ---------- The two bolder scenarios, apart from the three ----------
const r1 = (x) => Math.round(x * 10) / 10, pc = (x) => x.toFixed(1).replace('.', ',') + '%';
const eurT = (x) => Math.round(x).toLocaleString('de-DE') + ' €';

test('the two bolder scenarios look for the band\'s maximum, whatever the drop accepted', () => {
  const pf = S.perfil;
  assert.deepEqual(MAIS.map((d) => alvosDe(pf, d.k)), [[60, 25, 15], [60, 25, 15]]);
  // A top under the maximum lowers them, never under the target.
  assert.deepEqual([alvosDe(pf, 'arrojado', 57.5), alvosDe(pf, 'agressivo', 10)], [[57.5, 27.5, 15], [55, 30, 15]]);
  // What the shares take comes from the defensive class down to its minimum, then from the account.
  assert.deepEqual(alvosDe({ ...pf, defensivo: { alvo: 30, min: 28, max: 40 } }, 'arrojado'), [60, 28, 12]);
  // The same portfolio and a small drop accepted: the dynamic one drops its riskier parts, the aggressive one keeps them.
  const P = { V: [10000, 10000, 5000], X: 40000, pf, usac: 6000, R: { min: 5, max: 10 }, us: { nuc: 0.6033, div: 0, deg: 0 } };
  const din = cenario(CENARIOS[2], P), [arr, agr] = MAIS.map((d) => cenario(d, P));
  assert.deepEqual([din.t[0], din.teto, din.v.deg, din.v.sat, din.nao.deg, din.nao.sat], [55, 'queda', 0, 0, 'queda', 'queda']);
  for (const c of [arr, agr]) { assert.deepEqual(c.t, [60, 25, 15]); assert.equal(c.teto, ''); assert.equal(c.queda.tone, 'bad'); assert.equal(soma(c), 40000); assert.equal(c.n, 1); }
  assert.ok(arr.G > din.G && agr.G === arr.G);
  assert.deepEqual([arr.v.deg, arr.v.sat, arr.nao.deg, arr.nao.sat], [0, 0, '', '']);
  assert.deepEqual([agr.v.deg, agr.v.sat, agr.nao.deg, agr.nao.sat], [Math.round(0.2 * agr.G), Math.round(0.05 * agr.G), '', '']);
  // The first diversifies up to 45% of its share buys, the second up to 25%, both only as far as the world's US weight.
  const soEUA = { ...P, usac: 10000, us: { nuc: 0.9743, div: 0, deg: 0 } }, us = cenario(MAIS[0], soEUA), us2 = cenario(MAIS[1], soEUA);
  assert.equal(us.v.div, Math.round(0.45 * us.G));
  assert.equal(us2.v.div, Math.round(0.25 * us2.G));
  const pouco = cenario(MAIS[0], { ...P, usac: 8000 });
  assert.ok(Math.abs(pouco.eua - EUA_MUNDO) < 0.05 && pouco.v.div > 0 && pouco.v.div < 0.45 * pouco.G, `${pouco.eua}`);
  // The words under the name say what each one has.
  assert.equal(arr.lema, 'ações no máximo da banda');
  // The satellite leaves the portfolio the page measures, so with it the shares end just under what is looked for.
  assert.ok(agr.w[0] < 59.9 && Math.abs(arr.w[0] - 60) < 0.05);
  assert.equal(agr.lema, 'procura o máximo da banda de ações, com parte de mais risco e satélite');
  assert.equal(cenario(MAIS[1], { ...P, satNao: 'desligado' }).lema, 'ações no máximo da banda, com parte de mais risco');
  assert.equal(cenario(MAIS[1], { ...P, us: { ...P.us, deg: null } }).lema, 'procura o máximo da banda de ações, com satélite de alto risco');
  // Bands that cannot hold the maximum of the shares: the words do not promise it.
  const aperto = { acoes: { alvo: 55, min: 45, max: 70 }, defensivo: { alvo: 30, min: 25, max: 40 }, liquidez: { alvo: 15, min: 10, max: 20 } };
  assert.deepEqual(alvosDe(aperto, 'arrojado'), [65, 25, 10]);
  assert.equal(cenario(MAIS[0], { ...P, pf: aperto }).lema, 'mais ações, até onde as outras bandas deixam');
});

test('the bolder scenarios are a part of their own: the three stay as they were', () => {
  const v = comBase(50000), B = v.mais, [pru, mod, din] = v.cols, [arr, agr] = B.cols;
  assert.deepEqual(v.cols.map((c) => c.nome), ['Prudente', 'Moderado', 'Dinâmico']);
  assert.deepEqual(B.cols.map((c) => c.nome), ['Arrojado', 'Agressivo']);
  assert.equal(B.por, '');
  assert.equal(B.intro, 'Dois cenários no limite do teu perfil: procuram o máximo da tua banda de ações (60%) e não param na queda que aceitas (22%). São ideias para analisar, comparadas com o moderado, o cenário que segue os alvos do teu perfil.');
  // The dynamic one is held by the drop accepted; the bolder ones are not.
  assert.deepEqual([din.t[0], din.v.deg, din.v.sat], [55, 0, 0]);
  assert.deepEqual([arr.t[0], agr.t[0]], [60, 60]);
  assert.ok(arr.G > din.G && arr.w[0] > din.w[0] + 4 && Math.abs(arr.w[0] - 60) < 0.05);
  assert.ok(agr.v.deg > 0 && agr.v.sat > 0);
  for (const c of B.cols) { assert.ok(Math.abs(soma(c) - 50000) < 0.01); assert.equal(c.queda.tone, 'bad'); assert.ok(c.queda.pct > din.queda.pct); }
  // The rows of each table are those of its own scenarios: the riskier part and the satellite are not rows of the three.
  assert.deepEqual(v.linhas.map((l) => l.k), ['nuc', 'div', 'def', 'conta']);
  assert.deepEqual(B.linhas.map((l) => l.k), ['nuc', 'div', 'deg', 'sat', 'def', 'conta']);
  assert.deepEqual(B.linhas.map((l) => l.v.length), [2, 2, 2, 2, 2, 2]);
  assert.deepEqual(B.indic.map((r) => r.k), v.indic.map((r) => r.k));
  assert.ok(B.indic.every((r) => r.cel.length === 2) && v.indic.every((r) => r.cel.length === 3));
  assert.deepEqual(v.produtos.map((q) => q.tk), ['VWCE', 'DIV1', 'XEON']);
  assert.deepEqual(B.produtos.map((q) => [q.tk, q.so]), [['DEG1', true], ['Bitcoin', true]]);
  // Why, and the orders, for the five; a record for each, the satellite left out.
  assert.deepEqual(v.porque.map((p) => p.k), ['prudente', 'moderado', 'dinamico', 'arrojado', 'agressivo']);
  assert.match(v.porque[3].linhas[0], /^Procura 60% de ações, 25% de defensivo e 15% na conta: as ações no máximo da banda, sem parar na queda que aceitas \(22%\)\.$/);
  assert.match(v.porque[4].ordens, / de DEG1 e [\d.]+ € de XEON\. Opcional: [\d.]+ € de Bitcoin\./);
  assert.deepEqual([v.registos.length, B.registos.length], [3, 2]);
  assert.deepEqual(B.registos.map((r) => r.k), ['arrojado', 'agressivo']);
  assert.equal(B.registos[1].lista[0].v, agr.Ge + agr.v.def);
  // One switch for the satellite, where the satellite is.
  const K = renderCenarios(v);
  assert.equal(v.satLigavel, false);
  assert.equal(B.sat, true);
  assert.doesNotMatch(K.topo, /id="rcSat"/);
  assert.match(K.mais, /id="rcSat" aria-pressed="true">Satélite de alto risco incluído</);
  const largo = comBase(50000, LARGO), KL = renderCenarios(largo);
  assert.ok(largo.cols[2].v.sat > 0 && largo.mais.cols[1].v.sat > 0);
  assert.match(KL.topo, /id="rcSat"/);
  assert.doesNotMatch(KL.mais, /id="rcSat"/);
  assert.deepEqual(largo.mais.produtos, [], 'the three already show the riskier fund and the satellite');
  // The page: a line under the table leads to the topic, which has the table of the two and what each gains and risks.
  assert.equal((K.topo.match(/<th scope="col">/g) || []).length, 4);
  assert.match(K.topo, /<p class="hint cmais">Com mais risco, no limite do teu perfil: <a href="#recomendacoes\/arrojados">dois cenários mais arrojados<\/a>\.<\/p>/);
  assert.equal((K.mais.match(/<th scope="col">/g) || []).length, 3);
  assert.equal((K.mais.match(/data-rcreg="/g) || []).length, 2);
  assert.match(K.mais, /<section><h3>Arrojado<\/h3><p><b>Vantagem\.<\/b> [^<]+<\/p><p><b>Desvantagem\.<\/b> [^<]+<\/p><\/section><section><h3>Agressivo, face ao arrojado<\/h3>/);
  assert.match(K.mais, /<p class="cph">Os produtos a mais<\/p>/);
  assert.match(K.produtos, /Ações: mais risco, só nos cenários mais arrojados/);
  assert.equal(K.maisV, 'ações até 60%');
  // With the satellite switched off the aggressive one keeps its riskier part; without the ETF base it has nothing left.
  const semSat = comBase(50000, S, { sat: false }).mais;
  assert.deepEqual(semSat.cols.map((c) => c.lema), ['ações no máximo da banda', 'ações no máximo da banda, com parte de mais risco']);
  assert.equal(semSat.sat, true, 'the switch stays, to turn it back on');
  const so = ver(50000, S, { sat: false }), Ks = renderCenarios(so);
  assert.deepEqual(so.mais.cols.map((c) => c.k), ['arrojado']);
  assert.equal(so.mais.falta, 'O agressivo, que junta ao arrojado uma parte de mais risco e um satélite de alto risco, não aparece: só com a base de ETF se mede o risco de cada fundo e desligaste o satélite.');
  assert.match(so.mais.intro, /^Um cenário no limite do teu perfil: procura o máximo da tua banda de ações \(60%\) e não para na queda que aceitas \(22%\)\./);
  assert.match(Ks.topo, /<a href="#recomendacoes\/arrojados">um cenário mais arrojado<\/a>/);
  assert.match(Ks.mais, /Vais segui-lo\?/);
  assert.match(Ks.mais, /id="rcSat" aria-pressed="false">Sem satélite de alto risco</);
  assert.equal(so.porque.length, 4);
  // Without the drop accepted set, nothing is said of it, and there is no satellite.
  const semR = comBase(50000, { ...S, risco: undefined }).mais;
  assert.match(semR.intro, /^Dois cenários no limite do teu perfil: procuram o máximo da tua banda de ações \(60%\)\. São ideias/);
  assert.deepEqual([semR.cols[1].v.sat, semR.cols[1].nao.sat, semR.sat], [0, 'risco', false]);
  assert.ok(semR.pesar.every((x) => !/que aceitas/.test(JSON.stringify(x))));
});

test('no bolder scenarios with a short horizon, nor when the bands leave no room, nor without an amount', () => {
  for (const prazo of ['p3', 'p5']) {
    const v = comBase(50000, { ...LARGO, sobre: { ...S.sobre, prazo } }), K = renderCenarios(v);
    assert.deepEqual([v.mais.por, v.mais.cols.length, v.mais.pesar.length, v.mais.sat], ['prazo', 0, 0, false]);
    assert.match(v.mais.intro, /^Precisas do dinheiro a (menos de 3|3 a 5) anos: a página não propõe cenários mais arrojados, porque uma queda das ações pode não recuperar a tempo\.$/);
    assert.equal(v.porque.length, 3);
    assert.doesNotMatch(K.topo, /recomendacoes\/arrojados/);
    assert.doesNotMatch(K.mais, /<table/);
    assert.equal(K.maisV, 'prazo curto');
    assert.match(v.antes.find((x) => x.k === 'prazo').t, /O cenário dinâmico fica sem mais ações do que o alvo e sem satélite, e não há cenários mais arrojados\.$/);
  }
  assert.equal(comBase(50000, { ...LARGO, sobre: { ...S.sobre, prazo: 'p10' } }).mais.cols.length, 2);
  // A band whose maximum is the target, and one where the dynamic scenario already looks for the maximum.
  const semEspaco = comBase(50000, { ...LARGO, perfil: { ...S.perfil, acoes: { ...S.perfil.acoes, max: 55 } } });
  assert.deepEqual([semEspaco.mais.por, semEspaco.mais.cols.length], ['banda', 0]);
  assert.equal(semEspaco.mais.intro, 'As bandas do teu perfil não deixam procurar mais ações do que o dinâmico procura (55%): não há cenários mais arrojados dentro do teu perfil.');
  assert.equal(renderCenarios(semEspaco).maisV, 'sem espaço na banda');
  const vazio = renderCenarios(ver(null));
  assert.equal(ver(null).mais, null);
  assert.match(vazio.mais, /^<p class="hint">Escreve um valor no topo da página para veres os cenários mais arrojados\.<\/p>$/);
  assert.equal(vazio.maisV, 'falta o valor');
  const { perfil, ...semPerfil } = S;
  assert.equal(ver(null, semPerfil).mais, null);
});

test('what each bolder scenario gains and risks is read from the figures of the table', () => {
  // The plan's ETF in the ETF base, so that the riskier fund has something to be held against over the same years.
  const nucB = fundo(S.plano.acoesIsin, 'VWCE', 'nucleo', 'Ações, mundo', { eua: 60.33, r5: 70, v5: 15 }), an = (deg) => ({ items: [nucB, ITEMS[1], deg], picks: [nucB, ITEMS[1], deg].map((best) => ({ best })) });
  const menos = fundo('IE0000000AG7', 'DEG1', 'degrau', 'Ações, mercados emergentes', { r5: 40, v5: 19 }), mais = { ...menos, r5: 120, v5: 14 }, igual = { ...menos, r5: 70, v5: 15 };
  const com = (deg, O = {}, X = 50000, o = {}) => cenariosVM(C, M, S, inst, an(deg), { txt: String(X), valor: X, sat: true, ...o }, D, O);
  const v = com(menos, { D: HD() }), B = v.mais, mod = v.cols[1], [arr, agr] = B.cols, [pa, pg] = B.pesar;
  assert.deepEqual([pa.nome, pa.face, pg.nome, pg.face], ['Arrojado', '', 'Agressivo', 'face ao arrojado']);
  // The bold one against the moderate one: more shares, the return and the worst drop of each, the entry.
  assert.ok(r1(arr.hist.cagr) > r1(mod.hist.cagr));
  assert.deepEqual(pa.pro, ['Mais ações do que o moderado: ' + pc(arr.w[0]) + ' da carteira, em vez de ' + pc(mod.w[0]) + '.',
    'Desde 1999, uma carteira assim rendeu +' + pc(arr.hist.cagr) + ' por ano, mais ' + (r1(arr.hist.cagr) - r1(mod.hist.cagr)).toFixed(1).replace('.', ',') + ' pontos percentuais do que o moderado (+' + pc(mod.hist.cagr) + ').']);
  assert.deepEqual(pa.con, ['A pior queda desde 1999 foi de ' + pc(arr.queda.pct) + ' (' + eurT(arr.queda.eur) + '), em vez de ' + pc(mod.queda.pct) + ' no moderado: acima dos 22% que aceitas.',
    'As compras de ações entram de uma vez, e não em 3 meses como no moderado.']);
  assert.ok(arr.queda.pct > mod.queda.pct && mod.n === 3);
  // The aggressive one against the bold one: what it adds, the satellite counted as lost, what the history does not
  // measure, and the riskier fund against the base over the same five years.
  assert.deepEqual(pg.pro, ['Junta ao arrojado ' + eurT(agr.v.deg) + ' de DEG1 (mercados emergentes) e ' + eurT(agr.v.sat) + ' de Bitcoin, opcional: são as partes em que pode haver mais retorno do que no resto das ações.']);
  assert.deepEqual(pg.con, ['São também as partes em que pode haver mais perda.',
    'O satélite pode perder-se por inteiro: na pior queda conta como ' + eurT(agr.v.sat) + ' perdidos, e ela passa de ' + pc(arr.queda.pct) + ' para ' + pc(agr.queda.pct) + ' (' + eurT(agr.queda.eur) + ').',
    'O histórico não mede DEG1: conta como o FTSE All-World.',
    'A 5 anos, DEG1 rendeu menos do que VWCE (+7,0% por ano, contra +11,2%) e oscilou mais (volatilidade de 19,0%, contra 15,0%).']);
  assert.ok(r1(agr.queda.pct) > r1(arr.queda.pct));
  assert.deepEqual(B.notas, ['No histórico, DIV1 conta como o STOXX Europe 600 e DEG1 conta como o FTSE All-World, por não terem série própria.',
    'O satélite não entra no retorno, no tempo até recuperar nem no pior ano: o Folio não o mede. Na pior queda, o satélite conta como perdido por inteiro.']);
  // A riskier fund that earned more and moved less: said as it is, on the side it belongs.
  const g2 = com(mais, { D: HD() }).mais.pesar[1];
  assert.equal(g2.pro[1], 'A 5 anos, DEG1 rendeu mais do que VWCE (+17,1% por ano, contra +11,2%).');
  assert.ok(!g2.con.some((t) => /^A 5 anos/.test(t)));
  const g3 = com({ ...mais, v5: 19 }, { D: HD() }).mais.pesar[1];
  assert.equal(g3.con[g3.con.length - 1], 'A 5 anos, DEG1 oscilou mais do que VWCE (volatilidade de 19,0%, contra 15,0%).');
  assert.ok(!com(igual, { D: HD() }).mais.pesar[1].pro.concat(com(igual, { D: HD() }).mais.pesar[1].con).some((t) => /^A 5 anos/.test(t)), 'the same figures: nothing to say');
  // Figures of other spans are not held against each other.
  assert.ok(!JSON.stringify(com({ ...menos, r5: null, v5: null, m5: null }, { D: HD() }).mais.pesar).includes('anos, DEG1'));
  // Without the series: the drop is an estimate and said as one; no return, and nothing on what the history measures.
  const s = com(menos).mais;
  assert.deepEqual(s.pesar[0].pro, ['Mais ações do que o moderado: ' + pc(s.cols[0].w[0]) + ' da carteira, em vez de ' + pc(com(menos).cols[1].w[0]) + '.']);
  assert.match(s.pesar[0].con[0], /^A pior queda desde 1999, estimada, é de 32,0% \([\d.]+ €\), em vez de 29,0% no moderado: acima dos 22% que aceitas\.$/);
  assert.ok(!s.pesar[1].con.some((t) => /histórico/.test(t)));
  assert.deepEqual(s.notas, ['Na pior queda, o satélite conta como perdido por inteiro.']);
  // Without the satellite, the worst drop of the aggressive one is said only when it is deeper.
  const semSat = com(menos, { D: HD() }, 50000, { sat: false }).mais;
  assert.equal(semSat.pesar[1].pro[0], 'Junta ao arrojado ' + eurT(semSat.cols[1].v.deg) + ' de DEG1 (mercados emergentes): é a parte em que pode haver mais retorno do que no resto das ações.');
  assert.equal(semSat.pesar[1].con[0], 'É também a parte em que pode haver mais perda.');
  assert.equal(semSat.pesar[1].con.some((t) => /^A pior queda/.test(t)), r1(semSat.cols[1].queda.pct) > r1(semSat.cols[0].queda.pct));
  assert.ok(!semSat.notas.some((t) => /satélite/.test(t)), 'no satellite, no note on it');
  // A riskier fund with a series of its own is measured: nothing says it is not.
  const proprio = com(fundo('LU0908500753', 'EUR6', 'degrau', 'Ações, Europa', { r5: 40, v5: 19 }), { D: HD() }).mais;
  assert.ok(proprio.cols[1].v.deg > 0 && !JSON.stringify(proprio.pesar).includes('O histórico não mede'));
  assert.deepEqual(proprio.notas.filter((t) => /série própria/.test(t)), ['No histórico, DIV1 conta como o STOXX Europe 600, por não ter série própria.']);
  // A drop inside what is accepted is not said to be above it.
  const dentro = cenariosVM(C, M, LARGO, inst, an(menos), { txt: '50000', valor: 50000, sat: true }, D).mais;
  assert.deepEqual(dentro.cols.map((c) => c.queda.tone), ['warn', 'warn']);
  assert.match(dentro.pesar[0].con[0], /^A pior queda desde 1999, estimada, é de 32,0% \([\d.]+ €\), em vez de 29,0% no moderado\.$/);
  // Shares that earned less than the rest and never fell (a fictional history): no return is claimed, no deeper drop.
  const lento = com(menos, { D: serieDe(Array(NM).fill(0.001)) }), pl = lento.mais.pesar[0];
  assert.ok(r1(lento.mais.cols[0].hist.cagr) < r1(lento.cols[1].hist.cagr));
  assert.deepEqual(pl.pro, ['Mais ações do que o moderado: ' + pc(lento.mais.cols[0].w[0]) + ' da carteira, em vez de ' + pc(lento.cols[1].w[0]) + '.']);
  assert.deepEqual(pl.con.slice(0, 2), ['Desde 1999, uma carteira assim não rendeu mais do que o moderado: +' + pc(lento.mais.cols[0].hist.cagr) + ' por ano, contra +' + pc(lento.cols[1].hist.cagr) + '.', 'As compras de ações entram de uma vez, e não em 3 meses como no moderado.']);
  assert.ok(!pl.con.some((t) => /pior queda/.test(t)), 'a drop that is not deeper is no disadvantage');
  // An amount the moderate one also buys at once: the entry is no difference. A satellite too small to move the
  // rounded drop: the drop is not said to rise.
  const tres = com(menos, { D: HD() }, 3000), p3 = tres.mais.pesar[0];
  assert.ok(tres.cols[1].n === 1 && /^Mais ações/.test(p3.pro[0]) && !p3.con.some((t) => /entram de uma vez/.test(t)), JSON.stringify(p3));
  const fundoQ = serieDe(Array.from({ length: NM }, (_, i) => (i >= 108 && i < 120 ? -0.25 : 0.01))), raso = com(menos, { D: fundoQ }, 5000), [ra, rg] = raso.mais.cols;
  assert.ok(rg.v.sat > 0 && r1(rg.queda.pct) === r1(ra.queda.pct), `${rg.v.sat} ${rg.queda.pct} ${ra.queda.pct}`);
  assert.equal(raso.mais.pesar[1].con[1], 'O satélite pode perder-se por inteiro: na pior queda conta como ' + eurT(rg.v.sat) + ' perdidos.');
  // An amount that leaves the bold one with no more shares than the moderate one: only that is said.
  const pouco = com(menos, { D: HD() }, 500), mp = pouco.mais;
  assert.deepEqual(mp.cols.map((c) => c.k), ['arrojado']);
  assert.ok(r1(mp.cols[0].w[0]) <= r1(pouco.cols[1].w[0]));
  assert.deepEqual(mp.pesar, [{ k: 'arrojado', nome: 'Arrojado', face: '', pro: [], con: ['Com este valor, não fica com mais ações do que o moderado (' + pc(mp.cols[0].w[0]) + '): a diferença só aparece com um valor maior.'] }]);
  assert.equal(mp.falta, 'O agressivo, que junta ao arrojado uma parte de mais risco e um satélite de alto risco, não aparece: com este valor não há compras de ações.');
  assert.doesNotMatch(renderCenarios(pouco).mais, /Vantagem/);
});

test('two falls in a row: each table marks against its own scenarios, and the bolder part explains the moderate one', () => {
  const hist = (acoes, conta) => prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: int(acoes[0]), aw: int(acoes[1]), wd: int(acoes[0]), eu: int(acoes[1]), ca: int(conta), ob: int(Array(NM).fill(0)) }, h: Array.from({ length: NM }, (_, i) => Math.round(7000 * Math.pow(1.0017, i))), longo: [] });
  const segs = (v) => v.cols.concat(v.mais.cols).map((c) => (c.hist.seg ? 1 : 0)).join(''), linha = (v, T) => T.indic.find((r) => r.k === 'recupera').cel.map((x) => (x.chip ? x.chip.t : ''));
  // The three were back at the peak when shares fell again; the two bolder ones were just under it: they are marked,
  // against all the others, and the three are not.
  const a = cenariosVM(C, M, S, inst, AN, UI2, D, { D: hist([duas(0.0095), duas(0.0105)], Array(NM).fill(0.0022)) }), [arr, agr] = a.mais.cols;
  assert.equal(segs(a), '00011');
  assert.deepEqual([linha(a, a), linha(a, a.mais)], [['', '', ''], ['duas quedas seguidas', 'duas quedas seguidas']]);
  assert.ok(!a.notas.some((t) => / estava /.test(t)));
  assert.equal(a.mais.notas.length, 4, "the two marks, the funds without a series of their own, the satellite");
  assert.match(a.mais.notas[0], /^O arrojado estava a [\d,]+% do pico de 08\/2000 em 04\/2007, quando veio outra queda, de [\d,]+%: só voltou a esse pico em \d\d\/20\d\d, \d+ anos( e \d+ mes(es)?)? depois\.$/);
  assert.match(a.mais.notas[1], /^O agressivo estava a [\d,]+% do pico de 08\/2000 em 04\/2007, quando veio outra queda, de [\d,]+%: só voltou a esse pico em \d\d\/20\d\d, [^.]+ depois\. O prudente, o moderado e o dinâmico já tinham voltado ao pico nessa altura: a diferença no tempo até recuperar vem dessa segunda queda\.$/);
  assert.ok(arr.hist.rec > a.cols[1].hist.rec + 60);
  assert.match(a.porque[3].linhas.join(' '), /Duas quedas seguidas/);
  assert.doesNotMatch(a.porque.slice(0, 3).map((p) => p.linhas.join(' ')).join(' '), /Duas quedas seguidas/);
  // The other way round, with an account that loses value while shares rally (fictional): the three were all just
  // under the peak, so none is set apart from the other two and none is marked; the bolder ones were back. Their part
  // says what happened to the moderate one, which they are held against.
  const b = cenariosVM(C, M, S, inst, AN, { txt: '50000', valor: 50000, sat: true }, D, { D: hist([duas(0.0145), duas(0.0145)], Array.from({ length: NM }, (_, i) => (i >= 51 && i < 100 ? -0.004 : 0.0022))) }), mod = b.cols[1];
  assert.equal(segs(b), '00000');
  assert.deepEqual([linha(b, b), linha(b, b.mais)], [['', '', ''], ['', '']]);
  assert.ok(!b.notas.some((t) => / estava /.test(t)));
  assert.ok(mod.hist.rec > b.mais.cols[0].hist.rec + 60);
  assert.equal(mod.hist.seg, null, 'the scenario of the main table is left as it was');
  assert.match(b.mais.notas[0], new RegExp('^O moderado estava a [\\d,]+% do pico de 08/2000 em 04/2007, quando veio outra queda, de [\\d,]+%: só voltou a esse pico em ' + mod.hist.volta + ', [^.]+ depois\\. O arrojado e o agressivo já tinham voltado ao pico nessa altura: a diferença no tempo até recuperar vem dessa segunda queda\\.$'));
  assert.doesNotMatch(renderCenarios(b).topo, /duas quedas seguidas/);
  assert.match(renderCenarios(b).mais, /O moderado estava a /);
  // The bolder ones under their first peak and the lower ones with the second fall as their worst: said in the mark's note.
  const fundo2 = (f1, up, f2) => Array.from({ length: NM }, (_, i) => (i < 20 ? 0.015 : i < 40 ? -f1 : i < 90 ? up : i < 125 ? -f2 : 0.0105)), plano = Array(NM).fill(0.0022);
  const c = cenariosVM(C, M, LARGO, inst, AN, { txt: '50000', valor: 50000, sat: true }, D, { D: hist([fundo2(0.034, 0.0105, 0.021), fundo2(0.034, 0.0105, 0.021)], plano) });
  assert.deepEqual(c.cols.concat(c.mais.cols).map((x) => x.hist.de), ['06/2006', '06/2006', '08/2000', '08/2000', '08/2000']);
  assert.equal(segs(c), '00111');
  assert.match(c.mais.notas[1], /^O agressivo estava .* No prudente \(pico em 06\/2006\) e no moderado \(pico em 06\/2006\) a pior queda é a segunda: os tempos não contam desde o mesmo pico\.$/);
  // Worst falls that are not the same one, with no two falls in a row (a wide fictional band, so that the bolder ones
  // stay far under their peak in the rally): said, with the month each begins. The same fall for all: nothing is said.
  const largo = { ...LARGO, perfil: { acoes: { alvo: 40, min: 30, max: 75 }, defensivo: { alvo: 35, min: 10, max: 45 }, liquidez: { alvo: 25, min: 5, max: 40 } } }, UI3 = { txt: '250000', valor: 250000, sat: true };
  const d = cenariosVM(C, M, largo, inst, AN, UI3, D, { D: hist([fundo2(0.026, 0.006, 0.021), fundo2(0.026, 0.006, 0.021)], plano) });
  assert.deepEqual(d.mais.cols.map((x) => !!x.hist.seg), [false, false]);
  assert.equal(d.mais.notas[0], 'A pior queda não é a mesma em todos os cenários: no moderado começa em 06/2006, no arrojado começa em 08/2000 e no agressivo começa em 08/2000. Os tempos até recuperar não contam desde o mesmo pico.');
  const e = cenariosVM(C, M, largo, inst, AN, UI3, D, { D: hist([fundo2(0.034, 0.006, 0.016), fundo2(0.034, 0.006, 0.016)], plano) });
  assert.deepEqual(e.cols.concat(e.mais.cols).map((x) => x.hist.de), Array(5).fill('08/2000'));
  assert.ok(!e.mais.notas.some((t) => /não é a mesma| estava /.test(t)), JSON.stringify(e.mais.notas));
});

test('what an independent review of the bolder scenarios found', () => {
  const UI = { txt: '50000', valor: 50000, sat: true };
  // Without a riskier fund its share joins the diversifying part: the aggressive one diversifies as much as the bold
  // one, so that "adds to the bold one" is all that sets them apart.
  const a = ver(20000, LARGO).mais, [a1, a2] = a.cols;
  assert.deepEqual([a2.nao.deg, a2.v.deg, a2.v.div, a1.v.div], ['sem', 0, Math.round(0.45 * a2.G), Math.round(0.45 * a1.G)]);
  assert.ok(a2.v.sat > 0 && a1.G === a2.G);
  const eua = cenariosVM(C, M, { ...EUA, risco: { min: 25, max: 40 } }, inst, null, UI, D).mais;
  assert.ok(eua.cols[1].v.div === eua.cols[0].v.div && usVisto(eua.cols[1].eua) <= usVisto(eua.cols[0].eua));
  assert.ok(!JSON.stringify(eua.pesar).includes('mais peso dos EUA'));
  // A riskier fund of US companies: the shares end with more US than in the bold one, and that is said, with both figures.
  const tec = fundo('IE0000000AG7', 'TEC1', 'degrau', 'Ações, EUA tecnologia', { eua: 97, v5: 22 }), items = [ITEMS[0], ITEMS[1], tec];
  const t = cenariosVM(C, M, LARGO, inst, { items, picks: items.map((best) => ({ best })) }, UI, D).mais;
  assert.ok(usVisto(t.cols[1].eua) > usVisto(t.cols[0].eua));
  assert.equal(t.pesar[1].con[2], 'As ações ficam com mais peso dos EUA: ' + pc(t.cols[1].eua) + ', em vez de ' + pc(t.cols[0].eua) + ' no arrojado.');
  // An amount with which the band's maximum would leave the defensive class under its band: they look for less, in half
  // points, and the words, the first line and the topic's figure follow.
  const aperto = { acoes: { alvo: 55, min: 45, max: 70 }, defensivo: { alvo: 30, min: 20, max: 40 }, liquidez: { alvo: 15, min: 5, max: 30 } };
  const b = comBase(8000, { ...LARGO, perfil: aperto }), [b1, b2] = b.mais.cols, Kb = renderCenarios(b);
  assert.deepEqual([b1.t[0], b2.t[0], b1.teto, b1.fora, b2.fora], [66.5, 67, 'bandas', ['', '', ''], ['', '', '']]);
  assert.ok(Math.abs(b1.w[1] - 20) < 0.05, 'the defensive class at its minimum, not under it: ' + b1.w[1]);
  assert.deepEqual([b1.lema, b2.lema], ['mais ações, até onde as outras bandas deixam', 'procura mais ações, até onde as outras bandas deixam, com parte de mais risco e satélite']);
  assert.match(b.mais.intro, /^Dois cenários no limite do teu perfil: procuram 66,5% e 67% de ações, o mais que as outras bandas do teu perfil deixam com este valor\. São ideias/);
  assert.equal(b.porque[3].linhas[0], 'Procura 66,5% de ações, 20% de defensivo e 13,5% na conta: as ações até onde o defensivo e a conta ficam dentro das bandas deles.');
  assert.equal(Kb.maisV, 'ações até 66,5%');
  // With more money the same profile reaches the maximum; with less, the maximum is looked for and not reached.
  assert.deepEqual(comBase(25000, { ...LARGO, perfil: aperto }).mais.cols.map((c) => [c.t[0], c.lema.split(',')[0]]), [[70, 'ações no máximo da banda'], [70, 'procura o máximo da banda de ações']]);
  const mil = comBase(1000).mais.cols[0];
  assert.deepEqual([mil.fora[0], mil.lema], ['acima', 'procura o máximo da banda de ações']);
  // An account already under its band: any more shares would keep it there, so there are no bolder scenarios, and the
  // page says it is the amount, not the bands.
  const p4 = { acoes: { alvo: 50, min: 40, max: 75 }, defensivo: { alvo: 10, min: 5, max: 20 }, liquidez: { alvo: 40, min: 20, max: 60 } };
  const c = comBase(500, { ...S, perfil: p4, risco: { min: 5, max: 10 } }), Kc = renderCenarios(c);
  assert.deepEqual([c.mais.por, c.mais.cols.length, c.porque.length], ['valor', 0, 3]);
  assert.equal(c.mais.intro, 'Com este valor, procurar mais ações do que o dinâmico procura (50%) deixava o defensivo ou a conta abaixo da banda do teu perfil: não há cenários mais arrojados.');
  assert.equal(Kc.maisV, 'sem espaço com este valor');
  assert.doesNotMatch(Kc.topo, /recomendacoes\/arrojados/);
  // The three leave the amount in the account and the bolder ones buy: the products topic shows what they buy.
  const p5 = { acoes: { alvo: 60, min: 50, max: 75 }, defensivo: { alvo: 20, min: 10, max: 21 }, liquidez: { alvo: 20, min: 10, max: 35 } };
  const d = comBase(500, { ...S, perfil: p5, risco: { min: 5, max: 10 } }), Kd = renderCenarios(d);
  assert.deepEqual([d.cols.map((x) => x.G), d.produtos, d.mais.produtos.map((q) => q.tk)], [[0, 0, 0], [], ['VWCE', 'DIV1', 'DEG1']]);
  assert.equal(Kd.produtosV, 'VWCE, DIV1, DEG1');
  assert.match(Kd.produtos, /<table class="n cout">/);
  assert.equal((Kd.produtos.match(/só nos cenários mais arrojados/g) || []).length, 3);
  // An amount typed that buys no product at all is not asked for again.
  const e = renderCenarios(comBase(500, { ...S, perfil: { ...p5, acoes: { alvo: 60, min: 50, max: 60 } }, risco: { min: 5, max: 10 } }));
  assert.deepEqual([e.produtosV, e.produtos], ['nenhum com este valor', '<p class="hint">Com este valor, nenhum cenário compra um produto.</p>']);
  assert.deepEqual([renderCenarios(ver(null)).produtosV, renderCenarios(comBase(50000)).produtosV], ['falta o valor', 'VWCE, DIV1, XEON, DEG1, Bitcoin']);
  // The drop accepted is named only where a bolder scenario passes it.
  const dentro = comBase(50000, LARGO);
  assert.deepEqual(dentro.mais.cols.map((x) => x.queda.tone), ['warn', 'warn']);
  assert.doesNotMatch(dentro.mais.intro + dentro.porque[3].linhas[0] + dentro.porque[4].linhas[0], /que aceitas/);
  assert.match(comBase(50000).mais.intro, /e não param na queda que aceitas \(22%\)\./);
  // What is missing for a satellite comes before the switch, which is not even drawn then.
  const { fundo: _f, ...semFundo } = LARGO, f = cenariosVM(C, M, semFundo, inst, null, { ...UI, sat: false }, D);
  assert.equal(f.mais.falta, 'O agressivo, que junta ao arrojado uma parte de mais risco e um satélite de alto risco, não aparece: só com a base de ETF se mede o risco de cada fundo e falta definir o fundo de emergência para haver satélite.');
  assert.doesNotMatch(Object.values(renderCenarios(f)).join(''), /id="rcSat"/);
});
