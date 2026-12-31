// The closing prices of Empresas (site/js/cotacoes.js) with a fictional market, and what the page makes of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESES, VAZIAS, checkCot, comTrocas, estadoCot, falta, hojeNY, leDesd, leDia, loadCot, mesesAntes, pedeCot, precoAuto, saveCot, serieDe, ultimo, variacao, COT_KEY } from '../site/js/cotacoes.js';
import { empVM, ladoVM, prepara, renderEmp } from '../site/js/empresas.js';
import { EMPRESAS } from './fixtures/empresas.mjs';

const HOJE = '2026-12-31', T = ['EXA', 'EX-B', 'EXC'], KEY = 'a'.repeat(64);
const dia = (d, EXA, mais = {}) => ({ d, p: { EXA, ...mais }, falta: ['EXV', 'BEX', 'OUR'] });
// A market where EXA closes at preco(day). fechado: days without any; antes(n, body): an answer in place of the real one.
function mercado({ preco = () => 50, fechado = [], desd = [], antes = () => null } = {}) {
  const pedidos = [], esperas = [];
  const fetchFn = async (url, o) => {
    const b = JSON.parse(o.body); pedidos.push(b.dia || 'desd');
    assert.deepEqual([url, o.method, o.headers.Authorization], ['./api/mercado', 'POST', 'Bearer ' + KEY]);
    const x = antes(pedidos.length, b); if (x) return x;
    if (b.desdobramentos) return Response.json({ results: desd });
    return Response.json(fechado.includes(b.dia) ? { resultsCount: 0 } : { resultsCount: 9, results: [{ T: 'EXA', c: preco(b.dia) }, { T: 'EX.B', c: 10 }, { T: 'ZZZ', c: 1 }] });
  };
  return { pedidos, esperas, fetchFn, espera: async (ms) => { esperas.push(ms); } };
}
async function corre(m, C = VAZIAS, hoje = HOJE, tickers = T) {
  const disse = [], r = await pedeCot({ C, key: KEY, tickers, hoje, guarda: (c) => { C = c; }, avisa: (e) => disse.push(e), fetchFn: m.fetchFn, espera: m.espera });
  return { r, C, disse };
}

test('the days: the last one that is over in New York, and the end of each of the twelve months before', () => {
  assert.equal(hojeNY(Date.parse('2026-12-31T03:00:00Z')), '2026-12-30', 'in Lisbon it is already the day after');
  assert.deepEqual(['2026-12-31', '2026-12-28', '2026-12-27', '2026-12-26'].map(ultimo), ['2026-12-30', '2026-12-25', '2026-12-25', '2026-12-25']);
  const M = mesesAntes('2026-03-05');
  assert.deepEqual([M.length, M[0], M[1], M[2], M[11]], [12, '2026-02', '2026-01', '2025-12', '2025-03']);
});

test('the first time: the last close with its splits, and then the months, the newest first; the second time nothing', async () => {
  const m = mercado({ desd: [{ ticker: 'EX.B', execution_date: '2026-06-01', split_from: 1, split_to: 4 }, { ticker: 'ZZZ', execution_date: '2026-06-01', split_from: 1, split_to: 2 }] }), { r, C, disse } = await corre(m);
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(m.pedidos.slice(0, 5), ['2026-12-30', 'desd', '2026-12-29', '2026-11-30', '2026-10-30'], '31 October was a Saturday');
  assert.equal(m.pedidos.length, 15);
  assert.equal(C.antes.d, '2026-12-29');
  assert.deepEqual(C.dia, { d: '2026-12-30', p: { EXA: 50, 'EX-B': 10 }, falta: ['EXC'] }, 'the companies of the list alone, by the symbol of the accounts');
  assert.deepEqual(C.desd, [['EX-B', '2026-06-01', 4]]);
  assert.deepEqual(Object.keys(C.meses).length, MESES);
  assert.deepEqual([disse[0], disse[1], disse[13]], [{ feitos: 0, dia: true }, { feitos: 0 }, { feitos: 12 }]);
  assert.deepEqual(checkCot(C), []);
  const outra = mercado(); await corre(outra, C);
  assert.deepEqual(outra.pedidos, []);
  // The next working day: that day and the splits; and in January, December too.
  const seg = mercado(), dep = await corre(seg, C, '2027-01-05');
  assert.deepEqual(seg.pedidos, ['2027-01-04', 'desd', '2027-01-01', '2026-12-31'], 'the market opened in between, for all that is known');
  assert.equal(dep.C.antes.d, '2027-01-01');
  assert.deepEqual([Object.keys(dep.C.meses).length, dep.C.meses['2025-12']], [12, undefined], 'the oldest one goes');
});

