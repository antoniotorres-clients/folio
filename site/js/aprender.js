// Aprender (only in dev: worker/dev.js puts the page in, main.js opens it): five steps to study one company, each with a way to the
// place of Folio where it is done. The progress is of each company. The first step and the last are known from what was done: the
// company chosen and the note written in Empresas. The user marks the other three, because Folio cannot know what was read.
import { essencial, mais, comFoco } from './mais.js';
import { SEM_CONTAS, lista, procura } from './empresas.js';
import { loadEmp } from './empresas-precos.js';
import { loadApr, saveApr } from './aprender-escolhas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// k: the mark that is kept; ate: whether new accounts ask for it again; onde: the way, for the symbol of the company; curto: in a sentence.
const PASSOS = [
  { id: 'escolhe', t: 'Escolhe poucas', x: 'Ninguém consegue estudar 500 empresas. Filtra até ficares com cinco ou seis nomes, e começa por uma cujo negócio consigas explicar numa frase. Estar na lista não quer dizer que seja boa compra.', faz: 'Abrir Descobrir', onde: () => 'descobrir', curto: 'escolher a empresa' },
  { id: 'contas', k: 'contas', ate: true, t: 'Lê as contas antes do preço', x: 'Vê se as vendas crescem, se sobra lucro, se esse lucro chega em dinheiro e se a dívida se paga. Lê também os avisos da página: dizem quando um número engana.', faz: 'Abrir as contas', onde: (t) => 'empresas/' + t, curto: 'ler as contas' },
  { id: 'lado', k: 'lado', t: 'Compara com quem faz o mesmo', x: 'Uma margem de 5% é normal num supermercado e fraca num programa de computador. Põe a empresa ao lado de duas ou três do mesmo ramo.', faz: 'Pôr lado a lado', onde: (t) => 'empresas/' + t + '/lado', curto: 'compará-la com outras do mesmo ramo' },
  { id: 'preco', k: 'preco', ate: true, t: 'Vê o que o preço já pede', x: 'Uma boa empresa pode ser um mau investimento, se for cara demais. A página diz quanto o lucro teria de crescer para ganhares o que queres. Pergunta-te se já cresceu assim antes.', faz: 'Ver o que o preço pede', onde: (t) => 'empresas/' + t + '/preco', curto: 'ver o que o preço já pede' },
  { id: 'nota', t: 'Escreve a decisão', x: 'Porque te interessa, o que pode correr mal e o que te faria mudar de ideias. Decidir não comprar também conta. Lembra-te de que um ETF mundial já tem quase todas as maiores.', faz: 'Escrever a nota', onde: (t) => 'empresas/' + t + '/nota', curto: 'escrever a decisão' },
];

