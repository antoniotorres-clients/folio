// Descobrir (only in dev: worker/dev.js puts the page in, main.js opens it): the largest American companies, filtered and put in
// order by what the user says counts. Each measure is the place of the company among the others (empresas.js), and the order is
// the mean of those places with the user's weights, so that every position can be checked by hand from the row. A company without
// one of the figures in use leaves the list, and the page says how many left and why: a missing figure never counts as zero.
import { fmt, pct, dt, isoToday } from './engine.js';
import { essencial, mais, abre, comFoco } from './mais.js';
import { precoAuto } from './cotacoes.js';
import { MEDIDAS, SEM, SEM_CONTAS, empVM, lugar, perDe, saberDe } from './empresas.js';
import { BANCA, CHAVES, MINIMOS, PADRAO, PESOS, loadDesc, saveDesc } from './descobrir-escolhas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const has = (x) => typeof x === 'number' && Number.isFinite(x);
const PRIMEIRAS = 10, MAIS = 20, NOMES = 12, PRECO_VELHO = 7; // rows, rows, names, days

// falta: why a company may not have the figure. menos: the less, the better, so the place is counted from the other end.
export const MEDS = {
  cresc: { nome: 'Crescimento', sub: 'das vendas, face aos 12 meses anteriores', falta: 'As contas não dão as vendas dos dois períodos.', txt: (v) => (v >= 0 ? '+' : '') + pct(v) },
  margem: { nome: 'Margem líquida', sub: 'lucro em cada 100 de vendas', falta: 'As contas não dão as vendas ou o lucro.', txt: (v) => pct(v) },
  livre: { nome: 'Caixa livre', sub: 'em cada 100 de vendas', falta: 'As contas não dão o dinheiro gerado pelo negócio ou o investimento.', txt: (v) => pct(v), semBanca: true },
  divida: { nome: 'Dívida', sub: 'anos de caixa livre para a pagar; menos é melhor', falta: 'A dívida ou a caixa livre não estão nas contas com um nome que o Folio conheça.', txt: (v) => (v === SEM ? 'sem caixa livre' : v === 0 ? 'nenhuma' : fmt(v, 1) + (v < 1.05 && v >= 0.95 ? ' ano' : ' anos')), menos: true, semBanca: true },
  preco: { nome: 'Preço', sub: 'vezes o lucro de 12 meses; menos é melhor', falta: 'Falta o preço de fecho, ou o lucro por ação num só número.', txt: (v) => (v === SEM ? 'sem lucro' : fmt(v, 1) + ' vezes'), menos: true },
};

// Each American company with its five figures (v) and the place of each among all of them (p), null when there is none. A loss
// is the dearest price of all, as a debt with no free cash is the heaviest: left out, the worst would be missing.
export function medeTudo(B, cot) {
  const C = B.lista.filter((c) => !c.europa), preco = (c) => { const a = precoAuto(cot, c, B.cambio); return !a || !has(c.lpa) ? null : c.lpa <= 0 ? SEM : perDe(B, a, c); };
  const F = { ...MEDIDAS, preco }, U = { ...B.U, preco: C.map(preco).filter(has) };
  return { comPreco: U.preco.length > 0, L: C.map((c) => {
    const v = Object.fromEntries(CHAVES.map((k) => [k, F[k](c)]));
    return { c, v, p: Object.fromEntries(CHAVES.map((k) => { const p = lugar(U[k], v[k]); return [k, p === null ? null : MEDS[k].menos ? 100 - p : p]; })) };
  }) };
}

