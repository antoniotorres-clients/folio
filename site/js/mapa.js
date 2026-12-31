// Mapa (only in dev: worker/dev.js puts the page in, main.js opens it): the largest American companies as rectangles, by sector.
// The size is what the company is worth at the last close (price × shares), the colour how much it went up or down. Colour is
// never alone: the change is written where it fits, the ones that fell are hatched, and a table says the same.
// The demo has no closing prices, whose source is for personal use only. There the map is made of the accounts alone, which are public:
// the size is the profit and the colour how much the sales grew (contasVM).
import { fmt, pct, dt, isoToday } from './engine.js';
import { essencial, mais, abre, comFoco } from './mais.js';
import { hojeNY, mesesAntes, variacao } from './cotacoes.js';
import { estadoPreco } from './descobrir.js';
import { SEM_CONTAS } from './empresas.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ALTO = 620, TITULO = 22, RESTO = 'Outros setores'; // px: the map, and the name of a sector in it
const ESTREITO = 600, MUITAS = 100, POUCAS = 50; // px, companies: with more, most have no room for their symbol
// How much is a small, a middling and a large change, in %, for each period.
export const PERIODOS = { dia: { nome: 'No dia', cortes: [0.2, 1, 3] }, mes: { nome: 'No mês', cortes: [1, 5, 10] }, ano: { nome: 'Em 12 meses', cortes: [3, 15, 40] } };

// Rectangles as near to squares as they come, with areas in the proportion of the values (Bruls, Huizing and van Wijk).
export function encaixa(itens, x, y, w, h) {
  const total = itens.reduce((s, i) => s + i.cap, 0), Q = itens.slice().sort((a, b) => b.cap - a.cap), out = [];
  if (!(total > 0) || !(w > 0) || !(h > 0)) return out;
  const k = w * h / total, pior = (L, lado) => { const s = L.reduce((n, i) => n + i.cap * k, 0); return Math.max(...L.map((i) => { const a = i.cap * k; return Math.max(lado * lado * a / (s * s), s * s / (lado * lado * a)); })); };
  while (Q.length) {
    const lado = Math.min(w, h), L = [Q.shift()];
    while (Q.length && pior([...L, Q[0]], lado) <= pior(L, lado)) L.push(Q.shift());
    const e = L.reduce((n, i) => n + i.cap * k, 0) / lado; let at = 0;
    for (const i of L) { const c = i.cap * k / e; out.push(w >= h ? { i, x, y: y + at, w: e, h: c } : { i, x: x + at, y, w: c, h: e }); at += c; }
    if (w >= h) { x += e; w -= e; } else { y += e; h -= e; }
  }
  return out;
}

// The close a period is compared with, or null while it is not there: the open day before, the end of the month before, and the
// oldest of the twelve months.
export function baseDe(cot, per, hoje) {
  return (per === 'dia' ? cot.antes : cot.meses[per === 'mes' ? mesesAntes(cot.dia.d)[0] : mesesAntes(hoje).pop()]) || null;
}
// All of them together, each with the weight it had at the start: what the whole was worth then and is worth now.
export function conjunto(L) {
  const C = L.filter((x) => x.v !== null), antes = C.reduce((s, x) => s + x.cap / (1 + x.v / 100), 0);
  return antes > 0 ? (C.reduce((s, x) => s + x.cap, 0) / antes - 1) * 100 : null;
}
// From -3 to 3: the side and the strength of the colour. Null: not known.
export const passo = (v, cortes) => (v === null ? null : Math.sign(v) * cortes.filter((c) => Math.abs(v) >= c).length);

