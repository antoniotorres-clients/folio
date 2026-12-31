// Radar de Fundos (only in dev: worker/dev.js puts the page in, main.js opens it): what some known managers declare to the SEC
// each quarter, and what changed since the one before. A change is told by the number of shares and never by the weight, which
// also moves with the price. The data comes in one file, the same for everyone (fundos.json, made by tools/fundos.mjs).
import { fmt, pct, dt, isoToday } from './engine.js';
import { essencial, mais, abre, comFoco } from './mais.js';
import { loadRad, saveRad } from './radar-escolhas.js';
import { fundosExemplo } from './demo-dev.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const PRIMEIRAS = 15, COMUNS = 10, VELHO = 14; // lines shown; days after which the file is old
const DIA = 864e5, iso = (ms) => new Date(ms).toISOString().slice(0, 10), dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
const conta = (n, um, varios) => fmt(n, 0) + ' ' + (n === 1 ? um : varios);
const FIM = /^\d{4}-(03-31|06-30|09-30|12-31)$/;

// The file, or null when it is not one.
export function prepara(j) {
  if (!j || j.v !== 1 || !Array.isArray(j.fundos)) return null;
  const F = j.fundos.filter((f) => f && typeof f.id === 'string' && typeof f.nome === 'string' && FIM.test(f.fim) && Array.isArray(f.L) && f.L.length).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return F.length ? { feito: j.feito, F, fim: F.map((f) => f.fim).sort().pop() } : null;
}

// The file is read once a visit, by the first page that needs it: this one or Empresas. Null when it did not come.
let lido = null;
export const abreFundos = () => (lido ||= fetch('fundos.json').then(async (r) => (r.ok ? prepara(await r.json()) : null)).catch(() => null));

// The last day to declare a quarter: 45 days after it ends, or the next working day. In February that may be the holiday of the
// Presidents, the third Monday, when the SEC is closed.
export function prazo(fim) {
  let d = Date.parse(fim) + 45 * DIA;
  const dia = () => new Date(d), fecha = () => dia().getUTCDay() % 6 === 0 || (dia().getUTCMonth() === 1 && dia().getUTCDay() === 1 && dia().getUTCDate() > 14 && dia().getUTCDate() < 22);
  while (fecha()) d += DIA;
  return iso(d);
}
export function seguinte(fim) { const [y, m] = fim.split('-').map(Number); return iso(Date.UTC(y, m + 3, 0)); }

// What the fund did with one company: { q: which, d: the change in %, t: in words }. comp: whether there is a quarter to compare with.
export function movimento([, , , , n, , n0, duvida], comp = true) {
  if (!comp) return { q: '', t: 'n/d' };
  if (!n0) return { q: 'nova', t: 'Nova' };
  if (!n) return { q: 'saiu', t: 'Já não aparece' };
  if (duvida === 2) return n > n0 ? { q: 'mais', t: 'Reforçou' } : { q: 'menos', t: 'Reduziu' }; // by how much is not known
  if (duvida) return { q: 'duvida', t: 'Por confirmar' };
  const d = (n / n0 - 1) * 100;
  if (Math.abs(d) < 1) return { q: 'igual', d, t: 'Manteve' };
  return d > 0 ? { q: 'mais', d, t: d >= 1000 ? 'Reforçou, mais de 10 vezes' : 'Reforçou ' + pct(d, 0) } : { q: 'menos', d, t: 'Reduziu ' + (d <= -99.5 ? 'quase tudo' : pct(-d, 0)) };
}

