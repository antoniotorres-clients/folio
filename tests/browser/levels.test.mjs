// The two levels of a page in a real browser: closed topics, their addresses, and what is open after the page redraws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './chrome.mjs';

test('the topics start closed, open by their address and stay open when the page is drawn again', async (t) => {
  const p = await open(), aberto = (id) => p.ev(`document.getElementById('${id}').open`);
  t.after(p.stop);
  await p.size(1366, 768);
  await p.demo();
  await p.go('fiscalidade');
  assert.equal(await p.ev(`[...document.querySelectorAll('.mt')].some((d) => d.open)`), false);
  await p.click('#fiscalidade .ftiles a'); // what to declare
  await p.until(`document.activeElement.parentElement.id === 'fiscalidade-declarar'`);
  assert.equal(await aberto('fiscalidade-declarar'), true);
  assert.ok(await p.ev(`document.activeElement.getBoundingClientRect().top`) < 700, 'on the screen');
  // A control inside a topic redraws the page: the topic stays, and so does the focus.
  await p.click('#fiscalidade-total summary');
  await p.ev(`(() => { const b = document.querySelector('#fiscalidade [data-tax="0"]'); b.focus(); b.click(); })()`);
  await p.until(`document.querySelector('#fiscalidade [data-tax="0"]').getAttribute('aria-pressed') === 'true'`);
  assert.equal(await aberto('fiscalidade-total'), true);
  assert.equal(await p.ev('document.activeElement.dataset.tax'), '0');
  // Closed by hand, it stays closed after the next redraw.
  await p.click('#fiscalidade-declarar summary');
  await p.until(`!document.getElementById('fiscalidade-declarar').open`);
  await p.click('#fiscalidade [data-tax="1"]');
  assert.equal(await aberto('fiscalidade-declarar'), false);
  const botao = () => p.text('#fiscalidade [data-maisall]');
  assert.equal(await botao(), 'Abrir tudo');
  await p.click('#fiscalidade [data-maisall]');
  await p.until(`document.querySelector('#fiscalidade [data-maisall]').textContent === 'Fechar tudo'`);
  await p.click('#fiscalidade [data-maisall]');
  await p.until(`document.querySelector('#fiscalidade [data-maisall]').textContent === 'Abrir tudo'`);
  assert.equal(await p.ev(`[...document.querySelectorAll('#fiscalidade .mt')].some((d) => d.open)`), false);
  await p.go('resumo');
  await p.click('#resumo .fmais');
  await p.until(`document.activeElement.id === 'resumo-mais'`);
  await p.ev(`location.hash = 'resumo/nada'`); // an unknown topic opens the page
  await p.until(`document.activeElement.id === 'resumo'`);
  assert.deepEqual(p.problems(), []);
});

test('a slider rewrites the conclusion and keeps the focus and the open topic; the way back is in sight', async (t) => {
  const p = await open(), regua = (id, v) => p.ev(`(() => { const r = document.getElementById('${id}'); r.focus(); r.value = '${v}'; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  t.after(p.stop);
  await p.size(390, 844);
  await p.demo();
  await p.go('risco');
  await p.click('#risco-fonte summary');
  await regua('rkIn', 50);
  await p.until(`/^Uma queda de 50%/.test(document.querySelector('#risco .verdict').textContent)`);
  assert.equal(await p.ev(`document.activeElement.id + document.getElementById('risco-fonte').open`), 'rkIntrue');
  await p.go('projecao');
  assert.equal(await p.ev(`!!document.querySelector('#pjMudado')`), false);
  await regua('pjRef', 1000);
  await p.until(`/reforço de 1.000 € por mês/.test(document.querySelector('#pjMudado')?.textContent)`);
  await p.click('#pjRepor');
  await p.until(`!document.querySelector('#pjMudado')`);
  assert.equal(await p.ev(`document.querySelector('#pjRef').value`), '800');
  assert.equal(await p.ev('document.activeElement.id'), 'pjRef', 'the button went away: the focus goes to the slider');
  assert.deepEqual(p.problems(), []);
});

test('Dados: a closed topic says what is not saved, and one with an error opens by itself', async (t) => {
  const p = await open(), porGuardar = () => p.ev(`[...document.querySelectorAll('#dados .porg')].filter((x) => !x.hidden).map((x) => x.closest('.mt').id).join()`);
  t.after(p.stop);
  await p.size(390, 844);
  const { demoModel } = await import('../../site/js/demo.js'), { model, settings } = demoModel(), guardado = () => p.ev(`JSON.parse(localStorage.getItem('money.settings.v1')).perfil.acoes.max`);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  await p.go('dados');
  assert.equal(await porGuardar(), '');
  await p.click('#dados-perfil summary');
  await p.type('[name="p.acoes.max"]', '50'); // under the target
  await p.click('#dados-perfil summary');
  await p.until(`!document.querySelector('#dados-perfil').open`);
  assert.equal(await porGuardar(), 'dados-perfil');
  await p.click('#dados form [type="submit"]');
  await p.until(`document.querySelector('#dados-perfil').open`);
  assert.match(await p.text('.psave .msgs'), /^Perfil: o alvo de Ações tem de estar dentro da banda\./);
  const topo = await p.ev(`document.querySelector('#dados-perfil').getBoundingClientRect().top`);
  assert.ok(topo >= 0 && topo < 400, 'on the screen: ' + topo);
  assert.equal(await guardado(), 60);
  await p.type('[name="p.acoes.max"]', '65');
  await p.click('#dados form [type="submit"]');
  await p.until(`JSON.parse(localStorage.getItem('money.settings.v1')).perfil.acoes.max === 65`);
  assert.equal(await porGuardar(), '');
  assert.equal(await p.ev(`document.querySelector('#dados-perfil').open`), true, 'it stays open after saving');
  assert.deepEqual(p.problems(), []);
});

test('an address of a topic opens it on arrival, and a page without data offers no way down', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start();
  await p.go('resumo');
  assert.equal(await p.ev(`getComputedStyle(document.querySelector('#resumo .fmais')).display`), 'none');
  const { demoModel } = await import('../../site/js/demo.js'), { model, settings } = demoModel();
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  await p.load(p.home + 'favicon.svg');
  await p.load(p.home + '#fiscalidade/lotes');
  await p.until(`document.activeElement.parentElement.id === 'fiscalidade-lotes'`);
  assert.equal(await p.ev(`document.getElementById('fiscalidade-lotes').open`), true);
  assert.notEqual(await p.ev(`getComputedStyle(document.querySelector('#fiscalidade .fmais')).display`), 'none');
  assert.deepEqual(p.problems(), []);
});
