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

test('Recomendações takes the money by where it is: to come in and in the account', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.demo();
  await p.go('recomendacoes');
  const v = (id) => p.ev(`document.querySelector('#${id}').value`);
  await p.type('#rcAmt', '75.000');
  await p.type('#rcConta', '6000');
  // The press shows at once that it is calculating, and a second one meanwhile does nothing.
  assert.deepEqual(await p.ev(`(() => { const b = document.querySelector('#rcBtn'); b.click(); b.click(); return [b.textContent, b.getAttribute('aria-busy'), getComputedStyle(b, '::before').animationName, !!document.querySelector('#recomendacoes .cprod')]; })()`), ['A calcular…', 'true', 'turn', false]);
  await p.until(`!!document.querySelector('#recomendacoes .cprod')`);
  assert.equal(await p.ev(`document.querySelector('#rcBtn').textContent + document.querySelector('#rcBtn').getAttribute('aria-busy')`), 'Ver os cenáriosnull');
  const R = '#recomendacoes';
  assert.match(await p.text(R), /Com 81\.000\s€ \(75\.000\s€ por depositar e 6\.000\s€ na conta\)/);
  // An example changes the new money only.
  await p.click('[data-rcv="5000"]');
  assert.deepEqual([await v('rcAmt'), await v('rcConta')], ['5000', '6000']);
  await p.type('#rcConta', 'abc');
  await p.click('#rcBtn');
  await p.until(`!!document.querySelector('#rcErr')`);
  assert.match(await p.text('#rcErr'), /em euros em «Já na conta \(Cash\)»/);
  assert.ok(await p.ev('document.documentElement.scrollWidth') <= 390, 'no wider than the phone');
  assert.deepEqual(p.problems(), []);
});

test('a button that calculates or asks says so while it does, and is itself again after', async (t) => {
  const { demoModel } = await import('../../site/js/demo.js'), { model, settings } = demoModel();
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  const casos = [
    ['plano', '#rpBtn', 'A calcular…', 'Dividir', ['#rpAmt', '1000']],
    ['fiscalidade', '#fvBtn', 'A calcular…', 'Comparar', ['#fvAmt', '1000']],
    ['projecao', '#pjReset', 'A calcular…', 'Repor valores'],
    ['projecao', '#pjMok', 'A calcular…', 'Guardar objetivo', ['#pjMv', '1']],
    ['dados', '[data-act="prices"]', 'A guardar…', 'Guardar os preços escritos'],
    ['dados', '[data-act="refresh"]', 'A atualizar os preços…', 'Atualizar agora'],
    ['dados', '.psave [type="submit"]', 'A guardar…', 'Guardar preferências'],
  ];
  for (const [id, b, durante, depois, campo] of casos) {
    await p.go(id);
    const q = `document.querySelector('#${id} ${b}')`;
    await p.ev(`document.querySelectorAll('#${id} details').forEach((d) => { d.open = true; })`);
    if (campo) await p.type(...campo);
    assert.deepEqual(await p.ev(`(() => { const b = ${q}; b.click(); return [b.textContent, b.getAttribute('aria-busy')]; })()`), [durante, 'true'], b);
    await p.until(`${q}.textContent === '${depois}' && !${q}.hasAttribute('aria-busy')`);
  }
  // With less motion the ring does not turn: it fades, and the words stay.
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await p.go('plano');
  assert.equal(await p.ev(`(() => { const b = document.querySelector('#rpBtn'); b.click(); return getComputedStyle(b, '::before').animationName; })()`), 'busy');
  await p.until(`!document.querySelector('#rpBtn').hasAttribute('aria-busy')`);
  assert.deepEqual(p.problems(), []);
});

