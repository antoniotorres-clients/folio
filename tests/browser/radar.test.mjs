// The page Radar de Fundos, which only dev has, with fictional funds: read, followed, opened in Empresas, kept in this browser and
// in the backup, at every width and on paper.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { FUNDOS } from '../fixtures/fundos.mjs';

const ficheiros = (path) => (path === '/folio-dev/empresas.json' ? Response.json(EMPRESAS) : path === '/folio-dev/fundos.json' ? Response.json(FUNDOS) : null);
const linhas = `document.querySelectorAll('#rdCorpo tbody')[0].rows.length`, escolhe = (p, v) => p.ev(`(() => { const s = document.querySelector('#rdF'); s.focus(); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);

test('in the demo: a fund picked, all its lines, the others, and the way to a company', async (t) => {
  const asked = [], s = await serve({ before: (path) => { asked.push(path); return ficheiros(path); } });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.dev);
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  assert.ok(!asked.some((x) => /radar\.js|fundos\.json/.test(x)), 'nothing is asked for before the page is opened');
  await p.go('radar');
  await p.until(`/Gama Exemplo: 1 posição/.test(document.querySelector('#rdCorpo').textContent)`);
  assert.ok(!asked.some((x) => /empresas\.json/.test(x)), 'the accounts are not needed here');
  await escolhe(p, 'beta');
  await p.until(`${linhas} === 15`);
  assert.equal(await p.ev('document.activeElement.id'), 'rdF');
  await p.click('#rdMais');
  await p.until(`${linhas} === 20 && !document.querySelector('#rdMais')`);
  assert.equal(await p.ev('document.activeElement.rowIndex'), 16, 'the reader goes on at the first new one');
  await p.ev(`document.querySelectorAll('#radar details').forEach((d) => { d.open = true; })`);
  await escolhe(p, 'alfa');
  await p.until(`/Alfa Exemplo: 3/.test(document.querySelector('#rdCorpo').textContent)`);
  for (const [w, h] of [[1366, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
    await p.size(w, h);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
  }
  await p.size(1366, 900);
  await p.click('[data-fundo="velho"]');
  await p.until(`/ainda não está aqui/.test(document.querySelector('#rdCorpo').textContent) && document.querySelector('#rdF').value === 'velho'`);
  assert.equal(await p.ev('document.activeElement.id'), 'rdF');
  assert.deepEqual(await p.ev(`(() => { dispatchEvent(new Event('beforeprint')); const f = document.querySelector('.papel'), r = f && f.querySelectorAll('input, select, #rdMais').length; dispatchEvent(new Event('afterprint')); return r; })()`), 0, 'no controls on paper');
  await p.click('#radar a[href="#empresas/EXA"]');
  await p.until(`location.hash === '#empresas' && /Exemplo Azul/.test((document.querySelector('#epNome') || {}).textContent)`);
  await p.ev(`location.hash = '#calculos/radar'`);
  await p.until(`document.activeElement.id === 'cs-radar'`);
  assert.equal(await p.ev(`localStorage.getItem('money.radar.v1')`), null, 'the demo keeps nothing');
  assert.deepEqual(p.problems(), []);
});

test('with the login: the funds followed are kept, come first and go in the backup', async (t) => {
  const hash = await digest(USER, PASS, '00'), s = await serve({ login: { salt: '00', hashes: [hash] }, before: ficheiros });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': await accessKey(USER, PASS), 'money.setup.v1': '1' })})) localStorage.setItem('folio-dev:' + k, v)`);
  await p.load(s.dev + '#radar/falta');
  await p.until(`!!document.querySelector('#radar-falta') && document.querySelector('#radar-falta').open`);
  await escolhe(p, 'alfa');
  await p.click('#rdS');
  await escolhe(p, 'berkshire');
  await p.click('#rdS');
  await p.until(`/Entre os 2 que segues/.test(document.querySelector('#rdCorpo').textContent)`);
  assert.deepEqual(await p.ev(`[...document.querySelectorAll('#rdF optgroup')].map((g) => [g.label, g.children.length])`), [['Os que segues', 2], ['Os outros', 2]]);
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#radar');
  await p.until(`(document.querySelector('#rdF') || {}).value === 'berkshire' && document.querySelector('#rdS').checked && /Entre os 2 que segues/.test(document.querySelector('#rdCorpo').textContent)`);
  assert.deepEqual(await p.ev(`(async () => { const m = await import('./js/backup.js'), b = m.makeBackup((k) => localStorage.getItem(k), '2026-12-31T10:00:00.000Z'); return [b.partes.radar.segue, m.readBackup(JSON.stringify(b)).ok]; })()`), [['alfa', 'berkshire'], true]);
  await p.click('#rdS');
  await p.until(`/Segue dois ou mais/.test(document.querySelector('#rdCorpo').textContent)`);
  assert.deepEqual(p.problems(), []);
});

test('without the file the page says so', async (t) => {
  const s = await serve({ before: (path) => (path === '/folio-dev/fundos.json' ? new Response('', { status: 404 }) : ficheiros(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.load(s.dev + '#radar');
  await p.click('#gateDemo');
  await p.until(`/Os dados dos fundos não chegaram/.test(document.querySelector('#radar').textContent)`);
  p.problems(); // the 404 itself
});

test('from a company to the funds that have it, and from there to one of them', async (t) => {
  let pedidos = 0;
  const s = await serve({ before: (path) => { if (path === '/folio-dev/fundos.json') pedidos++; return ficheiros(path); } });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.dev + '#empresas/fundos'); // the address of the topic waits for the funds
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  await p.until(`/3 dos 4 fundos do Radar tinham/.test((document.querySelector('#epFundos') || {}).textContent) && document.querySelector('#empresas-fundos').open`);
  await p.ev(`document.querySelector('#empresas-fundos').open = false`);
  await p.ev(`location.hash = '#empresas'`);
  await p.click('#epFundos a');
  await p.until(`document.querySelector('#empresas-fundos').open && document.activeElement.parentElement.id === 'empresas-fundos'`);
  await p.size(320, 640);
  assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than a small phone');
  await p.size(1366, 900);
  // The first time it opens the page, and the second it finds it open.
  for (const [id, nome] of [['beta', 'Beta Exemplo'], ['velho', 'Velho Exemplo']]) {
    await p.click(`#empresas-fundos a[href="#radar/${id}"]`);
    await p.until(`location.hash === '#radar' && /${nome}:/.test((document.querySelector('#rdCorpo') || {}).textContent) && document.activeElement.id === 'rdF' && document.querySelector('#rdF').value === '${id}'`);
    await p.click('#radar a[href="#empresas/EXA"]');
    await p.until(`!document.querySelector('#empresas').hidden && document.activeElement.id === 'epNome'`);
  }
  assert.equal(pedidos, 1, 'the file is read once for the two pages');
  assert.deepEqual(p.problems(), []);
});
