// The page Descobrir, which only dev has, with fictional companies: chosen, put in order, opened in Empresas, kept in this
// browser and in the backup, and with the closing prices that it shares with Empresas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { sha256hex } from '../../worker/site.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { daFundos } from '../fixtures/fundos.mjs';

const SETOR = { EXA: 'Tecnologia', EXV: 'Tecnologia', BEX: 'Finanças', OUR: 'Consumo básico' }, [A] = EMPRESAS.empresas;
const JOGO = { ...EMPRESAS, empresas: EMPRESAS.empresas.map((c) => ({ ...c, setor: SETOR[c.t] })).concat(Array.from({ length: 14 }, (_, i) => ({ ...A, t: 'M' + i, nome: 'Muitas ' + i, setor: 'Saúde', vendas: 1210 + i }))) };
const file = () => Response.json(JOGO), ts = `[...document.querySelectorAll('#dsTop tbody a')].map((a) => a.id.slice(4)).join(' ')`;
const escolhe = (p, id, v) => p.ev(`(() => { const s = document.querySelector('${id}'); s.focus(); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const largura = async (p) => { for (const [w, h] of [[1366, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]]) { await p.size(w, h); assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w); } await p.size(1366, 900); };

test('in the demo: chosen, put in order and opened in Empresas, on a wide screen and on a phone', async (t) => {
  const asked = [], s = await serve({ before: (path) => { asked.push(path); return path === '/folio-dev/empresas.json' ? file() : daFundos(path); } });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.dev);
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  assert.ok(!asked.some((x) => /\/(empresas|empresas-dados|descobrir)\.js/.test(x)), 'nothing is asked for before the page is opened');
  await p.go('descobrir');
  await p.until(`document.querySelectorAll('#dsTop tbody tr').length === 10`);
  assert.match(await p.text('#dsPreco'), /Na demonstração não há preços/);
  await p.click('#dsMais');
  await p.until(`document.querySelectorAll('#dsTop tbody tr').length === 16`);
  assert.equal(await p.ev(`document.activeElement === document.querySelectorAll('#dsTop tbody a')[10]`), true, 'the reader goes on at the first new one');
  await escolhe(p, '#dsSetor', 'Tecnologia');
  await p.until(`${ts} === 'EXA EXV'`);
  assert.equal(await p.ev('document.activeElement.id'), 'dsSetor');
  await escolhe(p, '#dsM-margem', '50');
  await p.until(`${ts} === 'EXA'`);
  assert.match(await p.text('#dsConta'), /Passa 1 de 2 empresas\. O filtro que mais aperta é «Margem líquida»/);
  await escolhe(p, '#dsSetor', 'banca');
  await p.until(`${ts} === 'BEX' && document.querySelector('[data-k="divida"]').hidden`);
  await p.click('#dsZero');
  await p.until(`document.querySelectorAll('#dsTop tbody tr').length === 10 && !document.querySelector('[data-k="divida"]').hidden`);
  await p.ev(`document.querySelectorAll('#descobrir details').forEach((d) => { d.open = true; })`);
  await largura(p);
  // The bars of Empresas and of here come from the same place: the row says what the company's page says.
  await escolhe(p, '#dsSetor', 'Tecnologia');
  await p.until(`${ts} === 'EXA EXV'`);
  assert.match(await p.text('#dsTop'), /Atenção: .*gastou mais do que gerou/);
  await p.click('#dsL-EXV');
  await p.until(`location.hash === '#empresas' && /Exemplo Verde/.test((document.querySelector('#epNome') || {}).textContent)`);
  assert.equal(await p.ev('document.activeElement.id'), 'epNome');
  await p.ev('history.back()');
  await p.until(`!document.querySelector('#descobrir').hidden && ${ts} === 'EXA EXV'`);
  await p.click('#dsL-EXA'); // the page is there already
  await p.until(`location.hash === '#empresas' && /Exemplo Azul/.test(document.querySelector('#epNome').textContent)`);
  assert.equal(asked.filter((x) => /empresas\.json/.test(x)).length, 1, 'the accounts come once for the two pages');
  await p.ev(`location.hash = '#calculos/descobrir'`);
  await p.until(`document.activeElement.id === 'cs-descobrir'`);
  // On paper: the choices in words and no controls.
  await p.go('descobrir');
  await p.ev(`document.querySelector('#descobrir .fimp').click()`);
  await p.until(`document.querySelector('dialog.impr').open`);
  assert.ok(await p.ev(`[...document.querySelectorAll('dialog.impr [data-pag]')].some((c) => c.dataset.pag === 'descobrir')`));
  assert.deepEqual(p.problems(), []);
});

test('with the login: the prices come once for the two pages, the choices are kept and go in the backup', async (t) => {
  const hash = await digest(USER, PASS, '00'), key = await accessKey(USER, PASS), pedidos = [];
  const fonte = async (u) => { const d = (u.match(/stocks\/(\d{4}-\d{2}-\d{2})\?/) || [])[1]; pedidos.push(d || 'desd'); return Response.json(d ? { resultsCount: 18, results: JOGO.empresas.filter((c) => !c.europa).map((c) => ({ T: c.t, c: c.t === 'OUR' ? 20 : 50 })) } : { results: [{ ticker: 'EXA', execution_date: '2026-12-01', split_from: 1, split_to: 2 }] }); };
  const s = await serve({ login: { salt: '00', hashes: [hash] }, mercado: { env: { MASSIVE_KEY: 'k'.repeat(32), FOLIO_ACESSOS: await sha256hex(key) }, deps: { fetch: fonte } }, before: (path) => (path === '/folio-dev/empresas.json' ? file() : daFundos(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': key, 'money.setup.v1': '1' })})) localStorage.setItem('folio-dev:' + k, v)`);
  await p.load(s.dev + '#descobrir/falta');
  await p.until(`/^Preços de fecho de/.test((document.querySelector('#dsPreco') || {}).textContent) && document.querySelector('#descobrir-falta').open`);
  await p.go('empresas');
  await p.until(`Object.keys((JSON.parse(localStorage.getItem('money.cotacoes.v1')) || { meses: {} }).meses).length === 12`);
  assert.equal(pedidos.length, 15, 'the two pages ask once');
  await p.go('descobrir');
  await escolhe(p, '#dsP-divida', '0');
  await escolhe(p, '#dsP-preco', '3');
  await p.until(`${ts}.startsWith('OUR ')`);
  assert.match(await p.text('#dsTop tbody tr:nth-child(1)'), /10,0 vezes/);
  await escolhe(p, '#dsSetor', 'Tecnologia');
  await p.until(`${ts} === 'EXA EXV'`);
  assert.match(await p.text('#dsTop tbody tr:nth-child(1)'), /50,0 vezes/, 'after the split EXA earns 1 dollar a share, as in its own page');
  await largura(p);
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#descobrir');
  await p.until(`${ts} === 'EXA EXV' && document.querySelector('#dsP-preco').value === '3' && document.querySelector('#dsSetor').value === 'Tecnologia'`);
  assert.deepEqual(await p.ev(`(async () => { const m = await import('./js/backup.js'), b = m.makeBackup((k) => localStorage.getItem(k), '2026-12-31T10:00:00.000Z'), r = m.readBackup(JSON.stringify(b)); return [b.partes.descobrir.pesos.preco, r.ok]; })()`), [3, true]);
  assert.equal(pedidos.length, 15);
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#empresas/EXV'); // the address of a company, on the way in
  await p.until(`location.hash === '#empresas' && /Exemplo Verde/.test((document.querySelector('#epNome') || {}).textContent)`);
  assert.deepEqual(p.problems(), []);
});

test('without the file the page says so', async (t) => {
  const s = await serve({ before: (path) => (path === '/folio-dev/empresas.json' ? new Response('', { status: 404 }) : null) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.load(s.dev + '#descobrir');
  await p.click('#gateDemo');
  await p.until(`/não chegaram/.test(document.querySelector('#descobrir').textContent)`);
  p.problems(); // the 404 itself
});
