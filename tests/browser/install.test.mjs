// Folio installed: Chrome accepts the manifest under the page's policy, the phone's bar follows the theme, Definições
// has the steps, and installed on an iPhone (fictional share sheet) a backup exists only once it was handed over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './chrome.mjs';
import { demoModel } from '../../site/js/demo.js';

const { model, settings } = demoModel();
const KEPT = { 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) };
const SEC = (t) => `[...document.querySelectorAll('#definicoes section')].find((s) => s.querySelector('h2')?.textContent === '${t}')`;

test('Chrome can install the page, and the bar of a phone follows the theme', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start(KEPT);
  const m = await p.send('Page.getAppManifest');
  assert.match(m.url, /\/folio\/manifest\.webmanifest$/);
  assert.deepEqual(m.errors, []);
  assert.deepEqual((await p.send('Page.getInstallabilityErrors')).installabilityErrors, []);
  const cor = `document.querySelector('meta[name="theme-color"]').content`;
  assert.equal(await p.ev(cor), '#0B1310');
  await p.go('definicoes');
  assert.equal(await p.ev(`${SEC('Instalar')}.querySelectorAll('li').length >= 2`), true);
  await p.click('[data-tema="claro"]');
  assert.equal(await p.ev(cor), '#E5EAE4');
  await p.load();
  await p.until(`${cor} === '#E5EAE4'`);
  assert.deepEqual(p.problems(), []);
});

test('installed on an iPhone, a backup is only said to be saved once it was handed over', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.start(KEPT);
  await p.ev(`(() => { const set = (k, value) => Object.defineProperty(navigator, k, { configurable: true, value });
    set('standalone', true); set('maxTouchPoints', 5); set('canShare', () => true); window.how = 'AbortError'; window.shared = [];
    set('share', async (d) => { if (window.how) throw new DOMException('x', window.how); window.shared.push(d.files[0].name); });
    HTMLAnchorElement.prototype.click = () => { window.downloaded = true; }; })()`);
  await p.go('definicoes');
  await p.click('[data-tema="escuro"]'); // the page is drawn again, now installed
  assert.equal(await p.ev(`${SEC('Instalar')} === undefined`), true, 'nothing to install');
  const text = `${SEC('Cópia de segurança')}.innerText`, date = `JSON.parse(localStorage.getItem('money.app.v1')).copia`;
  await p.click('[data-act="save"]');
  await p.until(`/nenhum ficheiro foi guardado/.test(${text})`);
  assert.equal(await p.ev(date), null);
  await p.click('[data-cifrar]');
  await p.ev(`window.how = 'NotAllowedError'`);
  await p.type('[data-frase="a"]', 'três maçãs fictícias');
  await p.type('[data-frase="b"]', 'três maçãs fictícias');
  await p.click('[data-act="save"]');
  await p.until(`/ainda não foi guardado/.test(${text})`);
  assert.equal(await p.ev(date), null);
  assert.doesNotMatch(await p.ev(text), /Cópia guardada/);
  await p.ev(`window.how = ''`);
  await p.click('[data-act="entregar"]');
  await p.until(`/entregue ao destino/.test(${text})`);
  assert.match(await p.ev(date), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(await p.ev('window.shared.join()'), /^folio-copia-cifrada-[\d-]+\.json$/);
  assert.equal(await p.ev(`!!document.querySelector('[data-act="entregar"]') || !!window.downloaded`), false);
  await p.ev('window.shared.length = 0');
  await p.go('calendario');
  await p.click('#calendario [data-ics]');
  await p.until(`window.shared[0] === 'folio-calendario.ics' && /entregue ao destino/.test(document.querySelector('#calendario .ics').textContent)`);
  assert.deepEqual(p.problems(), []);
});
