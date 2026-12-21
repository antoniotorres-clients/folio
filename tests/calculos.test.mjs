// The "Como se calcula" page (site/js/calculos.js): its worked examples must give the numbers the pages give for the
// demo, on any day (the demo's dates count back from today); every page with numbers must have its section, and every
// source its who, why and limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcVM, renderCalculos, FONTES, VERIFICADO } from '../site/js/calculos.js';
import { calc, fmt, pct, sg, excl, IRS, dt, addY, planExec } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { riscoVM, CRASH0 } from '../site/js/risco.js';
import { baseScenario } from '../site/js/resumo.js';
import { evoVM } from '../site/js/evolucao.js';
import { contaLiq } from '../site/js/settings.js';
import { JUMP } from '../site/js/refresh.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('site/index.html');
const menu = [...html.matchAll(/<a class="nl" href="#(\w+)"/g)].map((m) => m[1]);
// The pages that show numbers of their own; Dados and Definições are covered by "O extrato" and "Preços de hoje".
const PAGES = ['resumo', 'posicoes', 'semelhancas', 'evolucao', 'risco', 'historico', 'perfil', 'plano', 'projecao', 'calendario', 'recomendacoes', 'fiscalidade'];
const SOURCES = ['tr', 'eodhd', 'bce', 'alpha', 'curvo', 'eurostat', 'xetra', 'emitentes', 'justetf', 'cloudflare'];
const eur = (v, d = 2) => fmt(v, d) + ' €';
const ex = (vm, id) => Object.fromEntries(vm.secoes.find((s) => s.id === id).exemplo);

for (const day of ['2026-12-14T12:00:00Z', '2027-03-02T09:00:00Z', '2028-07-31T20:00:00Z']) {
  test(`the examples give the pages' numbers for the demo of ${day.slice(0, 10)}`, () => {
    const now = new Date(day), vm = calcVM(now);
    const { model: M, settings: S, fechos } = demoModel(now), inst = makeInst({}), C = calc(M, inst);

    const R = ex(vm, 'resumo');
    assert.ok(R['Património total'].endsWith('= ' + eur(C.T)));
    assert.equal(C.AC + C.DV + C.CASH, C.T);
    assert.ok(R['Depósitos líquidos'].endsWith('= ' + eur(C.depLiq)));
    assert.ok(R['Retorno total'].includes('= ' + sg(C.T - C.depLiq) + ' €'));
    assert.ok(R['Retorno por ano (TIR)'].includes(pct(C.tir * 100) + ':'));
    assert.ok(R['Peso das ações'].includes('= ' + pct(C.AC / C.T * 100)));

    const p = C.pos[0], P = ex(vm, 'posicoes');
    assert.ok(P['Custo'].endsWith('= ' + eur(p.custo)));
    assert.ok(P['Valor'].endsWith('= ' + eur(p.valor)));

    const E = evoVM(M, C, inst, fechos), mk = E.rows.find((r) => r.base === 'mercado'), V = ex(vm, 'evolucao');
    if (mk) assert.ok(V['Total nesse dia'].endsWith('= ' + eur(mk.tot)));
    assert.ok(V['Hoje'].includes('= ' + eur(C.T)));

    const K = ex(vm, 'risco'), rv = riscoVM(C, S, CRASH0);
    assert.ok(K['Perda'].endsWith('= ' + rv.lossEur.slice(1) + ' €'));
    assert.ok(K['Em % do património'].endsWith(rv.lossPct.slice(1)));
    assert.equal(K['Património depois da queda'], rv.depois + ' €');
    assert.equal(K['Face ao perfil (' + S.risco.min + ' a ' + S.risco.max + '%)'], rv.tag);

    const mb = baseScenario(C, S), J = ex(vm, 'projecao');
    assert.equal(J['Daqui a 10 anos (base)'], eur(mb[120].T, 0));
    assert.equal(J['Daqui a 1 ano (base)'], eur(mb[12].T, 0));
    assert.ok(J['Conta a 2% bruto'].endsWith('= ' + pct(contaLiq(S), 2) + ' líquido'));

    const PX = planExec(C, M, S.plano, inst, S.perfil);
    assert.match(ex(vm, 'plano')['Reforço pontual de 10.000 €'], /^ações [\d.]+ € \(\d+,\d% para \d+,\d%\), defensivo /);
    assert.equal(ex(vm, 'plano')['Execução'], PX.txt);

    const L = C.openLots[0], F = ex(vm, 'fiscalidade');
    assert.match(Object.entries(F).find(([k]) => /^Venda parcial/.test(k))[1], /^5\.000,00 € \+ .* de IRS \+ 1,00 € da ordem = 5\.0\d\d,\d\d €$/);
    assert.ok(F['IRS latente'].endsWith('= ' + eur(C.irs)));
    assert.ok(F[Object.keys(F)[2]].endsWith('= ' + eur(Math.max(0, IRS * (L.valor - L.custo) * (1 - excl(L.d, C.av))))));

    const Ln = C.openLots[C.openLots.length - 1], D = ex(vm, 'calendario');
    assert.equal(D['Passa 365 dias'], dt(addY(Ln.d, 0, 365)));
    assert.equal(D['Faz 8 anos (30% isento)'], dt(addY(Ln.d, 8)));
  });
}

