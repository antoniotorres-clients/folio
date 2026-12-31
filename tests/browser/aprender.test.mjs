// The page Aprender, which only dev has, with fictional companies: the five steps, the ways to each place and back, what is kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { daFundos } from '../fixtures/fundos.mjs';

const ficheiros = (path) => (path === '/folio-dev/empresas.json' ? Response.json(EMPRESAS) : daFundos(path));
const frase = (re) => `${re}.test((document.querySelector('#aprCorpo .verdict') || {}).textContent)`, foco = (id) => `document.activeElement.id === '${id}'`;
// The place is in the window, not hidden under the bar of the phone.
const vista = (sel) => `(() => { const r = document.querySelector('${sel}').getBoundingClientRect(), b = document.querySelector('.mbar'), topo = b && getComputedStyle(b).display !== 'none' ? b.getBoundingClientRect().bottom : 0; return r.top >= topo - 1 && r.top < innerHeight; })()`;

test('in the demo: a company is studied from the first step to the last, on a wide screen and on a phone', async (t) => {
  const s = await serve({ before: ficheiros });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.dev);
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.go('aprender');
  await p.until(frase('/^Escolhe uma empresa/'));
  await p.type('#aprQ', 'azul');
  await p.click('#aprR .epr');
  await p.until(`${frase('/1 de 5/')} && ${foco('apr-contas')}`);
  // Each step opens its place in Empresas, the first of them with that page not opened yet.
  await p.click('.passos a[href="#empresas/EXA/preco"]');
  await p.until(`location.hash === '#empresas' && ${foco('epPede')} && ${vista('#epPede')}`);
  await p.go('aprender');
  await p.click('.passos a[href="#empresas/EXA/lado"]');
  await p.until(`${foco('epJ')} && ${vista('#epLado')}`); // nobody beside it yet: the search
  await p.go('aprender');
  await p.size(390, 844);
  for (const [k, a] of [['contas', 'lado'], ['lado', 'preco'], ['preco', 'nota']]) { await p.click('#aprM-' + k); await p.until(foco('apr-' + a)); }
  await p.until(frase('/4 de 5 .* escrever a decisão/'));
  await p.click('.passos a[href="#empresas/EXA/nota"]');
  await p.until(`${foco('epNota')} && ${vista('#epNota')}`);
  await p.type('#epNota', 'Cresce, mas está cara.');
  await p.go('aprender');
  await p.until(frase('/Exemplo Azul: os 5 passos feitos/'));
  await p.click('#aprM-lado');
  await p.until(`${frase('/4 de 5/')} && ${foco('aprM-lado')}`);
  for (const [w, h] of [[1366, 900], [768, 1024], [390, 844], [320, 640]]) {
    await p.size(w, h);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
  }
  assert.equal(await p.ev(`(() => { dispatchEvent(new Event('beforeprint')); const f = document.querySelector('.papel'), r = f && f.querySelectorAll('input, .btn, #aprTira').length; dispatchEvent(new Event('afterprint')); return r; })()`), 0, 'no controls on paper');
  await p.click('#aprTira');
  await p.until(`${frase('/^Escolhe uma empresa/')} && ${foco('aprQ')}`);
  assert.deepEqual(await p.ev(`Object.keys(localStorage).filter((k) => /aprender|empresas/.test(k))`), [], 'the demo keeps nothing');
  assert.deepEqual(p.problems(), []);
});

test('with the login: the steps are kept, come back after a reload and go in the backup', async (t) => {
  const hash = await digest(USER, PASS, '00'), s = await serve({ login: { salt: '00', hashes: [hash] }, before: ficheiros });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': await accessKey(USER, PASS), 'money.setup.v1': '1', 'money.empresas.v1': JSON.stringify({ v: 1, t: '', ret: 10, precos: {}, lado: [], notas: { EXA: { x: 'Já a estudei.', d: '2026-12-30' } } }) })})) localStorage.setItem('folio-dev:' + k, v)`);
  await p.load(s.dev + '#aprender');
  for (const q of ['verde', 'azul']) { await p.type('#aprQ', q); await p.ev(`document.querySelector('#aprF').requestSubmit()`); await p.until(foco('apr-contas')); }
  await p.until(frase('/Exemplo Azul: 2 de 5/')); // the note was already in Empresas, which was not opened
  await p.click('#aprM-contas');
  await p.until(frase('/3 de 5/'));
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#aprender');
  await p.until(`${frase('/Exemplo Azul: 3 de 5/')} && document.querySelectorAll('[data-apr]').length === 2`);
  assert.deepEqual(await p.ev(`(async () => { const m = await import('./js/backup.js'), b = m.makeBackup((k) => localStorage.getItem(k), '2026-12-31T10:00:00.000Z'); return [Object.keys(b.partes.aprender.feitos), m.readBackup(JSON.stringify(b)).ok]; })()`), [['EXV', 'EXA'], true]);
  await p.click('[data-apr="EXV"]');
  await p.until(frase('/Exemplo Verde: 1 de 5/'));
  assert.deepEqual(p.problems(), []);
});

test('without the accounts the page says so', async (t) => {
  const s = await serve({ before: (path) => (path === '/folio-dev/empresas.json' ? new Response('', { status: 404 }) : null) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.load(s.dev + '#aprender');
  await p.click('#gateDemo');
  await p.until(`/As contas das empresas não chegaram/.test(document.querySelector('#aprender').textContent)`);
  p.problems(); // the 404 itself
});
