// The demo with shares, opened by "?acoes" in the address of dev: every page works with them, and they are never offered
// as an ETF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, PAGES } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';

test('"?acoes" opens the demo with shares, on every page', async (t) => {
  const s = await serve();
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.dev + '?acoes');
  await p.click('#gateDemo');
  await p.until(`document.body.classList.contains('visiting')`);
  await p.click('#visitSkip');
  await p.until(`!document.body.classList.contains('visiting')`);
  await p.until(`/^45\\.275,25\\s?€$/.test(document.querySelector('#total').textContent)`);
  for (const id of PAGES) {
    await p.go(id);
    const txt = await p.ev(`document.getElementById('${id}').textContent`);
    assert.ok(!/NaN|undefined|\[object/.test(txt), id);
    if (id === 'posicoes') for (const n of ['Apple', 'SAP', 'Accenture', 'Galp Energia']) assert.ok(txt.includes(n), n);
  }
  // The ETF of the plan is chosen among funds; what each product is can still be corrected.
  const ofertas = await p.ev(`[...document.querySelectorAll('#dados select[name="pl.acoesIsin"] option')].map((o) => o.textContent).join('|')`);
  assert.match(ofertas, /VWCE/);
  assert.ok(!/Apple|SAP|Accenture|Galp/.test(ofertas), ofertas);
  const classe = await p.ev(`document.querySelector('#dados select[name="i.US0378331005.classe"] option').textContent`);
  assert.equal(classe, 'Ações');
  await p.go('perfil');
  await p.click('#perfil [data-abre="1"]');
  await p.until(`/\\d+ compras e vendas, 8 posições\\./.test(document.querySelector('#setup').textContent)`);
  await p.click('#setup [data-ir="5"]');
  await p.until(`!!document.querySelector('#setup [data-sel="acoesIsin"]')`);
  const escolhas = await p.text('#setup [data-sel="acoesIsin"]');
  assert.match(escolhas, /VWCE · já tens/);
  assert.ok(!/Apple|SAP|Accenture|Galp/.test(escolhas), escolhas);
  assert.deepEqual(p.problems(), []);
});
