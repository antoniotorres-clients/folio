// The reader of the funds (tools/fundos.mjs), with fictional reports and no request to anyone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FUNDOS as LISTA, base, certeza, comRecurso, inteiro, junta, ler, nomeDe, pedeFigi, posicoes, simbolos, troca, unidades } from '../tools/fundos.mjs';
import { relatorio } from './fixtures/fundos.mjs';

const R = (L, o = {}, x = {}) => ({ form: '13F-HR', dia: '2026-11-13', fim: '2026-09-30', ...x, ...ler(relatorio(L, o)) });
const A = ['AAA &amp; CO', '11111111a', 5000, 50], B = ['BBB INC', '222222222', 3000, 100], C = ['CCC CORP', 'G33333333', 2000, 20];

test('a report: its lines, with or without a prefix, and what its first page declares', () => {
  for (const p of ['', 'ns1:']) {
    const r = ler(relatorio([A, ['BBB INC', '222222222', '3,000', 100, 'Put'], [...C, '', 'PRN']], { total: '10,000', omite: true, p }));
    assert.deepEqual([r.total, r.entradas, r.omite, r.correcao], [10000, 3, true, '']);
    assert.deepEqual(r.linhas.map((l) => [l.nome, l.cusip, l.v, l.n, l.opcao, l.divida]), [['AAA & CO', '11111111A', 5000, 50, '', false], ['BBB INC', '222222222', 3000, 100, 'PUT', false], ['CCC CORP', 'G33333333', 2000, 20, '', true]]);
  }
  for (const mau of ['', '<html>', relatorio([['X', '1', 'n/a', 1]], { total: 1 }), relatorio([['X', '1', '', 1]], { total: 1 }), relatorio([A], { total: '-1' })]) assert.throws(() => ler(mau));
});

test('a report counts only when every line came and they add up to the total', () => {
  assert.ok(inteiro(R([A, B])));
  assert.ok(inteiro(R([A, B], { total: 8002 })), 'each line is rounded');
  assert.ok(inteiro(R([['X', '1', 9995000, 1]], { total: 10000000 })), '0.05%');
  assert.ok(!inteiro(R([['X', '1', 9980000, 1]], { total: 10000000 })), '0.2%');
  assert.ok(!inteiro(R([A, B], { entradas: 3 })));
  assert.ok(!inteiro(R([], { total: 0 })));
});

test('the corrections: one that replaces, one that adds, and one that does not say', () => {
  const HRA = { form: '13F-HR/A', dia: '2026-12-01' }, nomes = (q) => q.partes.flatMap((r) => r.linhas.map((l) => l.cusip[0])).join('');
  const troca1 = junta([R([A]), R([B], { correcao: 'RESTATEMENT' }, HRA)]), soma = junta([R([A]), R([B], { correcao: 'NEW HOLDINGS', omite: true }, HRA)]);
  assert.deepEqual([nomes(troca1), troca1.entregue, nomes(soma), soma.entregue, soma.omite, soma.fim], ['2', '2026-12-01', '12', '2026-12-01', true, '2026-09-30']);
  assert.equal(nomes(junta([R([A]), R([B], { correcao: 'NEW HOLDINGS' }, HRA), R([C], { correcao: 'RESTATEMENT' }, HRA)])), 'G');
  assert.equal(junta([R([A]), R([B], {}, HRA)]), null);
  assert.equal(junta([R([B], { correcao: 'NEW HOLDINGS' }, HRA)]), null, 'added to nothing');
  assert.equal(junta([R([A]), R([B], { correcao: 'RESTATEMENT', total: 1 }, HRA)]), null);
});

