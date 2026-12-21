// The conclusion each page opens with (site/js/mais.js draws it), in the states of the portfolio and of the settings
// that change it. Resumo and Fiscalidade are in mais.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { posVM, renderPos } from '../site/js/posicoes.js';
import { evoVM } from '../site/js/evolucao.js';
import { riscoVM } from '../site/js/risco.js';
import { prepare, histVM, renderHist } from '../site/js/historico.js';
import { planoVM, renderPlano } from '../site/js/plano.js';
import { projVM, renderProj } from '../site/js/projecao.js';
import { calVM, renderCal } from '../site/js/calendario.js';

const inst = makeInst({}), HOJE = '2026-12-21';
const { model: M, settings: S } = demoModel(new Date(HOJE + 'T12:00:00Z'));
const C = calc(M, inst), VWCE = 'IE00BK5BQT80';
const sem = (...ks) => { const s = { ...S }; for (const k of ks) delete s[k]; return s; };
const precos = (x, so) => ({ ...M, precos: Object.fromEntries(Object.entries(M.precos).map(([k, v]) => [k, { ...v, p: !so || so === k ? v.p * x : v.p }])) });
const conta = { ...M, tx: [], mig: [] }, uma = { ...M, tx: M.tx.slice(0, 1) };

test('Posições: the gain, and the funds that lose', () => {
  const t = (m, s = S) => posVM(calc(m, inst), m, s, inst).frase.t;
  assert.equal(t(M), 'Os teus fundos valem 2.967,00 € mais do que pagaste (+9,7%). Nenhum está a perder.');
  assert.equal(t(precos(0.6)), 'Os teus fundos valem 10.459,80 € menos do que pagaste (-34,2%). Todos estão a perder.');
  assert.match(t(precos(0.8, VWCE)), /^Os teus fundos valem [\d.,]+ € mais .* A perder: VWCE\.$/);
  assert.equal(t(conta), 'Não tens fundos em carteira: só o dinheiro da conta.');
  assert.match(t(uma), /^O teu fundo vale 801,00 € mais do que pagaste \(\+33,4%\)\.$/);
  const X = 'IE00XXXXXXX1', m = { ...M, tx: M.tx.concat({ d: M.ref, t: 'B', isin: X, un: 100, amt: 5001, fee: 1, tax: 0 }) }, el = {};
  renderPos(el, posVM(calc(m, inst), m, S, inst));
  assert.match(el.innerHTML, /Para veres: .*#posicoes\/custos">[^<]*falta a TER de IE00XXXXXXX1/, 'what is missing is named in the essential part');
});

test('Evolução: the value against what was put in', () => {
  const t = (m) => evoVM(m, calc(m, inst), inst).frase.t;
  assert.equal(t(M), 'A carteira vale 39.867,00 €, 3.367,00 € mais do que depositaste (+9,2%).');
  assert.equal(t(precos(0.6)), 'A carteira vale 26.440,20 €, 10.059,80 € menos do que depositaste (-27,6%).');
  assert.match(t({ ...M, mov: M.mov.concat({ d: M.ref, t: 'LEV', v: -36500 }) }), /e já tiraste dela tanto ou mais do que depositaste\.$/);
});

test('Risco: the fall against what the user accepts, and whether it forces a sale', () => {
  const F = (q, s = S, c = C) => { const { t, tone } = riscoVM(c, s, q).frase; return [t, tone]; };
  assert.deepEqual(F(20), ['Uma queda de 20% das ações fica dentro do que aceitas e não te obriga a vender ações.', 'ok']);
  assert.deepEqual(F(35), ['Uma queda de 35% das ações fica no limite do que aceitas, mas não te obriga a vender ações.', 'warn']);
  assert.deepEqual(F(50), ['Uma queda de 50% das ações passa do que aceitas, mas não te obriga a vender ações.', 'bad']);
  assert.deepEqual(F(0), ['Sem queda não há perda: arrasta a régua para simular uma.', 'ok']);
  assert.deepEqual(F(35, sem('risco')), ['Uma queda de 35% das ações não te obriga a vender ações. Define em Dados a queda que aceitas, para saberes se é de mais.', '']);
  const aqui = { ...S, fundo: { despesas: 2000, meses: 6 }, fora: undefined };
  assert.deepEqual(F(50, aqui), ['Uma queda de 50% das ações passa do que aceitas, e o defensivo e a liquidez acima do fundo de emergência não chegam para a cobrir.', 'bad']);
  assert.match(F(50, { ...aqui, risco: undefined })[0], /é uma perda maior do que o defensivo e a liquidez acima do fundo de emergência\. Define/);
  assert.equal(F(35, S, calc(conta, inst))[0], 'Não tens ações: uma queda delas não te tira nada.');
  // The sentence and the figures under it never disagree.
  for (let q = 1; q <= 50; q++) for (const s of [S, aqui]) { const v = riscoVM(C, s, q); assert.equal(/não te obriga a vender/.test(v.frase.t), v.coverOk); assert.equal(/passa do que aceitas/.test(v.frase.t), v.tone === 'bad'); }
});

const N = 335, eq = Array.from({ length: N }, (_, i) => (i >= 108 && i < 120 ? -4170 : 1000)); // fictional series, as in historico.test.mjs
const D = prepare({ m0: 1998 * 12 + 11, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: eq, aw: eq, wd: eq, eu: eq, ca: Array(N).fill(100), ob: eq.map((_, i) => (i % 2 ? 40 : -10)) }, h: eq.map((_, i) => Math.round(7000 * 1.002 ** i)), longo: [] });
const hist = (c, s) => histVM(c, s, inst, D, { prof: 'atual', eq: 50, def: 'ca' }, { crash: 35, lossE: 1, lossP: 1, hoje: HOJE });

