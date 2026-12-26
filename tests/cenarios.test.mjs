// The three scenarios of Recomendações (site/js/cenarios.js) on the fictional demo portfolio: the weights each one
// looks for, the split against Plano's one-off reinforcement and the engine, the limits that are the user's (the drop
// accepted, the horizon, the emergency fund), the entry in parts and what is recorded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check } from '../site/js/settings.js';
import { NIVEIS } from '../site/js/sugestao.js';
import { pontualVM, PEQUENA } from '../site/js/pontual.js';
import { CENARIOS, FASEAR, EUA_MUNDO, piorQueda, acoesDaQueda, alvosDe, cenario, cenariosVM, renderCenarios } from '../site/js/cenarios.js';

const D = '2026-12-21', inst = makeInst({}), { model: M, settings: S } = demoModel(new Date(D + 'T12:00:00Z')), C = calc(M, inst);
const LARGO = { ...S, risco: { min: 25, max: 40 } }; // a drop accepted that leaves room above the profile's target
const ver = (X, s = S, o = {}) => cenariosVM(C, M, s, inst, null, { txt: X === null ? '' : String(X), valor: X, naConta: false, sat: true, ...o }, D);
const soma = (c) => Object.values(c.v).reduce((a, b) => a + b, 0);
// A fictional analysis of an ETF base: one pick for each category, none of them held.
const AN = { items: [], picks: [{ best: { isin: 'IE0000000AB2', tk: 'NUC1', eua: 60 } }, { best: { isin: 'IE0000000AE5', tk: 'DIV1', eua: 0 } }, { best: { isin: 'IE0000000AG7', tk: 'DEG1', eua: 0 } }] };
const comBase = (X, s = S, o = {}) => cenariosVM(C, M, s, inst, AN, { txt: String(X), valor: X, naConta: false, sat: true, ...o }, D);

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
    const v = ver(X, S, { naConta }), p = pontualVM(C, M, S, inst, { txt: String(X), valor: X, naConta }), mod = v.cols[1];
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
  assert.match(v.frase.t, /^Com 50\.000 €, o cenário moderado, o que segue os alvos do teu perfil, compra 24\.626 € de ações e 18\.194 € de defensivo e deixa 7\.180 € na conta\. O prudente compra menos 8\.987 € de ações\. Uma carteira assim caiu 29,0% na pior queda desde 1999, mais do que os 22% que aceitas\.$/);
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
  assert.deepEqual(v.linhas.map((l) => l.onde), ['VWCE', 'DIV1', 'DEG1', 'cripto ou outro, opcional', 'XEON', 'fica na conta']);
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
  assert.equal(cenariosVM(C, M, S, inst, null, { txt: 'abc', valor: null, naConta: false, sat: true }, D).erro, 'Escreve um valor em euros maior do que zero.');
  assert.match(ver(7000, S, { naConta: true }).erro, /^A conta só tem 6\.300,00 €/);
  assert.equal(ver(3000, S, { naConta: true }).cols[1].v.conta, 1243);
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
  // Without the base there is no fund to diversify with: nothing to record there. Without a plan, nothing at all.
  assert.deepEqual(ver(50000, LARGO).registos.map((r) => !!r), [true, false, false]);
  const { plano, ...semPlano } = LARGO;
  assert.deepEqual(ver(50000, semPlano).registos, [null, null, null]);
  assert.equal(ver(50000, semPlano).linhas[0].onde, 'um ETF global de ações, por escolher');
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
  assert.match(K.outros, /Cripto \(Bitcoin, Ether\)/);
  const vazio = renderCenarios(ver(null));
  assert.doesNotMatch(vazio.topo, /<table/);
  assert.match(vazio.porque, /Escreve um valor no topo da página/);
  const erro = renderCenarios(cenariosVM(C, M, S, inst, null, { txt: 'x', valor: null, naConta: false, sat: true }, D));
  assert.match(erro.topo, /aria-invalid="true" aria-describedby="rcErr"/);
  const { perfil, ...semPerfil } = S;
  assert.equal(renderCenarios(ver(null, semPerfil)).topo, '');
  for (const h of [K, vazio]) assert.doesNotMatch(Object.values(h).join(''), /[\u2013\u2014]/);
});
