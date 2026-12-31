// "Por dentro dos teus ETF", in Posições (only in dev: main.js draws it there): one column for each equity ETF, as wide as it weighs,
// split by region, and what each two have in common. The regions and what is in common are those of Semelhanças, and estimates too.
import { fmt, pct } from './engine.js';
import { fichas, comum, colunas, COLS } from './semelhancas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COR = { us: 'p3', eu: 'p2', od: 'p1', em: 'z', sc: 'z desce', out: 'nd' }; // the colours of Mapa (app.css): the strongest is the US
const PARTES = [...COLS, ['out', 'Por classificar']]; // what an index of the US has outside it
const CABE = 9, PARES = 3; // %: the least height that takes a figure; how many pairs are shown

// Null without an equity ETF. A fund whose index the page does not know has a column with no regions, and is out of the averages.
export function dentroVM(C, M, inst, base = null) {
  const F = fichas(C, M, inst, base).filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor), total = F.reduce((s, f) => s + f.valor, 0);
  if (!F.length) return null;
  const sabe = F.filter((f) => f.v), soma = sabe.reduce((s, f) => s + f.valor, 0);
  const eua = soma ? sabe.reduce((s, f) => s + f.valor * ((f.v.us || 0) + (f.v.sus || 0)), 0) / soma : null;
  const pares = sabe.flatMap((a, i) => sabe.slice(i + 1).map((b) => ({ a: a.tk, b: b.tk, o: comum(a.v, b.v).o }))).sort((x, y) => y.o - x.o);
  return {
    n: F.length, eua, pares: pares.slice(0, PARES), sem: F.filter((f) => !f.v).map((f) => f.tk),
    cols: F.map((f) => { const c = f.v && colunas(f.v), out = c ? 100 - Object.values(c).reduce((s, v) => s + v, 0) : 0; if (out > 0.05) c.out = out; return { tk: f.tk, nome: f.nome, valor: f.valor, w: f.valor / total * 100, seg: c ? PARTES.map(([k, lab]) => ({ k, lab, v: c[k] || 0 })).filter((s) => s.v > 0) : null }; }),
  };
}

export function renderDentro(vm) {
  if (!vm) return '';
  const p0 = (v) => fmt(v, 0) + '%', usadas = PARTES.filter(([k]) => vm.cols.some((c) => c.seg && c.seg.some((s) => s.k === k)));
  const dizer = (c) => c.tk + ', ' + pct(c.w) + (c.seg ? ': ' + c.seg.map((s) => s.lab + ' ' + p0(s.v)).join(', ') : ': regiões por saber');
  const col = (c) => `<div class="dtc" style="flex:${c.w.toFixed(3)}" tabindex="0" data-tip="${esc(JSON.stringify({ title: c.tk + ' · ' + c.nome, lines: [['Peso nos ETF de ações', pct(c.w)], ...(c.seg || []).map((s) => [s.lab, p0(s.v)])], note: 'Regiões por estimativa.' }))}">
<p class="dth"><b>${esc(c.tk)}</b><span class="n">${p0(c.w)}</span></p>
<div class="dts">${c.seg ? c.seg.map((s) => `<div class="mq ${COR[s.k]}" style="flex:${s.v.toFixed(3)}">${s.v >= CABE ? `<span class="n">${p0(s.v)}</span>` : ''}</div>`).join('') : '<div class="mq nd" style="flex:1"></div>'}</div></div>`;
  return `<section class="hcard" id="posDentro"><div class="hh"><h2>Por dentro dos teus ETF de ações</h2><span class="state none">estimativa</span></div>
${vm.eua === null ? '' : `<p class="lede">Em cada 100 € destes ETF, ${fmt(vm.eua, 0)} € estão nos EUA.</p>`}
<div class="dt" role="group" aria-label="${esc(vm.cols.map(dizer).join('. '))}">${vm.cols.map(col).join('')}</div>
<div class="legend mleg">${usadas.map(([k, lab]) => `<span><i class="mq ${COR[k]}"></i>${lab}</span>`).join('')}</div>
<p class="fine">A largura é o peso de cada ETF; a altura, a parte de cada região.${vm.sem.length ? ' Sem regiões conhecidas: ' + esc(vm.sem.join(', ')) + '.' : ''}</p>
${vm.pares.length ? `<h3 class="dtt">O que têm em comum</h3><ul class="dtp">${vm.pares.map((x) => `<li><span>${esc(x.a)} e ${esc(x.b)}</span><i aria-hidden="true"><b style="width:${x.o.toFixed(1)}%"></b></i><span class="n">${p0(x.o)}</span></li>`).join('')}</ul>
<p class="fine"><a href="#semelhancas">Ver se vale a pena juntá-los</a></p>` : ''}</section>`;
}