test('Histórico: the worst crisis on today\'s positions', () => {
  const a = 'Se a pior crise desde 12/1998 (crise financeira) se repetisse hoje, sem venderes, perdias 10.119 €, 25,4% do património';
  assert.deepEqual(hist(C, S).frase, { tone: 'bad', t: a + ': mais do que os 22% que aceitas.' });
  assert.deepEqual(hist(C, { ...S, risco: { min: 20, max: 30 } }).frase, { tone: 'ok', t: a + ': dentro dos 30% que aceitas.' });
  assert.deepEqual(hist(C, sem('risco')).frase, { tone: '', t: a + '. Define em Dados a queda que aceitas, para saberes se é de mais.' });
  assert.equal(hist(calc(conta, inst), S).frase.t, 'Nenhuma das crises desde 12/1998 te fazia perder dinheiro com a carteira de hoje.');
  for (const s of [S, sem('risco'), sem('perfil', 'cenario', 'risco')]) { const el = {}; renderHist(el, hist(C, s)); assert.doesNotMatch(el.innerHTML, /undefined|NaN/); assert.equal((el.innerHTML.match(/class="mt"/g) || []).length, 7); }
});

test('Plano: where the monthly amount goes now, and whether what was bought follows the plan', () => {
  const F = (s, m = M) => planoVM(calc(m, inst), m, s, inst, HOJE).frase, pl = (x) => ({ ...S, plano: { ...S.plano, ...x } });
  assert.deepEqual(F(S), { tone: 'ok', t: 'O reforço mensal de 800 € vai todo para XEON até jul. 2027 (estimativa). O que compraste segue o plano.' });
  assert.deepEqual(F(pl({ fase1: false })), { tone: 'warn', t: 'O reforço mensal de 800 € divide-se por 440 € em VWCE, 240 € em XEON e 120 € na conta. O que compraste não segue o plano.' });
  assert.deepEqual(F(pl({ inicio: '2027-02-01' })), { tone: '', t: 'O reforço mensal de 800 € vai todo para XEON até jul. 2027 (estimativa). O plano começa a 01/02/2027.' });
  assert.match(F(sem('cenario')).t, /vai todo para XEON até o defensivo chegar a 30%\./);
  assert.match(F(pl({ mensal: 10 })).t, /vai todo para XEON: no cenário base, o defensivo não chega a 30% em 10 anos\./);
  const cheio = { ...S.perfil, acoes: { ...S.perfil.acoes, alvo: 65, max: 70 }, defensivo: { ...S.perfil.defensivo, alvo: 20, min: 10 } }; // already at its target
  for (const s of [{ ...S, perfil: cheio }, { ...sem('cenario'), perfil: cheio }]) assert.match(F(s).t, /divide-se por 520 € em VWCE, 160 € em XEON e 120 € na conta\./);
  assert.equal(F(sem('perfil')).t, 'Falta definir o perfil para saberes para onde vai cada reforço.');
  assert.equal(F(sem('perfil', 'plano')).t, 'Falta definir o perfil e o plano de reforço para saberes para onde vai cada reforço.');
  const el = {}; renderPlano(el, planoVM(C, M, S, inst, HOJE), '<i></i>');
  assert.match(el.innerHTML, /Para veres: <a href="#plano\/classes">[^<]*Ações acima da banda<\/a>/);
});

