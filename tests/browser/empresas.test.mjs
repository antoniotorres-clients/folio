// The page Empresas, which only dev has, with fictional companies in place of the file of accounts: found, read, the price
// kept in this browser and in the backup, and said in words when the file does not come.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { sha256hex } from '../../worker/site.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { daFundos } from '../fixtures/fundos.mjs';

const nome = `document.querySelector('#epNome') && document.querySelector('#epNome').textContent`;
// dev with the file given by what(), in a browser that is already in the demo.
async function abre(t, what) {
  const asked = [], s = await serve({ before: (path) => { asked.push(path); return path === '/folio-dev/empresas.json' ? what() : daFundos(path); } });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.dev);
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  return { p, s, asked };
}
const file = () => new Response(JSON.stringify(EMPRESAS), { headers: { 'Content-Type': 'application/json' } });

test('a company is found, read and priced, on a wide screen and on a phone', async (t) => {
  const { p, asked } = await abre(t, file), pedido = () => asked.filter((x) => /empresas\.js/.test(x)).length; // the page's code and its file
  assert.equal(pedido(), 0, 'nothing is asked for before the page is opened');
  const impressas = async () => { await p.ev(`document.querySelector('.pane:not([hidden]) .fimp').click()`); await p.until(`document.querySelector('dialog.impr').open`); const L = await p.ev(`[...document.querySelectorAll('dialog.impr [data-pag]')].map((c) => c.dataset.pag)`); await p.ev(`document.querySelector('dialog.impr').close()`); return L; };
  assert.ok(!(await impressas()).includes('empresas'), 'nothing to print before it is opened');
  await p.go('empresas');
  await p.until(`/Exemplo Azul/.test(${nome})`);
  assert.ok((await impressas()).includes('empresas'));
  await p.type('#epQ', 'verde');
  await p.until(`document.querySelectorAll('.epr').length === 1`);
  await p.click('.epr');
  await p.until(`/Exemplo Verde EXV/.test(${nome})`);
  assert.deepEqual(await p.ev(`[document.activeElement.id, document.querySelector('#epQ').value, document.querySelectorAll('.epr').length]`), ['epNome', '', 0]);
  await p.type('#epQ', 'azul');
  await p.ev(`document.querySelector('#epQF').requestSubmit()`); // Enter: the first of the list
  await p.until(`/Exemplo Azul/.test(${nome})`);
  await p.type('#epPreco', 'abc');
  await p.click('#epOk');
  await p.until(`!!document.querySelector('#epErr')`);
  assert.equal(await p.ev(`document.querySelector('#epPreco').value`), 'abc', 'what was typed is still there');
  await p.type('#epPreco', '40');
  await p.click('#epOk');
  await p.until(`/^25,0/.test((document.querySelector('#empresas-preco .stat .fig') || {}).textContent)`);
  await p.click('[data-ret="12"]');
  await p.until(`document.querySelector('[data-ret="12"]').getAttribute('aria-pressed') === 'true'`);
  assert.equal(await p.ev(`document.activeElement === document.body ? '' : document.activeElement.id || document.activeElement.dataset.ret`), 'epPreco');
  assert.match(await p.text('#empresas-preco'), /Na demonstração, vale só para esta visita/);
  // The bank has no price to ask for; the European one has no years to draw.
  for (const [q, re] of [['banco', /não trazem o lucro por ação/], ['europa', /certificado americano/]]) {
    await p.type('#epQ', q);
    await p.ev(`document.querySelector('#epQF').requestSubmit()`);
    await p.until(`${re}.test(document.querySelector('#empresas-preco').textContent)`);
  }
  await p.type('#epQ', 'azul');
  await p.ev(`document.querySelector('#epQF').requestSubmit()`);
  for (const [w, h] of [[1366, 900], [768, 1024], [390, 844]]) {
    await p.size(w, h);
    await p.ev(`document.querySelectorAll('#empresas details').forEach((d) => { d.open = true; })`);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
  }
  await p.size(1366, 900);
  // Hiding the amounts leaves public figures alone.
  await p.ev(`document.querySelector('.eye').click()`);
  assert.doesNotMatch(await p.text('#epCorpo'), /•••/);
  // The way in from the Ficha Técnica and to it.
  await p.go('calculos');
  await p.ev(`location.hash = '#calculos/empresas'`);
  await p.until(`document.activeElement.id === 'cs-empresas'`);
  assert.equal(pedido(), 2, 'its code and its file, once each: ' + asked.filter((x) => /empresas/.test(x)));
  assert.deepEqual(p.problems(), []);
});