test('thousands instead of dollars: told by the prices of the others', () => {
  const Q = (id, L, k = 1) => ({ id, fim: '2026-09-30', partes: [R(L.map(([a, b, v, n, ...x]) => [a, b, v / k, n, ...x]))] }), ks = (...L) => { unidades(L); return L.map((q) => q.partes[0].k); };
  const T = [A, B, C].map(([a, b, v, n]) => [a, b, v * 1000, n * 10]);
  assert.deepEqual(ks(Q('x', T), Q('y', T), Q('z', T, 1000)), [1, 1, 1000]);
  assert.deepEqual(ks(Q('x', T, 1000), Q('y', T, 1000), Q('z', T), Q('w', T), Q('v', T)), [1000, 1000, 1, 1, 1]);
  assert.deepEqual(ks(Q('x', [['P', '9', 5000, 1000], ['P', '8', 5000, 1000]])), [1], 'alone, with prices that exist');
  assert.deepEqual(ks(Q('x', [['P', '9', 50, 1000], ['P', '8', 50, 1000]])), [null], 'alone, and impossible');
  assert.deepEqual(ks(Q('x', [['P', '7', 50000, 10, 'Call']])), [1], 'an option has no price of its own');
  const q = Q('z', T, 1000), mais = { ...q, partes: [...q.partes, R([['N', '5', 40, 1000]])] };
  unidades([Q('x', T), Q('y', T), mais]);
  assert.deepEqual(mais.partes.map((r) => r.k), [1000, 1000], 'the correction is in the unit of the report');
  assert.equal(posicoes(mais, (l) => ({ t: l.cusip })).M.get('5').v, 40000);
});

test('the shares divided: only when the price says the same', () => {
  const T = [{ de: '2026-10-30', k: 2 }], t = (p0, p1, x = T) => troca(p0, p1, x, '2026-06-30', '2026-09-30');
  assert.deepEqual(t(176, 84), { k: 2, duvida: false });
  assert.deepEqual(t(176, 170), { k: 1, duvida: false }, 'it came after the end of the quarter');
  assert.deepEqual(t(100, 65), { k: 1, duvida: true }, 'half way between the two');
  assert.deepEqual(t(50, 101, [{ de: '2026-07-23', k: 0.5 }]), { k: 0.5, duvida: false }, 'two joined in one');
  assert.deepEqual(t(100, 26, [{ de: '2026-08-01', k: 2 }, { de: '2026-10-01', k: 2 }]), { k: 4, duvida: false });
  assert.deepEqual([t(100, 50, [{ de: '2026-06-30', k: 2 }]), t(100, 50, [{ de: '2027-06-30', k: 2 }]), t(100, 50, [])].map((x) => x.k + '' + x.duvida), ['1false', '1false', '1false'], 'another time, or none');
  assert.deepEqual([t(100, 50, null).duvida, t(100, 70, null).duvida, t(100, 200, null).duvida], [true, false, true], 'a company that Empresas does not have');
  assert.deepEqual([certeza(100, 174, 100, 51), certeza(100, 85, 100, 51), certeza(100, 1700, 100, 58), certeza(100, 50, 10, 21)], [1, 2, 2, 1]);
});

test('the names as the reports cut them', () => {
  assert.deepEqual(['ALLY FINL INC', 'CROCS INC', 'WARRIOR MET COAL INC', 'MEDPACE HLDNGS INC', 'EAGLE MATLS INC', 'RAMBUS INC DEL', 'ISHARES TR', 'ON HLDG AG', 'VSE CORP', 'BERKSHIRE HATHAWAY INC DEL'].map(nomeDe), ['Ally Financial', 'Crocs', 'Warrior Met Coal', 'Medpace', 'Eagle Materials', 'Rambus', 'Ishares Trust', 'On', 'Vse', 'Berkshire Hathaway']);
});

test('the symbols: the two classes in one, the code no longer used, and the name when there is none', () => {
  const l = (nome, cusip) => ({ nome, cusip }), L = [l('ALPHABET INC', '1'), l('ALPHABET INC', '2'), l('BERKSHIRE HATHAWAY INC DEL', '3'), l('VELHA CORP', '4'), l('VELHA CORPORATION', '5'), l('SEM CODIGO LTD', '6'), l('DUAS INC', '7'), l('DUAS INC', '8'), l('DUAS INC', '9'), l('CONTAS INTL CORP', '10'), l('ALPHABET INC', '11')];
  const s = simbolos(new Map([['1', 'GOOG'], ['2', 'GOOGL'], ['3', 'BRK/B'], ['4', 'VLH'], ['5', null], ['6', null], ['7', 'DU/A'], ['8', 'DU/B'], ['9', null], ['10', null], ['11', null]]), L, [{ t: 'CTI', nome: 'Contas', oficial: 'CONTAS INTERNATIONAL CORP' }, { t: 'VLX', nome: 'Outra Velha', oficial: 'Velha Inc.' }, { t: 'GOOGL', nome: 'Alphabet (Google)' }, { t: 'BRK-B', nome: 'Berkshire Hathaway' }]);
  assert.deepEqual(L.map(s).map((x) => [x.t, x.nome, x.emp].join('|')), ['GOOGL|Alphabet (Google)|true', 'GOOGL|Alphabet (Google)|true', 'BRK-B|Berkshire Hathaway|true', 'VLH|Velha|false', 'VLH|Velha|false', '|Sem Codigo|false', 'DU-A|Duas|false', 'DU-B|Duas|false', '|Duas|false', 'CTI|Contas|true', 'GOOGL|Alphabet (Google)|true']);
});