test('Projeção: what was changed on the page is said, with the way back; nothing without a change', () => {
  assert.equal(projVM(C, S, {}, null).mudado, '');
  assert.equal(projVM(C, S, { rB: S.cenario.acoes, reforco: S.plano.mensal, anos: 30, ano: 4 }, null).mudado, '');
  const v = projVM(C, S, { rB: 5, rF: 8.5, hoje: true, reforco: 900 }, null), el = {};
  assert.equal(v.mudado, 'Mudaste nesta visita: reforço de 900 € por mês (no plano, 800 €); ações a 5% no cenário base (nas preferências, 7%); ações a 8,5% no cenário favorável (nas preferências, 9,5%); valores em euros de hoje.');
  renderProj(el, v);
  assert.ok(el.innerHTML.indexOf('id="pjRepor"') > 0 && el.innerHTML.indexOf('id="pjRepor"') < el.innerHTML.indexOf('class="mais"'));
  for (const id of ['pjN20', 'pjRef', 'pjAno']) assert.ok(el.innerHTML.indexOf(`id="${id}"`) < el.innerHTML.indexOf('class="mais"'), id + ' changes the conclusion: it stays in sight');
});

test('Calendário: the next three months, the next step and what is left to settle; every date on the page once', () => {
  const V = (s, m = M) => calVM(calc(m, inst), m, s, inst);
  assert.deepEqual(V(S).frase, { tone: 'warn', t: 'Tens 4 datas nos próximos 3 meses, a primeira a 22/12/2026. Tens um passo por fazer. Há 2 pontos por confirmar.' });
  assert.equal(V(S).conf.length, 2, 'the sentence and the section count the same');
  const pend = V({ ...S, revisao: undefined, fundo: { despesas: 2000, meses: 6 }, fora: undefined });
  assert.match(pend.frase.t, /Tens uma decisão por tomar\./);
  assert.ok(pend.perto.some((x) => x.data === 'Sem data'));
  const nada = { v: 1 }, so = { v: 1, ref: '2026-07-06', nomes: {}, precos: { [VWCE]: { p: 100, d: '2026-07-06', src: 'x' } }, tx: [{ d: '2026-07-06', t: 'B', isin: VWCE, un: 1, amt: 100, fee: 0 }], mov: [{ d: '2026-07-03', t: 'DEP', v: 200 }] };
  assert.deepEqual(V(nada, so).frase, { tone: '', t: 'Não tens datas nos próximos 3 meses: a próxima é a 30/06/2027.' });
  assert.deepEqual(V(nada, so).perto.map((x) => [x.data, x.estado]), [['30/06/2027', 'próximo passo']]);
  assert.match(V({ v: 1, lembretes: [{ d: '2026-08-01', t: 'x' }] }, so).frase.t, /^Tens uma data nos próximos 3 meses, a 01\/08\/2026\.$/);
  for (const [s, m] of [[S, M], [nada, so], [sem('plano'), M], [sem('perfil', 'plano', 'cenario'), M], [{ ...S, plano: { ...S.plano, inicio: '2025-10-01' } }, M]]) {
    const v = V(s, m), txt = (L) => L.map((x) => x.data + x.texto).sort();
    assert.deepEqual(txt([...v.perto, ...v.depois, ...v.feito]), txt(v.cal));
    assert.ok(v.cal.filter((x) => x.st === 'seguinte').every((x) => v.perto.some((y) => y.texto === x.texto)));
    assert.ok(v.perto.every((x) => !/Passam? 365 dias/.test(x.texto)));
  }
  const el = {}; renderCal(el, V(S));
  assert.ok(el.innerHTML.indexOf('id="cConf"') < el.innerHTML.indexOf('class="mais"'), 'what is to confirm stays in sight');
});
