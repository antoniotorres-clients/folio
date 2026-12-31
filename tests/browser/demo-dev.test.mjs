// The demo of dev: its visit of twelve stops lights each block, on a wide screen and on a phone, and the study pages open with an
// example that is gone with the visit. "?etf" opens the demo of /folio (tests/browser/iguais.test.mjs compares the two).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { STOPS_DEV } from '../../site/js/demo-dev.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { FUNDOS } from '../fixtures/fundos.mjs';

const [E0] = EMPRESAS.empresas, [F0] = FUNDOS.fundos, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CONTAS = { ...EMPRESAS, empresas: [...EMPRESAS.empresas, ...[['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['GOOGL', 'Alphabet']].map(([t, nome]) => ({ ...E0, t, nome }))] };
const COM_SOROS = { ...FUNDOS, fundos: [...FUNDOS.fundos, { ...F0, id: 'soros', nome: 'Delta Exemplo' }] };
// The files come late, as they do on a real line: the stop is there before its block.
const tarde = (o) => sleep(400).then(() => Response.json(o));
const ficheiros = (path) => (path === '/folio-dev/empresas.json' ? tarde(CONTAS) : path === '/folio-dev/fundos.json' ? tarde(COM_SOROS) : null);
// The ring is around the block: same left side and top, give or take its margin, and inside the window.
const aceso = (sel) => `(() => { const g = document.querySelector('.vring'), e = document.querySelector(${JSON.stringify(sel)}); if (!e || g.hidden) return false; const a = g.getBoundingClientRect(), b = e.getBoundingClientRect(); return b.width > 0 && Math.abs(a.left - b.left) < 12 && Math.abs(a.top - b.top) < 12 && a.height > 30 && a.top >= 0 && a.top < innerHeight; })()`;

async function entra(t, [w, h], q = '') {
  const s = await serve({ before: ficheiros });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(w, h);
  await p.load(s.dev + q);
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  return p;
}

for (const tamanho of [[1366, 768], [390, 844]]) {
  test(`the visit lights the block of each of the twelve stops at ${tamanho[0]}`, async (t) => {
    const p = await entra(t, tamanho);
    assert.equal(await p.ev(`document.querySelector('.vnum').textContent`), '1 de 12');
    for (const [i, s] of STOPS_DEV.entries()) {
      if (i) await p.click('#visitNext');
      const sel = tamanho[0] < 1200 && s.narrow ? s.narrow : s.at;
      await p.until(`document.querySelector('#visitT').textContent === ${JSON.stringify(s.t)} && ${aceso(sel)}`);
      assert.equal(await p.ev('document.activeElement.id'), 'visitNext', s.t);
      if (tamanho[0] >= 1200) assert.ok(await p.ev(`(() => { const a = document.querySelector('.nav [aria-current]').getBoundingClientRect(), b = document.querySelector('.nav').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; })()`), 'out of sight in the menu: ' + s.t);
      assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window: ' + s.t);
    }
    assert.deepEqual(p.problems(), []);
  });
}

test('a page left before its data came does not move the one in sight', async (t) => {
  const p = await entra(t, [1366, 768]);
  for (let i = 1; i < 8; i++) await p.click('#visitNext');
  await p.go('glossario');
  await p.ev('scrollTo(0, 500)');
  await p.until(`!!document.querySelector('#aprender .passos')`);
  await p.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  assert.deepEqual(await p.ev(`[scrollY, document.querySelector('.vring').hidden]`), [500, true]);
});

test('the study pages open with the example, change with the visitor and keep nothing', async (t) => {
  const p = await entra(t, [1366, 900]);
  await p.click('#visitSkip');
  await p.until(`/^45\\.275,25\\s?€$/.test(document.querySelector('#total').textContent)`);
  await p.go('calendario');
  await p.until(`/As que segues\\s*Por volta de\\s*Apple/.test((document.querySelector('#calendario-empresas') || {}).textContent)`);
  await p.go('aprender');
  await p.until(`/^Apple: 4 de 5 passos feitos\\. A seguir: ver o que o preço já pede/.test((document.querySelector('#aprCorpo .verdict') || {}).textContent)`);
  await p.click('.passos a[href="#empresas/AAPL/preco"]');
  await p.until(`location.hash === '#empresas' && document.activeElement.id === 'epPede'`);
  assert.match(await p.text('#empresas-preco'), /Preço fictício da demonstração\./);
  assert.match(await p.ev(`document.querySelector('#epNota').value`), /^Exemplo de nota\./);
  assert.match(await p.text('#epVai'), /Microsoft e Alphabet/);
  await p.type('#epPreco', '200');
  await p.click('#epOk');
  await p.until(`/Preço que escreveste a/.test(document.querySelector('#empresas-preco').textContent)`);
  // Without a price and a note it is no longer followed, and Aprender opens its last step again.
  await p.type('#epPreco', ' ');
  await p.click('#epOk');
  await p.until(`!document.querySelector('#empresas-preco .stat')`);
  await p.type('#epNota', ' ');
  await p.go('calendario');
  await p.until(`/Ainda não segues nenhuma empresa/.test(document.querySelector('#calendario-empresas').textContent)`);
  await p.go('aprender');
  await p.until(`/^Apple: 3 de 5/.test(document.querySelector('#aprCorpo .verdict').textContent)`);
  await p.go('radar');
  await p.until(`/Entre os 2 que segues/.test((document.querySelector('#rdCorpo') || {}).textContent) && document.querySelector('#rdS').checked`);
  assert.deepEqual(await p.ev(`Object.keys(localStorage).filter((k) => /money/.test(k))`), []);
  assert.deepEqual(p.problems(), []);
});

test('"?etf" opens the demo of /folio, with its visit', async (t) => {
  const p = await entra(t, [1366, 768], '?etf');
  assert.equal(await p.ev(`document.querySelector('.vnum').textContent`), '1 de 8');
  await p.until(`/^39\\.867,00\\s?€$/.test(document.querySelector('#total').textContent)`);
});
