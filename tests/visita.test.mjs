// The guided visits (site/js/visita.js), the demo's and the first visit of a login, walk pages of the menu, light one
// block of each and name controls of the page: they must all exist, or a stop lights nothing or tells of a control
// that is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STOPS, PRIMEIRA, VAZIO } from '../site/js/visita.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('site/index.html');
const menu = [...html.matchAll(/<a class="nl" href="#(\w+)"/g)].map((m) => m[1]);
// What a page can show: its markup in index.html and what the module of the same name draws into it.
const pageSource = (page) => html + read(`site/js/${page}.js`);
const found = (source, selector) => selector.split(' ').every((part) => (part.startsWith('#')
  ? new RegExp(`id="${part.slice(1)}"`).test(source)
  : new RegExp(`class="(?:[\\w-]+ )*${part.slice(1)}[ "]`).test(source)));
const VISITS = [['demo', STOPS, 8], ['first', PRIMEIRA, 6]];

test('every stop is a page of the menu, in the order of the menu', () => {
  assert.ok(menu.length >= 13);
  for (const [name, stops, n] of VISITS) {
    assert.equal(stops.length, n, name);
    const at = stops.map((s) => menu.indexOf(s.page));
    for (const [i, k] of at.entries()) assert.ok(k >= 0, `${name}: ${stops[i].page} is not in the menu`);
    assert.deepEqual(at, [...at].sort((a, b) => a - b), name);
  }
});

test('the block each stop lights is drawn on its page', () => {
  for (const [name, stops] of VISITS) {
    for (const s of stops) {
      for (const selector of [s.at, s.narrow].filter(Boolean)) assert.ok(found(pageSource(s.page), selector), `${name} ${s.page}: ${selector}`);
    }
  }
});

test('without a portfolio, a stop of the first visit whose block is drawn with the data lights the page\'s empty note', () => {
  for (const s of PRIMEIRA) {
    if (found(html, s.at) || s.page === 'dados') continue;
    assert.match(read(`site/js/${s.page}.js`), /class="empty"/, s.page);
  }
});