test('a holiday: the open day before it, and nothing kept is asked again', async () => {
  const m = mercado({ fechado: ['2026-12-25', '2026-05-29'] }), { C } = await corre(m, VAZIAS, '2026-12-28');
  assert.deepEqual([C.dia.d, C.meses['2026-05'].d], ['2026-12-24', '2026-05-28']);
  const outra = mercado({ fechado: ['2026-12-25'] }), r = await corre(outra, C, '2026-12-28');
  assert.deepEqual([outra.pedidos, r.C.dia.d, r.r], [['2026-12-25'], '2026-12-24', { ok: true }]);
  // The source does not have the last day yet: the one before.
  const cedo = mercado({ antes: (n) => (n === 1 ? Response.json({ ok: false, erro: 'dia' }, { status: 404 }) : null) });
  assert.equal((await corre(cedo)).C.dia.d, '2026-12-29');
});

test('the limit of the free plan: a wait of a minute, and at a second refusal the rest stays for the next visit', async () => {
  const limite = () => Response.json({ ok: false, erro: 'limite' }, { status: 429 }), m = mercado({ antes: (n) => (n === 6 ? limite() : null) }), a = await corre(m);
  assert.deepEqual([a.r.ok, m.esperas, m.pedidos.length], [true, [61000], 16]);
  const b = await corre(mercado({ antes: (n) => (n >= 6 ? limite() : null) }));
  assert.deepEqual([b.r, b.C.dia.d, Object.keys(b.C.meses).length], [{ ok: false, erro: 'limite' }, '2026-12-30', 2]);
  const pausas = mercado({ antes: () => limite() }); await corre(pausas);
  assert.deepEqual([pausas.pedidos.length, pausas.esperas.length], [2, 1], 'it does not insist');
  const resto = mercado(); await corre(resto, b.C);
  assert.equal(resto.pedidos.length, 10, 'only what was missing');
});

test('what fails: said by its name, and no price is kept without the splits of its day', async () => {
  const cai = (x) => mercado({ antes: () => { if (x instanceof Error) throw x; return x; } });
  for (const [x, erro] of [[Response.json({ erro: 'codigo' }, { status: 401 }), 'codigo'], [Response.json({ erro: 'config' }, { status: 503 }), 'config'], [new Error('x'), 'rede'], [new Response('<html>', { status: 200 }), 'fonte'], [Response.json({ results: [{ T: 'ZZZ', c: 1 }] }), 'fonte'], [Response.json({}), 'fonte']]) {
    const { r, C } = await corre(cai(x));
    assert.deepEqual([r, C], [{ ok: false, erro }, VAZIAS]);
  }
  const semDesd = mercado({ antes: (n, b) => (b.desdobramentos ? new Response('', { status: 502 }) : null) });
  assert.deepEqual((await corre(semDesd)).C, VAZIAS);
  assert.throws(() => leDesd({ results: [], next_url: 'x' }, T), /resposta/, 'half a list');
  assert.throws(() => leDia({ resultsCount: 1, results: [{ T: 'EXA', c: 1 }] }, '2026-12-30', T), /resposta/, 'a market with most of the companies missing is cut short');
  assert.equal(leDia({ resultsCount: 0 }, '2026-12-25', T), null);
});

