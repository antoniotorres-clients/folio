// When the companies should give their next results, for the page Calendário (only in dev, like Empresas): the ones the user
// follows in the essential part, and the largest ones week by week in the rest. The day is the estimate of Empresas (proxima),
// a week or less from the real one in 96% of them: that is why the largest are grouped by week. Nothing of the portfolio goes into it.
import { dt, addY, addM } from './engine.js';
import { proxima, SEM_CONTAS } from './empresas.js';
import { segue, loadEmp } from './empresas-precos.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const MESES = 3, NOMES = 5; // how far ahead, and the companies named in each week while it is closed
const semana = (d) => (new Date(d + 'T00:00:00Z').getUTCDay() || 7) - 1; // days since Monday
const n = (x) => x + (x === 1 ? ' empresa' : ' empresas');
const curta = (a, b) => (a.slice(0, 4) === b.slice(0, 4) ? dt(a).slice(0, 5) : dt(a)) + ' a ' + dt(b);

// B: the accounts (empresas.js, prepara); ui: what Empresas keeps, or null in the demo; hoje: ISO.
export function resVM(B, ui, hoje) {
  const T = B.lista.map((c) => ({ t: c.t, nome: c.nome, europa: !!c.europa, p: proxima(c, hoje) })).filter((x) => x.p).map(({ p, ...x }) => ({ ...x, ...p }));
  const segues = ui ? T.filter((x) => segue(ui, x.t)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) : [];
  const ate = addM(hoje, MESES), S = new Map();
  for (const x of T) {
    if (x.passou || x.d > ate) continue;
    const s = addY(x.d, 0, -semana(x.d));
    if (!S.has(s)) S.set(s, []);
    S.get(s).push(x); // the file has the largest first
  }
  const semanas = [...S].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([s, L]) => ({
    t: curta(s, addY(s, 0, 4)), n: L.length, nomes: L.slice(0, NOMES).map((x) => x.nome),
    dias: [...new Set(L.map((x) => x.d))].sort().map((d) => ({ t: DIAS[new Date(d + 'T00:00:00Z').getUTCDay()] + ', ' + dt(d).slice(0, 5), L: L.filter((x) => x.d === d) })),
  }));
  const cheia = semanas.reduce((a, s) => (!a || s.n > a.n ? s : a), null);
  return {
    demo: !ui, segues: segues.map((x) => ({ ...x, d: dt(x.d) })), semanas, cheia: cheia && cheia.n > 1 ? { t: cheia.t, n: cheia.n } : null,
    passaram: T.filter((x) => x.passou), depois: T.filter((x) => !x.passou && x.d > ate).length, ate: dt(ate), feito: dt(B.feito),
  };
}

const liga = (x) => `<a href="#empresas/${esc(x.t)}">${esc(x.nome)}</a>${x.europa ? ' <small>contas anuais</small>' : ''}`;
// { sec: the block of the essential part, topico: the row of "Informação complementar" (mais.js), or null }.
export function renderRes(vm) {
  const caixa = (h) => `<section class="hcard" id="calendario-empresas" data-acoes><div class="hh"><h2>Resultados das empresas</h2><span class="state none">estimativas</span></div>
${h}</section>`;
  if (!vm) return { sec: caixa(`<p class="hint">${SEM_CONTAS}</p>`), topico: null };
  const prim = vm.semanas[0], sec = caixa(`${vm.segues.length ? `<div class="htbl rseg"><table class="n"><thead><tr><th>As que segues</th><th class="r">Por volta de</th></tr></thead><tbody>${vm.segues.map((x) => `<tr><td class="wrap">${liga(x)}</td><td class="r">${x.d}${x.passou ? ' <small>já passou</small>' : ''}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="hint">${vm.demo ? 'Na demonstração não segues nenhuma empresa.' : 'Ainda não segues nenhuma empresa. Guarda um preço ou uma nota em <a href="#empresas">Empresas</a> e o dia dela aparece aqui.'}</p>`}
${vm.cheia ? `<p class="hint">A semana com mais anúncios é a de ${vm.cheia.t}, com ${n(vm.cheia.n)}. <a class="soecra" href="#calendario/resultados">Ver as maiores, semana a semana</a></p>` : ''}
<p class="fine">O dia é estimado pelo do ano passado e pode falhar por uma semana: o certo está no site da empresa. Estas datas não entram no ficheiro para o teu calendário.</p>`);
  const linhas = (L) => `<div class="rdia">${L.map(liga).join(', ')}</div>`;
  const topico = !vm.semanas.length && !vm.passaram.length ? null : {
    id: 'resultados', acoes: true, t: 'Resultados das maiores empresas, semana a semana', v: prim ? 'até ' + vm.ate : n(vm.passaram.length),
    html: `${vm.passaram.length ? `<details class="rsem"><summary><b>O dia já passou</b><span>${n(vm.passaram.length)}</span><small>${esc(vm.passaram.slice(0, NOMES).map((x) => x.nome).join(', '))}</small></summary>
<p class="hint">Podem já ter anunciado: o Folio lê as contas uma vez por semana, a última a ${vm.feito}.</p>${linhas(vm.passaram)}</details>` : ''}${vm.semanas.map((s) => `<details class="rsem"><summary><b>${s.t}</b><span>${n(s.n)}</span><small>${esc(s.nomes.join(', '))}${s.n > s.nomes.length ? ' e mais ' + (s.n - s.nomes.length) : ''}</small></summary>
<dl class="cs-dl">${s.dias.map((d) => `<div><dt>${d.t}</dt><dd>${linhas(d.L)}</dd></div>`).join('')}</dl></details>`).join('')}
<p class="fine">Em cada dia, as dos EUA vão da maior para a menor, e as europeias ficam no fim.${vm.depois ? ' Depois de ' + vm.ate + (vm.depois === 1 ? ' há mais uma.' : ' há mais ' + vm.depois + '.') : ''}</p>`,
  };
  return { sec, topico };
}

// dados: the accounts, already asked for (empresas-dados.js). What to draw in Calendário, or the word that they did not come.
export async function resultados(dados, hoje, { demo = false, store = globalThis.localStorage } = {}) {
  const D = await dados;
  return renderRes(D && resVM(D.B, demo ? null : loadEmp(store), hoje));
}
