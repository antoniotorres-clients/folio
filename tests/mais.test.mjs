// The two levels of a page (site/js/mais.js) and the conclusions of the pages that have them: the sentence must be true
// in every state of the portfolio and of the settings, since it is what the user reads first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mais, essencial } from '../site/js/mais.js';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { resumoVM, renderResumo, copiaNote } from '../site/js/resumo.js';
import { fiscVM, renderFisc } from '../site/js/fiscalidade.js';

const inst = makeInst({}), HOJE = '2026-12-21';
const { model: M, settings: S } = demoModel(new Date(HOJE + 'T12:00:00Z'));
const C = calc(M, inst);
const faixa = (alvo, min, max) => ({ alvo, min, max });
const perfil = (a, d, l) => ({ acoes: a, defensivo: d, liquidez: l });
const LARGA = faixa(33, 0, 100);

test('a topic is a closed row with its figure and an address; one with a warning is named in the essential part', () => {
  const m = mais('resumo', [
    { id: 'um', t: 'Um & dois', v: '12 €', html: '<p>dentro</p>' }, null, false, { id: 'vazio', t: 'Vazio', v: '', html: '' },
    { id: 'aviso', t: 'Aviso', v: 'x', tone: 'warn', chip: '1 difere', html: '<p>ver</p>' }, { id: 'bem', t: 'Bem', v: 'x', tone: 'ok', chip: 'confere', html: '<p>ok</p>' },
  ]);
  assert.deepEqual([...m.area.matchAll(/<details class="mt" id="([\w-]+)" data-mais="([\w/]+)">/g)].map((x) => x.slice(1)), [['resumo-um', 'resumo/um'], ['resumo-aviso', 'resumo/aviso'], ['resumo-bem', 'resumo/bem']]);
  assert.match(m.area, /<h3>Um &amp; dois<\/h3><span class="mv n">12 €<\/span>/);
  assert.match(m.area, /<h3>Aviso<\/h3><span class="state warn">1 difere<\/span>/);
  assert.match(m.area, /id="resumo-mais".*Informação complementar.*Abrir tudo/s);
  assert.equal(m.ver, '<p class="hmsg warn">Para veres: <a href="#resumo/aviso">Aviso, 1 difere</a>.</p>');
  assert.deepEqual(mais('resumo', [null, false]), { ver: '', area: '' });
  assert.throws(() => mais('resumo', [{ id: 'mais', t: 'a', v: '', html: 'b' }]));
  assert.match(essencial({ t: 'A < B', tone: 'ok' }), /O essencial<\/p>\s*<div class="ess"><p class="verdict ok">A &lt; B<\/p><\/div>/);
});

