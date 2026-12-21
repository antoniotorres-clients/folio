// The Projeção tab (site/js/projecao.js), on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, projM, fmt } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { projVM, renderProj, taxSim, withRates, prazoDe, deHoje, postoHoje } from '../site/js/projecao.js';
import { check, contaLiq } from '../site/js/settings.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const C = calc(M, makeInst({}));
const ui = { reforco: null, anos: 10, ano: 10, rP: null, rB: null, rF: null };
const n = (s) => Number(s.replace(/\./g, ''));

test('three scenarios from the settings, ordered prudent < base < favourable, with the plan\'s amount', () => {
  const v = projVM(C, S, ui, null);
  assert.equal(v.ref, S.plano.mensal);
  assert.equal(v.hasP && v.hasF, true);
  const y10 = v.tabela[4];
  assert.ok(n(y10.pru) < n(y10.bas) && n(y10.bas) < n(y10.fav));
  assert.equal(n(v.tabela[0].inv), Math.round(C.T + 12 * S.plano.mensal));
  assert.match(v.intro, /Retorno do defensivo: 1,5% \/ 2,3% \/ 3,0%; conta: 1,4% líquido nos 3 cenários/); // the account's 2,0% gross, less 28%
  assert.equal(v.projInfl, ''); // without the Histórico data
});

test('the gain of each year carries its own sign: a negative return shows a loss', () => {
  const up = projVM(C, S, ui, null).tabela[4];
  assert.match(up.ganho, /^\+\d/);
  assert.equal(up.ganhoTone, 'ok');
  const neg = { ...S, conta: { bruta: 0, desde: null }, cenario: { ...S.cenario, acoes: -3, defensivo: -1, prudente: { acoes: -6, defensivo: -2 }, favoravel: { acoes: 1, defensivo: 0 } } };
  const down = projVM(C, neg, ui, null).tabela[0];
  assert.match(down.ganho, /^-\d/);
  assert.equal(down.ganhoTone, 'bad');
});

test('the account earns its own gross rate less 28%; older settings keep their net rate in the scenario', () => {
  assert.equal(contaLiq(S), 2 * 0.72);
  assert.equal(contaLiq({ cenario: { acoes: 7, defensivo: 2.3, conta: 1.8 } }), 1.8);
  assert.equal(contaLiq({ cenario: { acoes: 7, defensivo: 2.3 } }), 0);
  assert.deepEqual(check({ ...S, cenario: { acoes: 7, defensivo: 2.3 } }), []);
  assert.match(projVM(C, { ...S, conta: undefined, cenario: { ...S.cenario, conta: 1.8 } }, ui, null).intro, /conta: 1,8% líquido/);
});

test('only the base without the other two scenarios; nothing without plan, profile or scenario', () => {
  const b = projVM(C, { ...S, cenario: { acoes: 7, defensivo: 2.3, conta: 1.8 } }, ui, null);
  assert.equal(b.hasP || b.hasF, false);
  assert.equal(b.tabela[0].pru, '');
  assert.equal(b.chart.area, '');
  assert.match(b.intro, /Define os cenários prudente e favorável em Dados/);
  assert.equal(projVM(C, { ...S, plano: undefined }, ui, null).falta, 'Para projetar, falta o plano de reforço.');
});

test('the page controls: amount, year and equity returns, for the visit and for Histórico', () => {
  const v = projVM(C, S, { ...ui, reforco: 1200, ano: 3, rB: 5 }, null);
  assert.equal(v.refFmt, '1.200');
  assert.deepEqual(v.tabela.map((r) => [r.ano.split(' (')[0], r.sel]), [['Ano 1', false], ['Ano 2', false], ['Ano 3', true], ['Ano 5', false], ['Ano 8', false], ['Ano 10', false]]); // the year in focus joins the table
  assert.equal(projVM(C, S, { ...ui, ano: 5 }, null).tabela.find((r) => r.sel).ano.startsWith('Ano 5'), true);
  const w = withRates(S, { rP: 2, rB: 5, rF: null });
  assert.deepEqual([w.cenario.prudente.acoes, w.cenario.acoes, w.cenario.favoravel.acoes], [2, 5, S.cenario.favoravel.acoes]);
  assert.equal(S.cenario.acoes, 7); // the settings stay as they were
});

test('the sale simulation grows the tax with time, and the scenarios are checked', () => {
  const t = taxSim(C, S);
  assert.deepEqual(t.map((x) => x.n), [0, 2, 5, 8, 10]);
  assert.ok(t[4].irs > t[1].irs);
  assert.deepEqual(check({ cenario: { acoes: 7, defensivo: 2, conta: 1, prudente: { acoes: 4 } } }), ['Cenário prudente: indica o retorno das ações e do defensivo.']);
});

test('it opens on the horizon of the profile, and the buttons and the year stay inside it', () => {
  const abre = (prazo, u = {}) => { const v = projVM(C, { ...S, sobre: prazo ? { objetivo: 'reforma', prazo } : undefined }, u, null); return [v.anos, v.ano]; };
  assert.deepEqual([null, 'p3', 'p5', 'p10', 'p20', 'pmais'].map((p) => abre(p)), [[10, 10], [10, 3], [10, 5], [10, 10], [20, 20], [30, 30]]);
  assert.deepEqual(abre('p20', { anos: 30 }), [30, 30]);
  assert.deepEqual(abre('p20', { anos: 10 }), [10, 10]);
  assert.deepEqual(abre('p5', { anos: 20 }), [20, 20]);
  assert.deepEqual(abre('p20', { anos: 10, ano: 18 }), [10, 10]);
  assert.deepEqual(abre('p20', { anos: 7 }), [20, 20]);
  assert.equal(prazoDe({}), 10);
});

