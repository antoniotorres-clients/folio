// The goal of the Projeção tab: an amount the user wants by the end of a year (settings `meta`: { v, ano }, v in today's
// euros). It says when the plan gets there, what is missing in that year and the monthly amount that reaches it, with
// the amount and the returns of the page's controls. Only the Trade Republic portfolio counts, as in the projection.
import { projM, fmt, pct, mLab } from './engine.js';
import { cfgOf, comPerfil, taxSim, withRates, metaDe, deHoje, INFL } from './projecao.js';
import { typedNum } from './csv.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MESES = 360; // as far as the projection goes
const PASSO = 10, TETO = 1e6; // the monthly amount goes in steps of 10 €, up to one million
// What is typed and not saved yet, for the visit only.
export const UI = { edit: false, v: '', a: '', erro: '' };
export function resetUI() { Object.assign(UI, { edit: false, v: '', a: '', erro: '' }); }

// The years a goal may have: from this one (the next, in December) to the last whose December is within 30 years.
export function anosDe(ref) {
  const y = +ref.slice(0, 4), dez = ref.slice(5, 7) === '12';
  return [dez ? y + 1 : y, dez ? y + 30 : y + 29];
}

// The goal typed: { meta } or { erro }.
export function lerMeta(txtV, txtA, ref) {
  const v = /[a-z]/i.test(String(txtV)) ? null : typedNum(txtV), [de, ate] = anosDe(ref), a = String(txtA).trim();
  if (v === null || Math.round(v) <= 0 || v > 1e9) return { erro: 'Escreve o valor em euros, acima de zero. Por exemplo: 300.000.' };
  if (!/^\d{4}$/.test(a) || +a < de || +a > ate) return { erro: 'Escreve um ano entre ' + de + ' e ' + ate + '.' };
  return { meta: { v: Math.round(v), ano: +a } };
}

// The smallest monthly amount, in steps of 10 €, with which total(amount) reaches the target; null when one million
// does not. More money each month never gives less in the end, so halving the interval finds it.
export function reforcoPara(total, alvo) {
  if (total(0) >= alvo) return 0;
  let hi = 1;
  while (total(hi * PASSO) < alvo) { hi *= 2; if (hi * PASSO > TETO) return null; }
  let lo = Math.floor(hi / 2);
  while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (total(m * PASSO) < alvo) lo = m; else hi = m; }
  return hi * PASSO;
}

const dura = (m) => {
  const a = Math.floor(m / 12), r = m % 12, A = a ? a + (a === 1 ? ' ano' : ' anos') : '', R = r ? r + (r === 1 ? ' mês' : ' meses') : '';
  return A && R ? A + ' e ' + R : A || R;
};