test('Resumo: the conclusion in each state of the profile', () => {
  const F = (s, c = C) => resumoVM(c, M, { ...S, ...s }, inst, HOJE).frase; // the demo: 62,2% shares, 22,0% defensive, 15,8% account
  assert.deepEqual(F({ perfil: undefined }), { t: 'Define o teu perfil para saberes se a carteira está como queres.', tone: 'none', falta: true });
  assert.match(F({}).t, /^Não precisas de vender nada: as ações estão em 62,2%, acima do teu máximo de 60%, e os reforços trazem-nas de volta por volta de \w{3}\. 2027 \(cenário base\)\.$/);
  assert.equal(F({}).tone, 'warn');
  assert.deepEqual(F({ perfil: perfil(LARGA, LARGA, LARGA) }), { t: 'Está tudo dentro do teu perfil: mantém o plano.', tone: 'ok' });
  assert.equal(F({ perfil: perfil(LARGA, LARGA, LARGA), plano: undefined }).t, 'Está tudo dentro do teu perfil.');
  assert.deepEqual(F({ perfil: perfil(LARGA, LARGA, faixa(10, 5, 15)) }), { t: 'As ações estão dentro do teu perfil, mas a liquidez está em 15,8%, acima do teu máximo de 15%.', tone: 'warn' });
  assert.equal(F({ perfil: perfil(LARGA, faixa(30, 25, 40), faixa(10, 5, 15)) }).t, 'As ações estão dentro do teu perfil, mas o defensivo está em 22,0%, abaixo do teu mínimo de 25%, e a liquidez está em 15,8%, acima do teu máximo de 15%.');
  assert.equal(F({ cenario: undefined }).t, 'As ações estão em 62,2%, acima do teu máximo de 60%. Define o plano e o cenário base para veres quando os reforços as trazem de volta.');
  const nunca = F({ perfil: perfil(faixa(15, 5, 20), LARGA, LARGA), plano: { ...S.plano, mensal: 10 } });
  assert.match(nunca.t, /^As ações estão em 62,2%, acima do teu máximo de 20%, e os reforços do plano não chegam .* \(mínimo de [\d,]+% em \w{3}\. \d{4}, cenário base\): revê o plano\.$/);
  assert.equal(nunca.tone, 'bad');
  assert.equal(F({ perfil: perfil(faixa(80, 70, 90), LARGA, LARGA) }).t, 'As ações estão em 62,2%, abaixo do teu mínimo de 70%: os reforços de ações vão para VWCE.');
  assert.match(F({ perfil: { ...S.perfil, liquidez: faixa(10, 5, 12) } }).t, /\(cenário base\)\. Também a liquidez está em 15,8%, acima do teu máximo de 12%\.$/);
});

test('Resumo: the conclusion says all is well only when every class is in its band, whatever the profile', () => {
  for (let i = 0; i < 400; i++) {
    const b = (k) => { const min = (i * k) % 70, max = min + 5 + (i * 3) % 30; return faixa(min + 2, min, max); };
    const v = resumoVM(C, M, { ...S, perfil: perfil(b(7), b(11), b(13)) }, inst, HOJE), fora = v.bands.filter((x) => x.chip !== 'Dentro da banda');
    assert.equal(v.frase.tone === 'ok', fora.length === 0, v.frase.t);
    for (const x of fora) assert.ok(v.frase.t.includes(x.peso), x.nome + ': ' + v.frase.t);
  }
});

test('Resumo: the three figures, and the warnings that stay out of the closed topics', () => {
  const V = (s) => resumoVM(C, M, { ...S, ...s }, inst, HOJE), E = (s) => V(s).essenciais.map((t) => t.fig + ' | ' + t.sub);
  assert.deepEqual(E({}), ['+3.367,00 € | +9,2% sobre 36.500,00 € de depósitos líquidos; +6,6% por ano (TIR)', '800 € em XEON | até jul. 2027 (estimativa); depois divide-se pelo alvo', 'Coberto | 5.400 €, 6 meses de despesas fixas, fora da Trade Republic']);
  assert.equal(E({ plano: { ...S.plano, fase1: false } })[1], '800 € | 440 € VWCE, 240 € XEON, 120 € conta');
  assert.equal(E({ plano: undefined })[1], 'Por definir | define o plano em Dados');
  assert.equal(E({ fundo: undefined })[2], 'Por definir | indica em Dados as despesas fixas');
  const desenha = (v) => { const el = {}; renderResumo(el, v); const i = el.innerHTML.indexOf('<section class="mais"'); return [el.innerHTML.slice(0, i), el.innerHTML.slice(i)]; };
  const [a, b] = desenha(V({}));
  assert.doesNotMatch(a, /<b>Fundo de emergência<\/b>/);
  assert.match(b, /Plano, fundo de emergência e impostos/);
  const falta = V({ fundo: { despesas: 9000, meses: 6 }, fora: undefined });
  falta.notes.push(copiaNote(null, -1));
  assert.equal(falta.essenciais[2].fig, 'Incompleto');
  const [c, d] = desenha(falta);
  assert.match(c, /<div class="note warn"><b>Fundo de emergência<\/b>/);
  assert.match(c, /<div class="note warn"><b>Cópia de segurança<\/b>/);
  assert.doesNotMatch(d, /<b>Fundo de emergência<\/b>|Cópia de segurança|fundo de emergência e impostos/);
});

