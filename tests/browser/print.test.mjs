// Printing: the parts picked, and only those, go to the paper, whole, light and without controls; the screen stays as
// it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, PAGES } from './chrome.mjs';
import { demoModel } from '../../site/js/demo.js';

const DARK = 'rgb(15, 24, 20)', A4 = 703; // px between the margins of an upright A4 sheet
const ask = (p) => p.ev('window.pedidos = 0; window.print = () => { window.pedidos++; }');
const titles = (p) => p.ev(`[...document.querySelectorAll('.papel h1, .papel .pfolha > :not(.phead) h2')].map((h) => h.textContent)`);
const paper = (p, on) => p.send('Emulation.setEmulatedMedia', { media: on ? 'print' : '' });

test('the choice opens on the page shown, and what is picked is what is printed', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 768);
  await p.demo();
  await ask(p);
  await p.go('risco');
  await p.click('#risco .fimp');
  await p.until(`document.querySelector('.impr').open`);
  assert.deepEqual(await p.ev(`[...document.querySelectorAll('[data-pag]')].filter((c) => c.checked).map((c) => c.dataset.pag)`), ['risco']);
  assert.equal(await p.ev(`document.activeElement.dataset.pag`), 'risco');
  assert.equal(await p.ev(`document.querySelectorAll('[data-pag]').length`), PAGES.length - 2, 'all but Dados and Definições');
  await p.click('[data-imp="nada"]');
  assert.equal(await p.ev(`document.querySelector('[data-imp="sim"]').disabled`), true, 'nothing picked, nothing to print');
  await p.click('[data-ver="resumo"]');
  await p.click('[data-parte="resumo-essencial"]');
  await p.click('[data-parte="resumo-concentracao"]');
  await p.click('[data-parte="fiscalidade-lotes"]');
  assert.deepEqual(await p.ev(`[document.querySelector('[data-conta="resumo"]').textContent, document.querySelector('[data-pag="resumo"]').indeterminate]`), ['2 de 7 partes', true]);
  await p.click('[data-imp="sim"]');
  assert.deepEqual(await p.ev(`[window.pedidos, document.querySelector('.impr').open]`), [1, false]);
  assert.deepEqual(await titles(p), ['Resumo', 'Concentração e exposição aos EUA', 'Fiscalidade', 'Os teus lotes e quando a taxa de cada um baixa']);
  assert.match(await p.ev('document.title'), /^Folio, Resumo e Fiscalidade, \d{4}-\d\d-\d\d$/);
  assert.match(await p.ev(`document.querySelector('.ptopo').textContent`), /Demonstração com dados fictícios · .*Impresso a \d\d\/\d\d\/\d{4}/);
  assert.equal(await p.ev(`document.querySelectorAll('.papel :is(button, input, select, form, [id], a[href^="#"])').length`), 0);
  // The screen: the same page, its topics still closed, dark. The paper: only the sheet, on white, the closed topic whole.
  const seen = `[getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('.papel')).display, getComputedStyle(document.querySelector('.app')).display]`;
  assert.deepEqual(await p.ev(seen), [DARK, 'none', 'grid']);
  assert.equal(await p.ev(`!document.getElementById('risco').hidden && ![...document.querySelectorAll('.mt')].some((d) => d.open)`), true);
  await paper(p, true);
  assert.deepEqual(await p.ev(seen), ['rgb(255, 255, 255)', 'block', 'none']);
  assert.ok(await p.ev(`document.querySelector('.papel .p-fiscalidade table').offsetHeight`) > 100);
  await paper(p, false);
  // The next touch or key takes the sheet away; the choice is kept, unless it has nothing of the page shown.
  await p.ev(`dispatchEvent(new Event('pointerdown'))`);
  assert.deepEqual(await p.ev(`[document.querySelectorAll('.papel').length, document.title]`), [0, 'Risco · Folio']);
  await p.go('resumo');
  await p.click('#resumo .fimp');
  assert.equal(await p.ev(`document.querySelectorAll('[data-parte]:checked').length`), 3);
  await p.click('[data-imp="nao"]');
  await p.go('plano');
  await p.click('#plano .fimp');
  assert.deepEqual(await p.ev(`[...new Set([...document.querySelectorAll('[data-parte]:checked')].map((c) => c.dataset.parte.split('-')[0]))]`), ['plano']);
  await p.click('[data-imp="nao"]');
  assert.deepEqual(p.problems(), []);
});

test('everything fits an upright A4 sheet, and the browser own print gives the page shown', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 768);
  await p.demo();
  await ask(p);
  await p.click('#resumo .fimp');
  await p.click('[data-imp="tudo"]');
  await p.click('[data-pag="calculos"]');
  await p.click('[data-imp="sim"]');
  assert.equal(await p.ev(`document.querySelectorAll('.pfolha').length`), PAGES.length - 2);
  assert.doesNotMatch(await p.ev(`document.querySelector('.papel').textContent`), /Passa o rato|Alterar em Dados|Ver a página|\bNaN\b|\bundefined\b/, 'nothing that only serves on the screen');
  await p.size(A4, 1000);
  await paper(p, true);
  assert.deepEqual(await p.ev(`(() => { const W = document.querySelector('.papel').getBoundingClientRect().right + 1; return [...document.querySelectorAll('.papel *')].filter((e) => e.getBoundingClientRect().right > W).map((e) => e.closest('.pfolha').className + ' ' + e.tagName + '.' + e.className); })()`), []);
  await paper(p, false);
  await p.size(1366, 768);
  await p.go('fiscalidade');
  await p.click('#fiscalidade-imposto summary');
  await p.ev(`dispatchEvent(new Event('beforeprint'))`);
  assert.deepEqual(await titles(p), ['Fiscalidade', 'Como funciona o imposto'], 'the topic open, not the closed ones');
  await p.ev(`dispatchEvent(new Event('afterprint'))`);
  assert.equal(await p.ev(`document.querySelectorAll('.papel').length`), 0);
  await p.go('dados');
  await p.ev(`dispatchEvent(new Event('beforeprint'))`);
  assert.equal(await p.ev(`document.querySelectorAll('.papel').length`), 0, 'a page of controls has no sheet');
  assert.deepEqual(p.problems(), []);
});

test('hidden amounts stay hidden on the paper, those typed in a field too', async (t) => {
  const p = await open(), { model, settings } = demoModel();
  t.after(p.stop);
  await p.size(1366, 768);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }), 'money.app.v1': JSON.stringify({ v: 1, tema: 'escuro', esconder: true }) });
  await ask(p);
  await p.go('fiscalidade');
  await p.type('#fvAmt', '1234');
  await p.click('#fvBtn');
  await p.until(`!!document.querySelector('#fVenda table')`);
  await p.click('#fiscalidade .fimp');
  await p.click('[data-pag="resumo"]');
  await p.click('[data-pag="posicoes"]');
  assert.match(await p.text('.ihead .hint'), /saem como •••/);
  await p.click('[data-imp="sim"]');
  const text = await p.ev(`document.querySelector('.papel').textContent`);
  assert.match(text, /•••/);
  assert.doesNotMatch(text, /1\.?234/);
  assert.doesNotMatch(text.replace(/1\.000 €|\b(?:0|280|252|224|196) €/g, ''), /\d\s?€/);
  assert.doesNotMatch(await p.ev(`document.querySelector('.ptopo').textContent`), /Demonstração/);
  assert.deepEqual(p.problems(), []);
});
