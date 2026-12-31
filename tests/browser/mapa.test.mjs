// The page Mapa, which only dev has, with fictional companies: drawn at every width, each period and sector, opened in
// Empresas, on paper, and what it says without prices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USER, PASS } from './chrome.mjs';
import { serve } from '../../tools/local.mjs';
import { digest, accessKey } from '../../site/js/login.js';
import { sha256hex } from '../../worker/site.js';
import { EMPRESAS } from '../fixtures/empresas.mjs';
import { daFundos } from '../fixtures/fundos.mjs';

const [A] = EMPRESAS.empresas, SET = ['Tecnologia', 'Saúde', 'Finanças', 'Energia'];
const JOGO = { ...EMPRESAS, empresas: Array.from({ length: 130 }, (_, i) => ({ ...A, t: 'M' + i, nome: 'Muitas ' + i, setor: SET[i % 4], acoes: Math.round(90000 / (i + 1)) })).concat({ ...A, t: 'SEM', nome: 'Sem Ações', setor: 'Saúde', acoes: null }) };
// Of the 100 largest at the last close, how many fell: the even ones rose 10%, the others fell 10%.
const DESCEM = JOGO.empresas.slice(0, 130).map((c, i) => ({ i, cap: c.acoes * (i % 2 ? 90 : 110) })).sort((a, b) => b.cap - a.cap).slice(0, 100).filter((x) => x.i % 2).length;
const file = () => Response.json(JOGO), blocos = `document.querySelectorAll('.mapa a').length`;