const lado = (v) => (v === null || Math.abs(v) < 0.05 ? 0 : Math.sign(v)); // what is written as 0,0% neither rose nor fell
const sinal = (v) => (v === null ? 'n/d' : (lado(v) > 0 ? '+' : '') + pct(lado(v) ? v : 0));
const mil = (v) => fmt(v / 1000, v < 10000 ? 1 : 0), valor = (cap) => mil(cap) + ' mil M$';
const verbo = (v, n) => (!lado(v) ? (n === 1 ? 'ficou na mesma' : 'ficaram na mesma') : (v > 0 ? (n === 1 ? 'subiu ' : 'subiram ') : n === 1 ? 'desceu ' : 'desceram ') + pct(Math.abs(v)));
// ui: { setor, per, max: how many companies without a sector picked }. Null without closing prices.
export function mapaVM(B, cot, ui, hoje) {
  if (!cot || !cot.dia) return null;
  const F = baseDe(cot, ui.per, hoje), { cortes } = PERIODOS[ui.per], T = B.lista.filter((c) => !c.europa);
  const C = T.filter((c) => c.acoes > 0 && cot.dia.p[c.t]).map((c) => { const v = F ? variacao(cot, c, F) : null; return { t: c.t, nome: c.nome, setor: c.setor || 'Outros', cap: cot.dia.p[c.t] * c.acoes, v, p: passo(v, cortes) }; }).sort((a, b) => b.cap - a.cap);
  const setores = [...new Set(C.map((x) => x.setor))].sort((a, b) => a.localeCompare(b, 'pt')), setor = setores.includes(ui.setor) ? ui.setor : '';
  const L = setor ? C.filter((x) => x.setor === setor) : C.slice(0, ui.max), tudo = conjunto(L), n = L.length, sobem = L.filter((x) => lado(x.v) > 0).length, descem = L.filter((x) => lado(x.v) < 0).length;
  const quem = setor ? (n === 1 ? 'a empresa de ' : 'as ' + fmt(n, 0) + ' empresas de ') + setor : n === 1 ? 'a maior empresa dos EUA' : 'as ' + fmt(n, 0) + ' maiores empresas dos EUA', quando = !F ? '' : ui.per === 'dia' ? 'A ' + dt(cot.dia.d) : 'Desde ' + dt(F.d);
  return {
    setor, setores, per: ui.per, L, n, cortes, dia: dt(cot.dia.d), base: F ? dt(F.d) : '',
    frase: { tone: '', t: tudo === null ? 'O tamanho já está certo, mas ainda falta o fecho com que se compara.' : quando + ', ' + quem + ' ' + verbo(tudo, n) + (n === 1 ? '' : ' em conjunto: ' + fmt(sobem, 0) + (sobem === 1 ? ' subiu e ' : ' subiram e ') + fmt(descem, 0) + (descem === 1 ? ' desceu' : ' desceram')) + '.' },
    comp: F ? 'Fechos de ' + dt(cot.dia.d) + ', comparados com os de ' + dt(F.d) + '.' : 'Fechos de ' + dt(cot.dia.d) + '.',
    porSetor: setor ? [] : setores.map((s) => { const X = C.filter((x) => x.setor === s); return { s, n: X.length, cap: X.reduce((k, x) => k + x.cap, 0), v: conjunto(X) }; }).sort((a, b) => b.cap - a.cap),
    fora: T.filter((c) => !C.some((x) => x.t === c.t)).map((c) => ({ nome: c.nome, porque: c.acoes > 0 ? 'sem preço de fecho' : 'as contas só dão as ações por tipo, sem um total' })),
  };
}

// The same map without prices: twelve months of each company against the twelve before, in dollars whatever the accounts are in.
// Who had a loss, or has no sales to compare, has no place in it and is named. diz: the words that change.
const CONTAS = { por: 'Vendas', tam: 'Lucro', cortes: [5, 15, 30] };
const crescem = (X) => (X.reduce((s, x) => s + x.v1, 0) / X.reduce((s, x) => s + x.v0, 0) - 1) * 100;
export function contasVM(B, ui) {
  const T = B.lista.filter((c) => !c.europa), usd = (c) => (c.moeda === 'USD' ? 1 : B.cambio.USD / B.cambio[c.moeda]);
  const C = T.filter((c) => c.lucro > 0 && c.vendas > 0 && c.vendas0 > 0 && usd(c) > 0).map((c) => { const v = (c.vendas / c.vendas0 - 1) * 100, k = usd(c); return { t: c.t, nome: c.nome, setor: c.setor || 'Outros', cap: c.lucro * k, v0: c.vendas0 * k, v1: c.vendas * k, v, p: passo(v, CONTAS.cortes) }; }).sort((a, b) => b.cap - a.cap);
  if (!C.length) return null;
  const setores = [...new Set(C.map((x) => x.setor))].sort((a, b) => a.localeCompare(b, 'pt')), setor = setores.includes(ui.setor) ? ui.setor : '';
  const L = setor ? C.filter((x) => x.setor === setor) : C.slice(0, ui.max), n = L.length, um = n === 1, lucro = L.reduce((s, x) => s + x.cap, 0), sobem = L.filter((x) => lado(x.v) > 0).length;
  const quem = setor ? (um ? 'A empresa de ' : 'As ' + fmt(n, 0) + ' empresas de ') + setor + ' com lucro' : um ? 'A empresa dos EUA com mais lucro' : 'As ' + fmt(n, 0) + ' empresas dos EUA com mais lucro';
  return {
    setor, setores, L, n, lucro, sobem, cortes: CONTAS.cortes, diz: CONTAS,
    frase: { tone: '', t: quem + (um ? ' ganhou ' : ' ganharam ') + mil(lucro) + ' mil milhões de dólares num ano. As vendas ' + (um ? (sobem ? 'cresceram.' : 'não cresceram.') : 'cresceram em ' + fmt(sobem, 0) + ' delas.') },
    comp: 'São contas reais, entregues ao regulador dos EUA: os últimos 12 meses de cada empresa, comparados com os 12 anteriores.',
    porSetor: setor ? [] : setores.map((s) => { const X = C.filter((x) => x.setor === s); return { s, n: X.length, cap: X.reduce((k, x) => k + x.cap, 0), v: crescem(X) }; }).sort((a, b) => b.cap - a.cap),
    fora: T.filter((c) => !C.some((x) => x.t === c.t)).map((c) => ({ nome: c.nome, porque: c.lucro <= 0 ? 'não teve lucro nestes 12 meses' : 'faltam números para comparar' })),
  };
}