test('every control a stop names exists', () => {
  // [the visit, the stop's page, words of its text, where the control is drawn, the control]
  const named = [
    [STOPS, 'resumo', 'O olho', 'site/index.html', /<button class="eye"/],
    [STOPS, 'resumo', 'A frase por cima', 'site/js/mais.js', /class="verdict/],
    [STOPS, 'risco', 'Arrasta a queda', 'site/js/risco.js', /type="range"/],
    [STOPS, 'projecao', 'Muda o reforço', 'site/js/projecao.js', /<input type="range" id="pjRef"/],
    [STOPS, 'dados', 'extrato de transações', 'site/js/dados.js', /extrato de transações/],
    [PRIMEIRA, 'resumo', 'O olho', 'site/index.html', /<button class="eye"/],
    [PRIMEIRA, 'resumo', 'Ficha Técnica', 'site/index.html', /<a class="nl" href="#calculos">Ficha Técnica<\/a>/],
    [PRIMEIRA, 'resumo', 'A frase por cima', 'site/js/mais.js', /class="verdict/],
    [PRIMEIRA, 'risco', 'Arrasta a queda', 'site/js/risco.js', /type="range"/],
    [PRIMEIRA, 'dados', 'extrato de transações', 'site/js/dados.js', /extrato de transações/],
  ];
  for (const [stops, page, words, file, control] of named) {
    assert.ok(stops.some((s) => s.page === page && s.p.includes(words)), `no stop of ${page} says "${words}"`);
    assert.match(read(file), control, `${file}: ${words}`);
  }
  // The four areas the menu stop names are the menu's groups.
  const groups = [...html.matchAll(/<p class="gl" id="g\d">([^<]+)<\/p>/g)].map((m) => m[1].toLowerCase());
  assert.equal(groups.length, 4);
  for (const g of groups) assert.ok(PRIMEIRA[1].p.toLowerCase().includes(g), `the menu stop does not name "${g}"`);
  // The last stop ends on the button that picks the CSV.
  assert.match(read('site/js/dados.js'), /data-act="pick"/);
});

test('the note without a portfolio is short and says where to go', () => {
  assert.match(VAZIO, /^<b>Ainda sem dados teus\.<\/b>/);
  assert.match(VAZIO, /última paragem/);
  assert.equal(PRIMEIRA.at(-1).page, 'dados');
});

test('the demo has its visit; a login has the first visit, opened by the setup that opened by itself', () => {
  const main = read('site/js/main.js'), setup = read('site/js/setup.js'), defs = read('site/js/definicoes.js');
  assert.match(main, /if \(demo\) \{\s*const visit = mountVisit\(demoDev\(\) \? \{ stops: STOPS_DEV, leave, [^}]*\} : \{ stops: STOPS, leave \}\)/);
  assert.match(main, /if \(!demo\) \{ const first = mountVisit\(\{ stops: soDev\(\) \? PRIMEIRA_DEV : PRIMEIRA, empty: \(\) => !app\.M \}\)/);
  // Only the setup that opens by itself sets sozinho, and only sozinho opens the visit when it closes.
  assert.equal([...setup.matchAll(/sozinho = true/g)].length, 1);
  // It opens at once, under the splash, so that the page never shows between the login and the setup.
  assert.match(setup, /!visto\) \{ sozinho = true; go\(0\); \}/);
  assert.doesNotMatch(setup, /app\.gone\.then/);
  assert.match(setup, /const visita = sozinho && !!app\.firstVisit;\s*sozinho = false;/);
  // Definições shows it again, for a login only (the demo passes no visit).
  assert.match(defs, /ctx\.visita \? sec\('Visita guiada'/);
  assert.match(defs, /data-act="visita">Rever a visita</);
});

test('the first entry goes splash, setup, today\'s prices, then the visit, with no cut in between', () => {
  const setup = read('site/js/setup.js'), main = read('site/js/main.js'), css = read('site/css/app.css');
  const z = (sel) => Number(css.match(new RegExp(`^\\${sel} \\{[^}]*z-index: (\\d+)`, 'm'))[1]);
  // The setup sits under the splash, which fades onto it.
  assert.ok(z('.setup') < z('.gate'));
  // A CSV in, by either way of the first step, starts the quiet refresh.
  assert.match(setup, /const usa = \(M\) => \{ app\.setData\(M\); const p = app\.refresh\(\{ calado: true \}\); if \(p\) precos = p; \};/);
  assert.equal([...setup.matchAll(/app\.setData\(/g)].length, 1);
  assert.match(main, /const showRep = calado \? \(\) => \{\} : showReport;/);
  // Closing: wait for the prices (at most 8 s) only before the first visit, then count the total up, fade, open the visit.
  assert.match(setup, /const ESPERA = 8000/);
  const fade = setup.slice(setup.indexOf('async function fade'));
  const order = ['if (visita && precos)', 'Promise.race([precos', 'app.contar()', "el.classList.add('out')", 'el.hidden = true', 'app.firstVisit()'];
  const at = order.map((s) => fade.indexOf(s));
  assert.ok(at.every((i, k) => i >= 0 && (k === 0 || i > at[k - 1])), 'out of order: ' + at);
  // Every fade of the setup is opacity only, so reduced motion (app.css) leaves no movement.
  assert.match(css, /@keyframes sufade \{ from \{ opacity: 0; \} \}/);
});

test('the visit keeps nothing and contacts nothing', () => {
  const code = read('site/js/visita.js');
  assert.doesNotMatch(code, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest/);
});

test('the splash offers the demo as a button', () => {
  assert.match(html, /<button class="btn ghost" type="button" id="gateDemo">Ver a demonstração<\/button>/);
});
