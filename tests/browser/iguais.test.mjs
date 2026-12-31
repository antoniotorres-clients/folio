// Who holds no shares sees no difference: every page of the demo without shares ("?etf" in dev) is the same, in text and in structure, as in the
// last version of main that dev has in it. The exceptions, marked data-acoes, are what the Ficha Técnica says of shares,
// the results of the companies in Calendário and the way into the page Empresas, in the menu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open, PAGES } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { EMPRESAS } from '../fixtures/empresas.mjs';

// site/ as it is in that version of main, in a temporary folder.
function siteOfMain(t) {
  let base;
  try { base = execFileSync('git', ['merge-base', 'HEAD', 'origin/main'], { encoding: 'utf8', stdio: 'pipe' }).trim(); } catch { throw new Error('This needs the history of main: git fetch origin main (in the CI, fetch-depth: 0)'); }
  const dir = mkdtempSync(join(tmpdir(), 'folio-main-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync('git', ['archive', '--format=tar', '-o', join(dir, 'main.tar'), base, 'site']);
  execFileSync('tar', ['-xf', 'main.tar'], { cwd: dir });
  return join(dir, 'site');
}

// [text, structure] of each page with its topics open, and of what is around the pages.
async function read(p, home) {
  await p.load(home);
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  const out = {}, plain = (s) => s.replaceAll('Folio dev', 'Folio').replaceAll('folio-dev', 'folio').replace(/às \d\d:\d\d/g, '');
  const look = (what) => p.ev(`(async () => { let a = '', n = 0; while (n < 3) { const b = JSON.stringify(${what}); n = b === a ? n + 1 : 0; a = b; await new Promise((r) => setTimeout(r, 40)); } return a; })()`); // once it stops moving
  for (const id of PAGES) {
    await p.go(id);
    if (id === 'calendario' && home.includes('folio-dev')) await p.until(`!!document.querySelector('#calendario-empresas')`); // it comes after the page
    await p.ev(`document.querySelectorAll('#${id} details').forEach((d) => { d.open = true; })`);
    const extra = await p.ev(`(() => { const x = [...document.querySelectorAll('#${id} [data-acoes]')]; x.forEach((e) => { const a = e.previousSibling; if (a && a.nodeType === 3 && !a.data.trim()) a.remove(); e.remove(); }); return x.length; })()`);
    assert.ok(!extra || ['calculos', 'calendario'].includes(id), id + ' has something marked as being about shares');
    out[id] = JSON.parse(await look(`[document.getElementById('${id}').innerText, document.getElementById('${id}').outerHTML]`)).map(plain);
  }
  out['around the pages'] = JSON.parse(await look(`(() => { const b = document.body.cloneNode(true); b.querySelectorAll('.pane, script, .nav [data-acoes]').forEach((x) => x.remove()); return [b.textContent, b.innerHTML]; })()`)).map((x) => plain(x).replace(/\s+/g, ' '));
  assert.deepEqual(p.problems(), []);
  return out;
}
const apart = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `\nmain: …${a.slice(Math.max(0, i - 80), i + 120)}…\ndev:  …${b.slice(Math.max(0, i - 80), i + 120)}…`; };

test('the pages of the demo are the same in dev and in main', async (t) => {
  const s = await serve({ folio: siteOfMain(t), before: (path) => (path === '/folio-dev/empresas.json' ? Response.json(EMPRESAS) : null) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  const main = await read(p, s.folio), dev = await read(p, s.dev + '?etf');
  for (const id of Object.keys(main)) {
    assert.ok(main[id][0].length > 120, id + ' is almost empty');
    ['text', 'structure'].forEach((what, i) => assert.ok(main[id][i] === dev[id][i], `${id}, ${what}: ${apart(main[id][i], dev[id][i])}`));
  }
});