test('every note of Resumo is on the page once, in one level or the other', () => {
  const v = resumoVM(C, M, S, inst, HOJE), el = {};
  renderResumo(el, v);
  for (const [k] of v.notes) assert.equal(el.innerHTML.split(`<b>${k}</b>`).length, 2, k);
  for (const t of v.tiles) assert.ok(el.innerHTML.includes(t.lab), t.lab);
});

const V = 'IE00BK5BQT80';
const carteira = (ref, tx, preco, mov = []) => { const m = { v: 1, ref, nomes: {}, precos: { [V]: { p: preco, d: ref, src: 'teste' } }, tx, mov: [{ d: '2020-01-02', t: 'DEP', v: 5000 }, ...mov] }; return fiscVM(calc(m, inst), m, {}, { tax: 0 }); };
const compra = (d, un, px) => ({ d, t: 'B', isin: V, un, amt: un * px, fee: 0 }), venda = (d, un, px) => ({ d, t: 'S', isin: V, un, amt: un * px, fee: 0, tax: 0 });

test('Fiscalidade: the conclusion in each state of the sales', () => {
  const t = (...a) => carteira(...a).frase.t, nada = 'Enquanto não venderes, não pagas IRS pelos ganhos. ';
  assert.equal(fiscVM(C, M, S, { tax: 4 }).frase.t, nada + 'Vender tudo hoje custava 808,33 €.');
  assert.equal(t('2026-03-02', [compra('2026-01-05', 10, 100)], 110), nada + 'Vender tudo hoje custava 28,00 €.');
  assert.equal(t('2026-03-02', [compra('2026-01-05', 10, 100)], 90), nada + 'Vender tudo hoje também não pagava: não há ganho tributável.');
  const T = [compra('2026-01-05', 10, 100), venda('2026-02-02', 5, 120)]; // a gain of 100: 28 € due
  assert.equal(t('2026-03-02', T, 110), 'As vendas de 2026 dão 28,00 € de IRS, a pagar em 2027. Vender hoje o resto custava mais 14,00 €.');
  assert.equal(t('2026-03-02', T, 90), 'As vendas de 2026 dão 28,00 € de IRS, a pagar em 2027. Vender hoje o resto não aumentava o IRS.');
  // Last year's sale: still to pay until 31/08 of the next year, then gone.
  assert.equal(t('2027-03-02', T, 100), 'As vendas de 2026 dão 28,00 € de IRS, a pagar em 2027. Vender hoje o resto não aumentava o IRS.');
  assert.equal(t('2027-09-01', T, 110), nada + 'Vender tudo hoje custava 14,00 €.');
  assert.equal(t('2026-03-02', [compra('2026-01-05', 10, 100), venda('2026-02-02', 5, 80)], 90), 'As vendas de 2026 não dão IRS. Vender hoje o resto não aumentava o IRS.');
  assert.equal(t('2026-03-02', [compra('2026-01-05', 10, 100), venda('2026-02-02', 10, 120)], 110), 'As vendas de 2026 dão 56,00 € de IRS, a pagar em 2027. Não tens títulos em carteira.');
  assert.match(t('2026-03-02', [compra('2026-01-05', 10, 100)], 110, [{ d: '2026-02-01', t: 'DIV', v: 5 }]), /Os dividendos pagam no ano em que chegam\.$/);
});