test('Recomendações with a plan in a US fund: not called a global base, and no scenario adds to the US weight', async (t) => {
  // The demo's portfolio, with the plan's equity ETF set to its S&P 500 fund and a small drop accepted.
  const { demoModel } = await import('../../site/js/demo.js'), { model, settings } = demoModel();
  const meu = { ...settings, plano: { ...settings.plano, acoesIsin: 'IE00B5BMR087' }, risco: { min: 6, max: 12 } };
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...meu, v: 1 }) });
  await p.go('recomendacoes');
  await p.type('#rcAmt', '60000');
  await p.type('#rcConta', '4000');
  await p.click('#rcBtn');
  await p.until(`!!document.querySelector('#recomendacoes .cprod')`);
  const tudo = (await p.ev(`document.querySelector('#recomendacoes').textContent`)).replace(/\s+/g, ' ');
  assert.match(tudo, /Nenhum dos três cabe nos 12% de queda que aceitas: até o prudente, o de menos ações, teria caído cerca de [\d,]+% na pior queda desde 1999\./);
  assert.match(tudo, /Ações: ETF do plano ?SXR8 · só EUA/);
  assert.doesNotMatch(tudo, /Ações: base global|o mais espalhado/);
  assert.match(tudo, /O ETF de ações do teu plano \(SXR8\) segue só uma parte do mundo \(EUA\), com 97,4% em empresas dos EUA: não é uma base global\./);
  assert.match(tudo, /as ações do alvo, entrada de uma vez/);
  assert.doesNotMatch(tudo, /mais ações, dentro da banda/);
  // The US weight of the shares after each scenario's buys is no higher than today's.
  const eua = await p.ev(`(() => { const r = [...document.querySelectorAll('#recomendacoes .rcmp.cen tr.ci')].find((x) => /EUA nas ações/.test(x.textContent)); return [r.querySelector('th small').textContent].concat([...r.querySelectorAll('td')].map((x) => x.textContent)); })()`);
  const n = (x) => Number(String(x).match(/([\d,]+)%/)[1].replace(',', '.'));
  assert.match(eua[0], /^hoje [\d,]+% · índice mundial 60,3%$/);
  eua.slice(1).forEach((x) => { assert.ok(n(x) <= n(eua[0]), x + ' against ' + eua[0]); assert.doesNotMatch(x, /sobe/); });
  // The account's money buys the class that is furthest under what each scenario looks for: here, the defensive ETF.
  assert.match(tudo, /Hoje, com o que já está na conta: 4\.000 € de XEON\./);
  // The third scenario is called by what it is, and the two bolder ones are a closed topic that the line under the
  // table opens: two columns, what each gains and risks, and a record that the page keeps open.
  const cab = (sel) => p.ev(`[...document.querySelectorAll('${sel} thead .t')].map((x) => x.textContent)`);
  assert.deepEqual(await cab('#recomendacoes .ess ~ .rcmp.cen'), ['Prudente', 'Moderado', 'Dinâmico']);
  const topico = '#recomendacoes-arrojados';
  assert.equal(await p.ev(`document.querySelector('${topico}').open`), false);
  await p.click('#recomendacoes .cmais a');
  await p.until(`document.querySelector('${topico}').open`);
  assert.deepEqual(await cab(topico), ['Arrojado', 'Agressivo']);
  assert.match(await p.text(topico), /Dois cenários no limite do teu perfil: procuram o máximo da tua banda de ações \(60%\) e não param na queda que aceitas \(12%\)\./);
  assert.match(await p.text(topico), /Vantagem\. Mais ações do que o moderado: 60,0% da carteira, em vez de 55,0%\./);
  assert.match(await p.text(topico), /Desvantagem\. A pior queda desde 1999, estimada, é de [\d,]+% \([\d.]+\s€\), em vez de [\d,]+% no moderado: acima dos 12% que aceitas\./);
  assert.match(await p.text(topico), /Agressivo, face ao arrojado\s*Vantagem\. Junta ao arrojado [\d.]+\s€ de Bitcoin, opcional/);
  // The satellite's switch is where the satellite is; without it, and without the ETF base, the second has nothing to add.
  assert.equal(await p.ev(`document.querySelectorAll('#rcSat').length + ':' + !!document.querySelector('${topico} #rcSat')`), '1:true');
  await p.click('#rcSat');
  await p.until(`document.querySelector('#rcSat').getAttribute('aria-pressed') === 'false'`);
  assert.equal(await p.ev(`document.querySelector('${topico}').open`), true, 'the topic stays open when the page is drawn again');
  assert.deepEqual(await cab(topico), ['Arrojado']);
  assert.match(await p.text(topico), /O agressivo, que junta ao arrojado uma parte de mais risco e um satélite de alto risco, não aparece: só com a base de ETF se mede o risco de cada fundo e desligaste o satélite\./);
  await p.click(topico + ' [data-rcreg="arrojado"]');
  await p.until(`!!document.querySelector('#rcFeito-arrojado')`);
  assert.equal(await p.ev(`document.querySelector('${topico}').open && document.activeElement.id`), 'rcFeito-arrojado');
  assert.equal(await p.ev(`JSON.parse(localStorage.getItem('money.settings.v1')).pontuais.length`), 1);
  assert.ok(await p.ev('document.documentElement.scrollWidth') <= 390, 'no wider than the phone');
  assert.deepEqual(p.problems(), []);
});