test('the Recomendações example is scored by the page\'s own method', () => {
  const nota = ex(calcVM(new Date('2026-12-14T12:00:00Z')), 'recomendacoes');
  const k = Object.keys(nota).find((x) => x.startsWith('Nota em '));
  // By hand: custo (0,25 − 0,12) ÷ 0,25 = 0,52; dimensão log10(5000/300) ÷ 2 = 0,611; menos EUA 0,40;
  // risco ½(1 − 0,5) + ½(1 − 0,75) = 0,375; retorno por risco 10 ÷ 15 = 0,667. Base global: .30, .25, .20, .15, .10.
  const byHand = Math.round((0.30 * (10 / 15) + 0.25 * 0.375 + 0.20 * 0.52 + 0.15 * (Math.log10(5000 / 300) / 2) + 0.10 * 0.40) * 100);
  assert.ok(nota[k].endsWith('= ' + byHand + ' em 100'), nota[k]);
});

test('every page with numbers has its section: what it shows, how, an example, its limits and its sources', () => {
  const vm = calcVM(new Date('2026-12-14T12:00:00Z'));
  for (const id of PAGES) {
    assert.ok(menu.includes(id), id + ' is not in the menu');
    const s = vm.secoes.find((x) => x.pagina === id);
    assert.ok(s, 'no section for ' + id);
    assert.ok(s.mostra && s.como.length && s.exemplo.length && s.limites.length && s.fontes.length, id);
    for (const f of s.fontes) assert.ok(FONTES.some((x) => x.id === f), id + ': unknown source ' + f);
    for (const [k, v] of s.exemplo) assert.ok(k && v && !/NaN|undefined|null|Infinity/.test(k + v), id + ': ' + k + ' ' + v);
  }
  assert.ok(menu.includes('calculos'));
  assert.match(html, /<section class="pane" id="calculos"/);
});

test('every source says what it gives, who it is, why it can be trusted, its limits and how often Folio asks', () => {
  assert.deepEqual(SOURCES.filter((id) => !FONTES.some((x) => x.id === id)), []);
  for (const x of FONTES) {
    for (const k of ['nome', 'da', 'quem', 'fiavel', 'limite', 'uso']) assert.ok(typeof x[k] === 'string' && x[k].length > 3, x.id + '.' + k);
    assert.ok(x.limites.length > 0, x.id);
  }
  assert.match(VERIFICADO, /^\d{4}-\d{2}-\d{2}$/);
  // The limits the code relies on, as the sources state them and as the code sets them.
  const all = (id) => { const x = FONTES.find((f) => f.id === id); return [x.limite, x.uso, ...x.limites, x.fiavel].join(' '); };
  assert.match(all('eodhd'), /20 pedidos por dia/);
  assert.match(all('eodhd'), new RegExp(fmt(JUMP * 100) + '%'));
  assert.match(all('alpha'), /25 pedidos por dia/);
  assert.match(all('cloudflare'), /100\.000 pedidos por dia/);
});

test('the page is drawn whole, never masked, and names no address of a source', () => {
  const el = { innerHTML: '' };
  renderCalculos(el, calcVM(new Date('2026-12-14T12:00:00Z')));
  const h = el.innerHTML;
  assert.match(h, /^<div data-nomask>/);
  assert.ok(!/https?:|www\.|\.com\b|\.eu\b/i.test(h));
  for (const id of ['cs-ideias', 'cs-palavras', 'cs-fontes', ...PAGES.map((p) => 'cs-' + p)]) assert.ok(h.includes(`id="${id}"`), id);
  for (const b of h.matchAll(/data-cs="([\w-]+)"/g)) assert.ok(h.includes(`id="${b[1]}"`), b[1]);
  assert.ok(!/NaN|undefined/.test(h));
});
