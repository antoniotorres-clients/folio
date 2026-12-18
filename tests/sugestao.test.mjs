// The profile of the setup (site/js/sugestao.js): the table of model profiles, the suggestion, the reserve in the
// account, what the CSV answers, and the six parts, on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check, segueBce, bcePossivel } from '../site/js/settings.js';
import { NIVEIS, QUEDAS, OBJETIVOS, PRAZOS, PARTES, perfilDe, nivelDe, quedaDe, cenarioDe, sugere, comReserva, doCsv, mensalDe, estado, contagem, porExtenso } from '../site/js/sugestao.js';

const today = '2026-12-14';
const { model: M, settings: S } = demoModel(new Date(today + 'T12:00:00Z'));
const inst = makeInst({}), C = calc(M, inst);
const so = (objetivo, prazo) => ({ objetivo, prazo });

test('every model profile adds up to 100%, keeps each target inside its band and passes the checks of Dados', () => {
  assert.equal(NIVEIS.length, 5);
  for (const n of NIVEIS) {
    assert.equal(n.a[0] + n.d[0] + n.l[0], 100, n.nome);
    for (const [alvo, min, max] of [n.a, n.d, n.l]) assert.ok(min <= alvo && alvo <= max, n.nome);
    const p = perfilDe(n);
    assert.deepEqual(check({ v: 1, perfil: p, cenario: cenarioDe(5) }), [], n.nome);
    assert.equal(NIVEIS[nivelDe(p)], n);
  }
  // Calm to bold: more shares and a deeper historic drop at each level.
  for (let i = 1; i < 5; i++) assert.ok(NIVEIS[i].a[0] > NIVEIS[i - 1].a[0] && NIVEIS[i].queda > NIVEIS[i - 1].queda);
});

test('a profile of one\'s own is no level; the words given to each class are kept', () => {
  assert.equal(nivelDe(S.perfil), -1); // the demo's 55/30/15
  assert.equal(nivelDe(undefined), -1);
  assert.equal(perfilDe(NIVEIS[2], S.perfil).liquidez.funcao, 'fundo de emergência');
  assert.equal(perfilDe(NIVEIS[2]).liquidez.funcao, 'reserva à mão');
});

test('the drops accepted map to the risk setting and back', () => {
  QUEDAS.forEach(([max, min], i) => { assert.ok(min < max); assert.equal(quedaDe({ min, max }), i); assert.deepEqual(check({ v: 1, risco: { min, max } }), []); });
  assert.equal(quedaDe({ min: 15, max: 22 }), -1);
  assert.equal(quedaDe(undefined), -1);
});

test('the suggestion is the more careful of the horizon and the drop, with its reason', () => {
  assert.equal(sugere(so('reforma', 'pmais'), 4).n, 4);
  assert.match(sugere(so('reforma', 'pmais'), 4).porque, /mesmo/);
  assert.equal(sugere(so('reforma', 'pmais'), 3).n, 3);
  assert.match(sugere(so('reforma', 'pmais'), 3).porque, /queda que aguentas decide/);
  assert.equal(sugere(so('crescer', 'p5'), 4).n, 1);
  assert.match(sugere(so('crescer', 'p5'), 4).porque, /prazo é curto/);
  // A date that cannot wait takes one level off the horizon.
  assert.equal(sugere(so('casa', 'p10'), 4).n, 1);
  assert.match(sugere(so('casa', 'p10'), 4).porque, /data não espera/);
  assert.equal(sugere(so('casa', 'p3'), 4).n, 0);
  // Nothing without every answer.
  assert.equal(sugere(so('reforma'), 2), null);
  assert.equal(sugere(so(undefined, 'p10'), 2), null);
  assert.equal(sugere(so('reforma', 'p10'), -1), null);
  assert.equal(sugere(undefined, 2), null);
  for (const [k] of OBJETIVOS) for (const [p] of PRAZOS) for (let q = 0; q < 5; q++) assert.ok(NIVEIS[sugere(so(k, p), q).n]);
});