// The rectangles, for a map W pixels wide; the places go in % so that it also fits on paper. The sectors with no room for their
// name go together, from the smallest: a company with no name over it would seem to be of the sector next to it.
export function quadros(vm, W, H = ALTO) {
  const G = {}, out = { S: [], Q: [] }, soma = (nome, L) => ({ nome, L, cap: L.reduce((n, x) => n + x.cap, 0) }), cabe = (s) => s.h > 2 * TITULO && s.w > s.i.nome.length * 7.5 + 8;
  for (const x of vm.L) (G[x.setor] ||= []).push(x);
  let T = Object.entries(G).map(([nome, L]) => soma(nome, L)).sort((a, b) => b.cap - a.cap), R = encaixa(T, 0, 0, W, H);
  while (T.length > 2 && !R.every(cabe)) {
    const J = T.filter((x) => x.nome === RESTO), pequeno = T.filter((x) => x.nome !== RESTO).slice(J.length ? -1 : -2);
    T = T.filter((x) => !J.includes(x) && !pequeno.includes(x)).concat(soma(RESTO, [...J, ...pequeno].flatMap((x) => x.L))).sort((a, b) => b.cap - a.cap);
    R = encaixa(T, 0, 0, W, H);
  }
  for (const s of R) {
    const topo = !vm.setor && cabe(s) ? TITULO : 0;
    if (topo) out.S.push({ nome: s.i.nome, x: s.x, y: s.y, w: s.w, h: topo });
    out.Q.push(...encaixa(s.i.L, s.x, s.y + topo, s.w, s.h - topo).map((q) => ({ ...q, ...q.i })));
  }
  return out;
}
const lugar = (r, W, H) => `left:${(r.x / W * 100).toFixed(3)}%;top:${(r.y / H * 100).toFixed(3)}%;width:${(r.w / W * 100).toFixed(3)}%;height:${(r.h / H * 100).toFixed(3)}%`;
const dizDe = (vm) => vm.diz || { por: PERIODOS[vm.per].nome, tam: 'Valor em bolsa' };
export function desenha(vm, W, H = ALTO) {
  const { S, Q } = quadros(vm, W, H), { por, tam } = dizDe(vm);
  const bloco = (q) => {
    const txt = sinal(q.v), larga = Math.max(q.t.length, txt.length) * 8.5 + 8, nome = q.w >= q.t.length * 9 + 2 && q.h >= 22, conta = nome && q.w >= larga && q.h >= 42;
    return `<a class="mq ${q.p === null ? 'nd' : q.p < 0 ? 'm' + -q.p : q.p > 0 ? 'p' + q.p : 'z'}${lado(q.v) < 0 ? ' desce' : ''}${conta && q.w > 120 && q.h > 84 ? ' gr' : ''}" href="#empresas/${esc(q.t)}" tabindex="-1" style="${lugar(q, W, H)}" data-tip="${esc(JSON.stringify({ title: q.nome, lines: [[por, txt], [tam, valor(q.cap)], ['Setor', q.setor]] }))}">${nome ? `<b>${esc(q.t)}</b>` : ''}${conta ? `<span>${txt}</span>` : ''}</a>`;
  };
  return `<div class="mapa" role="img" aria-label="Mapa com ${vm.n} empresas. A mesma informação está em «O mapa em tabela»." style="height:${H}px">${S.map((s) => `<span class="msn" style="${lugar(s, W, H)}">${esc(s.nome)}</span>`).join('')}${Q.map(bloco).join('')}</div>`;
}
const legenda = ([a, b, c]) => { const n = (x) => fmt(x, x < 1 ? 1 : 0); return `<div class="legend mleg">${[['m3', `-${n(c)}% ou menos`, 1], ['m2', `-${n(b)}% a -${n(c)}%`, 1], ['m1', `-${n(a)}% a -${n(b)}%`, 1], ['z', 'quase igual'], ['p1', `+${n(a)}% a +${n(b)}%`], ['p2', `+${n(b)}% a +${n(c)}%`], ['p3', `+${n(c)}% ou mais`]].map(([k, t, d]) => `<span><i class="mq ${k}${d ? ' desce' : ''}"></i>${t}</span>`).join('')}</div>`; };

