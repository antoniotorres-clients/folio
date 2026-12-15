// How the page behaves in this browser (site/js/app-settings.js): theme, hiding, login, last backup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP_KEY, DEFAULT, checkApp, loadApp, saveApp, shownTheme } from '../site/js/app-settings.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

test('the defaults keep the page as before: light, amounts shown, the login remembered', () => {
  assert.deepEqual({ ...DEFAULT }, { tema: 'claro', esconder: false, login: 'sempre', minutos: 15, copia: null });
  assert.deepEqual(checkApp(DEFAULT), []);
});

test('each field is checked, with a reason in words', () => {
  assert.match(checkApp({ ...DEFAULT, tema: 'azul' })[0], /tema/);
  assert.match(checkApp({ ...DEFAULT, esconder: 'sim' })[0], /esconder/);
  assert.match(checkApp({ ...DEFAULT, login: 'nunca' })[0], /login/);
  assert.match(checkApp({ ...DEFAULT, minutos: 7 })[0], /5, 15, 30 ou 60/);
  assert.match(checkApp({ ...DEFAULT, copia: '14/12/2026' })[0], /cópia/);
  assert.match(checkApp(null)[0], /não são válidas/);
});

test('kept in the browser; nothing kept, a broken copy or an unknown version gives the defaults', () => {
  mem.clear();
  assert.deepEqual(loadApp(), { ...DEFAULT });
  assert.ok(saveApp({ ...DEFAULT, tema: 'escuro', esconder: true }));
  assert.equal(JSON.parse(mem.get(APP_KEY)).v, 1);
  assert.deepEqual(loadApp(), { ...DEFAULT, tema: 'escuro', esconder: true });
  assert.equal(saveApp({ ...DEFAULT, tema: 'azul' }), false);
  mem.set(APP_KEY, '{nope');
  assert.deepEqual(loadApp(), { ...DEFAULT });
  mem.set(APP_KEY, JSON.stringify({ v: 2, tema: 'escuro' }));
  assert.deepEqual(loadApp(), { ...DEFAULT });
  mem.set(APP_KEY, JSON.stringify({ v: 1, tema: 'escuro' })); // an older copy without the later fields
  assert.equal(loadApp().tema, 'escuro');
});

test('the theme that shows: "Do sistema" follows the device', () => {
  assert.equal(shownTheme('claro', true), 'light');
  assert.equal(shownTheme('escuro', false), 'dark');
  assert.equal(shownTheme('sistema', true), 'dark');
  assert.equal(shownTheme('sistema', false), 'light');
});