test('the open day before the last close: the one kept when nothing opened in between, or asked for, and never an older one', async () => {
  const C = (await corre(mercado())).C, um = mercado(), a = await corre(um, C, '2027-01-01');
  assert.deepEqual([um.pedidos, a.C.antes], [['2026-12-31', 'desd', '2026-12-31'], C.dia], 'yesterday is already here; the last one is the end of December');
  const feriado = mercado({ fechado: ['2027-01-01'] }), b = await corre(feriado, a.C, '2027-01-05');
  assert.deepEqual([feriado.pedidos.slice(0, 3), b.C.antes.d], [['2027-01-04', 'desd', '2027-01-01'], '2026-12-31'], 'a holiday in between: the one before it is kept here');
  const longe = mercado({ antes: (n) => (n === 3 ? new Response('', { status: 502 }) : null) }), c = await corre(longe, a.C, '2027-01-15');
  assert.deepEqual([c.r.ok, c.C.dia.d, c.C.antes], [false, '2027-01-14', null], 'two weeks later it is not the day before');
  assert.deepEqual(falta(c.C, '2027-01-15', T).antes, true, 'asked again in the next visit');
  // What was kept before there was one: only that is asked.
  const velho = { ...C }; delete velho.antes; assert.deepEqual(checkCot(velho), []);
  const so = mercado(), d = await corre(so, velho); assert.deepEqual([so.pedidos, d.C.antes.d], [['2026-12-29'], '2026-12-29']);
});

test('a split after the accounts: the number of shares goes with it, and a number not known stays so', () => {
  const C = com({ desd: [['EXA', '2026-12-01', 4]] }), n = (acoes) => comTrocas(muda({ acoes }), C).E.get('EXA').acoes;
  assert.deepEqual([n(100), n(null), comTrocas(muda({ acoes: 100 }), com()).E.get('EXA').acoes], [400, null, 100]);
});

test('how much a price changed: per share of today, and not known when the accounts show a split that the source has not', () => {
  const C = { ...VAZIAS, dia: dia('2026-12-30', 60), desd: [['EXA', '2026-12-10', 2]] }, c = { t: 'EXA' };
  assert.deepEqual([variacao(C, c, dia('2026-12-29', 50)), variacao(C, c, dia('2026-11-30', 100))].map((v) => v.toFixed(1)), ['20.0', '20.0']);
  assert.deepEqual([variacao(C, { t: 'EXV' }, dia('2026-12-29', 50)), variacao(C, c, null)], [null, null]);
  const s = { t: 'EXA', trocas: [{ de: '2026-10-28', k: 3 }] };
  assert.equal(variacao(C, s, dia('2026-09-30', 100)), null);
  assert.equal(variacao(C, s, dia('2026-11-30', 100)).toFixed(1), '20.0', 'only between the two days');
});

test('a company that enters the list: what was kept without it is asked again', () => {
  const C = { ...VAZIAS, dia: { d: '2026-12-30', p: { EXA: 1 }, falta: [] }, meses: Object.fromEntries(mesesAntes(HOJE).map((m) => [m, { d: m + '-15', p: { EXA: 1 }, falta: ['EXC'] }])) };
  assert.deepEqual(falta(C, HOJE, ['EXA']), { dia: false, antes: true, meses: [] });
  const f = falta(C, HOJE, ['EXA', 'EXC']);
  assert.deepEqual([f.dia, f.meses.length], [true, 0], 'the months already say that they do not have it');
  assert.equal(falta(C, HOJE, ['EXA', 'NOV']).meses.length, 12);
});

test('what is kept: read back as it was, and nothing when it is not good', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, C = { v: 1, dia: dia('2026-12-30', 50), desd: [['EXA', '2026-06-01', 2]], meses: { '2026-11': dia('2026-11-30', 40) } };
  assert.ok(saveCot(C, store)); assert.deepEqual(loadCot(store), C);
  assert.equal(saveCot(C, { setItem: () => { throw new Error('cheio'); } }), false);
  for (const mau of [null, 1, {}, { ...C, v: 2 }, { ...C, dia: { ...C.dia, p: { EXA: -1 } } }, { ...C, dia: { ...C.dia, p: { '<b>': 1 } } }, { ...C, dia: { ...C.dia, falta: undefined } }, { ...C, antes: dia('2026-12-30', 1) }, { ...C, antes: { d: '2026-12-29' } }, { ...C, dia: null, antes: dia('2026-12-29', 1) }, { ...C, desd: [['EXA', 'x', 2]] }, { ...C, desd: [['EXA', '2026-06-01', 0]] }, { ...C, meses: { '2026-10': C.meses['2026-11'] } }]) {
    m.set(COT_KEY, JSON.stringify(mau));
    assert.deepEqual(loadCot(store), VAZIAS, JSON.stringify(mau));
  }
});