// The map the demo shows first, for who only wants its figures (demo-dev.js).
const quantas = (W) => (W < ESTREITO ? POUCAS : MUITAS);
export const contasNoEcra = (B) => contasVM(B, { setor: ($('#mpSetor') || {}).value || '', max: quantas($('#mpCorpo') ? $('#mpCorpo').clientWidth || 1000 : innerWidth) });
const FALTA = { id: 'falta', t: 'O que este mapa não diz', v: 'para estudares à parte', html: '<p class="hint">Porque é que uma empresa subiu ou desceu, nem se vai continuar. Uma mancha de uma cor num setor quer dizer que mexeram juntas, quase sempre pela mesma notícia. Uma empresa grande pesa mais no conjunto: o total pode subir com a maioria a descer.</p>' };
const FALTA_CONTAS = { ...FALTA, html: '<p class="hint">Quanto pesa cada empresa num ETF: isso segue o valor em bolsa, e aqui o tamanho é o lucro. Também não diz se a ação está cara, nem se as vendas vão continuar a crescer. Um lucro grande pode vir de uma venda que não se repete.</p>' };
export function renderMapa(el, vm, W, estado = '') {
  const { por } = vm ? dizDe(vm) : {}, contas = !!(vm && vm.diz), falta = contas ? FALTA_CONTAS : FALTA, vale = contas ? 'Lucro' : 'Vale', num = (v) => (contas ? mil(v) : fmt(v / 1000, 0));
  const linha = (x) => `<td class="r">${sinal(x.v)}</td>`, X = mais('mapa', !vm ? [falta] : [
    { id: 'tabela', t: 'O mapa em tabela', v: vm.n + (vm.n === 1 ? ' empresa' : ' empresas'), html: `<div class="htbl"><table class="n"><thead><tr><th>Empresa</th><th class="r">${por}</th><th class="r">${vale} (mil M$)</th><th>Setor</th></tr></thead><tbody>${vm.L.map((x) => `<tr><td><a href="#empresas/${esc(x.t)}">${esc(x.nome)}</a></td>${linha(x)}<td class="r">${num(x.cap)}</td><td>${esc(x.setor)}</td></tr>`).join('')}</tbody></table></div>` },
    vm.porSetor.length > 1 && { id: 'setores', t: 'Cada setor em conjunto', v: vm.porSetor.length + ' setores', html: `<div class="htbl"><table class="n"><thead><tr><th>Setor</th><th class="r">${por}</th><th class="r">${vale} (mil M$)</th><th class="r">Empresas</th></tr></thead><tbody>${vm.porSetor.map((x) => `<tr><td>${esc(x.s)}</td>${linha(x)}<td class="r">${num(x.cap)}</td><td class="r">${x.n}</td></tr>`).join('')}</tbody></table></div><p class="fine">Aqui contam todas as da lista, e não só as que cabem no mapa.</p>` },
    vm.fora.length && { id: 'fora', t: 'As que faltam no mapa', v: vm.fora.length + (vm.fora.length === 1 ? ' empresa' : ' empresas'), html: `<div class="htbl"><table><thead><tr><th>Empresa</th><th>Porquê</th></tr></thead><tbody>${vm.fora.map((x) => `<tr><td>${esc(x.nome)}</td><td class="wrap">${esc(x.porque)}</td></tr>`).join('')}</tbody></table></div>` },
    falta,
  ]);
  el.innerHTML = `${essencial(vm ? vm.frase : { t: 'O mapa faz-se com os preços de fecho, que não estão aqui.' })}
${vm ? `<p class="fine">${esc(vm.comp)} ${esc(estado)}</p>
${desenha(vm, W)}
${legenda(vm.cortes)}
<p class="fine">${contas ? 'O tamanho é o lucro e a cor é quanto mudaram as vendas. Não são os pesos de um ETF. As que venderam menos têm riscas.' : 'O tamanho é o valor em bolsa. As que desceram têm riscas.'}<span class="soecra"> Carrega numa empresa para a abrires.</span></p>` : `<p class="hint">${esc(estado)}</p>`}
${X.ver}
${X.area}`;
}