test('companies side by side: found, opened, taken away, on a wide screen and on a phone', async (t) => {
  const { p } = await abre(t, file), cols = `[...document.querySelectorAll('.rcmp.lado thead .t .lx')].map((x) => x.textContent).join('|')`;
  await p.go('empresas');
  await p.until(`/Exemplo Azul/.test(${nome})`);
  await p.click('#epVai');
  assert.equal(await p.ev('document.activeElement.id'), 'epJ');
  await p.type('#epJ', 'azul');
  await p.until(`/Já está na comparação/.test(document.querySelector('#epJR').textContent)`);
  await p.type('#epJ', 'verde');
  await p.until(`document.querySelectorAll('#epJR .epr').length === 1`);
  await p.click('#epJR .epr');
  await p.until(`${cols} === 'Exemplo Azul|Exemplo Verde'`);
  assert.equal(await p.ev('document.activeElement.id'), 'epLado');
  for (const q of ['banco', 'europa']) { await p.type('#epJ', q); await p.ev(`document.querySelector('#epJF').requestSubmit()`); }
  await p.until(`${cols} === 'Exemplo Azul|Exemplo Verde|Banco Exemplo|Europa Exemplo'`);
  assert.equal(await p.ev(`!!document.querySelector('#epJ')`), false, 'four is the most');
  for (const [w, h] of [[1366, 900], [768, 1024], [390, 844]]) {
    await p.size(w, h);
    assert.ok(await p.ev(`document.documentElement.scrollWidth <= innerWidth && document.querySelector('.rcmp.lado').scrollWidth <= document.querySelector('.rcmp.lado').clientWidth`), 'wider than the window at ' + w);
  }
  assert.equal(await p.ev(`getComputedStyle(document.querySelector('.rcmp.lado .simb')).display`), 'inline', 'on a phone, the symbols');
  await p.size(1366, 900);
  // Opened from there, it changes places with the one on the page.
  await p.click('[data-emp="EUX"]');
  await p.until(`/Europa Exemplo/.test(${nome}) && ${cols} === 'Europa Exemplo|Exemplo Verde|Banco Exemplo|Exemplo Azul'`);
  assert.equal(await p.ev('document.activeElement.id'), 'epNome');
  // The price of another one is written on its own page, and the comparison has it.
  await p.click('[data-preco="EXA"]');
  await p.until(`document.activeElement.id === 'epPreco' && /Exemplo Azul/.test(${nome})`);
  await p.type('#epPreco', '40');
  await p.click('#epOk');
  await p.until(`/25,0/.test(document.querySelector('.rcmp.lado').textContent)`);
  for (const x of ['EXV', 'BEX', 'EUX']) await p.click(`[data-tira="${x}"]`);
  await p.until(`!document.querySelector('.rcmp.lado') && !!document.querySelector('#epJ')`);
  assert.deepEqual(p.problems(), []);
});