test('with the login: drawn at every width, by period and by sector, and a company opens in Empresas', async (t) => {
  const hash = await digest(USER, PASS, '00'), key = await accessKey(USER, PASS), dias = [];
  // The last close is 10% above the day before for the even ones and 10% below for the others; the months are at half.
  const fonte = async (u) => {
    const d = (u.match(/stocks\/(\d{4}-\d{2}-\d{2})\?/) || [])[1]; if (!d) return Response.json({ results: [] });
    dias.push(d); const n = dias.length;
    return Response.json({ resultsCount: 131, results: JOGO.empresas.map((c, i) => ({ T: c.t, c: n === 1 ? (i % 2 ? 90 : 110) : n === 2 ? 100 : 50 })) });
  };
  const s = await serve({ login: { salt: '00', hashes: [hash] }, mercado: { env: { MASSIVE_KEY: 'k'.repeat(32), FOLIO_ACESSOS: await sha256hex(key) }, deps: { fetch: fonte } }, before: (path) => (path === '/folio-dev/empresas.json' ? file() : daFundos(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.load(s.folio + 'favicon.svg');
  await p.ev(`for (const [k, v] of Object.entries(${JSON.stringify({ 'money.login': hash, 'money.acesso': key, 'money.setup.v1': '1' })})) localStorage.setItem('folio-dev:' + k, v)`);
  await p.load(s.dev + '#mapa');
  await p.until(`${blocos} === 100 && document.querySelectorAll('.mapa .desce').length === ${DESCEM}`);
  assert.ok((await p.text('#mapa')).includes(`em conjunto: ${100 - DESCEM} subiram e ${DESCEM} desceram.`));
  await p.until(`Object.keys((JSON.parse(localStorage.getItem('money.cotacoes.v1')) || { meses: {} }).meses).length === 12`);
  await p.ev(`(() => { const b = document.querySelector('[data-per="mes"]'); b.focus(); b.click(); })()`);
  await p.until(`document.querySelectorAll('.mapa .desce').length === 0 && /\\+120,0%/.test(document.querySelector('.mapa').textContent)`);
  assert.deepEqual(await p.ev(`[...document.querySelectorAll('[data-per]')].map((b) => b.getAttribute('aria-pressed'))`), ['false', 'true', 'false']);
  assert.equal(await p.ev('document.activeElement.dataset.per'), 'mes');
  await p.ev(`(() => { const s = document.querySelector('#mpSetor'); s.value = 'Energia'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await p.until(`${blocos} === 32`);
  await p.ev(`(() => { const s = document.querySelector('#mpSetor'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await p.until(`${blocos} === 100`);
  await p.ev(`document.querySelectorAll('#mapa details').forEach((d) => { d.open = true; })`);
  for (const [w, h, n] of [[1366, 900, 100], [1024, 768, 100], [768, 1024, 100], [390, 844, 50], [320, 640, 50]]) {
    // Another width draws the map again, a moment later: what is measured is the new one, not the old one squeezed.
    if (w !== 1366) await p.ev(`document.querySelector('.mapa').dataset.velho = '1'`);
    await p.size(w, h);
    await p.until(`${blocos} === ${n} && !document.querySelector('.mapa[data-velho]')`);
    assert.ok(await p.ev('document.documentElement.scrollWidth <= innerWidth'), 'wider than the window at ' + w);
    assert.deepEqual(await p.ev(`[...document.querySelectorAll('.mapa a')].filter((a) => [...a.children].some((x) => x.getBoundingClientRect().width > a.getBoundingClientRect().width)).map((a) => a.textContent)`), [], 'text cut at ' + w);
    assert.equal(await p.ev(`document.querySelectorAll('#mapa details[open]').length === document.querySelectorAll('#mapa details').length`), true, 'what was open stays open');
  }
  await p.size(1366, 900);
  await p.until(`${blocos} === 100`);
  // On paper: the map with its companies, and no controls.
  assert.deepEqual(await p.ev(`(() => { dispatchEvent(new Event('beforeprint')); const m = [...document.querySelectorAll('.mapa')].find((x) => !x.closest('#mapa')), f = m && m.closest('body > *'), r = f && [m.querySelectorAll('.mq[style*="width"]').length, m.querySelector('.mq b').textContent, f.querySelectorAll('.soecra, select, button, a[href]').length]; dispatchEvent(new Event('afterprint')); return r; })()`), [100, 'M0', 0]);
  await p.ev(`document.querySelector('.mapa a[href="#empresas/M3"]').click()`);
  await p.until(`location.hash === '#empresas' && /^Muitas 3(?!\\d)/.test((document.querySelector('#epNome') || {}).textContent)`);
  await p.ev(`location.hash = '#calculos/mapa'`);
  await p.until(`document.activeElement.id === 'cs-mapa'`);
  await p.load(s.folio + 'favicon.svg'); await p.load(s.dev + '#mapa/fora'); // the address of a part, on the way in
  await p.until(`${blocos} === 100 && document.querySelector('#mapa-fora').open && /Sem Ações/.test(document.querySelector('#mapa-fora').textContent)`);
  assert.equal(dias.length, 14, 'the closes come once');
  assert.deepEqual(p.problems(), []);
});

test('in the demo there are no prices: the map is made of the accounts, with the sectors and without the periods', async (t) => {
  const s = await serve({ before: (path) => (path === '/folio-dev/empresas.json' ? file() : daFundos(path)) });
  t.after(s.close);
  const p = await open();
  t.after(p.stop);
  await p.load(s.dev + '#mapa');
  await p.click('#gateDemo');
  await p.until(`/Na demonstração não há preços/.test(document.querySelector('#mapa').textContent)`);
  // All the fictional companies have the same accounts: the 100 first, or the 32 of a sector.
  assert.deepEqual(await p.ev(`[document.querySelector('#mpF').hidden, document.querySelector('#mpF .segs').getClientRects().length, ${blocos}]`), [false, 0, 100]);
  assert.match(await p.text('#mapa .intro'), /o tamanho é o lucro/);
  assert.match(await p.text('#mapa'), /Não são os pesos de um ETF/);
  await p.ev(`(() => { const s = document.querySelector('#mpSetor'); s.value = 'Energia'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await p.until(`${blocos} === 32`);
  assert.deepEqual(p.problems(), []);
});
