// What only the demo of dev has (site/js/demo-dev.js): its visit walks pages that dev's menu has and lights blocks that exist, and
// the example of the study pages is good and says that its price is fictional.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STOPS, PRIMEIRA } from '../site/js/visita.js';
import { STOPS_DEV, PRIMEIRA_DEV, exemplo, fundosExemplo } from '../site/js/demo-dev.js';
import { demoAcoes } from '../site/js/demo-acoes.js';
import { checkEmp } from '../site/js/empresas-precos.js';
import { aprenderVM } from '../site/js/aprender.js';
import { checkApr } from '../site/js/aprender-escolhas.js';
import { checkRad } from '../site/js/radar-escolhas.js';
import { prepara, empVM } from '../site/js/empresas.js';
import { dev } from '../worker/dev.js';
import { EMPRESAS, HOJE } from './fixtures/empresas.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
// The page as dev gives it, with the pages that only dev has.
const html = await (await dev(new Request('https://x.test/folio-dev/'), { ASSETS: { fetch: async () => new Response(read('site/index.html'), { headers: { 'Content-Type': 'text/html' } }) } })).text();
const menu = [...html.matchAll(/<a class="nl" href="#(\w+)"/g)].map((m) => m[1]);
const [E0] = EMPRESAS.empresas, com = (...L) => prepara({ ...EMPRESAS, empresas: [...EMPRESAS.empresas, ...L.map(([t, nome]) => ({ ...E0, t, nome }))] });

test('the visit of dev: the stops of /folio, with the study pages before the last, in the order of the menu', () => {
  assert.equal(STOPS_DEV.length, 12);
  const at = STOPS_DEV.map((s) => menu.indexOf(s.page));
  assert.ok(at.every((k) => k >= 0), 'a stop is not in the menu');
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.deepEqual(STOPS_DEV.filter((s) => s.page !== 'posicoes' && STOPS.includes(s)), STOPS.filter((s) => s.page !== 'posicoes'));
  // The parts of each new selector are drawn by the page of that name.
  for (const s of STOPS_DEV.filter((x) => !STOPS.some((y) => y.page === x.page))) {
    const code = html + read(`site/js/${s.page}.js`);
    for (const part of s.at.split(' ')) assert.match(code, part[0] === '#' ? new RegExp(`id="${part.slice(1)}"`) : new RegExp(`class="(?:[\\w-]+ )*${part.slice(1)}[ "$]`), `${s.page}: ${part}`);
  }
});

test('the first visit names the five areas of the menu, and nothing else changes in it', () => {
  const areas = [...html.matchAll(/<p class="gl" id="g\d">([^<]+)<\/p>/g)].map((m) => m[1].toLowerCase()), i = PRIMEIRA.findIndex((s) => s.at === '.nav');
  assert.equal(areas.length, 5);
  for (const a of areas) assert.ok(PRIMEIRA_DEV[i].p.toLowerCase().includes(a), a);
  assert.match(PRIMEIRA_DEV[i].t, /cinco áreas/);
  assert.deepEqual(PRIMEIRA_DEV.filter((_, k) => k !== i), PRIMEIRA.filter((_, k) => k !== i));
});

test('the example: Apple with one step to do, at the price of the portfolio, said to be fictional until the visitor writes one', () => {
  const B = com(['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['GOOGL', 'Alphabet']), x = exemplo(B, HOJE), { cot: _, ...emp } = x.emp;
  assert.deepEqual([checkEmp({ v: 1, ...emp }), checkApr({ v: 1, ...x.apr })], [[], []]);
  assert.equal(x.emp.precos.AAPL.p, demoAcoes().model.precos.US0378331005.p);
  assert.deepEqual(x.emp.lado, ['MSFT', 'GOOGL']);
  const vm = aprenderVM(B, x.apr, x.emp.notas);
  assert.equal(vm.n, 4);
  assert.equal(vm.passos.find((p) => p.seguinte).id, 'preco');
  const v = empVM(B, x.emp, HOJE);
  assert.equal(v.cota.ref, 'Preço fictício da demonstração.');
  assert.match(v.frase.t, /Ao preço fictício da demonstração, uma ação custa/);
  assert.doesNotMatch(JSON.stringify(v), /que escreveste/);
  assert.match(empVM(B, { ...x.emp, precos: { AAPL: { p: 200, d: HOJE } } }, HOJE).cota.ref, /^Preço que escreveste/);
});

test('without the company or one of the funds there is no example, and each visit has its own', () => {
  const x = exemplo(com(), HOJE);
  assert.deepEqual([x.emp.t, x.emp.precos, x.emp.lado, x.emp.notas, x.apr], ['', {}, [], {}, { t: '', feitos: {} }]);
  assert.deepEqual(exemplo(com(['AAPL', 'Apple']), HOJE).emp.lado, []);
  const B = com(['AAPL', 'Apple']), a = exemplo(B, HOJE);
  a.emp.lado.push('EXA'); delete a.apr.feitos.AAPL;
  assert.deepEqual([exemplo(B, HOJE).emp.lado, Object.keys(exemplo(B, HOJE).apr.feitos)], [[], ['AAPL']]);
  assert.deepEqual(fundosExemplo([{ id: 'berkshire' }]), { f: '', segue: [] });
  const F = fundosExemplo([{ id: 'soros' }, { id: 'berkshire' }]);
  assert.deepEqual([F, checkRad({ v: 1, ...F })], [{ f: 'berkshire', segue: ['berkshire', 'soros'] }, []]);
});
