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
      // What is inside the closed topics is checked too, open.
      if (await p.ev(`!!document.querySelector('#${id} [data-maisall]')`)) {
        await p.click(`#${id} [data-maisall]`);
        assert.equal(await p.ev(`[...document.querySelectorAll('#${id} .mt')].every((d) => d.open && d.querySelector('.mb').innerText.trim().length > 20)`), true, id + ': every topic opens on something');
        assert.doesNotMatch(await p.text('#' + id), BAD, id);
        const wide = await p.ev('document.documentElement.scrollWidth') - width;
        assert.ok(wide <= 0, `${id} with its topics open is ${wide}px wider than the screen`);
      }
      assert.deepEqual(p.problems(), [], id);
    }
    assert.equal(await p.ev(`document.querySelector('#demoNote').hidden`), false, 'the demo says it is one');
    assert.ok(await p.ev(`[...document.fonts].some((f) => f.status === 'loaded')`), 'the fonts load');
  });
}

test('a link to a section of the Ficha Técnica opens on it, from a page and from its address', async (t) => {
  const p = await open(), at = () => p.ev(`[location.hash, document.activeElement.id, Math.abs(document.activeElement.getBoundingClientRect().top) < 100].join(' ')`);
  t.after(p.stop);
  await p.size(1366, 768);
  await p.start();
  await p.go('risco');
  await p.click('#risco .ftl');
  await p.until(`!document.getElementById('calculos').hidden`);
  assert.equal(await at(), '#calculos/risco cs-risco true');
  await p.load(p.home + 'favicon.svg');
  await p.load(p.home + '#calculos/fiscalidade');
  await p.until(`document.activeElement.id === 'cs-fiscalidade'`);
  assert.equal(await at(), '#calculos/fiscalidade cs-fiscalidade true');
  await p.go('calculos'); // the page alone starts at its title
  assert.equal(await p.ev('scrollY'), 0);
  await p.ev(`location.hash = 'calculos/nada'`); // an unknown section opens the page
  await p.until(`!document.getElementById('calculos').hidden`);
  assert.deepEqual(p.problems(), []);
});

test('the setup says in the line, without a box, that a profile fell more than the user can take', async (t) => {
  const p = await open(), { demoModel } = await import('../../site/js/demo.js'), { model, settings } = demoModel();
  t.after(p.stop);
  await p.size(1366, 768);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, risco: { ...settings.risco, max: 10 }, v: 1 }) });
  await p.go('perfil');
  await p.click('#perfil [data-abre]');
  await p.click('#setup [data-ir="3"]');
  await p.click('#setup [data-nivel="2"]');
  await p.until(`/que aguentas/.test(document.querySelector('#setup .facto b')?.textContent)`);
  assert.equal(await p.ev(`(() => { const s = getComputedStyle(document.querySelector('#setup .facto b')); return [s.padding, s.borderTopWidth, s.backgroundColor].join(' '); })()`), '0px 0px rgba(0, 0, 0, 0)');
  assert.equal(await p.ev(`document.querySelector('#setup .facto').offsetWidth === document.querySelector('#setup .alv').offsetWidth`), true, 'as wide as the table above it');
  assert.deepEqual(p.problems(), []);
});

test('Recomendações takes the money by where it is: to come in, in the account and in a term deposit', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.demo();
  await p.go('recomendacoes');
  const v = (id) => p.ev(`document.querySelector('#${id}').value`);
  await p.type('#rcAmt', '75.000');
  await p.type('#rcConta', '6000');
  await p.type('#rcPrazo', '8000');
  await p.click('#rcBtn');
  await p.until(`!!document.querySelector('#recomendacoes .cprod')`);
  const R = '#recomendacoes';
  assert.match(await p.text(R), /Com 81\.000\s€ \(75\.000\s€ por depositar e 6\.000\s€ na conta\)/);
  assert.match(await p.text(R), /Os 8\.000\s€ a prazo ficam onde estão/);
  // Marking the balance as having the deposit is checked against the balance, and the amounts typed stay.
  await p.click('#rcIncl');
  await p.until(`!!document.querySelector('#rcErr')`);
  assert.match(await p.text('#rcErr'), /não pode incluir um depósito a prazo/);
  await p.click('#rcIncl');
  await p.until(`!document.querySelector('#rcErr')`);
  // An example changes the new money only.
  await p.click('[data-rcv="5000"]');
  assert.deepEqual([await v('rcAmt'), await v('rcConta'), await v('rcPrazo')], ['5000', '6000', '8000']);
  await p.type('#rcConta', 'abc');
  await p.click('#rcBtn');
  assert.match(await p.text('#rcErr'), /em euros em «Já na conta»/);
  assert.ok(await p.ev('document.documentElement.scrollWidth') <= 390, 'no wider than the phone');
  assert.deepEqual(p.problems(), []);
});