test('every horizon follows the engine month by month, with its table, its labels and places wide enough to point at', () => {
  const p = S.perfil, cfg = { mensal: S.plano.mensal, ra: 0.07, rd: 0.023, rc: contaLiq(S) / 100, fase1: true, alvoDef: p.defensivo.alvo / 100, split: { a: p.acoes.alvo / 100, d: p.defensivo.alvo / 100, c: p.liquidez.alvo / 100 } };
  const M30 = projM(C, cfg, 360);
  for (const anos of [10, 20, 30]) {
    const v = projVM(C, S, { anos }, null);
    for (const r of v.tabela) assert.equal(r.bas, fmt(M30[12 * Number(r.ano.match(/^Ano (\d+)/)[1])].T));
    assert.equal(v.tabela.at(-1).inv, fmt(C.T + 12 * anos * S.plano.mensal));
    assert.equal(v.chart.cols.length, 11);
    assert.equal(v.chart.xl.length, 6);
    assert.equal(v.chart.pBase.split('L').length, anos + 1);
    assert.match(v.projQueda, new RegExp('no ano ' + (anos - 2) + ' '));
    assert.doesNotMatch(JSON.stringify(v), /NaN|Infinity|undefined/);
  }
});

test('in today\'s euros the values shrink with the inflation and each amount counts at its own date', () => {
  const a = projVM(C, S, { anos: 20 }, null), b = projVM(C, S, { anos: 20, hoje: true }, null);
  assert.equal(a.frase, b.frase);
  assert.match(a.frase, new RegExp(a.tabela.at(-1).bas.replace('.', '\\.') + ' €, que compram o que hoje compram ' + b.tabela.at(-1).bas.replace('.', '\\.') + ' €'));
  assert.ok(Math.abs(n(a.tabela.at(-1).bas) / 1.02 ** 20 - n(b.tabela.at(-1).bas)) <= 1);
  let put = C.T;
  for (let m = 1; m <= 240; m++) put += S.plano.mensal / 1.02 ** (m / 12);
  assert.equal(b.tabela.at(-1).inv, fmt(put));
  assert.ok(n(b.tabela.at(-1).inv) > n(a.tabela.at(-1).inv) / 1.02 ** 20, 'more than the whole sum divided');
  assert.match(b.intro, /em euros de hoje, antes de IRS \(2% de inflação por ano\)/);
  assert.deepEqual([a.comp.a, a.comp.d], [b.comp.a, b.comp.d]);
  assert.ok(Math.abs(n(b.comp.ae) + n(b.comp.de) + n(b.comp.cce) - n(b.comp.tot)) <= 2);
});

test('money left in the account under the inflation shows a loss in today\'s euros, not a gain', () => {
  const K = { ...C, AC: 0, DV: 0, CASH: 10000, T: 10000, openLots: [] }, s = { ...S, plano: { ...S.plano, mensal: 0, fase1: false } };
  assert.equal(projVM(K, s, { anos: 20 }, null).tabela.at(-1).ganhoTone, 'ok');
  const r = projVM(K, s, { anos: 20, hoje: true }, null);
  assert.equal(r.tabela.at(-1).ganhoTone, 'bad');
  assert.equal(r.tabela.at(-1).inv, '10.000');
  assert.equal(r.projReforco, '');
  assert.ok(Math.abs(postoHoje(10000, 0, 20) - 10000) < 1e-9 && deHoje(1, 0) === 1);
});

test('shares above the profile\'s maximum are said, with the value of keeping the profile', () => {
  const s = { ...S, plano: { ...S.plano, fase1: false } }, v = projVM(C, s, { anos: 30 }, null);
  assert.match(v.acima, /ações seriam 7\d,\d% da carteira, acima do máximo do teu perfil \(60%\)/);
  const cerca = n(v.acima.match(/cerca de ([\d.]+) €/)[1]);
  assert.ok(cerca < n(v.tabela.at(-1).bas) && cerca > n(v.tabela.at(-1).bas) * 0.8, String(cerca));
  assert.match(projVM(C, s, { anos: 30, hoje: true }, null).acima, /€ de hoje, sem contar o IRS/);
  const largo = { ...s, perfil: { ...S.perfil, acoes: { ...S.perfil.acoes, max: 100 } } };
  assert.equal(projVM(C, largo, { anos: 30 }, null).acima, '');
});

test('the tax of a later sale grows on, and Fiscalidade\'s years give what they gave', () => {
  const curto = taxSim(C, S), longo = taxSim(C, S, [2, 5, 8, 10, 20, 30]);
  assert.deepEqual(longo.slice(0, 5), curto);
  assert.ok(longo[6].irs > longo[5].irs && longo[5].irs > curto[4].irs);
  assert.match(projVM(C, S, { anos: 30 }, null).projIrs, /^ano 5: .*ano 10: .*ano 20: .*ano 30: [\d.]+ €$/);
});

test('the page: the horizon and the euros pressed, the year\'s slider up to the end', () => {
  const el = {};
  renderProj(el, projVM(C, S, { anos: 30, hoje: true }, null));
  assert.match(el.innerHTML, /id="pjN30" data-pjanos="30" aria-pressed="true"/);
  assert.match(el.innerHTML, /id="pjReal" data-pjhoje="1" aria-pressed="true"/);
  assert.match(el.innerHTML, /id="pjAno" min="1" max="30"/);
  assert.match(el.innerHTML, /Projeção a 30 anos/);
});
