// The three scenarios of Recomendações (site/js/cenarios.js) on the fictional demo portfolio: the weights each one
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
import { CENARIOS, FASEAR, EUA_MUNDO, piorQueda, acoesDaQueda, alvosDe, cenario, cenariosVM, renderCenarios, factos, filtra, daLista, lePergunta, GARANTIA } from '../site/js/cenarios.js';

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
  assert.deepEqual(alvosDe(pf, 'arrojado'), [57.5, 27.5, 15]);
  assert.deepEqual(alvosDe(pf, 'prudente', 40), [45, 40, 15], 'down to the minimum of the band, no further');
  assert.deepEqual(alvosDe(pf, 'arrojado', 40), [55, 30, 15], 'never under the target');
  assert.deepEqual(alvosDe(pf, 'arrojado', 56), [56, 29, 15]);
  for (const n of NIVEIS) {
    const p = { acoes: { alvo: n.a[0], min: n.a[1], max: n.a[2] }, defensivo: { alvo: n.d[0], min: n.d[1], max: n.d[2] }, liquidez: { alvo: n.l[0], min: n.l[1], max: n.l[2] } };
    for (const c of CENARIOS) for (const teto of [Infinity, 30]) {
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
  assert.match(v.frase.t, /^Com 50\.000 €, o cenário moderado, o que segue os alvos do teu perfil, compra 19\.701 € de VWCE, 4\.925 € de EXUS e 18\.194 € de XEON e deixa 7\.180 € na conta\. O prudente compra menos 8\.987 € de ações\. Uma carteira assim caiu 29,0% na pior queda desde 1999, mais do que os 22% que aceitas\.$/);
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
  assert.equal((K.porque.match(/<section>/g) || []).length, 3);
  assert.match(K.antes, /<ul class="cant">/);
  assert.match(K.outros, /Bitcoin, comprado na app da Trade Republic/);
  const vazio = renderCenarios(ver(null));
  assert.doesNotMatch(vazio.topo, /<table/);
  assert.match(vazio.porque, /Escreve um valor no topo da página/);
  const erro = renderCenarios(cenariosVM(C, M, S, inst, null, { txt: 'x', valor: null, mau: 'novo', sat: true }, D));
  assert.match(erro.topo, /id="rcAmt"[^>]*aria-describedby="rcDica rcErr" aria-invalid="true">/);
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

test('the three amounts are read as typed: an empty field is zero, and the first that is not an amount is named', () => {
  assert.deepEqual(lePergunta({ txt: '75.000', txtConta: '8000', txtPrazo: '' }), { valor: 75000, conta: 8000, prazo: 0, mau: '' });
  assert.deepEqual(lePergunta({ txt: '', txtConta: ' ', txtPrazo: '' }), { valor: null, conta: 0, prazo: 0, mau: '' });
  assert.deepEqual(lePergunta({ txt: '', txtConta: '', txtPrazo: '500,50' }), { valor: 0, conta: 0, prazo: 500.5, mau: '' });
  for (const [k, q] of [['novo', { txt: 'x' }], ['conta', { txt: '1', txtConta: '-5' }], ['prazo', { txtPrazo: '1e99' }]]) {
    const r = lePergunta(q);
    assert.deepEqual([r.valor, r.mau], [null, k]);
  }
  assert.match(ver(0).erro, /^Escreve quanto tens para investir/);
  assert.match(ver(0, S, { prazo: 8000 }).erro, /^Escreve quanto tens para investir/, 'a term deposit alone is nothing to invest');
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
  const sem = { ...S, fundo: { ...S.fundo, despesas: 1 } }, w = ver(47000, sem, { conta: 3000 });
  assert.deepEqual(w.indic.find((r) => r.k === 'hoje').cel.map((x) => x.t), ['3.000 €', '3.000 €', '3.000 €']);
  assert.match(w.porque[2].ordens, /^Hoje, com o que já está na conta: 3\.000 € de VWCE\. Quando os 47\.000 € entrarem: [\d.]+ € de VWCE/);
  // The two parts of the first month add up to it.
  const n = (t) => Number(t.replace(/\./g, '')), [, a, b] = w.porque[2].ordens.match(/: ([\d.]+) € de VWCE\. .*?: ([\d.]+) € de VWCE/);
  assert.equal(n(a) + n(b), w.cols[2].v.nuc);
  // The records of the plan do not change with where the money is.
  assert.deepEqual(w.registos[2].lista[0].compras[S.plano.acoesIsin], w.cols[2].v.nuc);
});

test('a term deposit stays where it is, counts as defensive and never as the emergency fund', () => {
  const sem = ver(50000), com = ver(50000, S, { prazo: 8000 }), incl = ver(50000, S, { prazo: 5000, incl: true });
  assert.equal(com.valor, 50000, 'it is not part of what is invested');
  com.cols.forEach((c, i) => {
    assert.ok(Math.abs(soma(c) - 50000) < 0.01);
    assert.ok(c.v.def < sem.cols[i].v.def, 'less of the defensive ETF');
    assert.ok(Math.abs(c.T1 - sem.cols[i].T1 - 8000) < 5, 'the portfolio has the deposit on top');
  });
  assert.match(com.frase.t, /Os 8\.000 € a prazo ficam onde estão e contam como defensivo\./);
  assert.equal(com.antes.find((x) => x.k === 'aprazo').tone, 'warn');
  // Already in the balance: the total does not grow, and the account has that much less for the fund.
  assert.ok(Math.abs(incl.cols[1].T1 - sem.cols[1].T1) < 5);
  const f = (v) => v.antes.find((x) => x.k === 'fundo').t;
  assert.equal(f(com), f(sem));
  const naTR = { ...S, fora: [], fundo: { ...S.fundo } }, fe = naTR.fundo.despesas * naTR.fundo.meses;
  assert.ok(fe > 1300 && fe <= 6300, 'the demo fund fits in the balance, not in what the deposit leaves');
  assert.match(f(ver(50000, naTR, { prazo: 5000 })), /^Fundo de emergência completo/);
  assert.match(f(ver(50000, naTR, { prazo: 5000, incl: true })), /^Faltam /);
  assert.match(ver(50000, S, { prazo: 8000, incl: true }).erro, /não pode incluir um depósito a prazo de 8\.000,00 €/);
  assert.match(ver(0, S, { conta: 3000, prazo: 5000, incl: true }).erro, /^A conta só tem 1\.300,00 € além do depósito a prazo/);
  const K = renderCenarios(com);
  assert.match(K.topo, /id="rcIncl"><span>O saldo da conta no Folio \(6\.300,00 €\) já inclui/);
  assert.doesNotMatch(renderCenarios(sem).topo, /rcIncl/);
});

test('more in the bank than the deposit guarantee covers is said, with all the deposits added up', () => {
  const g = (v) => v.antes.find((x) => x.k === 'garantia');
  assert.equal(GARANTIA, 100000);
  assert.equal(g(ver(50000)), undefined);
  assert.equal(g(ver(75000, S, { conta: 3000, prazo: 8000 })), undefined, '6.300 + 75.000 + 8.000 is under it');
  assert.match(g(ver(90000, S, { prazo: 8000 })).t, /^Quando os 90\.000 € entrarem, ficas com 104\.300 € em depósitos/);
  assert.equal(g(ver(90000, S, { prazo: 5000, incl: true })), undefined, 'a deposit in the balance counts once');
});

test('recovery times that hardly differ come with the reason and the euros that do', () => {
  const v = comBase(50000, LARGO, {}, { D: HD() }), rec = v.cols.map((c) => c.hist.rec);
  assert.ok(Math.max(...rec) - Math.min(...rec) <= 18, `${rec}`);
  assert.match(v.nota, /^O tempo até recuperar muda pouco entre os cenários porque/);
  assert.match(renderCenarios(v).topo, /<p class="hint">O tempo até recuperar muda pouco/);
  assert.equal(ver(50000).nota, '', 'nothing to explain without the series');
});