// Opens the page: called once, by main.js. dados: the accounts and the prices (empresas-dados.js).
export async function mountMapa(el, { dados, demo = false } = {}) {
  const estado = (t) => { el.innerHTML = `<div class="empty"><p>${t}</p></div>`; };
  estado('A carregar as contas.');
  const D = await dados;
  if (!D) { estado(SEM_CONTAS); return; }
  const ui = { setor: '', per: 'dia', max: MUITAS };
  el.innerHTML = `<div data-nomask><div class="row soecra" id="mpF" hidden><label class="fld"><span>Que empresas</span><select class="in" id="mpSetor"></select></label>
<div class="segs" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([k, p]) => `<button type="button" class="seg" data-per="${k}">${p.nome}</button>`).join('')}</div></div><div id="mpCorpo"></div></div>`;
  const $ = (s) => el.querySelector(s);
  const intro = el.parentElement.querySelector('.intro');
  if (demo && intro) intro.textContent = 'As maiores empresas dos EUA de uma só vez: o tamanho é o lucro, a cor é quanto cresceram as vendas.';
  let W = 0;
  const pinta = () => comFoco(() => {
    W = $('#mpCorpo').clientWidth || W || 1000; // no width while another page is open
    ui.max = quantas(W);
    const vm = mapaVM(D.B, D.cot, ui, hojeNY(Date.now())) || (demo ? contasVM(D.B, ui) : null), S = $('#mpSetor'), a = document.activeElement, href = a && $('#mpCorpo').contains(a) && a.getAttribute('href');
    $('#mpF').hidden = !vm;
    $('#mpF .segs').hidden = !!(vm && vm.diz); // the periods are those of the prices
    if (vm) {
      const op = ['', ...vm.setores];
      if (S.options.length !== op.length) S.innerHTML = op.map((s) => `<option value="${esc(s)}">${esc(s || 'As maiores, de todos os setores')}</option>`).join('');
      S.value = vm.setor;
      for (const b of el.querySelectorAll('[data-per]')) b.setAttribute('aria-pressed', b.dataset.per === ui.per);
    }
    const txt = estadoPreco(D, isoToday(), vm ? '' : ' Sem eles não há mapa.');
    renderMapa($('#mpCorpo'), vm, W, vm ? txt.replace(/^Preços de fecho de \S+\s?/, '') : txt);
    const volta = href && [...$('#mpCorpo').querySelectorAll('.htbl a')].find((x) => x.getAttribute('href') === href);
    if (volta) volta.focus({ preventScroll: true });
  });
  // The prices come one by one: each may be the one a period waits for. Not while something is being pressed.
  let cot = D.cot, espera = 0;
  const calma = () => { clearTimeout(espera); if ($('#mpCorpo').querySelector(':active')) espera = setTimeout(calma, 500); else pinta(); };
  D.ouve((mudou) => { if (mudou || D.cot !== cot || !cot || !cot.dia) { cot = D.cot; calma(); } });
  el.addEventListener('change', (e) => { if (e.target.id === 'mpSetor') { ui.setor = e.target.value; pinta(); } });
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-per]'); if (b) { ui.per = b.dataset.per; pinta(); } });
  new ResizeObserver(() => { const n = $('#mpCorpo').clientWidth; if (n && Math.abs(n - W) > 1) calma(); }).observe($('#mpCorpo'));
  pinta();
  D.pede();
  const [pg, parte] = location.hash.slice(1).split('/'), alvo = pg === 'mapa' && parte && abre('mapa', parte);
  if (alvo) alvo.scrollIntoView({ block: 'start' });
}