test('the scenarios of an expected return: 2 points either side, the defensive at 1.5, 2 and 2.5%', () => {
  const c = cenarioDe(5);
  assert.deepEqual(c, { acoes: 5, defensivo: 2, prudente: { acoes: 3, defensivo: 1.5 }, favoravel: { acoes: 7, defensivo: 2.5 } });
  assert.deepEqual(check({ v: 1, cenario: cenarioDe(3) }), []);
});

test('a reserve in the account above its target moves the target up and takes it from the defensive class', () => {
  const p = perfilDe(NIVEIS[3]); // 60/30/10
  assert.equal(comReserva(p, 4000, 40000), null); // 10%: it fits
  const r = comReserva(p, 6000, 40000); // 15%
  assert.deepEqual([r.de, r.para, r.defDe, r.defPara, r.curto], [10, 15, 30, 25, false]);
  assert.deepEqual([r.perfil.liquidez.min, r.perfil.liquidez.max, r.perfil.defensivo.min, r.perfil.defensivo.max], [10, 20, 15, 35]);
  assert.equal(r.perfil.acoes.alvo, 60);
  assert.deepEqual(check({ v: 1, perfil: r.perfil }), []);
  // The defensive class cannot give more than it has: what is still short is said.
  const x = comReserva(perfilDe(NIVEIS[4]), 30000, 40000); // 75% of the portfolio
  assert.equal(x.defPara, 0);
  assert.equal(x.curto, true);
  assert.deepEqual(check({ v: 1, perfil: x.perfil }), []);
  // A profile of one's own is the user's, and nothing to adjust without a portfolio.
  assert.equal(comReserva(S.perfil, 30000, 40000), null);
  assert.equal(comReserva(p, 6000, 0), null);
});

test('the CSV answers the main ETF of each class, the usual monthly buy, the move and today\'s weights', () => {
  const h = doCsv(C, M, today);
  assert.equal(inst(h.acoesIsin).classe, 'Ações');
  assert.equal(inst(h.defIsin).classe, 'Defensivo');
  assert.ok(h.mensal > 0 && h.mensal % 10 === 0);
  assert.equal(h.sucursal, M.mig.map((m) => m.d).sort()[0]);
  assert.ok(Math.abs(h.peso.acoes + h.peso.defensivo + h.peso.liquidez - 100) < 0.01);
  assert.deepEqual(doCsv(null, null, today), {});
});

test('the monthly contribution counts only buys that recur at about the same amount', () => {
  const B = (d, isin, amt) => ({ d, t: 'B', isin, un: 1, amt, fee: 0, tax: 0 });
  const S = (d, isin, amt) => ({ d, t: 'S', isin, un: 1, amt, fee: 1 });
  // The demo's plan: 800 € a month in one ETF since October; the one-off buy of August stays out.
  assert.equal(doCsv(C, M, today).mensal, 800);
  // A portfolio built in a few months, with a switch from one ETF to another: nothing recurs, no suggestion.
  const build = [B('2026-07-03', 'A', 20000), B('2026-08-05', 'A', 9000), B('2026-09-02', 'B', 6000), S('2026-10-01', 'A', 5000),
    B('2026-10-01', 'C', 5000), B('2026-11-04', 'B', 500), B('2026-12-02', 'B', 500)];
  assert.equal(mensalDe(build, today), null);
  // The same build-up, then a plan of 500 € in B for three months: only the plan counts.
  assert.equal(mensalDe(build.concat(B('2026-10-02', 'B', 501)), today), 500);
  // Two plans add up; a top-up of the same ETF in another month leaves the usual amount as it was.
  const two = ['2026-09', '2026-10', '2026-11', '2026-12'].flatMap((m) => [B(m + '-02', 'A', 300), B(m + '-02', 'D', 100)]);
  assert.equal(mensalDe(two.concat(B('2026-08-20', 'A', 4000)), today), 400);
  // Buys older than six months do not count.
  assert.equal(mensalDe(['2026-01', '2026-02', '2026-03', '2026-04'].map((m) => B(m + '-02', 'A', 300)), today), null);
  assert.equal(mensalDe([], today), null);
});

