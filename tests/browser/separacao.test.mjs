// Dev at /folio-dev beside /folio, on the same address and in the same Chrome: whatever is done in one leaves the data of
// the other as it was. What the browser really holds is read from a page without scripts. Fictional login, portfolio and
// quotes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS, PAGES } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { demoModel } from '../../site/js/demo.js';
import { makeBackup } from '../../site/js/backup.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';

const MARK = 'folio-dev:', OUT = `document.body.classList.contains('locked')`;
const HASH = await digest(USER, PASS, '00');
const { model, settings } = demoModel();
const KEPT = { 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) };
const COPY = JSON.stringify(makeBackup((k) => KEPT[k] ?? null, '2026-01-01T00:00:00.000Z'));

// Chrome with both versions served, and /folio in use: logged in, with a portfolio.
async function both(t, before) {
  const s = await serve({ login: { salt: '00', hashes: [HASH] }, before: (path) => (before && before(path)) || (path === '/folio-dev/empresas.json' ? Response.json(EMPRESAS) : null) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  const still = s.origin + '/folio/favicon.svg';
  await p.load(still);
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': HASH, 'money.acesso': await accessKey(USER, PASS), 'money.setup.v1': '1', ...KEPT })})) localStorage.setItem(k, v)`);
  await p.load(s.folio);
  await p.until('!' + OUT);
  // The keys of each version in both storages, as text to compare.
  const held = async () => {
    await p.load(still);
    const all = JSON.parse(await p.ev(`JSON.stringify([localStorage, sessionStorage].flatMap((x, i) => Object.entries(x).map(([k, v]) => [i, k, v])))`));
    const part = (dev) => JSON.stringify(all.filter(([, k]) => k.startsWith(MARK) === dev).sort());
    return { folio: part(false), dev: part(true) };
  };
  return { s, p, held };
}
// The total in the rail, once it has stopped moving.
const total = (p) => p.ev(`(async () => { let a = '', n = 0; while (n < 5) { const t = document.querySelector('#total').textContent; n = t && t === a ? n + 1 : 0; a = t; await new Promise((r) => setTimeout(r, 100)); } return a; })()`);
async function wipe(p) {
  await p.go('definicoes');
  await p.click('#definicoes [data-act="askWipe"]');
  await p.click('#definicoes [data-act="wipe"]');
  await p.until(`document.readyState === 'complete' && ${OUT}`);
}

test('dev opens empty beside /folio, takes its backup, and nothing done in dev reaches /folio', async (t) => {
  const { s, p, held } = await both(t), worth = await total(p), id = (await p.send('Page.getAppId')).appId, first = await held();
  assert.equal(first.dev, '[]');

  await p.load(s.dev);
  assert.equal(await p.ev(`${OUT} && localStorage.length === 0 && localStorage.getItem('money.data.v1') === null`), true, 'locked and empty');
  assert.deepEqual([await p.ev('document.title'), await p.text('.imprint')], ['Folio dev', 'antoniotorres.eu/folio-dev']);
  assert.deepEqual([(await p.send('Page.getAppId')).appId, id].map((x) => new URL(x).pathname), ['/folio-dev/', '/folio/'], 'two apps to install');
  await p.type('#gateUser', USER);
  await p.type('#gatePass', PASS);
  await p.click('#gateBtn');
  await p.until('!' + OUT);
  await p.until(`!!document.querySelector('#setup [data-file="copia"]')`);
  await p.ev(`(() => { const f = document.querySelector('#setup [data-file="copia"]'), d = new DataTransfer(); d.items.add(new File([${JSON.stringify(COPY)}], 'copia.json', { type: 'application/json' })); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await p.until(`localStorage.getItem('money.data.v1') !== null && document.querySelector('#setup').hidden`);
  assert.equal(await total(p), worth, 'the same total');

  for (const page of PAGES) await p.go(page);
  await p.go('definicoes');
  await p.click('#definicoes [data-tema="claro"]');
  await p.ev(`(() => { const m = JSON.parse(localStorage.getItem('money.data.v1')); m.tx = m.tx.slice(0, 3); localStorage.setItem('money.data.v1', JSON.stringify(m)); })()`);
  assert.deepEqual(p.problems(), []);
  const used = await held();
  assert.equal(used.folio, first.folio, '/folio changed while dev was used');
  assert.match(used.dev, /folio-dev:money\.data\.v1/);

  await p.load(s.dev);
  await p.until('!' + OUT);
  await wipe(p);
  assert.deepEqual(await held(), first, '"Apagar tudo" in dev erases dev, and only dev');
  await p.load(s.folio);
  await p.until('!' + OUT);
  assert.equal(await total(p), worth);
  assert.deepEqual(p.problems(), []);
});

for (const [name, answer] of [
  ['is missing', () => new Response('', { status: 404 })],
  ['fails', () => new Response(`throw new Error('fault')`, { headers: { 'Content-Type': 'application/javascript' } })],
]) {
  test(`when the script that separates ${name}, dev runs nothing and /folio stays as it was`, async (t) => {
    const { s, p, held } = await both(t, (path) => (path === '/folio-dev/js/separar.js' ? answer() : null)), first = await held();
    await p.load(s.dev);
    await p.ev('new Promise((r) => setTimeout(r, 500))'); // time for a script that should not come
    assert.deepEqual(await p.ev(`performance.getEntriesByType('resource').map((e) => e.name).filter((x) => /\\.js$/.test(x) && !/separar/.test(x))`), []);
    assert.equal(await p.ev(OUT), true);
    assert.ok(p.problems().length, 'the fault was there');
    assert.deepEqual(await held(), first);
  });
}

test('"Apagar tudo" in /folio leaves dev as it was, and a full dev leaves room for /folio', async (t) => {
  const { s, p, held } = await both(t);
  await p.load(s.dev);
  assert.equal(await p.ev(`(() => { sessionStorage.setItem('money.login', 'x'); try { for (let n = 0; n < 200; n++) localStorage.setItem('x' + n, 'a'.repeat(100000)); return 'no limit'; } catch (e) { return e.name; } })()`), 'QuotaExceededError');
  const full = (await held()).dev;
  assert.ok(full.length > 2000000);
  await p.load(s.folio);
  await p.until('!' + OUT);
  assert.equal(await p.ev(`(() => { try { localStorage.setItem('money.x', 'b'.repeat(2000000)); localStorage.removeItem('money.x'); return true; } catch { return false; } })()`), true, '/folio can still save');
  await wipe(p);
  const after = await held();
  assert.equal(after.dev, full);
  assert.equal(after.folio, '[]');
  assert.deepEqual(p.problems(), []);
});
