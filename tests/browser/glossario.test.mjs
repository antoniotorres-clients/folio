// The page Glossário, which only dev has: found from the menu and from Empresas, searched, at every width and on paper.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { daFundos } from '../fixtures/fundos.mjs';

test('the words are there without the accounts, and the search finds them in either language', async (t) => {
  let contas = 0;
  const s = await serve({ before: (path) => (path === '/folio-dev/empresas.json' ? (contas++, Response.json(EMPRESAS)) : daFundos(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  const n = `document.querySelectorAll('#glL dt').length`;
  await p.size(1366, 900);
  await p.load(s.dev + '#glossario');
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  await p.go('glossario');
  await p.until(`${n} > 40`);
  const todas = await p.ev(n);
  assert.equal(contas, 0, 'the accounts are not asked for');
  assert.equal(await p.ev(`document.querySelector('.nl[aria-current]').textContent`), 'Glossário');
  assert.equal(await p.text('#glN'), todas + ' palavras.');
  for (const [w, h] of [[1366, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
    await p.size(w, h);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
    assert.deepEqual(await p.ev(`[...document.querySelectorAll('#glL dt, #glL dd')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent)`), [], 'text cut at ' + w);
  }
  await p.size(1366, 900);
  await p.type('#glQ', 'net income');
  await p.until(`${n} === 1`);
  assert.deepEqual([await p.ev(`document.querySelector('#glL dt').firstChild.data`), await p.text('#glN'), await p.ev('document.activeElement.id')], ['Lucro', '1 palavra.', 'glQ']);
  await p.ev(`document.querySelector('#glF').requestSubmit()`);
  assert.equal(await p.ev('location.hash'), '#glossario');
  await p.type('#glQ', ' ');
  await p.until(`${n} === ${todas}`);
  assert.deepEqual(await p.ev(`(() => { dispatchEvent(new Event('beforeprint')); const f = document.querySelector('.papel'), r = f && [f.querySelectorAll('.cs-words dt').length, f.querySelectorAll('.soecra, input, button').length]; dispatchEvent(new Event('afterprint')); return r; })()`), [todas, 0]);
  // From the words of a company.
  await p.go('empresas');
  await p.until(`!!document.querySelector('#empresas-palavras')`);
  await p.ev(`document.querySelector('#empresas-palavras a[href="#glossario"]').click()`);
  await p.until(`!document.querySelector('#glossario').hidden`);
  assert.deepEqual(p.problems(), []);
});