// ui: { t, feitos } as kept; notas: the notes of Empresas.
export function aprenderVM(B, ui, notas) {
  const c = B.E.get(ui.t) || null, conta = (e) => {
    const m = ui.feitos[e.t] || {};
    return PASSOS.map((p) => { const d = p.k && m[p.k], novas = !!(d && p.ate && e.ate > d); return { feito: p.id === 'escolhe' || (p.id === 'nota' ? !!notas[e.t] : !!d && !novas), novas }; });
  };
  const E = c ? conta(c) : PASSOS.map(() => ({ feito: false, novas: false })), n = E.filter((x) => x.feito).length, seg = E.findIndex((x) => !x.feito);
  const t = !c ? 'Escolhe uma empresa para começar.' : n === PASSOS.length ? `${c.nome}: os ${n} passos feitos.`
    : (E[seg].novas ? `${c.nome}: há contas novas desde a última vez.` : `${c.nome}: ${n} de ${PASSOS.length} passos feitos.`) + ` A seguir: ${PASSOS[seg].curto}.`;
  return {
    t: c ? c.t : '', nome: c ? c.nome : '', n, frase: { tone: '', t },
    passos: PASSOS.map((p, i) => ({ id: p.id, k: p.k || '', t: p.t, x: p.x, faz: p.faz, href: c || i === 0 ? '#' + p.onde(c ? c.t : '') : '', ...E[i], seguinte: i === seg })),
    outras: Object.keys(ui.feitos).map((x) => B.E.get(x)).filter(Boolean).map((e) => ({ t: e.t, nome: e.nome, sel: !!c && e.t === c.t, n: conta(e).filter((x) => x.feito).length })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')),
  };
}

const ERROS = [
  ['Comprar porque subiu', 'A subida já aconteceu. O que conta daqui para a frente é o lucro que a empresa ainda vai ter, e o que pagas por ele.'],
  ['Ficar por um número só', 'Um preço baixo face ao lucro pode vir de um lucro que não se repete. Confirma-o nas vendas, na caixa livre e nos avisos da página.'],
  ['Procurar só razões a favor', 'Escreve primeiro o que pode correr mal. Se não te ocorre nada, ainda não a estudaste o suficiente.'],
  ['Esquecer o que já tens', 'Os ETF mundiais têm quase todas as maiores. Comprar uma ação dessas à parte é pôr mais dinheiro numa empresa que já tens.'],
];
const FALTA = '<p class="hint">Cinco passos não chegam para conhecer uma empresa. Falta o relatório anual, onde ela explica o que vende, a quem, e os riscos que vê. E mesmo bem estudada, uma empresa pode perder quase todo o valor: por isso conta tanto quanto lá pões. O Folio não te diz se deves comprar.</p>';

export function renderAprender(el, vm) {
  const X = mais('aprender', [
    { id: 'erros', t: 'Erros comuns de quem começa', v: ERROS.length + ' erros', html: `<div class="notes">${ERROS.map(([t, x]) => `<div class="note"><b>${esc(t)}</b>${esc(x)}</div>`).join('')}</div>` },
    { id: 'falta', t: 'O que estes passos não fazem', v: 'para estudares à parte', html: FALTA },
  ]);
  el.innerHTML = `${vm.outras.length > 1 || (vm.outras.length && !vm.t) ? `<div class="segs soecra" role="group" aria-label="As que estás a estudar">${vm.outras.map((e) => `<button type="button" class="seg" data-apr="${esc(e.t)}" aria-pressed="${e.sel}">${esc(e.nome)}, ${e.n} de ${PASSOS.length}</button>`).join('')}</div>` : ''}
${essencial(vm.frase)}
<ol class="passos">${vm.passos.map((p, i) => `<li><h2 id="apr-${p.id}" tabindex="-1">${i + 1}. ${esc(p.t)}</h2><span class="state ${p.feito ? 'ok' : p.novas ? 'warn' : 'none'}">${p.feito ? 'feito' : p.novas ? 'há contas novas' : p.seguinte ? 'a seguir' : 'por fazer'}</span>
<p>${esc(p.x)}</p>${p.href ? `
<div class="row soecra"><a class="btn${p.seguinte ? '' : ' ghost'}" href="${esc(p.href)}">${esc(p.faz)}</a>${p.k ? `<label class="chk"><input type="checkbox" id="aprM-${p.k}" data-marca="${p.k}"${p.feito ? ' checked' : ''}><span>Já fiz este passo</span></label>` : ''}</div>` : ''}</li>`).join('')}</ol>
${vm.t ? `<p class="fine soecra"><button type="button" class="textbtn" id="aprTira">Deixar de estudar a ${esc(vm.nome)}</button> Apaga estes passos. A nota em Empresas fica.</p>` : ''}
${X.area}`;
}

// Opens the page: called once, by main.js. In the demo nothing is kept. dados: the accounts (empresas-dados.js).
export async function mountAprender(el, { demo = false, dados, store = globalThis.localStorage } = {}) {
  el.innerHTML = '<div class="empty"><p>A carregar as contas.</p></div>';
  const D = await dados;
  if (!D) { el.innerHTML = `<div class="empty"><p>${SEM_CONTAS}</p></div>`; return; }
  const ui = demo ? D.exemplo.apr : loadApr(store);
  el.innerHTML = `<div data-nomask>
<form class="epq soecra" id="aprF" role="search"><label class="fld"><span>Empresa a estudar</span><input class="in" id="aprQ" type="search" autocomplete="off" spellcheck="false" placeholder="Nome ou símbolo, por exemplo Apple ou AAPL"></label><div id="aprR" role="status"></div></form>
<p class="hmsg warn" id="aprErro" hidden>Este navegador não guardou os passos: valem só até saíres.</p><div id="aprCorpo"></div></div>`;
  const $ = (s) => el.querySelector(s), Q = $('#aprQ');
  // The notes are the ones of Empresas: what that page has now, when it was already opened, or what this browser keeps.
  const ve = () => aprenderVM(D.B, ui, D.notas || (demo ? D.exemplo.emp : loadEmp(store)).notas);
  const pinta = () => comFoco(() => renderAprender($('#aprCorpo'), ve()));
  const guarda = () => { $('#aprErro').hidden = demo || saveApr(ui, store); };
  const mostra = () => { $('#aprR').innerHTML = lista(procura(D.B.lista, Q.value), Q.value, D.B.n, 'apr'); };
  // The focus goes to the step that comes next, or to the first when there is none left.
  const seguinte = () => { const p = ve().passos; $('#apr-' + (p.find((x) => x.seguinte) || p[0]).id).focus(); };
  const escolhe = (t) => { ui.t = t; ui.feitos = { ...ui.feitos, [t]: ui.feitos[t] || {} }; guarda(); Q.value = ''; mostra(); pinta(); seguinte(); };
  Q.addEventListener('input', mostra);
  $('#aprF').addEventListener('submit', (e) => { e.preventDefault(); const c = procura(D.B.lista, Q.value, 1)[0]; if (c) escolhe(c.t); });
  el.addEventListener('change', (e) => {
    const k = e.target.dataset.marca;
    if (!k) return;
    const m = { ...ui.feitos[ui.t] }, on = e.target.checked;
    if (on) m[k] = D.B.E.get(ui.t).ate; else delete m[k];
    ui.feitos = { ...ui.feitos, [ui.t]: m };
    guarda(); pinta();
    if (on) seguinte(); else $('#aprM-' + k).focus();
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-apr]');
    if (b) escolhe(b.dataset.apr);
    if (e.target.id !== 'aprTira') return;
    const { [ui.t]: _, ...resto } = ui.feitos;
    Object.assign(ui, { t: '', feitos: resto });
    guarda(); pinta(); Q.focus();
  });
  // Back from Empresas with a note written, the last step is done.
  addEventListener('hashchange', () => { if (!el.closest('.pane').hidden) pinta(); });
  pinta();
}
