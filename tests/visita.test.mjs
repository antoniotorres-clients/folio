// The guided visit of the demo (site/js/visita.js) walks pages of the menu, lights one block of each and names
// controls of the page: they must all exist, or a stop lights nothing or tells of a control that is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STOPS } from '../site/js/visita.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('site/index.html');
const menu = [...html.matchAll(/<a class="nl" href="#(\w+)"/g)].map((m) => m[1]);
// What a page can show: its markup in index.html and what the module of the same name draws into it.
const pageSource = (page) => html + read(`site/js/${page}.js`);
const found = (source, selector) => selector.split(' ').every((part) => (part.startsWith('#')
  ? new RegExp(`id="${part.slice(1)}"`).test(source)
  : new RegExp(`class="(?:[\\w-]+ )*${part.slice(1)}[ "]`).test(source)));

test('every stop is a page of the menu, in the order of the menu', () => {
  assert.ok(menu.length >= 13);
  assert.equal(STOPS.length, 8);
  const at = STOPS.map((s) => menu.indexOf(s.page));
  for (const [i, k] of at.entries()) assert.ok(k >= 0, `${STOPS[i].page} is not in the menu`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});

test('the block each stop lights is drawn on its page', () => {
  for (const s of STOPS) {
    for (const selector of [s.at, s.narrow].filter(Boolean)) assert.ok(found(pageSource(s.page), selector), `${s.page}: ${selector}`);
  }
});

test('every control a stop names exists', () => {
  // [the stop's page, words of its text, where the control is drawn, the control]
  const named = [
    ['resumo', 'O olho', 'site/index.html', /<button class="eye"/],
    ['resumo', 'A frase por baixo', 'site/js/resumo.js', /class="verdict/],
    ['risco', 'Arrasta a queda', 'site/js/risco.js', /type="range"/],
    ['projecao', 'Muda as taxas', 'site/js/projecao.js', /<input/],
    ['dados', 'extrato de transações', 'site/js/dados.js', /extrato de transações/],
  ];
  for (const [page, words, file, control] of named) {
    assert.ok(STOPS.some((s) => s.page === page && s.p.includes(words)), `no stop of ${page} says "${words}"`);
    assert.match(read(file), control, `${file}: ${words}`);
  }
});

test('the visit is built only in the demo, keeps nothing and contacts nothing', () => {
  assert.match(read('site/js/main.js'), /if \(demo\) \{\s*const visit = mountVisit\(/);
  const code = read('site/js/visita.js');
  assert.doesNotMatch(code, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest/);
});

test('the splash offers the demo as a button', () => {
  assert.match(html, /<button class="btn ghost" type="button" id="gateDemo">Ver a demonstração<\/button>/);
});