const nomes = (L) => L.join(', ').replace(/, ([^,]*)$/, ' e $1');
const de = (n, um, muitas) => fmt(n, 0) + ' ' + (n === 1 ? um : muitas);
// T: medeTudo; E: the choices (descobrir-escolhas.js); mostra: how many rows; saber(c): the warnings of a company, in words.
export function descVM(T, E, { mostra = PRIMEIRAS, saber = () => '' } = {}) {
  const banca = E.setor === BANCA, setores = [...new Set(T.L.filter((x) => !x.c.financeira).map((x) => x.c.setor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const setor = banca || setores.includes(E.setor) ? E.setor : '';
  const ha = CHAVES.filter((k) => !(banca && MEDS[k].semBanca) && !(k === 'preco' && !T.comPreco)), K = ha.filter((k) => E.pesos[k] || E.min[k]), P = ha.filter((k) => E.pesos[k]), soma = P.reduce((n, k) => n + E.pesos[k], 0);
  const L = T.L.filter((x) => (banca ? x.c.financeira : !x.c.financeira && (!setor || x.c.setor === setor)));
  const com = L.filter((x) => K.every((k) => x.p[k] !== null)), falha = (x) => K.filter((k) => x.p[k] < E.min[k]);
  const passam = com.filter((x) => !falha(x).length).map((x) => ({ ...x, media: soma ? P.reduce((n, k) => n + E.pesos[k] * x.p[k], 0) / soma : 0 })).sort((a, b) => b.media - a.media || a.c.nome.localeCompare(b.c.nome, 'pt'));
  // The filter that shuts out the most on its own: without it, how many more would pass.
  const aperta = K.filter((k) => E.min[k]).map((k) => ({ k, n: com.filter((x) => { const f = falha(x); return f.length === 1 && f[0] === k; }).length })).sort((a, b) => b.n - a.n)[0];
  const n = passam.length, cabem = soma ? passam.slice(0, mostra) : [];
  const fora = K.map((k) => ({ nome: MEDS[k].nome, porque: MEDS[k].falta, L: L.filter((x) => x.p[k] === null).map((x) => x.c.nome) })).filter((x) => x.L.length);
  const S = {}; for (const x of passam) if (x.c.setor) S[x.c.setor] = (S[x.c.setor] || 0) + 1;
  return {
    banca, setor, setores, ha, n, total: L.length,
    frase: { tone: '', t: !soma ? 'Escolhe pelo menos uma medida que conte, para ordenar as empresas.' : !n ? 'Nenhuma empresa passa com estas escolhas.' : n === 1 ? 'Com as tuas escolhas, passa uma empresa: ' + passam[0].c.nome + '.' : 'Com as tuas escolhas, vêm primeiro: ' + nomes(passam.slice(0, 3).map((x) => x.c.nome)) + '.' },
    conta: (n === 1 ? 'Passa 1' : 'Passam ' + fmt(n, 0)) + ' de ' + de(L.length, 'empresa', 'empresas') + '.' + (com.length < L.length ? ' ' + (L.length - com.length === 1 ? 'Falta 1, por não ter' : 'Faltam ' + fmt(L.length - com.length, 0) + ', por não terem') + ' um dos números que contam.' : '') + (aperta && aperta.n ? ' O filtro que mais aperta é «' + MEDS[aperta.k].nome + '»: sem ele, ' + (aperta.n === 1 ? 'passava mais 1.' : 'passavam mais ' + fmt(aperta.n, 0) + '.') : ''),
    titulo: n > PRIMEIRAS ? (cabem.length === PRIMEIRAS ? 'As tuas 10 primeiras' : 'As tuas ' + fmt(cabem.length, 0) + ' primeiras') : n === 1 ? 'A que passa' : 'As ' + fmt(n, 0) + ' que passam',
    linhas: cabem.map((x, i) => ({ n: i + 1, t: x.c.t, nome: x.c.nome, setor: x.c.setor || '', media: fmt(x.media, 0), saber: saber(x.c), cel: ha.map((k) => ({ nome: MEDS[k].nome, conta: E.pesos[k] > 0, v: x.v[k] === null ? 'n/d' : MEDS[k].txt(x.v[k]), p: x.p[k] })) })),
    resto: soma ? n - cabem.length : 0, fora, porSetor: Object.entries(S).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt')),
  };
}

// What the page says of the prices, which count as one of the measures only when they are there.
export function estadoPreco(D, hoje) {
  const e = D.cotE || {}, tem = D.cot && D.cot.dia ? D.cot.dia.d : '', velho = tem && Math.round((Date.parse(hoje) - Date.parse(tem)) / 864e5);
  if (tem) return 'Preços de fecho de ' + dt(tem) + '.' + (e.erro && !e.dia ? ' Os mais recentes não chegaram.' : e.fase === 'pede' ? ' A pedir os mais recentes.' : velho > PRECO_VELHO ? ' Já têm ' + velho + ' dias.' : '');
  const sem = ' Sem eles, a medida «Preço» não conta.';
  if (e.fase === 'demo') return 'Na demonstração não há preços de fecho, porque a fonte só permite uso pessoal.' + sem;
  if (e.fase === 'chave') return 'Para receberes os preços de fecho, sai e entra outra vez.' + sem;
  if (e.fase === 'pede') return 'A pedir os preços de fecho.' + sem;
  return (e.erro === 'codigo' ? 'Esta entrada não recebe preços de fecho, porque a fonte só permite uso pessoal.' : 'Os preços de fecho não chegaram.') + sem;
}

const opcoes = (L, v) => L.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const PESO_T = { 0: 'não conta', 1: 'conta', 2: 'conta a dobrar', 3: 'conta a triplicar' };
// The choices: drawn once and then only set, so that a list that is open never closes by itself.
export const renderEscolhas = (vm) => `<form class="hcard" id="dsF"><div class="hh"><h2>O que conta para ti</h2></div>
<label class="fld"><span>Que empresas</span><select class="in" id="dsSetor">${opcoes([['', 'Todas, menos bancos e seguradoras'], ...vm.setores.map((s) => [s, s === 'Finanças' ? 'Finanças, sem bancos nem seguradoras' : s]), [BANCA, 'Bancos, seguradoras e corretoras']], vm.setor)}</select></label>
<table class="dst"><thead><tr><th scope="col">Medida</th><th scope="col">Quanto conta</th><th scope="col">Só à frente de</th></tr></thead><tbody>${CHAVES.map((k) => `<tr data-k="${k}"><th scope="row">${MEDS[k].nome}<small>${MEDS[k].sub}</small></th>
<td><select class="in" id="dsP-${k}" data-peso="${k}" aria-label="${MEDS[k].nome}: quanto conta">${opcoes(PESOS.map((p) => [String(p), PESO_T[p]]))}</select></td>
<td><select class="in" id="dsM-${k}" data-min="${k}" aria-label="${MEDS[k].nome}: só à frente de">${opcoes(MINIMOS.map((m) => [String(m), m ? m + '% das outras' : 'sem filtro']))}</select></td></tr>`).join('')}</tbody></table>
<p class="hint" id="dsConta" role="status"></p>
<p class="fine" id="dsPreco"></p>
<p class="hmsg warn soecra" id="dsErro" hidden>Este navegador não deixou guardar as escolhas: valem só para esta visita.</p>
<p class="soecra"><button type="button" class="textbtn" id="dsZero">Voltar às escolhas iniciais</button></p></form>`;

export function renderLista(el, vm) {
  const X = mais('descobrir', [
    vm.fora.length && { id: 'fora', t: 'As que ficam de fora por falta de um número', v: vm.fora.map((x) => x.nome.toLowerCase() + ' ' + x.L.length).join(', '), html: `<div class="htbl"><table class="n"><thead><tr><th>Medida</th><th class="r">Empresas</th><th>Quais</th></tr></thead><tbody>${vm.fora.map((x) => `<tr><td class="wrap"><b>${esc(x.nome)}</b><br>${esc(x.porque)}</td><td class="r">${x.L.length}</td><td class="wrap">${esc(x.L.slice(0, NOMES).join(', '))}${x.L.length > NOMES ? ' e mais ' + (x.L.length - NOMES) : ''}</td></tr>`).join('')}</tbody></table></div><p class="fine">Uma empresa pode faltar em mais do que uma medida. Se puseres a medida em «não conta» e «sem filtro», volta à lista.</p>` },
    !vm.setor && vm.porSetor.length > 1 && { id: 'setores', t: 'As que passam, por setor', v: vm.porSetor[0][0] + ', ' + vm.porSetor[0][1], html: `<div class="htbl"><table class="n"><thead><tr><th>Setor</th><th class="r">Empresas</th></tr></thead><tbody>${vm.porSetor.map(([s, n]) => `<tr><td>${esc(s)}</td><td class="r">${n}</td></tr>`).join('')}</tbody></table></div>` },
    { id: 'falta', t: 'O que esta lista não diz', v: 'para estudares à parte', html: '<p class="hint">O lugar mede os últimos 12 meses de contas e o último preço, não o que vem a seguir. Uma empresa pode estar barata por uma razão que as contas ainda não mostram, e um ano fora do normal muda a margem e o crescimento. Estar em primeiro não quer dizer que seja boa compra: abre a empresa e lê os avisos e o relatório.</p>' },
  ]);
  const cel = (x) => `<td class="r${x.conta ? '' : ' nc'}" data-l="${esc(x.nome)}"><b>${esc(x.v)}</b>${x.p === null ? '' : `<span class="lbar" aria-hidden="true"><i style="width:${x.p}%"></i></span><small>à frente de ${x.p}%</small>`}</td>`;
  el.innerHTML = `${vm.linhas.length ? `<section class="hcard" id="dsTop"><div class="hh"><h2>${esc(vm.titulo)}</h2></div>
<div class="ptbl dstop"><table class="n"><thead><tr><th scope="col">Empresa</th>${vm.linhas[0].cel.map((x) => `<th scope="col" class="r">${esc(x.nome)}${x.conta ? '' : '<small>não conta</small>'}</th>`).join('')}<th scope="col" class="r">Média</th></tr></thead><tbody>${vm.linhas.map((l) => `<tr><td><span class="dsn">${l.n}.</span> <a id="dsL-${esc(l.t)}" href="#empresas/${esc(l.t)}"><b>${esc(l.nome)}</b></a><small>${esc(l.t)}${l.setor ? ', ' + esc(l.setor) : ''}</small>${l.saber ? `<small class="dsa">Atenção: ${esc(l.saber)}</small>` : ''}</td>${l.cel.map(cel).join('')}<td class="r dsm" data-l="Média"><b>${l.media}</b></td></tr>`).join('')}</tbody></table></div>
${vm.resto ? `<p class="soecra"><button type="button" class="btn ghost" id="dsMais">Mostrar mais ${Math.min(MAIS, vm.resto)}</button></p>` : ''}
<p class="fine">A média é a dos lugares, com o que cada medida conta para ti. ${vm.banca ? 'Num banco, numa seguradora ou numa corretora, a caixa livre e a dívida não se comparam, e ficam de fora.' : vm.setor ? 'O lugar é entre todas as maiores dos EUA, e não só entre as deste setor.' : 'A margem, a caixa livre e a dívida só se comparam bem entre empresas do mesmo ramo: escolhe um setor.'}</p></section>` : ''}
${X.ver}
${X.area}`;
}

// Opens the page: called once, by main.js. In the demo nothing is kept. dados: the accounts and the prices (empresas-dados.js).
export async function mountDescobrir(el, { demo = false, dados, store = globalThis.localStorage } = {}) {
  const estado = (t) => { el.innerHTML = `<div class="empty"><p>${t}</p></div>`; };
  estado('A carregar as contas.');
  const D = await dados;
  if (!D) { estado(SEM_CONTAS); return; }
  let E = demo ? PADRAO() : loadDesc(store), T = medeTudo(D.B, D.cot), mostra = PRIMEIRAS;
  // The warnings are those of the page of each company, at the closing price.
  const saber = (c) => saberDe(empVM(D.B, { t: c.t, ret: 10, precos: {}, cot: D.cot }, isoToday()), false);
  const ver = () => descVM(T, E, { mostra, saber });
  el.innerHTML = `<div data-nomask><div id="dsTopo"></div>${renderEscolhas(ver())}<div id="dsLista"></div></div>`;
  const $ = (s) => el.querySelector(s), diz = (s, t) => { if ($(s).textContent !== t) $(s).textContent = t; };
  const acerta = (vm) => {
    $('#dsSetor').value = vm.setor;
    for (const k of CHAVES) { $('#dsP-' + k).value = String(E.pesos[k]); $('#dsM-' + k).value = String(E.min[k]); $(`#dsF [data-k="${k}"]`).hidden = vm.banca && !!MEDS[k].semBanca; }
  };
  const pinta = () => comFoco(() => {
    const vm = ver(), a = document.activeElement, id = a && $('#dsLista').contains(a) && a.id;
    acerta(vm);
    $('#dsTopo').innerHTML = essencial(vm.frase);
    diz('#dsConta', vm.conta); diz('#dsPreco', estadoPreco(D, isoToday()));
    renderLista($('#dsLista'), vm);
    if (id && document.getElementById(id)) document.getElementById(id).focus({ preventScroll: true });
  });
  // New prices change the order: not while something in the list is being pressed.
  const calma = () => { if ($('#dsLista').querySelector(':active')) setTimeout(calma, 500); else pinta(); };
  D.ouve((mudou) => { diz('#dsPreco', estadoPreco(D, isoToday())); if (mudou) { T = medeTudo(D.B, D.cot); calma(); } });
  const muda = (novo) => { E = novo; mostra = PRIMEIRAS; $('#dsErro').hidden = demo || saveDesc(E, store); pinta(); };
  el.addEventListener('submit', (e) => e.preventDefault());
  el.addEventListener('change', (e) => {
    const x = e.target, d = x.dataset;
    if (x.id === 'dsSetor') muda({ ...E, setor: x.value });
    else if (d.peso) muda({ ...E, pesos: { ...E.pesos, [d.peso]: Number(x.value) } });
    else if (d.min) muda({ ...E, min: { ...E.min, [d.min]: Number(x.value) } });
  });
  el.addEventListener('click', (e) => {
    if (e.target.id === 'dsZero') muda(PADRAO());
    if (e.target.id !== 'dsMais') return;
    const n = mostra; // the focus goes to the first of the new rows
    mostra += MAIS; pinta();
    const a = el.querySelectorAll('#dsTop tbody a')[n];
    if (a) a.focus();
  });
  pinta();
  D.pede();
  const [pg, parte] = location.hash.slice(1).split('/'), alvo = pg === 'descobrir' && parte && abre('descobrir', parte);
  if (alvo) alvo.scrollIntoView({ block: 'start' });
}