test('Fiscalidade: the next rate and the deadline are the ones still ahead', () => {
  const T = [compra('2024-01-05', 10, 100), compra('2025-02-03', 5, 100)];
  const a = carteira('2026-01-05', T, 110).tiles; // two years to the day: the rate changes the day after
  assert.deepEqual([a[1].fig, a[1].p], ['06/01/2026', 'O lote 1 (VWCE) passa a pagar 25,2% sobre o ganho.']);
  assert.equal(carteira('2026-01-06', T, 110).tiles[1].fig, '04/02/2027');
  assert.match(carteira('2026-01-05', [compra('2024-01-05', 10, 100), compra('2024-01-05', 5, 100)], 110).tiles[1].p, /^Os lotes 1 \(VWCE\) e 2 \(VWCE\) passam a pagar 25,2%/);
  for (const [ref, fim] of [['2026-02-02', '30/06/2026'], ['2026-06-30', '30/06/2026'], ['2026-07-01', '30/06/2027']]) {
    const v = carteira(ref, T, 110);
    assert.equal(v.tiles.at(-1).fig, fim, ref);
    assert.equal(v.prazo, 'Prazo do IRS de ' + (+fim.slice(-4) - 1) + ': ' + fim);
  }
  assert.equal(carteira('2026-03-02', [compra('2010-01-05', 10, 100)], 110).tiles.length, 2, 'no rate left to come down');
  assert.equal(carteira('2026-03-02', [compra('2025-01-05', 1, 100), venda('2025-02-05', 1, 90)], 110).tiles.length, 1, 'nothing left to sell');
});

test('Fiscalidade: the lines for the return are essential while the tax is due, and a topic after', () => {
  const T = [compra('2026-01-05', 10, 100), venda('2026-02-02', 5, 120)], onde = (ref) => { const el = {}; renderFisc(el, carteira(ref, T, 110), '', '<i id="linhas"></i>'); return el.innerHTML.indexOf('id="linhas"') < el.innerHTML.indexOf('class="mais"'); };
  assert.equal(onde('2026-03-02'), true);
  assert.equal(onde('2027-08-31'), true);
  assert.equal(onde('2027-09-01'), false);
  const demo = {}; renderFisc(demo, fiscVM(C, M, S, { tax: 4 }));
  assert.match(demo.innerHTML, /Para veres: <a href="#fiscalidade\/relatorio">Relatório Fiscal e CSV, 1 valor difere<\/a>/);
});

test('every link to a topic opens one that exists, every page has the way down, and no text sends to a place that moved', () => {
  const js = (f) => readFileSync(new URL(`../site/js/${f}.js`, import.meta.url), 'utf8'), html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const PAGINAS = ['resumo', 'posicoes', 'semelhancas', 'evolucao', 'risco', 'historico', 'plano', 'projecao', 'calendario', 'recomendacoes', 'fiscalidade'];
  for (const p of PAGINAS) {
    const ids = [...js(p).matchAll(/\{ id: '(\w+)', t: /g)].map((m) => m[1]);
    assert.ok(ids.length >= 3 && new Set(ids).size === ids.length, p);
    for (const [, id] of js(p).matchAll(/link: \['(\w+)'/g)) assert.ok(ids.includes(id), id);
    assert.ok(html.includes(`<a class="ftl fmais" href="#${p}/mais">`), p);
    assert.match(js(p), new RegExp(`mais\\('${p}', \\[`));
    assert.doesNotMatch(js(p), /no fim da página|tabela abaixo/, p);
  }
  for (const f of ['venda', 'vendasirs']) {
    assert.doesNotMatch(js(f), /no fim da página|No ano da venda/);
    for (const [, t] of js(f).matchAll(/«([^»]+)», na informação complementar/g)) assert.ok(js('fiscalidade').includes(`t: '${t}'`), t);
  }
  assert.ok(js('pontual').includes('«Execução do plano»') && js('plano').includes("t: 'Execução do plano'"));
  assert.ok(js('recomendacoes').includes('«Todos os ETF comparados»') && js('recomendacoes').includes("t: 'Todos os ETF comparados'"));
});
