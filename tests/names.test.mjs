// Names that never change (the private hub, "Names that never change"): browsers keep the portfolio, the settings and the
// reference data under them, and saved files carry the reference type, so renaming one hides what is already there,
// with no error. The page was renamed from Money Viewer to Folio; these names were not, and may not be.
// If one of these assertions fails, the change is wrong, not the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALL_KEYS } from '../site/js/backup.js';
import { APP_KEY } from '../site/js/app-settings.js';
import { MKT_KEY, TOKEN_KEY } from '../site/js/refresh.js';
import { TIPO } from '../site/js/refdata.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the keys kept in localStorage keep the money.* names', () => {
  assert.equal(APP_KEY, 'money.app.v1');
  assert.equal(MKT_KEY, 'money.mkt.v1');
  assert.equal(TOKEN_KEY, 'money.token.v1');
  assert.match(read('site/js/store.js'), /const KEY = 'money\.data\.v1';/);
  assert.match(read('site/js/settings.js'), /const KEY = 'money\.settings\.v1';/);
  assert.match(read('site/js/refdata.js'), /const KEY = 'money\.ref\.v1';/);
  assert.match(read('site/js/recomendacoes.js'), /const KEY = 'money\.reco\.v1';/);
  assert.match(read('site/js/gate.js'), /const KEY = 'money\.login';/);
  assert.match(read('site/js/gate.js'), /const SEEN = 'money\.seen';/);
  assert.match(read('site/js/setup.js'), /export const SEEN = 'money\.setup\.v1';/);
});

test('"Apagar tudo" and the backup still reach every money.* key', () => {
  for (const key of ALL_KEYS) assert.match(key, /^money\./);
  assert.equal(ALL_KEYS.length, 11);
});

test('the theme script of the page reads the app settings under money.app.v1', () => {
  const script = read('site/index.html').match(/<script id="theme">([\s\S]*?)<\/script>/)[1];
  assert.match(script, /localStorage\.getItem\('money\.app\.v1'\)/);
});

test('the marks kept in sessionStorage keep their money.* names', () => {
  const address = read('site/index.html').match(/<script id="address">([\s\S]*?)<\/script>/)[1];
  assert.match(address, /store\.getItem\('money\.moved'\)/);
  assert.match(address, /store\.setItem\('money\.moved', '1'\)/);
  assert.match(read('site/js/definicoes.js'), /const DONE = 'money\.restored';/);
});

test('the reference data keeps its type money-viewer-referencia, in the page and in the ETF tool', () => {
  assert.equal(TIPO, 'money-viewer-referencia');
  assert.ok(read('tools/etf-base.mjs').includes("tipo: 'money-viewer-referencia'"));
});
