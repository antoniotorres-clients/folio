// The one-off reinforcement of Plano: where an amount goes, without selling, to leave the portfolio nearest to the
// profile's targets, and the reinforcements the user records so that the plan's execution leaves them out of its count
// (settings `pontuais`, read by planExec in engine.js). The amount typed is kept for the visit only.
import { fmt, pct, dt, comprasPontuais } from './engine.js';
import { fundoNaTR } from './fora.js';
import { ORDEM } from './semelhancas.js';
import { CLASSES } from './settings.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = (v) => fmt(v, Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2) + ' €';
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
export const PEQUENA = 100; // euros: under this the order's cost is more than 1%, and the buy joins the other one

export const UI = { txt: '', valor: null, naConta: false };

// X euros by the classes V (euros: shares, defensive, account), with the targets t (%), to end nearest to them: the
// least sum of the squares of the distances. Each class under its target gets its gap less the same amount for all, and
// a class that would get less than nothing gets nothing. piso: the least the account gets, for the emergency fund.
export function divide(V, X, t, piso = 0) {
  const T = V.reduce((a, v) => a + v, 0) + X, gap = V.map((v, i) => t[i] / 100 * T - v);
  const enche = (g, x) => {
    let ix = g.map((_, i) => i);
    for (;;) {
      const menos = (ix.reduce((a, i) => a + g[i], 0) - x) / ix.length, fica = ix.filter((i) => g[i] - menos >= -1e-9);
      if (fica.length === ix.length) return g.map((v, i) => (ix.includes(i) ? Math.max(0, v - menos) : 0));
      ix = fica;
    }
  };
  const x = enche(gap, X), min = Math.min(X, Math.max(0, piso));
  return x[2] >= min ? x : [...enche(gap.slice(0, 2), X - min), min];
}

// The buys that division asks for, in whole euros: c, [shares, defensive]; conta, what stays in the account; fundo,
// whether the emergency fund (falta: what the account still needs for it) took part of the amount. A small buy joins
// the other one, and a buy that would not pay its own order is not made. The scenarios of Recomendações (cenarios.js)
// divide with it too, each by its own targets.
export function compras(V, X, t, falta = 0) {
  const livre = divide(V, X, t), x = divide(V, X, t, falta);
  const c = [Math.round(x[0]), Math.round(x[1])], g = c[0] >= c[1] ? 0 : 1, p = 1 - g;
  if (c[p] < PEQUENA && c[g] >= PEQUENA) { c[g] += c[p]; c[p] = 0; }
  if (x[2] < 1 || c[0] + c[1] > X) c[g] = Math.max(0, Math.floor(X - c[p] + 1e-6));
  for (const i of [0, 1]) if (c[i] <= ORDEM) c[i] = 0;
  return { c, conta: Math.round((X - c[0] - c[1]) * 100) / 100, fundo: x[2] > livre[2] + 0.5 };
}

