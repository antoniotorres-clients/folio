// The results of the companies in Calendário, which only dev has, with fictional companies: the ones followed in Empresas, the
// largest week by week, the way there and back, every width, on paper, and what it says without the accounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { daFundos } from '../fixtures/fundos.mjs';

// 120 companies expected from 10 to 39 days from now: their results of a year ago came 52 weeks before that.
const [A] = EMPRESAS.empresas, dia = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const JOGO = { ...EMPRESAS, feito: dia(-1), empresas: Array.from({ length: 120 }, (_, i) => ({ ...A, t: 'M' + i, nome: 'Companhia Fictícia ' + i, anuncios: [dia(10 + (i % 30) - 364)] })) };
const file = () => Response.json(JOGO), topico = `document.querySelector('#calendario-resultados')`;

async function entra(t, before) {
  const hash = await digest(USER, PASS, '00'), s = await serve({ login: { salt: '00', hashes: [hash] }, before });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': await accessKey(USER, PASS), 'money.setup.v1': '1' })})) localStorage.setItem('folio-dev:' + k, v)`);
  return { p, s };
}

test('a company followed in Empresas shows its date, and the largest are there week by week', async (t) => {
  let pedidos = 0;
  const { p, s } = await entra(t, (path) => (path === '/folio-dev/empresas.json' ? (pedidos++, file()) : daFundos(path)));
  await p.load(s.dev + '#calendario');
  await p.until(`/Ainda não segues nenhuma empresa/.test((document.querySelector('#calendario-empresas') || {}).textContent)`);
  assert.match(await p.text('#calendario'), /Ainda sem dados/, 'the dates do not need the portfolio');
  await p.ev(`location.hash = '#empresas/M3'`);
  await p.until(`/^Companhia Fictícia 3(?!\\d)/.test((document.querySelector('#epNome') || {}).textContent)`);
  await p.type('#epNota', 'Ver as contas');
  await p.click('.epprox a');
  await p.until(`${topico}.open && document.querySelectorAll('.rseg tbody tr').length === 1`);
  assert.equal(await p.ev(`document.querySelector('.rseg tbody tr').textContent`), 'Companhia Fictícia 3' + dia(13).split('-').reverse().join('/'));
  assert.equal(await p.ev(`[...document.querySelectorAll('.rsem')].reduce((n, d) => n + parseInt(d.querySelector('span').textContent), 0)`), 120);
  assert.equal(await p.ev(`document.querySelectorAll('.rsem dd a').length`), 120);
  await p.ev(`document.querySelectorAll('.rsem').forEach((d) => { d.open = true; })`);
  for (const [w, h] of [[1366, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
    await p.size(w, h);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
    assert.deepEqual(await p.ev(`[...document.querySelectorAll('#calendario-empresas .htbl, .rsem > summary')].filter((x) => x.scrollWidth > x.clientWidth + 1).length`), 0, 'text cut at ' + w);
  }
  await p.size(1366, 900);
  // On paper: the weeks with their companies, and nothing to press.
  assert.deepEqual(await p.ev(`(() => { dispatchEvent(new Event('beforeprint')); const m = [...document.querySelectorAll('.rsem')].find((x) => !x.closest('#calendario')), f = m && m.closest('body > *'), r = f && [/Companhia Fictícia/.test(m.textContent), f.querySelectorAll('.soecra, button, a[href]').length]; dispatchEvent(new Event('afterprint')); return r; })()`), [true, 0]);
  await p.ev(`document.querySelector('.rsem dd a[href="#empresas/M7"]').click()`);
  await p.until(`location.hash === '#empresas' && /^Companhia Fictícia 7(?!\\d)/.test(document.querySelector('#epNome').textContent)`);
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#calendario/resultados'); // the address of the topic, on the way in
  await p.until(`!!${topico} && ${topico}.open`);
  assert.equal(pedidos, 2, 'the accounts come once a visit');
  assert.deepEqual(p.problems(), []);
});

test('without the accounts the page says so and the rest of Calendário is there', async (t) => {
  const { p, s } = await entra(t, (path) => (path === '/folio-dev/empresas.json' ? new Response('', { status: 404 }) : null));
  await p.load(s.dev + '#calendario');
  await p.until(`/As contas das empresas não chegaram/.test((document.querySelector('#calendario-empresas') || {}).textContent)`);
  assert.equal(await p.ev(`${topico} === null`), true);
  assert.match(await p.text('#calendario'), /Ainda sem dados/);
});
