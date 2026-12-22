// The backup in the page, with a passphrase and without: saved in Definições, restored there and from the setup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './chrome.mjs';
import { demoModel } from '../../site/js/demo.js';

const { model, settings } = demoModel();
const DATA = JSON.stringify({ ...model, v: 1 }), SET = JSON.stringify({ ...settings, v: 1 });
const KEPT = { 'money.data.v1': DATA, 'money.settings.v1': SET };
const FRASE = 'três maçãs fictícias';
const COPIA = `document.querySelector('[data-act="save"]').closest('section').innerText`;
// What the page saves stays in window.saved: [name, text], instead of in the downloads.
const CATCH = `document.addEventListener('click', (e) => { const a = e.target.closest('a[download]'); if (!a) return; e.preventDefault(); fetchBlob(a.download); }, true);
  { const make = URL.createObjectURL; let last; URL.createObjectURL = (b) => { last = b; return make(b); }; window.fetchBlob = async (name) => { window.saved = [name, await last.text()]; }; }`;
const choose = (p, input, text) => p.ev(`(() => { const f = document.querySelector('${input}'), d = new DataTransfer();
  d.items.add(new File([${JSON.stringify(text)}], 'copia.json', { type: 'application/json' })); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })()`);

test('a backup with a passphrase, saved and restored in Definições', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.start(KEPT);
  await p.go('definicoes');
  await p.ev(CATCH);
  assert.equal(await p.ev(`document.querySelector('[data-cifrar]').checked`), false, 'off by default');
  assert.match(await p.ev(COPIA), /sem cifra/);

  await p.click('[data-cifrar]');
  assert.match(await p.ev(COPIA), /não há forma de a recuperar/);
  assert.doesNotMatch(await p.ev(COPIA), /sem cifra/);
  await p.type('[data-frase="a"]', 'curta');
  await p.click('[data-act="save"]');
  await p.until(`/pelo menos 12/.test(${COPIA})`);
  await p.type('[data-frase="a"]', FRASE);
  await p.type('[data-frase="b"]', FRASE + 'x');
  await p.click('[data-act="save"]');
  await p.until(`/não são iguais/.test(${COPIA})`);
  assert.equal(await p.ev(`document.activeElement.dataset.frase + (window.saved ? ' saved' : '')`), 'b');
  assert.match(await p.ev(COPIA), /Última cópia\s+nunca/);

  await p.type('[data-frase="b"]', FRASE);
  await p.click('.rail .eye'); // the page is drawn again: what was typed stays, and never in the HTML
  assert.equal(await p.ev(`document.querySelector('[data-frase="b"]').value`), FRASE);
  assert.equal(await p.ev(`document.documentElement.outerHTML.includes('${FRASE}')`), false);
  await p.click('[data-act="save"]');
  await p.until(`!!window.saved && /Só abre com a frase-passe/.test(${COPIA})`);
  const [name, file] = await p.ev('window.saved');
  assert.match(name, /^folio-copia-cifrada-\d{4}-\d{2}-\d{2}\.json$/);
  assert.doesNotMatch(file, /carteira|IE00/);
  assert.equal(await p.ev(`document.querySelector('[data-frase="a"]').value`), '');
  assert.equal(await p.ev(`JSON.stringify(Object.entries(localStorage)).includes('${FRASE}')`), false, 'never kept');

  await p.start({});
  await p.go('definicoes');
  await choose(p, '#sFile', file);
  await p.type('[data-frase="r"]', 'outra frase qualquer');
  await p.click('[data-act="open"]');
  await p.until(`/não abriu/.test(${COPIA})`);
  assert.equal(await p.ev(`localStorage.getItem('money.data.v1')`), null, 'a wrong passphrase changes nothing');
  await p.type('[data-frase="r"]', FRASE);
  await p.click('[data-act="open"]');
  await p.click('[data-act="restore"]');
  await p.until(`/Cópia restaurada/.test(document.querySelector('#definicoes').textContent)`);
  assert.equal(await p.ev(`localStorage.getItem('money.data.v1')`), DATA);
  assert.equal(await p.ev(`localStorage.getItem('money.settings.v1')`), SET);
  assert.doesNotMatch(await p.ev(`document.querySelector('#definicoes').textContent`), /Última cópianunca/, 'the file carries its own date');
  assert.deepEqual(p.problems(), []);
});

test('a backup without a passphrase is saved and restored as before', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.start(KEPT);
  await p.go('definicoes');
  await p.ev(CATCH);
  await p.click('[data-act="save"]');
  await p.until('!!window.saved');
  const [name, file] = await p.ev('window.saved');
  assert.match(name, /^folio-copia-\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(JSON.parse(file).tipo, 'folio-copia');
  assert.match(JSON.parse(file).partes.definicoes.copia, /^\d{4}-/);
  await p.start({});
  await p.go('definicoes');
  await choose(p, '#sFile', file);
  await p.click('[data-act="restore"]');
  await p.until(`/Cópia restaurada/.test(document.querySelector('#definicoes').textContent)`);
  assert.equal(await p.ev(`localStorage.getItem('money.data.v1')`), DATA);
  assert.deepEqual(p.problems(), []);
});

test('the setup opens a backup with a passphrase, and restores it', async (t) => {
  const p = await open(), { encrypt } = await import('../../site/js/cifra.js'), { makeBackup } = await import('../../site/js/backup.js');
  t.after(p.stop);
  const file = await encrypt(JSON.stringify(makeBackup((k) => KEPT[k] ?? null, '2026-12-22T10:00:00.000Z')), FRASE);
  await p.size(1366, 900);
  await p.start({});
  await p.ev(`localStorage.removeItem('money.setup.v1')`);
  await p.load();
  await p.until(`!document.querySelector('#setup').hidden`);
  await choose(p, '#setup [data-file="copia"]', file);
  await p.until(`document.activeElement.dataset.frase === 'r'`); // ready to type
  await p.type('#setup [data-frase]', 'outra frase qualquer');
  await p.click('#setup [data-do="abrir"]');
  await p.until(`/não abriu/.test(document.querySelector('#setup').textContent)`);
  assert.equal(await p.ev(`localStorage.getItem('money.data.v1')`), null);
  await p.type('#setup [data-frase]', FRASE);
  await p.click('#setup [data-do="abrir"]');
  await p.until(`localStorage.getItem('money.data.v1') !== null && document.querySelector('#setup').hidden`);
  assert.equal(await p.ev(`localStorage.getItem('money.data.v1')`), DATA);
  assert.deepEqual(p.problems(), []);
});