// The page with prices: EXA earns 2 dollars a share; a euro is 1.25 dollars.
const B0 = prepara(EMPRESAS), com = (o = {}) => ({ v: 1, dia: dia('2026-12-30', 50), desd: [], meses: {}, ...o });
const ver = (cot, mais = {}, B = B0) => empVM(comTrocas(B, cot), { t: 'EXA', ret: 10, precos: {}, cot, ...mais }, HOJE);
const html = (vm) => { const el = { innerHTML: '' }; renderEmp(el, vm); return el.innerHTML; };
const muda = (mais) => prepara({ ...EMPRESAS, empresas: EMPRESAS.empresas.map((c) => (c.t === 'EXA' ? { ...c, ...mais } : c)) });

test('the last close comes by itself, in euros, and is compared with the profit', () => {
  const vm = ver(com());
  assert.deepEqual(precoAuto(com(), B0.E.get('EXA'), B0.cambio), { p: 40, usd: 50, d: '2026-12-30', auto: true });
  assert.deepEqual([vm.cota.per, vm.cota.txt, vm.cota.auto], ['25,0', '', true]);
  assert.equal(vm.cota.ref, 'Fecho de 30/12/2026 na bolsa dos EUA: 50,00 $, que são 40,00 € ao câmbio do BCE de 24/12/2026. Fonte: Massive.');
  assert.equal(vm.cota.cambio, '', 'already said beside the price');
  assert.match(html(vm), /empresas-preco.*Fecho de 30\/12\/2026.*Experimentar outro preço/s);
  assert.match(vm.frase.t, /Ao último fecho, uma ação custa 25 vezes o lucro do ano\.$/);
  assert.match(html(vm), /Experimentar outro preço, em euros/);
  assert.equal(ladoVM(B0, { t: 'EXA', ret: 10, precos: {}, lado: ['OUR'], cot: com() }, HOJE).linhas.find((l) => l.nome === 'Preço').cel[0].v, '25,0');
  // A European company, and one that the market does not have: as before.
  for (const t of ['EUX', 'OUR']) assert.deepEqual([ver(com({ dia: dia('2026-12-30', 50, { EUX: 9 }) }), { t }).cota.tem], [false], t);
});

test('the most recent price counts: the typed one until there is a close of its day', () => {
  const meu = (d) => ({ precos: { EXA: { p: 80, d } } });
  assert.deepEqual([ver(com(), meu('2026-12-31')).cota.per, ver(com(), meu('2026-12-31')).cota.txt], ['50,0', '80,00']);
  assert.equal(ver(com(), meu('2026-12-30')).cota.per, '25,0');
  assert.equal(ver(null, meu('2026-12-30')).cota.per, '50,0', 'without closing prices, as before');
  assert.match(ver(com({ dia: dia('2026-12-18', 50) })).cota.velho, /13 dias.*Não chegou nenhum mais recente/);
});