test('the six parts: none done on a first visit, all done in the demo', () => {
  // No part for the links: the login is the key to the server, and the reference data come from it.
  assert.equal(PARTES.length, 6);
  assert.ok(!PARTES.some(([nm]) => nm === 'Ligações'));
  const vazio = estado({ S: {}, M: null });
  assert.deepEqual(vazio, [false, false, false, false, false, false]);
  assert.deepEqual(contagem(vazio), { feitas: 0, total: 6 });
  const demo = estado({ S, M });
  assert.deepEqual(demo, [true, true, true, true, true, true]);
  assert.deepEqual(contagem(demo), { feitas: 6, total: 6 });
});

test('the profile in words leaves a blank for every answer missing, and none once all is given', () => {
  const blanks = (L) => L.flat().filter(([t]) => t === null).length;
  const vazio = porExtenso({ S: {}, C: null, inst });
  assert.equal(vazio.length, 6);
  assert.equal(blanks(vazio), 16);
  const cheio = porExtenso({ S, C, inst });
  assert.equal(blanks(cheio), 0);
  const txt = cheio.map((l) => l.map(([t]) => t).join(''));
  assert.match(txt[1], /^Invisto para a independência financeira, daqui a 10 a 20 anos, e aguento uma queda de até 22% sem vender\.$/);
  assert.match(txt[2], /^O meu perfil é à medida: 55% em ações, 30% no defensivo e 15% na conta\.$/);
  assert.match(txt[3], /^Quero de lado 6 meses de despesas, 5\.400 €, noutro banco\.$/);
  assert.match(txt[4], /^Reforço 800 € por mês, em VWCE e XEON\.$/);
  assert.match(txt[5], /^Revejo tudo de três em três meses\. A conta rende-me 2% ao ano\.$/);
  assert.equal(txt[6], undefined, 'no line for the prices: they come with the login');
});

test('an account that follows the ECB takes each new rate, and says so in words', () => {
  const B = { ...S, conta: { bruta: 2, desde: null, bce: true } };
  assert.deepEqual(check(B), []);
  assert.equal(segueBce(B, { taxa: 2, data: '2026-12-16' }), null, 'the same rate changes nothing');
  assert.deepEqual(segueBce(B, { taxa: 1.75, data: '2026-12-16' }).conta, { bruta: 1.75, desde: null, bce: true });
  assert.equal(segueBce({ ...S, conta: { bruta: 2.5, desde: null } }, { taxa: 1.75, data: '2026-12-16' }), null, 'a rate of ones own stays');
  assert.equal(segueBce(B, null), null);
  assert.notDeepEqual(check({ ...S, conta: { bce: true } }), [], 'following needs a rate kept');
  // So the choice is offered only with a rate to keep: the ECB's last answer, or the account's own rate kept.
  assert.equal(bcePossivel({ taxa: 2.5, data: '2026-12-17' }, undefined), true, 'the ECB answered');
  assert.equal(bcePossivel(null, { bruta: 2, desde: null }), true, 'a rate kept stays until a refresh brings the ECB\'s');
  assert.equal(bcePossivel(null, undefined), false, 'no answer and nothing kept: only a rate typed by hand');
  assert.equal(bcePossivel(undefined, { bruta: undefined, desde: null, bce: true }), false);
  assert.equal(bcePossivel({ taxa: NaN }, {}), false);
  const txt = porExtenso({ S: B, C, inst }).map((l) => l.map(([t]) => t).join(''));
  assert.match(txt[5], /A conta segue a taxa do BCE: 2% ao ano\.$/);
});

test('the objective and the horizon are checked like any other setting, and the demo passes', () => {
  assert.deepEqual(check({ v: 1, sobre: { objetivo: 'casa', prazo: 'p5' } }), []);
  assert.deepEqual(check({ v: 1, sobre: { objetivo: 'casa' } }), []);
  assert.equal(check({ v: 1, sobre: { objetivo: 'ferias' } }).length, 1);
  assert.equal(check({ v: 1, sobre: { prazo: 'p7' } }).length, 1);
  assert.equal(check({ v: 1, sobre: null }).length, 1);
  assert.deepEqual(check(S), []); // the demo, with the dates demo.js sets
});
