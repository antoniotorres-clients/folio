// The Ficha Técnica (site/js/calculos.js, site/js/bibliografia.js): its worked examples must give the numbers the pages
// give for the demo, on any day (the demo's dates count back from today); every page with numbers must have its section
// and a link to it, and no note of its own on method or sources; every source its who, why and limits; and every
// document its link, what it supports, where it is used and the day it was opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { calcVM, renderCalculos, FONTES, VERIFICADO } from '../site/js/calculos.js';
import { BIBLIOGRAFIA, BIB_EMPRESAS, citadas } from '../site/js/bibliografia.js';
import { SOURCES as PEDIDAS } from '../worker/site.js';
import { calc, fmt, pct, sg, excl, IRS, dt, addY, planExec } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { riscoVM, CRASH0 } from '../site/js/risco.js';
import { baseScenario } from '../site/js/resumo.js';
import { evoVM } from '../site/js/evolucao.js';
import { contaLiq } from '../site/js/settings.js';
import { JUMP } from '../site/js/refresh.js';
import { cenariosVM } from '../site/js/cenarios.js';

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

test('the Recomendações example gives the scenarios the page gives for the demo', () => {
  const now = new Date('2026-12-14T12:00:00Z'), E = ex(calcVM(now), 'recomendacoes');
  const { model: M, settings: S } = demoModel(now), inst = makeInst({}), C = calc(M, inst);
  const [pru, mod] = cenariosVM(C, M, S, inst, null, { txt: '50000', valor: 50000, sat: true }, '2026-12-14').cols;
  assert.equal(E['Prudente compra'], 'base global ' + eur(pru.v.nuc, 0) + ', defensivo ' + eur(pru.v.def, 0) + ', conta ' + eur(pru.v.conta, 0));
  assert.equal(E['Produtos'], 'VWCE (ações: base global, IE00BK5BQT80), EXUS (ações: diversificar, IE0006WW1TQ4), XEON (defensivo, LU0290358497)');
  assert.match(E['Diversificar, da lista pública'], /^EXUS: Ações, mundo desenvolvido sem EUA, domicílio: Irlanda, acumulação, TER 0,15%; cumpre o que a lista pública mostra/);
  assert.equal(E['Moderado procura'], '55% de ações, 30% de defensivo, 15% na conta (os alvos do perfil)');
  assert.ok(E['Moderado compra'].startsWith('base global ' + eur(mod.v.nuc, 0) + ', diversificar ' + eur(mod.v.div, 0)));
  assert.ok(E['Pior queda, no moderado'].includes('−' + pct(mod.queda.pct) + ', ou ' + eur(mod.queda.eur, 0)));
  assert.match(E['Ações que a queda aceite permite'], /^aceitas até 22%: 43,3% de ações, lido entre 40% de ações \(−20%\) e 60% \(−32%\)$/);
  assert.match(E['Entrada, no prudente'], /: 6 partes de [\d.]+ €, uma por mês$/);
});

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

test('every page with numbers links to its section, and every section names its sources and documents', () => {
  const vm = calcVM(new Date('2026-12-14T12:00:00Z')), ids = vm.secoes.map((s) => s.id);
  assert.match(html, /<h1 id="h-calculos">Ficha Técnica<\/h1>/);
  assert.doesNotMatch(html, /Como se calcula/);
  for (const id of [...PAGES, 'dados']) {
    const pane = html.match(new RegExp('<section class="pane" id="' + id + '".*?</header>'))[0], to = pane.match(/<a class="ftl" href="#calculos\/(\w+)">/);
    assert.ok(to, id + ' has no link to the Ficha Técnica');
    assert.equal(vm.secoes.find((s) => s.id === to[1]).pagina, id, id + ' links to the section of another page');
  }
  for (const id of ids) {
    assert.ok(vm.secoes.find((s) => s.id === id).fontes.length, id + ' has no source');
    assert.ok(citadas(id).length, id + ' has no document');
  }
});

test('no page keeps a note on its sources: they are in the Ficha Técnica', () => {
  // The names of the sources in what a page writes, comments aside. Left out: the lists of facts, the Ficha Técnica
  // itself and refresh.js, whose report says what came just now and from where.
  const fora = ['calculos.js', 'bibliografia.js', 'instruments.js', 'refresh.js'];
  for (const f of readdirSync(new URL('../site/js/', import.meta.url)).filter((x) => x.endsWith('.js') && !fora.includes(x))) {
    let code = read('site/js/' + f).replace(/^\s*\/\/.*$/gm, '').replace(/([;,{}\]]) \/\/ .*$/gm, '$1');
    if (f === 'posicoes.js') code = code.replace('/^EODHD/.test(src)', ''); // the kept price's source, shown as "última atualização"
    const hit = code.match(/.{0,60}(?:EODHD|Curvo|Eurostat|Alpha Vantage|\bHICP\b|EONIA|iBoxx|FTSE Russell|Deutsche Börse|Como se calcula).{0,40}/);
    assert.equal(hit && hit[0], null, f);
  }
});