const TIPOS = { compra: 'Opção de compra: ganha se subir', venda: 'Opção de venda: ganha se descer', divida: 'Dívida que pode passar a ações' };
// One fund. ui: { f: its id, todas: whether every line is shown, segue }.
export function radarVM(B, ui, hoje) {
  const S = ui.segue.filter((x) => B.F.some((f) => f.id === x)), f = B.F.find((x) => x.id === ui.f) || B.F.find((x) => x.id === S[0]) || B.F.find((x) => x.id === 'berkshire') || B.F[0];
  const comp = !!f.antes, t = f.L.reduce((s, x) => s + x[3], 0), t0 = f.L.reduce((s, x) => s + x[5], 0);
  const linha = (x) => ({ t: x[0], nome: x[1], emp: !!x[2], peso: t ? x[3] / t * 100 : 0, antes: comp && t0 ? x[5] / t0 * 100 : null, m: movimento(x, comp) });
  const L = f.L.map(linha), tem = L.filter((x) => x.m.q !== 'saiu'), sairam = L.filter((x) => x.m.q === 'saiu'), n = (q) => L.filter((x) => x.m.q === q).length, cinco = tem.slice(0, 5).reduce((s, x) => s + x.peso, 0);
  const prox = seguinte(f.fim), ate = prazo(prox), passou = hoje > ate;
  return {
    id: f.id, nome: f.nome, segue: S.includes(f.id), comp,
    frase: { tone: '', t: `${f.nome}: ${conta(tem.length, 'posição', 'posições')} a ${dt(f.fim)}${tem.length > 5 ? `, e as 5 maiores pesam ${pct(cinco, 0)}` : ''}.` },
    quando: `Entregue a ${dt(f.entregue)}, ${conta(dias(f.fim, f.entregue), 'dia', 'dias')} depois do fim do trimestre. ` + (passou ? `O trimestre seguinte tinha de ser entregue até ${dt(ate)} e ainda não está aqui.` : `O trimestre seguinte sai até ${dt(ate)}.`),
    atraso: passou, velho: dias(B.feito, hoje) > VELHO ? `Os dados foram lidos a ${dt(B.feito)} e deviam renovar-se todas as semanas.` : '',
    omite: !!f.omite,
    kv: [['Valor das ações que declara', t >= 1e6 ? fmt(t / 1e6, 1) + ' mil M$' : fmt(t / 1000, 0) + ' M$']].concat(comp ? [['Novas', fmt(n('nova'), 0)], ['Reforçadas', fmt(n('mais'), 0)], ['Reduzidas', fmt(n('menos'), 0)], ['Já não aparecem', fmt(sairam.length, 0)]] : []),
    n: tem.length, L: ui.todas ? tem : tem.slice(0, PRIMEIRAS), resto: ui.todas ? 0 : Math.max(0, tem.length - PRIMEIRAS), duvida: n('duvida'), sairam, antesD: comp ? dt(f.antes) : '',
    fora: (f.fora || []).map(([tk, nome, tipo, v]) => ({ t: tk, nome, tipo: TIPOS[tipo] || tipo, v: v >= 1000 ? fmt(v / 1000, 0) + ' M$' : 'menos de 1 M$' })),
  };
}

// The companies that more than one fund has, among those followed when they are two or more, and otherwise all. Only the
// funds that already gave the last quarter: two dates would not compare.
export function comunsVM(B, segue) {
  const S = B.F.filter((f) => segue.includes(f.id)), meus = S.length > 1, F = (meus ? S : B.F).filter((f) => f.fim === B.fim), M = new Map();
  for (const f of F) for (const x of f.L) {
    const k = x[0] || x[1], c = M.get(k) || { t: x[0], nome: x[1], emp: !!x[2], tem: [], compram: [], vendem: [] }, q = movimento(x, !!f.antes).q;
    if (x[4]) c.tem.push(f.nome);
    if (q === 'nova' || q === 'mais') c.compram.push(f.nome);
    if (q === 'saiu' || q === 'menos') c.vendem.push(f.nome);
    M.set(k, c);
  }
  const T = [...M.values()], ord = (a, b) => (x, y) => y[a].length - x[a].length || y[b].length - x[b].length || x.nome.localeCompare(y.nome, 'pt');
  return { meus, n: F.length, fim: dt(B.fim), fora: (meus ? S : B.F).length - F.length, comuns: T.filter((c) => c.tem.length > 1).sort(ord('tem', 'compram')).slice(0, COMUNS), compradas: T.filter((c) => c.compram.length > 1).sort(ord('compram', 'tem')).slice(0, COMUNS), vendidas: T.filter((c) => c.vendem.length > 1).sort(ord('vendem', 'tem')).slice(0, COMUNS) };
}

