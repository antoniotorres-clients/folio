// Every page of the demo, on a computer and on a phone, in both themes: drawn, without an error and without a value that
// failed to be one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, PAGES } from './chrome.mjs';

const BAD = /\bNaN\b|\bundefined\b|\bnull\b|\bInfinity\b|\[object |não abriu por causa de um erro/;

for (const [name, width, height, theme] of [['on a computer, dark', 1366, 768, 'dark'], ['on a phone, light', 390, 844, 'light']]) {
  test(`every page of the demo opens ${name}`, async (t) => {
    const p = await open();
    t.after(p.stop);
    await p.size(width, height);
    await p.demo();
    if (theme === 'light') await p.ev(`document.documentElement.setAttribute('data-theme', 'light')`);
    assert.equal(PAGES.length, 15);
    for (const id of PAGES) {
      await p.go(id);
      const text = await p.text('#' + id);
      assert.ok(text.length > 120, id + ' is almost empty: ' + text);
      assert.doesNotMatch(text, BAD, id);
      assert.equal(await p.ev(`[...document.querySelectorAll('.pane')].filter((x) => !x.hidden).length`), 1, id + ': one page at a time');
      const over = await p.ev('document.documentElement.scrollWidth') - width; // not innerWidth: a phone widens it to fit
      assert.ok(over <= 0, `${id} is ${over}px wider than the screen`);
      assert.deepEqual(p.problems(), [], id);
    }
    assert.equal(await p.ev(`document.querySelector('#demoNote').hidden`), false, 'the demo says it is one');
    assert.ok(await p.ev(`[...document.fonts].some((f) => f.status === 'loaded')`), 'the fonts load');
  });
}