test('with the login the price is kept, comes back after a reload and goes in the backup', async (t) => {
  const hash = await digest(USER, PASS, '00'), s = await serve({ login: { salt: '00', hashes: [hash] }, before: (path) => (path === '/folio-dev/empresas.json' ? file() : daFundos(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': await accessKey(USER, PASS), 'money.setup.v1': '1' })})) localStorage.setItem('folio-dev:' + k, v)`);
  await p.load(s.dev + '#empresas/fontes');
  await p.until(`!!document.querySelector('#epPreco') && document.querySelector('#empresas-fontes').open`); // the topic of the address, once drawn
  await p.type('#epPreco', '40');
  await p.click('#epOk');
  await p.until(`/Preço que escreveste a/.test(document.querySelector('#empresas-preco').textContent)`);
  await p.type('#epJ', 'verde');
  await p.ev(`document.querySelector('#epJF').requestSubmit()`);
  await p.until(`!!document.querySelector('.rcmp.lado')`);
  await p.load(s.folio + 'favicon.svg'); // away and back: the address alone would only change page
  await p.load(s.dev + '#empresas');
  await p.until(`!!document.querySelector('#epPreco') && document.querySelector('#epPreco').value === '40,00' && !!document.querySelector('[data-tira="EXV"]')`);
  const copia = `(async () => { const m = await import('./js/backup.js'), b = m.makeBackup((k) => localStorage.getItem(k), '2026-12-30T10:00:00.000Z'), r = m.readBackup(JSON.stringify(b)); return [b.partes.empresas.precos.EXA.p, b.partes.empresas.lado, r.ok]; })()`;
  assert.deepEqual(await p.ev(copia), [40, ['EXV'], true]);
  // A note is kept as it is typed, without drawing the page again, and nothing else on the page loses it.
  await p.type('#epNota', 'Gosto do negócio');
  await p.until(`/^Guardada só neste navegador/.test(document.querySelector('#epNotaE').textContent)`);
  assert.equal(await p.ev('document.activeElement.id'), 'epNota');
  await p.click('[data-ret="12"]');
  await p.until(`document.querySelector('[data-ret="12"]').getAttribute('aria-pressed') === 'true'`);
  assert.equal(await p.ev(`document.querySelector('#epNota').value`), 'Gosto do negócio');
  await p.type('#epQ', 'verde');
  await p.ev(`document.querySelector('#epQF').requestSubmit()`);
  await p.until(`/Exemplo Verde/.test(${nome})`);
  assert.equal(await p.ev(`document.querySelector('#epNota').value`), '', 'each company has its own');
  await p.type('#epNota', 'Esperar');
  await p.load(s.folio + 'favicon.svg');
  await p.load(s.dev + '#empresas/palavras');
  await p.until(`!!document.querySelector('#epNota') && document.querySelector('#epNota').value === 'Esperar' && document.querySelector('#empresas-palavras').open`);
  assert.deepEqual(await p.ev(`[...document.querySelectorAll('#epCorpo > .segs [data-emp]')].map((b) => b.textContent)`), ['Exemplo Azul', 'Exemplo Verde']);
  await p.click('#epCorpo > .segs [data-emp="EXA"]');
  await p.until(`document.querySelector('#epNota').value === 'Gosto do negócio'`);
  assert.deepEqual(await p.ev(`(async () => { const m = await import('./js/backup.js'); return Object.keys(m.makeBackup((k) => localStorage.getItem(k), '2026-12-30T10:00:00.000Z').partes.empresas.notas); })()`), ['EXA', 'EXV']);
  await p.type('#epNota', ' ');
  assert.deepEqual(await p.ev(`[Object.keys(JSON.parse(localStorage.getItem('money.empresas.v1')).notas), document.querySelector('#epNotaE').textContent]`), [['EXV'], '']);
  // An empty field takes the price away.
  await p.type('#epPreco', ' ');
  await p.click('#epOk');
  await p.until(`!document.querySelector('#empresas-preco .stat')`);
  assert.deepEqual(await p.ev(`JSON.parse(localStorage.getItem('money.empresas.v1')).precos`), {});
  assert.deepEqual(p.problems(), []);
  // Under dev's own mark; and /folio has no such page.
  await p.load(s.folio);
  assert.deepEqual(await p.ev(`[Object.keys(localStorage).filter((k) => /empresas/.test(k)), !!document.querySelector('#empresas')]`), [['folio-dev:money.empresas.v1'], false]);
});

test('the closing prices: they come by themselves to the login allowed, do not disturb who is typing, and are kept', async (t) => {
  const hash = await digest(USER, PASS, '00'), key = await accessKey(USER, PASS), pedidos = [];
  // A fictional market: 40 dollars a year ago and one more each month. Slow at the last close, so that the user is typing by then.
  const fonte = async (u) => {
    const d = (u.match(/stocks\/(\d{4}-\d{2}-\d{2})\?/) || [])[1]; pedidos.push(d || 'desd');
    if (!d) return Response.json({ results: [] });
    if (pedidos.length === 1) await new Promise((ok) => setTimeout(ok, 1200));
    const meses = (Date.now() - Date.parse(d)) / 864e5 / 30.4;
    return Response.json({ resultsCount: 4, results: ['EXA', 'EXV', 'BEX', 'OUR'].map((T) => ({ T, c: Math.round(52 - meses) })) });
  };
  const env = { MASSIVE_KEY: 'k'.repeat(32), FOLIO_ACESSOS: await sha256hex(key) };
  const s = await serve({ login: { salt: '00', hashes: [hash] }, mercado: { env, deps: { fetch: fonte } }, before: (path) => (path === '/folio-dev/empresas.json' ? file() : daFundos(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': key, 'money.setup.v1': '1' })})) localStorage.setItem('folio-dev:' + k, v)`);
  await p.load(s.dev + '#empresas');
  await p.until(`!!document.querySelector('#epNota')`);
  await p.type('#epNota', 'A meio de');
  await p.until(`Object.keys((JSON.parse(localStorage.getItem('money.cotacoes.v1')) || { meses: {} }).meses).length === 12`);
  assert.deepEqual(await p.ev(`[document.activeElement.id, document.querySelector('#epNota').value, !!document.querySelector('#empresas-cotacao')]`), ['epNota', 'A meio de', false], 'not drawn again while the user types');
  await p.ev(`document.activeElement.blur()`);
  await p.until(`!!document.querySelector('#empresas-cotacao')`);
  assert.match(await p.text('#empresas-preco'), /Fecho de \d\d\/\d\d\/\d{4} na bolsa dos EUA: 52,00 \$, que são 41,60 € .*Fonte: Massive/);
  assert.equal(await p.ev(`document.querySelector('#epNota').value`), 'A meio de');
  assert.equal(pedidos.length, 15);
  assert.ok(await p.ev(`document.querySelectorAll('#empresas-cotacao .mhot span').length`) >= 12);
  for (const [w, h] of [[1366, 900], [768, 1024], [390, 844]]) {
    await p.size(w, h);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
  }
  await p.size(1366, 900);
  // The user's own price counts until there is a newer close, and the automatic one comes back without it.
  await p.type('#epPreco', '80');
  await p.click('#epOk');
  await p.until(`/Preço que escreveste a/.test(document.querySelector('#empresas-preco').textContent)`);
  await p.type('#epPreco', ' ');
  await p.click('#epOk');
  await p.until(`/Fecho de/.test(document.querySelector('#empresas-preco').textContent)`);
  assert.deepEqual(await p.ev(`(async () => { const m = await import('./js/backup.js'), b = m.makeBackup((k) => localStorage.getItem(k), '2026-12-31T10:00:00.000Z'), r = m.readBackup(JSON.stringify(b)); return [b.partes.cotacoes.dia.p.EXA, r.ok]; })()`), [52, true]);
  // The next visit asks for nothing; another login gets nothing, not even what is kept here.
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#empresas');
  await p.until(`!!document.querySelector('#empresas-cotacao')`);
  assert.equal(pedidos.length, 15);
  env.FOLIO_ACESSOS = 'b'.repeat(64);
  await p.ev(`(() => { const o = JSON.parse(localStorage.getItem('money.cotacoes.v1')); o.meses = {}; localStorage.setItem('money.cotacoes.v1', JSON.stringify(o)); })()`);
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#empresas');
  await p.until(`/Esta entrada não recebe/.test((document.querySelector('#epCot') || {}).textContent) && !/Fecho de/.test(document.querySelector('#empresas-preco').textContent)`);
  assert.equal(pedidos.length, 15);
  p.problems(); // the 401 itself
});

test('without the file the page says so, and the others go on', async (t) => {
  const { p } = await abre(t, () => new Response('', { status: 404 }));
  await p.go('empresas');
  await p.until(`/não chegaram/.test(document.querySelector('#empresas').textContent)`);
  await p.go('resumo');
  assert.ok((await p.text('#resumo')).length > 200);
  p.problems(); // the 404 itself
});