export function pontualVM(C, M, S, inst, ui) {
  const pf = S.perfil;
  if (!pf) return null;
  const pl = S.plano || null, nomes = M.nomes || {}, tk = (i) => inst(i, nomes[i]).tk;
  // The recorded ones, with what the CSV shows of each.
  const lidos = comprasPontuais(C.tx, S.pontuais).lista;
  const registos = (S.pontuais || []).map((p, i) => ({
    i, txt: dt(p.d) + ': ' + eur(p.v) + ' (' + joinE(Object.keys(p.compras).map((k) => tk(k) + ' ' + eur(p.compras[k]))) + ')',
    ok: lidos[i].todas, chip: lidos[i].todas ? 'comprado' : lidos[i].alguma ? 'comprado em parte' : 'ainda não aparece no CSV',
  })).reverse();
  const vm = { txt: ui.txt, naConta: ui.naConta, erro: '', frase: '', tom: 'ok', linhas: null, notas: [], registo: null, registado: false, registos, chip: 'estimativa' };
  if (ui.txt && ui.valor === null) { vm.erro = 'Escreve um valor em euros maior do que zero.'; return vm; }
  if (ui.valor === null) return vm;
  const X = ui.valor;
  if (ui.naConta && X > C.CASH + 0.005) { vm.erro = 'A conta só tem ' + fmt(C.CASH, 2) + ' €. Se o dinheiro ainda não entrou, escolhe «Dinheiro novo».'; return vm; }

  // Money already in the account leaves it first, so that it is not counted twice.
  const V = [C.AC, C.DV, C.CASH - (ui.naConta ? X : 0)], t = CLASSES.map(([k]) => pf[k].alvo), T0 = V[0] + V[1] + V[2];
  // Whole euros in the buys; the account keeps the rest.
  const naTR = fundoNaTR(S), falta = naTR === null ? 0 : Math.max(0, naTR - V[2]), { c, conta, fundo } = compras(V, X, t, falta);
  const isin = pl ? [pl.acoesIsin, pl.defIsin] : [null, null];
  const depois = [V[0] + (c[0] ? c[0] - ORDEM : 0), V[1] + (c[1] ? c[1] - ORDEM : 0), V[2] + conta], T1 = depois[0] + depois[1] + depois[2];
  const hoje = [C.AC, C.DV, C.CASH], w0 = hoje.map((v) => (C.T > 0 ? v / C.T * 100 : 0)), w1 = depois.map((v) => v / T1 * 100);

  vm.linhas = CLASSES.map(([k, nome], i) => {
    const v = i < 2 ? c[i] : conta, id = isin[i], preco = id ? (C.posBy[id] ? C.posBy[id].preco : ((M.precos || {})[id] || {}).p) : null, b = pf[k];
    return {
      k, nome, v, onde: i === 2 ? (v ? 'fica na conta' : '') : v && id ? tk(id) : '', un: i < 2 && v && preco ? (v - ORDEM) / preco : null,
      antes: w0[i], depois: w1[i], alvo: b.alvo, banda: b.min + ' a ' + b.max + '%', fora: w1[i] > b.max + 0.05 ? 'acima' : w1[i] < b.min - 0.05 ? 'abaixo' : '',
    };
  });
  const L = vm.linhas, buys = [0, 1].filter((i) => c[i]).map((i) => (isin[i] ? eur(c[i]) + ' de ' + tk(isin[i]) : eur(c[i]) + ' ' + (i ? 'no defensivo' : 'em ações')));
  vm.frase = (buys.length ? 'Compra ' + joinE(buys) + (conta ? '; ' + eur(conta) + (conta === 1 ? ' fica' : ' ficam') + ' na conta' : '') : 'Deixa ' + eur(conta) + ' na conta') + '.';
  const longe = L.filter((l) => l.fora), nos = L.every((l) => Math.abs(l.depois - l.alvo) < 0.15);
  if (nos) vm.frase += ' A carteira fica nos alvos do teu perfil.';
  else vm.frase += longe.length ? ' Fora da banda ' + (longe.length > 1 ? 'ficam ' : 'fica ') + joinE(longe.map((l) => l.nome.toLowerCase() + ' (' + pct(l.depois) + ', banda de ' + l.banda + ')')) + '.' : ' Todas as classes ficam dentro das bandas.';
  if (longe.length) vm.tom = 'warn';
  // How much would reach every target without selling: what the class most above its target asks for.
  if (!nos && t.every((q, i) => q > 0 || V[i] < 0.005)) {
    const tudo = Math.max(...V.map((v, i) => (t[i] > 0 ? v / (t[i] / 100) : 0))) - T0;
    if (tudo > X) vm.frase += ' Para chegar a todos os alvos sem vender seriam precisos cerca de ' + fmt(Math.ceil(tudo)) + ' €.';
  }
  if (fundo) vm.notas.push('O fundo de emergência vem primeiro: ' + (falta - conta > 0.5 ? 'faltavam ' + eur(falta) + ' na conta e, depois deste reforço, ainda faltam ' + eur(Math.round((falta - conta) * 100) / 100) + '.' : 'faltavam ' + eur(Math.round(falta * 100) / 100) + ' na conta, e só o resto é dividido.'));
  if (!pl) vm.notas.push('Define o plano em Dados para veres em que ETF comprar.');

  if (pl && (c[0] || c[1])) {
    vm.registo = { v: X, compras: Object.fromEntries([0, 1].filter((i) => c[i]).map((i) => [isin[i], c[i]])) };
    const same = JSON.stringify(vm.registo.compras);
    vm.registado = (S.pontuais || []).some((q) => q.v === X && JSON.stringify(q.compras) === same);
  }
  let pd = null;
  C.pos.forEach((q) => { if (pd === null || q.pd < pd) pd = q.pd; });
  if (pd) vm.chip += ' · preços de ' + dt(pd);
  return vm;
}