// The funds that have one company, for the page Empresas: each by the last quarter it gave, the ones where it weighs more first.
// A fund two quarters or more behind the others no longer says what it has, and is left out. Null without the file.
export function fundosDe(B, t) {
  if (!B) return null;
  const F = B.F.filter((f) => seguinte(f.fim) >= B.fim), linhas = [], fora = [];
  for (const f of F) {
    const x = f.L.find((l) => l[0] === t), soma = f.L.reduce((s, l) => s + l[3], 0);
    if (x) linhas.push({ id: f.id, nome: f.nome, fim: dt(f.fim), tem: !!x[4], peso: x[4] && soma ? x[3] / soma * 100 : 0, m: movimento(x, !!f.antes).t });
    for (const [tk, , tipo] of f.fora || []) if (tk === t) fora.push(`${f.nome} (${(TIPOS[tipo] || tipo).toLowerCase()})`);
  }
  linhas.sort((a, b) => b.tem - a.tem || b.peso - a.peso || a.nome.localeCompare(b.nome, 'pt'));
  const T = linhas.filter((l) => l.tem), n = T.length, datas = new Set(F.map((f) => f.fim)), igual = datas.size === 1, tinha = n > 1 ? 'tinham' : 'tinha';
  const quando = igual ? 'a ' + dt(B.fim) : 'no último trimestre que ' + (n > 1 ? 'declararam' : 'declarou'), quais = T.slice(0, 3).map((l) => l.nome + ', ' + peso(l.peso)).join('; ');
  return { n, linhas, fora, igual, frase: `${n || 'Nenhum'} dos ${F.length} fundos do Radar ${tinha} esta ação ${quando}` + (!n ? '.' : n === 1 ? `: ${T[0].nome}, onde pesa ${peso(T[0].peso)}.` : `. Onde pesa mais: ${quais}.`) };
}
// Its table, for the topic of the page Empresas.
export const fundosTabela = (v) => (v.linhas.length ? tabela([['Fundo'], ['Movimento'], ['Peso', 1]].concat(v.igual ? [] : [['Trimestre']]), v.linhas.map((l) => `<tr><td class="wrap"><a href="#radar/${esc(l.id)}">${esc(l.nome)}</a></td><td>${esc(l.m)}</td><td class="r">${l.tem ? peso(l.peso) : ''}</td>${v.igual ? '' : `<td>${l.fim}</td>`}</tr>`)) : '')
  + (v.fora.length ? `<p class="fine">Opções e dívida, que não contam aqui: ${esc(v.fora.join('; '))}.</p>` : '');

