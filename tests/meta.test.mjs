// The goal of the Projeção tab: when the plan gets there and the monthly amount that reaches it, against the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metaVM, renderMeta, lerMeta, anosDe, reforcoPara } from '../site/js/meta.js';
import { projVM, renderProj, taxSim, comPerfil } from '../site/js/projecao.js';
import { calc, projM, mLab } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check, contaLiq } from '../site/js/settings.js';
import { makeBackup } from '../site/js/backup.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const C = calc(M, makeInst(S.instrumentos)), Y0 = +C.ref.slice(0, 4), n = (s) => Number(s.replace(/[^\d-]/g, ''));
const vazio = { edit: false, v: '', a: '', erro: '' };
const com = (v, ano, ui = {}, s = S, mui = vazio) => metaVM(C, { ...s, meta: { v, ano } }, ui, mui);
const cfg = (m, c = S.cenario, s = S) => { const p = s.perfil; return { mensal: m, ra: c.acoes / 100, rd: c.defensivo / 100, rc: contaLiq(s) / 100, fase1: !!s.plano.fase1, alvoDef: p.defensivo.alvo / 100, split: { a: p.acoes.alvo / 100, d: p.defensivo.alvo / 100, c: p.liquidez.alvo / 100 } }; };

test('the month it gets there and the amount in the goal\'s year are the engine\'s, in every scenario', () => {
  const v = com(300000, Y0 + 20), casos = [S.cenario.prudente, S.cenario, S.cenario.favoravel];
  assert.deepEqual(v.linhas.map((l) => l.nome), ['Prudente', 'Base', 'Favorável']);
  casos.forEach((c, i) => {
    const p = projM(C, cfg(S.plano.mensal, c), 360);
    let q = 0; while (p[q].T < 300000 * 1.02 ** (q / 12)) q++;
    assert.equal(v.linhas[i].q, mLab(C.ref, q));
    assert.equal(n(v.linhas[i].T), Math.round(p[240].T / 1.02 ** 20));
    assert.equal(v.linhas[i].tarde, q > 240);
    // The monthly amount reaches it, and 10 € less does not.
    const x = n(v.linhas[i].prec), T = (m) => projM(C, cfg(m, c), 240)[240].T, alvo = 300000 * 1.02 ** 20;
    assert.ok(x % 10 === 0 && T(x) >= alvo && T(x - 10) < alvo);
  });
  assert.equal(v.chip, 'falta reforço');
  assert.match(v.frase, /depois da data\. Em dez\. 2046 terias [\d.]+ € de hoje e faltavam [\d.]+ €\. Para chegares a tempo: 850 € por mês\.$/);
});

test('typing the amount it asks for puts the plan on track, with the page\'s returns too', () => {
  for (const ui of [{}, { rB: 4 }, { rB: 9 }]) {
    const x = n(com(300000, Y0 + 20, ui).linhas[1].prec);
    assert.equal(com(300000, Y0 + 20, { ...ui, reforco: x }).tom, 'ok');
    assert.equal(com(300000, Y0 + 20, { ...ui, reforco: x - 10 }).tom, 'warn');
  }
});

test('the ends: reached today, overtaken by the prices, never reached, out of any reach', () => {
  const T = Math.floor(C.T);
  assert.match(com(T - 1000, Y0 + 10).frase, /^O que tens hoje já chega ao objetivo\. Em dez\. 2036 terias .* mais .* Para a data, nem precisavas de mais reforços\.$/);
  const parado = com(T - 1000, Y0 + 20, { reforco: 0, rB: 0 }, { ...S, cenario: { ...S.cenario, defensivo: 0 } });
  assert.match(parado.frase, /já chega ao objetivo\. Com 0 € por mês, no cenário base o valor não acompanha a inflação\. .* faltavam .* Para chegares a tempo: [\d.]+ € por mês/);
  assert.match(com(5e6, Y0 + 20).frase, /não chegas lá nos próximos 30 anos/);
  const longe = com(1e9, Y0 + 2);
  assert.match(longe.frase, /Nem com 1\.000\.000 € por mês chegavas a tempo\.$/);
  assert.equal(longe.linhas[1].prec, 'n/d');
  for (const v of [com(1, Y0 + 1), parado, longe]) assert.doesNotMatch(JSON.stringify(v), /NaN|Infinity|undefined/);
});

test('the smallest amount in steps of 10 €, found by halving, is the one a plain walk finds', () => {
  for (const alvo of [1, 95, 100, 101, 12345, 99999]) {
    const total = (m) => m * 3 + 50; let k = 0; while (total(k) < alvo) k += 10;
    assert.equal(reforcoPara(total, alvo), k);
  }
  assert.equal(reforcoPara(() => 0, 1), null);
});

test('when it takes more shares than the profile allows, the amount that keeps the profile is given too', () => {
  const s = { ...S, plano: { ...S.plano, fase1: false } }, v = com(300000, Y0 + 20, {}, s), x = n(v.linhas[1].prec);
  const k = n(v.risco.match(/cerca de ([\d.]+) € por mês/)[1]), alvo = 300000 * 1.02 ** 20;
  assert.ok(k > x);
  assert.ok(comPerfil(C, cfg(k, S.cenario, s), S.perfil, 240) >= alvo && comPerfil(C, cfg(k - 10, S.cenario, s), S.perfil, 240) < alvo);
  const largo = { ...s, perfil: { ...S.perfil, acoes: { ...S.perfil.acoes, max: 100 } } };
  assert.equal(com(300000, Y0 + 20, {}, largo).risco, undefined);
  // Enough with the profile kept: nothing to warn about, also with no monthly amount.
  assert.equal(com(300000, Y0 + 20, { reforco: 2000 }, s).risco, undefined);
});