test('a split after the last report: the profit and the dividend per share are per share of today', () => {
  const v = (d, k) => ver(com({ dia: dia('2026-12-30', 5), desd: [['EXA', d, k]] })), n = (vm, x) => vm.linhas.find((l) => l[0] === x)[2];
  const dez = v('2026-11-20', 10);
  assert.deepEqual([n(dez, 'Lucro por ação'), n(dez, 'Dividendo por ação'), dez.cota.per], ['0,20 $', '0,05 $', '25,0']);
  assert.deepEqual(dez.avisos[0], ['Desdobramento depois das contas', 'A 20/11/2026, cada ação passou a 10. O lucro e o dividendo por ação já estão divididos por 10.', false]);
  assert.match(v('2026-11-20', 0.5).avisos[0][1], /cada 2 ações passaram a uma\..*multiplicados por 2\./);
  assert.match(v('2026-11-20', 1.5).avisos[0][1], /cada 2 ações passaram a 3\./);
  for (const [d, k, porque] of [['2026-10-01', 10, 'the report has it'], ['2026-12-31', 10, 'it has not happened at that close'], ['2026-11-20', 1.226, 'a business split off, not a split']]) assert.equal(n(v(d, k), 'Lucro por ação'), '2,00 $', porque);
});

test('the price month by month: per share of today, and never across a split that the source does not list', () => {
  const meses = { '2026-10': dia('2026-10-30', 100), '2026-11': dia('2026-11-30', 60) }, c = B0.E.get('EXA');
  assert.deepEqual(serieDe(com({ meses, desd: [['EXA', '2026-11-16', 2]] }), c), { L: [{ d: '2026-10-30', v: 50 }, { d: '2026-11-30', v: 60 }, { d: '2026-12-30', v: 50 }], corte: '', salto: null });
  assert.deepEqual(serieDe(com({ meses: { '2026-11': dia('2026-11-30', 100) }, desd: [['EXA', '2026-12-30', 2]] }), c).L[0].v, 50, 'the price of the day of the split is already the new one');
  assert.deepEqual(serieDe(com({ meses: { '2026-11': dia('2026-11-30', 100) } }), c).salto, ['2026-11-30', '2026-12-30']);
  // The accounts show 2 for 1 and the list does not: it starts after the report. With the list, it is whole.
  const t = { trocas: [{ de: '2026-11-05', k: 2 }] };
  const sem = serieDe(com({ meses }), { ...c, ...t });
  assert.deepEqual([sem.L.map((x) => x.d), sem.corte], [['2026-11-30', '2026-12-30'], '2026-11-05']);
  assert.equal(serieDe(com({ meses, desd: [['EXA', '2026-09-10', 2]] }), { ...c, ...t }).corte, '');
  assert.equal(serieDe(com({ meses, desd: [['EXA', '2026-09-10', 1.155]] }), { ...c, ...t }).corte, '2026-11-05', 'a correction of the price is not that split');
  const vm = ver(com({ meses }), {}, muda(t)), h = html(vm);
  assert.match(h, /De 30\/11\/2026 a 30\/12\/2026, a ação desceu 16,7%\./);
  assert.match(h, /Começa em 30\/11\/2026 porque a empresa trocou as ações antes disso/);
  assert.match(h, /O preço mês a mês em tabela/);
  assert.doesNotMatch(html(ver(com())), /O preço mês a mês/, 'one close draws nothing');
  assert.deepEqual(serieDe(com({ meses }), B0.E.get('EUX')).L, []);
});

test('what the page says of the prices, in each case', () => {
  const C = com();
  assert.match(estadoCot({ fase: 'demo' }, null), /Na demonstração não há preços automáticos/);
  assert.match(estadoCot({ feitos: 5 }, C), /meses anteriores: 5 de 12/);
  assert.equal(estadoCot({ feitos: 12 }, C), '');
  assert.match(estadoCot({ erro: 'codigo' }, null), /Esta entrada não recebe/);
  assert.equal(estadoCot({ erro: 'config' }, VAZIAS), '', 'before the secrets are there, nothing changes');
  assert.match(estadoCot({ erro: 'rede' }, C), /ficam os de 30\/12\/2026/);
  assert.match(estadoCot({ erro: 'limite', dia: true }, C), /Faltam preços de meses anteriores/);
  assert.match(estadoCot({ erro: 'fonte' }, VAZIAS), /Escreve um/);
  assert.match(estadoCot({ cheio: true }, C), /só para esta visita/);
  assert.equal(ver(com(), { t: 'EUX', cotE: { erro: 'rede' } }).cota.estado, '', 'a European one has none to wait for');
});