const empresa = (x) => (x.emp ? `<a href="#empresas/${esc(x.t)}">${esc(x.nome)}</a>` : esc(x.nome)) + (x.t ? ` <span class="ind">${esc(x.t)}</span>` : '');
const quem = (L) => esc(L.slice(0, 4).join(', ') + (L.length > 4 ? ' e mais ' + (L.length - 4) : ''));
const peso = (v) => (v === null ? 'n/d' : v > 0 && v < 0.05 ? 'menos de 0,1%' : pct(v));
const tabela = (cab, linhas) => `<div class="htbl"><table class="n"><thead><tr>${cab.map((c, i) => `<th${i && c[1] ? ' class="r"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table></div>`;
const emComum = (L, k, titulo) => tabela([['Empresa'], ['Fundos', 1], [titulo]], L.map((c) => `<tr><td class="wrap">${empresa(c)}</td><td class="r">${c[k].length}</td><td class="wrap">${quem(c[k])}</td></tr>`));

const FALTA = '<p class="hint">O que o fundo fez desde o fim do trimestre: pode já ter vendido tudo o que aqui está. O dinheiro parado, as apostas na descida e o que só está cotado fora dos EUA também não aparecem, por isso o peso é na parte que declara, e não na carteira inteira. Também não se sabe a que preço comprou, nem porquê. Copiar uma carteira com mais de um mês de atraso não dá o resultado dela.</p>';

export function renderRadar(el, vm, C, B) {
  const X = mais('radar', [
    vm.sairam.length && { id: 'sairam', t: 'As que já não aparecem', v: conta(vm.sairam.length, 'posição', 'posições'), html: `<p class="hint">Estavam no trimestre anterior. Quase sempre foi venda, mas um fundo pode deixar de declarar uma posição pequena.</p>${tabela([['Empresa'], ['Pesava', 1]], vm.sairam.map((x) => `<tr><td class="wrap">${empresa(x)}</td><td class="r">${peso(x.antes)}</td></tr>`))}` },
    vm.fora.length && { id: 'opcoes', t: 'Opções e dívida, à parte', v: conta(vm.fora.length, 'linha', 'linhas'), html: `<p class="hint">Não contam nos pesos. O valor é o das ações por baixo da opção, muito mais do que o fundo pagou por ela.</p>${tabela([['Empresa'], ['O que é'], ['Valor', 1]], vm.fora.map((x) => `<tr><td class="wrap">${empresa(x)}</td><td class="wrap">${esc(x.tipo)}</td><td class="r">${x.v}</td></tr>`))}` },
    C.compradas.length && { id: 'compradas', t: 'As que mais fundos compraram', v: 'no trimestre', html: emComum(C.compradas, 'compram', 'Quem comprou') },
    C.vendidas.length && { id: 'vendidas', t: 'As que mais fundos venderam', v: 'no trimestre', html: emComum(C.vendidas, 'vendem', 'Quem vendeu ou reduziu') },
    { id: 'todos', t: 'Todos os fundos', v: conta(B.F.length, 'fundo', 'fundos'), html: tabela([['Fundo'], ['Posições', 1], ['Maior posição'], ['Trimestre']], B.F.map((f) => { const L = f.L.filter((x) => x[4]), t = L.reduce((s, x) => s + x[3], 0); return `<tr><td class="wrap"><button type="button" class="textbtn" data-fundo="${esc(f.id)}">${esc(f.nome)}</button></td><td class="r">${L.length}</td><td class="wrap">${L.length ? esc(L[0][1]) + ', ' + pct(t ? L[0][3] / t * 100 : 0, 0) : ''}</td><td>${dt(f.fim)}</td></tr>`; })) },
    { id: 'falta', t: 'O que esta página não diz', v: 'para estudares à parte', html: FALTA },
  ]);
  el.innerHTML = `${essencial(vm.frase, `<dl class="kv">${vm.kv.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`)}
<p class="fine">${esc(vm.quando)}</p>
${vm.velho ? `<p class="hmsg warn">${esc(vm.velho)}</p>` : ''}${vm.omite ? '<p class="hmsg">O fundo diz que pediu sigilo para uma parte das posições: não estão todas aqui.</p>' : ''}${vm.comp ? '' : '<p class="hmsg">Falta o trimestre anterior, e por isso não há movimentos.</p>'}
<section class="hcard" aria-labelledby="rdT"><div class="hh"><h2 id="rdT">O que tem</h2></div>
${tabela([['Empresa'], ['Movimento'], ['Peso', 1], ['Antes', 1]], vm.L.map((x) => `<tr><td class="wrap">${empresa(x)}</td><td>${esc(x.m.t)}</td><td class="r">${peso(x.peso)}</td><td class="r">${x.m.q === 'nova' ? '' : peso(x.antes)}</td></tr>`))}
${vm.resto ? `<p class="soecra"><button type="button" class="btn ghost" id="rdMais">Mostrar mais ${vm.resto}</button></p>` : ''}
<p class="fine">${vm.comp ? `O movimento é no número de ações, face a ${vm.antesD}. O peso também muda quando só muda o preço.` : ''}${vm.duvida ? ' «Por confirmar»: o preço mudou tanto que pode ter havido um desdobramento.' : ''}</p></section>
<section class="hcard" aria-labelledby="rdC"><div class="hh"><h2 id="rdC">Em mais do que um fundo</h2></div>
<p class="hint">${C.meus ? `Entre os ${C.n} que segues` : `Entre os ${C.n} fundos da lista`}, a ${C.fim}.${C.fora ? ` ${conta(C.fora, 'ainda não entregou', 'ainda não entregaram')} este trimestre.` : ''}${C.meus ? '' : ' Segue dois ou mais para veres só os teus.'}</p>
${C.comuns.length ? emComum(C.comuns, 'tem', 'Quais') : '<p class="hint">Nenhuma empresa em comum.</p>'}</section>
${X.ver}
${X.area}`;
}

export const SEM_FUNDOS = '<b>Os dados dos fundos não chegaram.</b> As outras páginas não dependem deles. Recarrega o Folio para tentar outra vez.';
// Opens the page: called once, by main.js. In the demo nothing is kept.
export async function mountRadar(el, { demo = false, store = globalThis.localStorage } = {}) {
  const estado = (t) => { el.innerHTML = `<div class="empty"><p>${t}</p></div>`; };
  estado('A carregar os fundos.');
  const B = await abreFundos();
  if (!B) { estado(SEM_FUNDOS); return; }
  const ui = { ...(demo ? fundosExemplo(B.F) : loadRad(store)), todas: false };
  el.innerHTML = `<div data-nomask><div class="row soecra"><label class="fld"><span>Fundo</span><select class="in" id="rdF"></select></label><label class="chk"><input type="checkbox" id="rdS"><span>Seguir este fundo</span></label></div>
<p class="hmsg warn" id="rdErro" hidden>Este navegador não guardou a escolha: vale só até saíres.</p><div id="rdCorpo"></div></div>`;
  const $ = (s) => el.querySelector(s), op = (L) => L.map((f) => `<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('');
  const pinta = () => comFoco(() => {
    const vm = radarVM(B, ui, isoToday()), S = B.F.filter((f) => ui.segue.includes(f.id));
    $('#rdF').innerHTML = S.length && S.length < B.F.length ? `<optgroup label="Os que segues">${op(S)}</optgroup><optgroup label="Os outros">${op(B.F.filter((f) => !S.includes(f)))}</optgroup>` : op(B.F);
    $('#rdF').value = vm.id; $('#rdS').checked = vm.segue;
    renderRadar($('#rdCorpo'), vm, comunsVM(B, ui.segue), B);
  });
  const muda = (o) => { Object.assign(ui, o); $('#rdErro').hidden = demo || saveRad(ui, store); pinta(); };
  el.addEventListener('change', (e) => {
    if (e.target.id === 'rdF') muda({ f: e.target.value, todas: false });
    if (e.target.id === 'rdS') { const f = $('#rdF').value; muda({ f, segue: ui.segue.filter((x) => x !== f).concat(e.target.checked ? [f] : []) }); }
  });
  const vai = (f) => { muda({ f, todas: false }); $('#rdF').focus({ preventScroll: true }); el.closest('.pane').scrollIntoView({ block: 'start' }); };
  // The address of a fund (#radar/berkshire), from the page Empresas: taken off once used, because the page keeps the last one seen.
  const doEndereco = () => {
    const [pg, f] = location.hash.slice(1).split('/');
    if (pg !== 'radar' || !B.F.some((x) => x.id === f)) return false;
    history.replaceState(null, '', '#radar');
    vai(f);
    return true;
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fundo]');
    if (b) vai(b.dataset.fundo);
    if (e.target.id !== 'rdMais') return;
    ui.todas = true; pinta(); // the focus goes to the first of the new lines
    const tr = $('#rdCorpo tbody').rows[PRIMEIRAS];
    if (tr) { tr.tabIndex = -1; tr.focus(); }
  });
  pinta();
  addEventListener('hashchange', doEndereco);
  if (doEndereco()) return;
  const [pg, parte] = location.hash.slice(1).split('/'), alvo = pg === 'radar' && parte && abre('radar', parte);
  if (alvo) alvo.scrollIntoView({ block: 'start' });
}