// ui: the controls of the projection (projecao.js UI); mui: the fields of this card.
export function metaVM(C, S, ui, mui) {
  if (!S.perfil || !S.plano || !S.cenario) return null;
  const f = fmt, [de, ate] = anosDe(C.ref), G = S.meta || null;
  const vm = { form: !G || mui.edit, tem: !!G, v: mui.v, a: mui.a, erro: mui.erro, de, ate, chip: G ? '' : 'opcional', tom: 'none' };
  if (!G) return vm;
  vm.alvo = f(G.v) + ' € de hoje até ao fim de ' + G.ano;
  const M = metaDe(C, S);
  if (!M) return { ...vm, chip: 'sem data válida', tom: 'warn', frase: 'O ano do objetivo tem de ficar entre ' + de + ' e ' + ate + '. Muda-o para ver as contas.' };
  const n = M.n, R = withRates(S, ui), ce = R.cenario, ref = ui.reforco == null ? S.plano.mensal : ui.reforco, dez = mLab(C.ref, n), alvo = G.v * Math.pow(1 + INFL / 100, n / 12);
  const ver = (nome, c) => {
    const p = projM(C, cfgOf(R, ref, c.acoes, c.defensivo), MESES);
    const q = p.findIndex((o, i) => deHoje(o.T, i / 12) >= G.v), T = deHoje(p[n].T, n / 12);
    return { nome, q: q < 0 ? null : q, T, dif: T - G.v, prec: reforcoPara((m) => projM(C, cfgOf(R, m, c.acoes, c.defensivo), n)[n].T, alvo) };
  };
  const cen = [['Prudente', ce.prudente], ['Base', ce], ['Favorável', ce.favoravel]].filter((x) => x[1]).map((x) => ver(...x));
  const b = cen.find((x) => x.nome === 'Base'), ok = b.dif >= 0;
  const com = 'Com ' + f(ref) + ' € por mês, no cenário base ', perde = 'o valor não acompanha a inflação.';
  const quando = b.q === null ? com + 'não chegas lá nos próximos 30 anos.'
    : b.q === 0 ? 'O que tens hoje já chega ao objetivo.' + (ok ? '' : ' ' + com + perde)
      : com + 'chegas lá em ' + mLab(C.ref, b.q) + (b.q === n ? ', mesmo na data.' : b.q < n ? ', ' + dura(n - b.q) + ' antes da data' + (ok ? '.' : ', mas depois ' + perde) : ', ' + dura(b.q - n) + ' depois da data.');
  const saldo = ok ? 'Em ' + dez + ' terias ' + f(b.T) + ' € de hoje, mais ' + f(b.dif) + ' € do que o objetivo.' : 'Em ' + dez + ' terias ' + f(b.T) + ' € de hoje e faltavam ' + f(-b.dif) + ' €.';
  const passo = b.prec === null ? ' Nem com ' + f(TETO) + ' € por mês chegavas a tempo.'
    : ok ? (b.prec === 0 ? ' Para a data, nem precisavas de mais reforços.' : b.prec < ref ? ' Para a data bastavam ' + f(b.prec) + ' € por mês.' : '')
      : ' Para chegares a tempo: ' + f(b.prec) + ' € por mês.';
  vm.chip = ok ? 'no caminho' : 'falta reforço'; vm.tom = ok ? 'ok' : 'warn';
  vm.frase = quando + ' ' + saldo + passo;
  vm.linhas = cen.map((x) => ({ nome: x.nome, T: f(x.T) + ' €', q: x.q === null ? 'mais de 30 anos' : x.q === 0 ? 'hoje' : mLab(C.ref, x.q), tarde: x.dif < 0, prec: x.prec === null ? 'n/d' : f(x.prec) + ' €' }));
  vm.dez = dez;
  // With the amount that reaches it (the page's, when it is enough): the tax of selling all in that year, and the shares
  // above the profile's maximum when keeping the profile asks for more than that amount.
  vm.notas = ['Valores em euros de hoje, com ' + INFL + '% de inflação por ano. Só conta a carteira da Trade Republic.'];
  const m = ok || b.prec === null ? ref : b.prec, pf = S.perfil, fim = projM(C, cfgOf(R, m, ce.acoes, ce.defensivo), n)[n];
  if (b.prec !== null && fim.T && fim.A / fim.T * 100 > pf.acoes.max + 0.05) {
    // Restoring the targets costs return, so more is needed, or in a few cases the same.
    const k = reforcoPara((x) => comPerfil(C, cfgOf(R, x, ce.acoes, ce.defensivo), pf, n), alvo);
    if (k === null || k > m) vm.risco = 'Com ' + f(m) + ' € por mês, as ações acabariam em ' + pct(fim.A / fim.T * 100) + ' da carteira, acima do máximo do teu perfil (' + pf.acoes.max + '%).' +
      (k === null ? '' : ' Se as repusesses no alvo uma vez por ano, sempre que passassem do máximo, seriam precisos cerca de ' + f(k) + ' € por mês, sem contar o IRS dessas vendas.');
  }
  const t = taxSim(C, { ...R, plano: { ...S.plano, mensal: m } }, [n / 12]).at(-1).irs;
  vm.notas.push('Antes de IRS: se vendesses tudo em ' + dez + ', com ' + f(m) + ' € por mês, o imposto seria cerca de ' + f(Math.round(deHoje(t, n / 12) / 10) * 10) + ' €.');
  return vm;
}

export function renderMeta(vm) {
  if (!vm) return '';
  const inval = vm.erro ? ' aria-invalid="true" aria-describedby="pjMerr"' : '';
  const form = `<form id="pjMf" novalidate><div class="frow pjm"><label class="fld"><span>Valor, em euros de hoje</span><input class="in n" id="pjMv" type="text" inputmode="decimal" autocomplete="off" value="${esc(vm.v)}"${inval}></label>
<label class="fld"><span>Até ao fim do ano</span><input class="in n" id="pjMa" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="${vm.de} a ${vm.ate}" value="${esc(vm.a)}"${inval}></label>
<button class="btn ghost" type="submit" id="pjMok">Guardar objetivo</button>${vm.tem ? '<button class="btn ghost" type="button" id="pjMc">Cancelar</button>' : ''}</div></form>`;
  const rows = (vm.linhas || []).map((l) => `<tr><td>${l.nome}</td><td class="r">${l.T}</td><td class="r${l.tarde ? ' warn' : ''}">${esc(l.q)}</td><td class="r"><b>${l.prec}</b></td></tr>`).join('');
  return `<section class="hcard" id="pjMeta"><div class="hh"><h2>O teu objetivo</h2><span class="state ${vm.tom}">${esc(vm.chip)}</span></div>
${vm.tem ? '' : '<p class="hint">Escreve quanto queres ter e em que ano. A página diz quando lá chegas e que reforço mensal falta. Fica guardado neste navegador.</p>'}
${vm.tem ? `<div class="row pjmt"><p id="pjMt" tabindex="-1"><b>${esc(vm.alvo)}</b></p>${vm.form ? '' : '<button class="btn ghost" type="button" id="pjMe">Mudar</button><button class="btn ghost" type="button" id="pjMd">Remover</button>'}</div>` : ''}
${vm.form ? form : ''}
<div role="status">${vm.erro ? `<p class="hmsg warn" id="pjMerr">${esc(vm.erro)}</p>` : ''}${vm.frase ? `<p class="hmsg ${vm.tom}" id="pjMfrase">${esc(vm.frase)}</p>` : ''}</div>
${vm.linhas ? `<div class="htbl"><table class="n"><thead><tr><th>Cenário</th><th class="r">Em ${esc(vm.dez)}</th><th class="r">Chegas em</th><th class="r">Reforço mensal preciso</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
${vm.risco ? `<p class="hmsg warn" id="pjMrisco">${esc(vm.risco)}</p>` : ''}
${(vm.notas || []).map((x) => `<p class="fine">${esc(x)}</p>`).join('')}</section>`;
}
