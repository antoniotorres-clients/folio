// What must not happen: data that cannot be read locking the page, preferences lost without a word, foreign code running,
// another site framing the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, PAGES } from './chrome.mjs';
import { demoModel } from '../../site/js/demo.js';

const { model, settings } = demoModel();
const DATA = JSON.stringify({ ...model, v: 1 }), SET = JSON.stringify({ ...settings, v: 1 });

test('a portfolio or settings that cannot be read do not lock the page, and stay as they were', async (t) => {
  const p = await open();
  t.after(p.stop);
  for (const [name, kept] of [
    ['an incomplete transaction', { 'money.data.v1': '{"v":1,"tx":[{}],"mov":[]}', 'money.settings.v1': SET }],
    ['a portfolio cut short', { 'money.data.v1': DATA.slice(0, 500), 'money.settings.v1': SET }],
    ['settings cut short', { 'money.data.v1': DATA, 'money.settings.v1': SET.slice(0, 40) }],
  ]) {
    await p.start(kept);
    for (const id of PAGES) { await p.go(id); assert.ok((await p.text('#' + id)).length > 80, `${name}: ${id}`); }
    assert.ok(await p.ev(`!!document.querySelector('#definicoes [data-act="save"]')`), name + ': the backup is there');
    for (const [k, v] of Object.entries(kept)) assert.equal(await p.ev(`localStorage.getItem('${k}')`), v, `${name}: ${k} was changed`);
    assert.deepEqual(p.problems().filter((x) => !/^console: /.test(x)), [], name);
  }
});

test('a preference typed in Dados survives another change, and is saved by its button', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.start({ 'money.data.v1': DATA, 'money.settings.v1': SET });
  await p.go('dados');
  await p.ev(`location.hash = 'dados/reserva'`);
  await p.until(`document.querySelector('#dados-reserva').open`);
  await p.type('[name="f.despesas"]', '1234');
  await p.until(`!document.querySelector('.psave .pend').hidden`);
  await p.click('.rail .eye');
  await p.go('calendario');
  await p.click('#calendario [data-conf]');
  await p.go('dados');
  assert.equal(await p.ev(`document.querySelector('[name="f.despesas"]').value + document.querySelector('#dados-reserva').open`), '1234true');
  await p.click('.psave button[type="submit"]');
  await p.until(`JSON.parse(localStorage.getItem('money.settings.v1')).fundo?.despesas === 1234`);
  assert.deepEqual(p.problems(), []);
});

test('code put in the page does not run, and nothing goes to another address', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.start({ 'money.data.v1': DATA });
  const sent = await p.ev(`(async () => {
    const s = document.createElement('script'); s.textContent = 'window.ran = 1'; document.head.append(s);
    const d = document.createElement('div'); d.innerHTML = '<img src="x" onerror="window.ran = 2">'; document.body.append(d);
    return fetch('https://example.com/').then(() => 'sent', () => 'blocked');
  })()`);
  assert.equal(sent, 'blocked');
  await p.until(`document.querySelector('img[src="x"]').complete`);
  assert.equal(await p.ev('window.ran ?? null'), null);
  assert.ok(p.problems().filter((x) => /Content Security Policy/.test(x)).length >= 3, 'each one was blocked by the policy');
});

test('another site cannot show the page in a frame', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.load(p.origin + '/frame');
  assert.match(p.problems().join('\n'), /frame-ancestors/);
});