test('the bibliography: every document has its link, who wrote it, what it supports, where and when it was opened', () => {
  const vm = calcVM(new Date('2026-12-14T12:00:00Z')), secs = vm.secoes.map((s) => s.id), all = BIBLIOGRAFIA.flatMap((g) => g.itens);
  for (const k of ['id', 'url']) assert.equal(new Set(all.map((x) => x[k])).size, all.length, 'a repeated ' + k);
  for (const g of BIBLIOGRAFIA) assert.ok(g.titulo && g.intro && g.itens.length, g.id);
  for (const x of all) {
    assert.ok(x.nome && x.quem && x.da.length > 10, x.id);
    assert.equal(new URL(x.url).protocol, 'https:', x.id);
    assert.ok(x.onde.length && x.onde.every((o) => secs.includes(o)), x.id + ': ' + x.onde);
    if (x.aberto === null) assert.match(x.nota || '', /^Não abriu a \d\d\/\d\d\/\d{4}/, x.id);
    else assert.match(x.aberto, /^\d{4}-\d{2}-\d{2}$/, x.id);
  }
  // Every place the Worker asks, and every article of the law the page names, is in the list.
  const dono = (h) => h.split('.').slice(h.endsWith('europa.eu') ? -3 : -2).join('.');
  for (const h of PEDIDAS) assert.ok(all.some((x) => dono(new URL(x.url).hostname) === dono(h)), h + ' is asked for data and not in the bibliography');
  const artigos = [...JSON.stringify([vm.secoes, vm.fontes]).matchAll(/artigo (\d+)\.º/g)].map((m) => m[1]);
  assert.ok(artigos.length);
  for (const n of artigos) assert.ok(all.some((x) => x.id === 'cirs-' + n), 'artigo ' + n + '.º');
});

test('the sections of Empresas, Descobrir and Radar de Fundos, with their documents, are only where the pages are', () => {
  const draw = (...a) => { const el = { innerHTML: '' }; renderCalculos(el, calcVM(new Date('2026-12-14T12:00:00Z')), ...a); return el.innerHTML; }, sem = draw(), com = draw(true);
  assert.doesNotMatch(sem, /cs-empresas|cs-descobrir|cs-mapa|cs-radar|sec\.gov/);
  const all = BIBLIOGRAFIA.flatMap((g) => g.itens);
  for (const x of BIB_EMPRESAS.itens) {
    assert.equal(com.split('href="' + x.url + '"').length, 3, x.id + ': in the section and in the bibliography');
    assert.ok(x.nome && x.quem && x.da.length > 10 && /^\d{4}-\d{2}-\d{2}$/.test(x.aberto) && !all.some((y) => y.id === x.id || y.url === x.url), x.id);
  }
  for (const re of [/Lado a lado: cada número/, /Próximos resultados: o dia/, /O dia dos próximos resultados é estimado/, /Média = soma dos lugares/, /Valor em bolsa = último preço/, /Movimento = número de ações agora/]) { assert.match(com, re); assert.doesNotMatch(sem, re); }
  for (const b of com.matchAll(/data-cs="([\w-]+)"/g)) assert.ok(com.includes(`id="${b[1]}"`), b[1]);
  assert.ok(!/NaN|undefined/.test(com));
});

test('the page is drawn whole, never masked, and an address of a source is only a link to click', () => {
  const el = { innerHTML: '' };
  renderCalculos(el, calcVM(new Date('2026-12-14T12:00:00Z')));
  const h = el.innerHTML;
  assert.match(h, /^<div data-nomask>/);
  const semLinks = h.replace(/<a href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/g, '');
  assert.ok(!/https?:|www\.|\bsrc=/i.test(semLinks));
  for (const b of BIBLIOGRAFIA.flatMap((g) => g.itens)) assert.ok(h.includes('href="' + b.url.replace(/&/g, '&amp;') + '"'), b.id);
  for (const b of h.matchAll(/href="#calculos\/(\w+)"/g)) assert.ok(h.includes(`id="cs-${b[1]}"`), b[1]);
  for (const id of ['cs-ideias', 'cs-palavras', 'cs-fontes', 'cs-bibliografia', ...PAGES.map((p) => 'cs-' + p)]) assert.ok(h.includes(`id="${id}"`), id);
  for (const b of h.matchAll(/data-cs="([\w-]+)"/g)) assert.ok(h.includes(`id="${b[1]}"`), b[1]);
  assert.ok(!/NaN|undefined/.test(h));
});