const un = (v) => fmt(v, 6).replace(/,?0+$/, '');

export function renderPontual(vm) {
  if (!vm) return '';
  const rows = (vm.linhas || []).map((l) => `<tr><td class="wrap">${esc(l.nome)}${l.onde ? `<br><span class="ind">${esc(l.onde)}</span>` : ''}</td>
<td class="r"><b>${eur(l.v)}</b>${l.un ? `<br><span class="ind"><span data-mask="•••">${un(l.un)}</span> un.</span>` : ''}</td>
<td class="r">${pct(l.antes)}</td><td class="r${l.fora ? ' warn' : ''}">${pct(l.depois)}</td><td class="r">${fmt(l.alvo)}%</td><td class="r">${esc(l.banda)}</td></tr>`).join('');
  const op = (id, v, on, lab) => `<label class="chk"><input type="radio" name="rpOnde" id="${id}" value="${v}"${on ? ' checked' : ''}><span>${lab}</span></label>`;
  return `<div id="pPontual"><p class="hint"><span class="state none">${esc(vm.chip)}</span></p>
<p class="hint">Um subsídio ou um prémio para investir de uma vez: a página divide-o para a carteira ficar o mais perto possível dos teus alvos, sem vender nada.</p>
<form id="rpForm"><div class="row rpq" role="radiogroup" aria-label="Onde está o dinheiro">${op('rpNovo', 'novo', !vm.naConta, 'Dinheiro novo')}${op('rpConta', 'conta', vm.naConta, 'Já está na conta da Trade Republic')}</div>
<div class="row"><label class="fld"><span>Valor em euros</span><input class="in n" id="rpAmt" type="text" inputmode="decimal" autocomplete="off" value="${esc(vm.txt)}"${vm.erro ? ' aria-invalid="true" aria-describedby="rpErr"' : ''}></label><button class="btn ghost" type="submit" id="rpBtn">Dividir</button></div></form>
<div role="status">${vm.erro ? `<p class="hmsg warn" id="rpErr">${esc(vm.erro)}</p>` : ''}${vm.frase ? `<p class="hmsg ${vm.tom}" id="rpFrase">${esc(vm.frase)}</p>` : ''}</div>
${vm.linhas ? `<div class="htbl"><table class="n"><thead><tr><th>Classe</th><th class="r">Reforço</th><th class="r">Hoje</th><th class="r">Depois</th><th class="r">Alvo</th><th class="r">Banda</th></tr></thead><tbody>${rows}</tbody></table></div>
${vm.notas.map((n) => `<p class="fine">${esc(n)}</p>`).join('')}` : ''}
${vm.registo ? (vm.registado ? '<p class="fine" id="rpFeito" tabindex="-1">Este reforço está registado.</p>' : '<div class="row"><button type="button" class="btn ghost" id="rpReg">Registar este reforço</button></div><p class="fine">Regista-o se o fores fazer. Sem isso, a «Execução do plano» pode contar estas compras como um desvio do plano mensal.</p>') : ''}
${vm.registos.length ? `<h4 class="rph">Reforços registados</h4><ul class="rpl">${vm.registos.map((r) => `<li><span>${esc(r.txt)}</span> <span class="state ${r.ok ? 'ok' : 'none'}">${r.chip}</span> <button type="button" class="btn ghost" data-rpdel="${r.i}" aria-label="Remover o reforço de ${esc(r.txt)}">Remover</button></li>`).join('')}</ul>` : ''}</div>`;
}