test('OpenFIGI: ten codes at a time, at its pace, and only the codes', async () => {
  const pedidos = [], esperas = [], L = Array.from({ length: 23 }, (_, i) => (i === 3 ? 'G' : '1') + i); let falha = true;
  const pede = async (u, o) => { const j = JSON.parse(o.body); pedidos.push([u, j.length]); if (pedidos.length === 2 && falha) { falha = false; return new Response('', { status: 429 }); } return Response.json(j.map((x) => (x.idValue === '15' ? { warning: 'No identifier found.' } : { data: [{ ticker: x.idType + x.idValue }] }))); };
  const M = await pedeFigi(L, { pede, dorme: async (ms) => { esperas.push(ms); } });
  assert.deepEqual([pedidos.map((x) => x[1]), esperas], [[10, 10, 10, 3], [2500, 61000, 2500]]);
  assert.ok(60000 / 2500 < 25, 'its limit without a key');
  assert.deepEqual([M.size, M.get('G3'), M.get('10'), M.get('15')], [23, 'ID_CINSG3', 'ID_CUSIP10', null]);
  await assert.rejects(pedeFigi(['1'], { pede: async () => new Response('', { status: 500 }), dorme: async () => {} }), /500/);
  await assert.rejects(pedeFigi(['1'], { pede: async () => Response.json({}), dorme: async () => {} }), /shape/);
});

// A pretend SEC: { cik: [[form, day, end of the quarter, report], …] }.
const sec = (F, pedidos = []) => async (u) => {
  pedidos.push(u);
  const m = u.match(/CIK(\d{10})\.json$/);
  if (m) { const L = F[Number(m[1])]; return L ? JSON.stringify({ filings: { recent: { form: L.map((x) => x[0]), filingDate: L.map((x) => x[1]), reportDate: L.map((x) => x[2]), accessionNumber: L.map((x, i) => `0-0-${i}`) } } }) : null; }
  const [, cik, i] = u.match(/data\/(\d+)\/00\d+\/0-0-(\d+)\.txt$/);
  if (F[cik][i][3] === 403) throw new Error('403 from www.sec.gov');
  return F[cik][i][3];
};
const SET = ['13F-HR', '2026-11-13', '2026-09-30'], JUN = ['13F-HR', '2026-08-14', '2026-06-30'], MAR = ['13F-HR', '2026-05-15', '2026-03-31'], AVISO = ['13F-NT', '2026-11-13', '2026-09-30', ''];
const figi = async (L) => new Map(L.map((c) => [c, { '11111111A': 'AAA', 222222222: 'BBB' }[c] || null]));
const EMP = [{ t: 'AAA', nome: 'Azul', entregue: '2026-10-30', trocas: [{ de: '2026-10-30', k: 2 }] }];
const um = (L, o = {}) => base({ get: sec({ 7: L }), figi, hoje: '2026-12-31', empresas: EMP, fundos: [['f', 'Fundo', 7]], ...o });

test('a fund from the list of the SEC to the file: the splits, what is gone, what is apart, and no code of a share', async () => {
  const b = await um([AVISO, [...SET, relatorio([['AAA &amp; CO', '11111111a', 5000000, 100000], ['AAA &amp; CO', '11111111a', 500000, 10000], ['CCC CORP', 'G33333333', 2000000, 20000], ['BBB INC', '222222222', 9000000, 3, 'Call'], ['AAA', '11111111a', 800000, 3, 'Put'], ['BBB INC', '222222222', 700000, 3, '', 'PRN']])], [...JUN, relatorio([['AAA &amp; CO', '11111111a', 5000000, 50000], ['BBB INC', '222222222', 3000000, 100000]])], [...MAR, 403]]);
  assert.deepEqual(b, { v: 1, feito: '2026-12-31', fundos: [{ id: 'f', nome: 'Fundo', fim: '2026-09-30', entregue: '2026-11-13', antes: '2026-06-30', L: [['AAA', 'Azul', 1, 5500, 110000, 5000, 100000, 0], ['', 'CCC', 0, 2000, 20000, 0, 0, 0], ['BBB', 'BBB', 0, 0, 0, 3000, 100000, 0]], fora: [['BBB', 'BBB', 'compra', 9000], ['AAA', 'Azul', 'venda', 800], ['BBB', 'BBB', 'divida', 700]] }] });
  assert.doesNotMatch(JSON.stringify(b), /11111111A|222222222|G33333333/);
});