test('the tax of selling all in that month, also when the goal is no whole number of years away', () => {
  const irs = taxSim(C, { ...S, plano: { ...S.plano, mensal: 850 } }, [20]).at(-1).irs / 1.02 ** 20;
  assert.ok(Math.abs(n(com(300000, Y0 + 20).notas[0].match(/cerca de ([\d.]+) €/)[1]) - irs) <= 5);
  const c = { ...C, ref: '2026-05-14' };
  for (let y = 2026; y <= 2055; y++) {
    const v = metaVM(c, { ...S, meta: { v: 200000, ano: y } }, {}, vazio), m = (y - 2026) * 12 + 7;
    assert.equal(v.dez, 'dez. ' + y);
    assert.equal(n(v.linhas[1].T), Math.round(projM(c, cfg(S.plano.mensal), m)[m].T / 1.02 ** (m / 12)));
    assert.match(v.notas[0], /o imposto seria cerca de [\d.]+ €\.$/);
  }
});

test('what is typed: the amount as people write it, a year within 30, and a message otherwise', () => {
  assert.deepEqual(anosDe('2026-12-14'), [2027, 2056]);
  assert.deepEqual(anosDe('2026-05-14'), [2026, 2055]);
  assert.deepEqual(lerMeta('300.000', ' 2046 ', C.ref), { meta: { v: 300000, ano: 2046 } });
  assert.deepEqual(lerMeta('300 000,40 €', '2046', C.ref), { meta: { v: 300000, ano: 2046 } });
  for (const v of ['', '0', '-5', '0,2', '300 mil', 'abc', '2000000000']) assert.match(lerMeta(v, '2046', C.ref).erro, /valor/, v);
  for (const a of ['', '2026', '2057', '46', '20466', 'x']) assert.match(lerMeta('300000', a, C.ref).erro, /entre 2027 e 2056/, a);
});

test('the setting is checked, goes in the backup, and an old year asks for another instead of failing', () => {
  assert.deepEqual(check({ ...S, meta: { v: 300000, ano: 2046 } }), []);
  for (const x of [null, {}, { v: 0, ano: 2046 }, { v: '1', ano: 2046 }, { v: 1, ano: 20.5 }, { v: 1, ano: 1999 }, { v: 2e9, ano: 2046 }]) assert.equal(check({ ...S, meta: x }).length, 1);
  const kept = JSON.stringify({ ...S, v: 1, meta: { v: 300000, ano: 2046 } });
  assert.deepEqual(makeBackup((k) => (k === 'money.settings.v1' ? kept : null), '2026-12-14T10:00:00Z').partes.preferencias.meta, { v: 300000, ano: 2046 });
  const velho = com(300000, 2020);
  assert.deepEqual([velho.chip, velho.linhas], ['sem data válida', undefined]);
  assert.equal(projVM(C, { ...S, meta: { v: 300000, ano: 2020 } }, {}, null).chart.pMeta, '');
});

test('the chart opens on the goal\'s year and draws it, flat in today\'s euros and rising in each year\'s', () => {
  const s = (v, ano, prazo = 'p5') => ({ ...S, sobre: { objetivo: 'reforma', prazo }, meta: { v, ano } });
  const v = projVM(C, s(300000, Y0 + 15), {}, null);
  assert.deepEqual([v.anos, v.ano, v.metaLab], [20, 15, 'objetivo (300.000 € de hoje)']);
  assert.equal(projVM(C, s(300000, Y0 + 5, 'pmais'), {}, null).anos, 30);
  const ys = (d) => d.split(/[ML]/).filter(Boolean).map((q) => +q.trim().split(' ')[1]);
  const real = projVM(C, s(300000, Y0 + 15), { hoje: true }, null), a = ys(v.chart.pMeta), b = ys(real.chart.pMeta);
  assert.equal(new Set(b).size, 1);
  assert.ok(a.every((y, i) => !i || y < a[i - 1]) && a.at(-1) >= 20 - 0.1);
  assert.ok(Math.abs(v.chart.meta.x - (60 + 15 * 570 / 20)) < 1e-9);
  assert.equal(projVM(C, s(300000, Y0 + 15), { anos: 10 }, null).chart.meta, null);
  assert.equal(projVM(C, s(1e8, Y0 + 15), {}, null).chart.pMeta, '', 'too high to draw without flattening the rest');
  assert.equal(projVM(C, S, {}, null).chart.pMeta, '');
});

test('the card: the fields without a goal, the saved goal as text, the fields again to change it', () => {
  const html = (v) => { const el = {}; renderProj(el, projVM(C, S, {}, null), renderMeta(v)); return el.innerHTML; };
  const novo = html(metaVM(C, S, {}, vazio));
  assert.match(novo, /id="pjMv"/); assert.doesNotMatch(novo, /id="pjMe"|id="pjMc"/);
  const cheio = html(com(300000, Y0 + 20));
  assert.doesNotMatch(cheio, /id="pjMv"/); // a field would keep the amount in sight when the amounts are hidden
  assert.match(cheio, /300\.000 € de hoje até ao fim de 2046/); assert.match(cheio, /id="pjMe"/);
  const muda = html(com(300000, Y0 + 20, {}, S, { edit: true, v: '"><b>', a: '2046', erro: 'x' }));
  assert.match(muda, /value="&quot;&gt;&lt;b&gt;" aria-invalid="true"/); assert.match(muda, /id="pjMc"/);
  assert.equal(renderMeta(metaVM(C, { ...S, perfil: undefined }, {}, vazio)), '');
});