test('a last quarter that is not whole gives way to the one before; without the one before there is nothing to compare', async () => {
  const L = [['AAA', '11111111a', 5000000, 50000]], x = relatorio(L), fins = async (...F) => { const [f] = (await um(F)).fundos; return [f.fim, f.antes]; };
  assert.deepEqual(await fins([...SET, relatorio(L, { total: 9 })], [...JUN, x], [...MAR, x]), ['2026-06-30', '2026-03-31']);
  assert.deepEqual(await fins([...SET, x], [...JUN, relatorio(L, { entradas: 2 })], [...MAR, x]), ['2026-09-30', null], 'March is not compared with September');
  assert.deepEqual(await fins([...SET, x]), ['2026-09-30', null]);
  await assert.rejects(um([[...SET, relatorio(L, { total: 9 })]]), /only 0 of 1/);
  await assert.rejects(um([AVISO]), /no whole report/);
});

test('a split that the accounts cannot know yet leaves the change in doubt', async () => {
  const F = [[...SET, relatorio([['AAA', '11111111a', 5000000, 110000]])], [...JUN, relatorio([['AAA', '11111111a', 5000000, 50000]])]], duvida = async (e) => (await um(F, { empresas: e })).fundos[0].L[0].slice(6);
  assert.deepEqual(await duvida(EMP), [100000, 0]);
  assert.deepEqual(await duvida([{ ...EMP[0], entregue: '2026-08-01', trocas: [] }]), [50000, 1]);
  assert.deepEqual(await duvida([]), [50000, 1]);
  assert.deepEqual(await duvida([{ ...EMP[0], trocas: undefined }]), [50000, 0], 'the accounts came after and show none');
});

test('one fund that fails keeps what was published; with many, all of it stays', async () => {
  const x = [[...SET, relatorio([['AAA', '11111111a', 5000000, 50000]])]], F = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i + 1, x])), fundos = Object.keys(F).map((c) => ['f' + c, 'Fundo ' + c, Number(c)]);
  const velho = { v: 1, feito: '2026-12-01', fundos: [{ id: 'f3', nome: 'antigo' }] }, com = (G, publicado) => { const g = sec(G); return comRecurso({ get: async (u) => (u === 'velho' ? publicado : g(u)), figi, hoje: '2026-12-31', fundos, senao: 'velho' }); };
  const mau = (...c) => ({ ...F, ...Object.fromEntries(c.map((k) => [k, [[...SET, 403]]])) });
  const b = await com(mau(3), JSON.stringify(velho));
  assert.deepEqual([b.feito, b.fundos.length, b.fundos[2].nome], ['2026-12-31', 11, 'antigo']);
  assert.equal((await com(mau(4), JSON.stringify(velho))).fundos.length, 10, 'one that was never published is not there');
  assert.equal((await com(mau(4), null)).fundos.length, 10);
  assert.deepEqual(await com(mau(3, 4), JSON.stringify(velho)), velho);
  assert.equal(await com(mau(3, 4), null), null, 'nothing was ever published');
  for (const t of ['', '{', '{"v":1,"feito":"x","fundos":[1]}', '{"v":1,"feito":"2026-12-01","fundos":[]}']) await assert.rejects(com(mau(3, 4), t), /not whole either/);
  await assert.rejects(comRecurso({ get: sec(mau(3, 4)), figi, hoje: '2026-12-31', fundos }), /only 9 of 11/);
  await assert.rejects(base({ get: sec(F), figi: async () => { throw new Error('OpenFIGI'); }, hoje: 'x', fundos }), /OpenFIGI/);
});

test('the list of funds: each once, with an id that the browser can keep', () => {
  for (const k of [0, 1, 2]) assert.equal(new Set(LISTA.map((f) => f[k])).size, LISTA.length);
  for (const [id] of LISTA) assert.match(id, /^[a-z0-9]{1,30}$/);
});
