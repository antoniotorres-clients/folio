// The Projeção tab: ten years of the plan in three scenarios (prudent, base, favourable), from today's values, with
// the monthly amount, the year in focus and the equity returns adjustable on the page for the visit. The calculations
// are those of the "Carteira TR" tool (projM, its sale simulation); the amount, the returns, the phase rule and the
// profile come from the settings (S). The prudent and favourable scenarios are optional settings: without them only
// the base is drawn.
import { fmt, pct, sg, dt, mLab, addM, excl, IRS, projM } from './engine.js';
import { contaLiq } from './settings.js';
import { axLab } from './evolucao.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tip = (title, lines, note) => ({ title, lines: lines.map((q) => q.filter((v) => v !== null && v !== undefined)), note: note || '' });
const sgp = (v, base) => (v >= 0 ? '+' : '') + fmt(base ? v / base * 100 : 0, 1) + '%';
const tone = (v) => (v >= 0 ? 'ok' : 'bad');
export const CRASH_Y8 = 35; // the fall of the shares in year 8 of the note, as the Risco simulator's starting point

// What the visitor changed on the page, for this visit only; null takes the settings.
export const UI = { reforco: null, ano: 10, rP: null, rB: null, rF: null };
// The settings with the equity returns typed on the page: Histórico compares history with these, as the tool did.
export function withRates(S, ui) {
  if (!S.cenario) return S;
  const c = { ...S.cenario };
  if (ui.rB != null) c.acoes = ui.rB;
  if (ui.rP != null && c.prudente) c.prudente = { ...c.prudente, acoes: ui.rP };
  if (ui.rF != null && c.favoravel) c.favoravel = { ...c.favoravel, acoes: ui.rF };
  return { ...S, cenario: c };
}
export function resetUI() { Object.assign(UI, { reforco: null, ano: 10, rP: null, rB: null, rF: null }); }

const cfgOf = (S, mensal, ra, rd) => {
  const p = S.perfil;
  return { mensal, ra: ra / 100, rd: rd / 100, rc: contaLiq(S) / 100, fase1: !!S.plano.fase1, alvoDef: p.defensivo.alvo / 100, split: { a: p.acoes.alvo / 100, d: p.defensivo.alvo / 100, c: p.liquidez.alvo / 100 } };
};
const yearly = (C, cfg) => projM(C, cfg, 120).filter((o, i) => i % 12 === 0);

// A total sale in the base scenario with the plan's amount, lot by lot (FIFO), with the exclusion of each holding
// period: the latent tax in years 2, 5, 8 and 10.
export function taxSim(C, S) {
  const cfg = cfgOf(S, S.plano.mensal, S.cenario.acoes, S.cenario.defensivo), tm = (r) => Math.pow(1 + r, 1 / 12) - 1;
  const ma = tm(cfg.ra), md = tm(cfg.rd), mc = tm(cfg.rc), ref = cfg.mensal;
  const lots = C.openLots.map((L) => ({ d: L.d, eq: C.posBy[L.isin].classe === 'Ações', v: L.valor, c: L.custo }));
  let A = C.AC, D = C.DV, K = C.CASH;
  const out = [{ n: 0, valor: C.T, irs: C.irs }];
  const irsAt = (dRef) => { let t = 0; lots.forEach((l) => { t += (l.v - l.c) * (1 - excl(l.d, dRef)); }); return Math.max(0, IRS * t); };
  for (let m = 1; m <= 120; m++) {
    lots.forEach((l) => { l.v *= 1 + (l.eq ? ma : md); });
    A *= 1 + ma; D *= 1 + md; K *= 1 + mc;
    const d = addM(C.ref, m);
    if (cfg.fase1 && D < cfg.alvoDef * (A + D + K + ref)) { D += ref; lots.push({ d, eq: false, v: ref, c: ref }); }
    else {
      const a = ref * cfg.split.a, dd = ref * cfg.split.d;
      A += a; D += dd; K += ref * cfg.split.c;
      if (a) lots.push({ d, eq: true, v: a, c: a });
      if (dd) lots.push({ d, eq: false, v: dd, c: dd });
    }
    if (m === 24 || m === 60 || m === 96 || m === 120) out.push({ n: m / 12, valor: A + D + K, irs: irsAt(d) });
  }
  return out;
}

// hist: the Histórico view (sentences on inflation and on the history of 10-year returns), or null without its data.
export function projVM(C, S, ui, hist) {
  const f = fmt, T = C.T, REF = C.ref;
  const falta = [];
  if (!S.perfil) falta.push('o perfil');
  if (!S.plano) falta.push('o plano de reforço');
  if (!S.cenario) falta.push('o cenário base');
  if (falta.length) return { falta: 'Para projetar, falta ' + falta.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.' };
  const ce = S.cenario, pl = S.plano, pf = S.perfil;
  const pru0 = ce.prudente || null, fav0 = ce.favoravel || null;
  const ref = ui.reforco == null ? pl.mensal : ui.reforco;
  const ano = Math.max(1, Math.min(10, Math.round(ui.ano || 10)));
  const rB = ui.rB == null ? ce.acoes : ui.rB;
  const rP = pru0 ? (ui.rP == null ? pru0.acoes : ui.rP) : null, rF = fav0 ? (ui.rF == null ? fav0.acoes : ui.rF) : null;
  const bas = yearly(C, cfgOf(S, ref, rB, ce.defensivo));
  const pru = pru0 ? yearly(C, cfgOf(S, ref, rP, pru0.defensivo)) : null;
  const fav = fav0 ? yearly(C, cfgOf(S, ref, rF, fav0.defensivo)) : null;
  const inv = [];
  for (let y = 0; y <= 10; y++) inv.push(T + ref * 12 * y);
  const tv = (p) => (p ? p.map((o) => o.T) : null);
  const basT = tv(bas), pruT = tv(pru), favT = tv(fav);

  // Chart: 11 yearly points, x from 60 to 630.
  const top = Math.max(basT[10], inv[10], pruT ? pruT[10] : 0, favT ? favT[10] : 0);
  // Four grid lines on a round step just above a quarter of the top.
  const q = Math.max(top / 4, 1), mag = Math.pow(10, Math.floor(Math.log10(q)));
  const ymax = 4 * mag * [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * mag >= q);
  const X = (i) => 60 + i * 57, Y = (v) => 250 - v / ymax * 230;
  const path = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
  let area = '';
  if (pruT && favT) {
    const hi = favT.map((v, i) => Math.max(v, pruT[i])), lo = favT.map((v, i) => Math.min(v, pruT[i]));
    area = path(hi) + ' ' + lo.slice().reverse().map((v, j) => 'L' + X(10 - j).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ') + ' Z';
  }
  const k = (v) => f(v / 1000) + ' mil';
  const yrLab = (i) => (i ? 'Ano ' + i + ' (' + mLab(REF, 12 * i) + ')' : 'Hoje (' + mLab(REF, 0) + ')');
  const anoTT = [];
  for (let i = 0; i <= 10; i++) {
    const bb = bas[i], bbt = bb.A + bb.D + bb.C, gv = basT[i] - inv[i];
    const l = [['Partida + reforços', f(inv[i]) + ' €']];
    if (pruT) l.push(['Prudente (' + f(rP, 1) + '%)', f(pruT[i]) + ' €']);
    l.push(['Base (' + f(rB, 1) + '%)', f(basT[i]) + ' €']);
    if (favT) l.push(['Favorável (' + f(rF, 1) + '%)', f(favT[i]) + ' €']);
    l.push(['Valorização (base)', (Math.round(gv) >= 0 ? '+' : '') + f(gv) + ' € (' + sgp(gv, inv[i]) + ')', tone(gv)]);
    if (pruT && favT) l.push(['Intervalo prudente a favorável', f(Math.abs(favT[i] - pruT[i])) + ' €']);
    const w = (v) => pct(bbt ? v / bbt * 100 : 0);
    anoTT.push(tip(yrLab(i), l, 'Base: ações ' + w(bb.A) + ', defensivo ' + w(bb.D) + ', conta ' + w(bb.C) + '. Reforço de ' + f(ref) + ' € por mês; antes de IRS e inflação.'));
  }
  const y0 = +REF.slice(0, 4);
  const xl = [0, 2, 4, 6, 8, 10].map((y, i) => ({ x: X(y), lab: i === 0 || i === 5 ? mLab(REF, 12 * y) : String(y0 + y) }));
  const chart = {
    pBase: path(basT), pPru: pruT ? path(pruT) : '', pFav: favT ? path(favT) : '', pInv: path(inv), area,
    grid: [1, 2, 3, 4].map((i) => ({ y: Y(ymax * i / 4), lab: k(ymax * i / 4) })), xl, mx: X(ano),
    dots: [favT ? ['fav', Y(favT[ano])] : null, pruT ? ['pru', Y(pruT[ano])] : null, ['base', Y(basT[ano])]].filter(Boolean),
    cols: anoTT.map((t, i) => ({ l: Math.max(0, X(i) - 28.5) / 640 * 100, w: (Math.min(640, X(i) + 28.5) - Math.max(0, X(i) - 28.5)) / 640 * 100, tip: t, sel: i === ano })),
  };
  const sgn = (v) => (Math.round(v) > 0 ? '+' : '') + f(Math.round(v)); // the sign from the value: a negative return gives a loss
  const tabela = [1, 2, 5, 8, 10].map((y) => ({ ano: yrLab(y), inv: f(inv[y]), pru: pruT ? f(pruT[y]) : '', bas: f(basT[y]), fav: favT ? f(favT[y]) : '', ganho: sgn(basT[y] - inv[y]), ganhoTone: Math.round(basT[y] - inv[y]) < 0 ? 'bad' : 'ok', sel: y === ano, tip: anoTT[y] }));

  const b = bas[ano], bt = b.A + b.D + b.C;
  const sh = (v) => (bt ? v / bt * 100 : 0); // a total of zero has no shares
  const comp = { tot: f(bt), a: sh(b.A), d: sh(b.D), c: sh(b.C), ae: f(b.A), de: f(b.D), cce: f(b.C),
    tip: tip('Cenário base, ' + mLab(REF, 12 * ano), [['Ações', f(b.A) + ' € (' + pct(sh(b.A)) + ')'], ['Defensivo', f(b.D) + ' € (' + pct(sh(b.D)) + ')'], ['Conta', f(b.C) + ' € (' + pct(sh(b.C)) + ')'], ['Total', f(bt) + ' €']],
      'Bandas do perfil: ações ' + pf.acoes.min + ' a ' + pf.acoes.max + '%, defensivo ' + pf.defensivo.min + ' a ' + pf.defensivo.max + '%, conta ' + pf.liquidez.min + ' a ' + pf.liquidez.max + '%.') };

  // Notes. The fall in year 8 and the tax use the plan's own amount and the base scenario of the settings.
  const b8 = yearly(C, cfgOf(S, pl.mensal, ce.acoes, ce.defensivo))[8];
  const r100 = (v) => Math.round(v / 100) * 100;
  const rates = (sel) => [pru0, ce, fav0].filter(Boolean).map((c) => f(sel(c), 1) + '%').join(' / ');
  const intro = 'Sem alterações ao plano e com retornos médios constantes. Retorno do defensivo: ' + rates((c) => c.defensivo) + '; conta: ' + f(contaLiq(S), 1) + '% líquido' + (pru0 || fav0 ? ' nos ' + (1 + !!pru0 + !!fav0) + ' cenários' : '') + '. Valores antes de IRS e inflação. ' +
    (pl.fase1 ? 'Pressuposto do modelo: no mês em que o defensivo fica abaixo de ' + pf.defensivo.alvo + '%, o reforço vai todo para o defensivo.' : 'O reforço divide-se pelos alvos do perfil (' + pf.acoes.alvo + '/' + pf.defensivo.alvo + '/' + pf.liquidez.alvo + ').') +
    (pru0 && fav0 ? '' : ' Define os cenários prudente e favorável em Dados para os comparar com o base.');
  const tax = taxSim(C, S);
  return {
    falta: '', intro, ref, refFmt: f(ref), refMax: Math.max(2000, Math.ceil(pl.mensal * 2 / 50) * 50), ano, anoLabel: mLab(REF, 12 * ano), rP, rB, rF, hasP: !!pru0, hasF: !!fav0,
    chart, tabela, comp,
    partidaLab: 'partida (património de ' + dt(REF) + ', ' + f(T, 2) + ' €) mais reforços',
    projNota: 'Valorização = valor menos (património de ' + dt(REF) + ' + reforços), antes de IRS e inflação. Não inclui os ' + f(Math.abs(T - C.depLiq), 2) + ' € já ' + (T - C.depLiq < 0 ? 'perdidos' : 'ganhos') + ' até ' + dt(REF) + '; a página Fiscalidade mede o ganho face aos depósitos líquidos.',
    projQueda: 'Queda de ' + CRASH_Y8 + '% nas ações no ano 8 (base): cerca de -' + f(r100(CRASH_Y8 / 100 * b8.A)) + ' € (' + f(b8.T ? CRASH_Y8 / 100 * b8.A / b8.T * 100 : 0) + '% do património); o defensivo vale então cerca de ' + f(r100(b8.D)) + ' €.',
    irsLab: 'IRS se vendesse tudo (base, ' + f(pl.mensal) + ' €/mês):', projIrs: tax.slice(1).map((t) => 'ano ' + t.n + ': ' + f(Math.round(t.irs / 10) * 10) + ' €').join('; '), // to tens, as in the tool
    projInfl: hist ? hist.infl : '', projHist: hist ? hist.projeta : '',
  };
}

export function renderProj(el, vm) {
  if (vm.falta) { el.innerHTML = `<p class="hmsg warn">${esc(vm.falta)} <a href="#perfil" data-setup="falta">Completar o perfil</a></p>`; return; }
  const c = vm.chart;
  const num = (id, lab, v, cls) => `<label class="fld pr ${cls}"><span>${lab}</span><input class="in n" type="text" inputmode="decimal" id="${id}" value="${v === null ? '' : esc(String(v).replace('.', ','))}"></label>`;
  const cols = c.cols.map((h) => `<button type="button" class="pcol${h.sel ? ' sel' : ''}" style="left:${h.l.toFixed(3)}%;width:${h.w.toFixed(3)}%" data-tip="${esc(JSON.stringify(h.tip))}" aria-label="${esc(h.tip.title + ': ' + h.tip.lines.map((q) => q[0] + ' ' + q[1]).join('; '))}"></button>`).join('');
  const th = ['Ano', 'Partida + reforços'].concat(vm.hasP ? ['Prudente'] : [], ['Base'], vm.hasF ? ['Favorável'] : [], ['Valorização (base)']);
  const rows = vm.tabela.map((r) => `<tr class="${r.sel ? 'sel' : ''}"${tipAttr(r.tip)}><td>${esc(r.ano)}</td><td class="r">${r.inv} €</td>${vm.hasP ? `<td class="r">${r.pru} €</td>` : ''}<td class="r"><b>${r.bas} €</b></td>${vm.hasF ? `<td class="r">${r.fav} €</td>` : ''}<td class="r ${r.ganhoTone}">${r.ganho} €</td></tr>`).join('');
  const cm = vm.comp;
  el.innerHTML = `<p class="hhead"><span class="state none">estimativa</span></p>
<p class="lede">${esc(vm.intro)}</p>
<div class="pctl">
<label class="slide"><span>Reforço mensal: <b class="n" id="pjRefL">${vm.refFmt} €</b></span><input type="range" id="pjRef" min="0" max="${vm.refMax}" step="50" value="${vm.ref}" aria-label="Reforço mensal em euros" aria-valuetext="${vm.refFmt} €"></label>
<label class="slide"><span>Ano em destaque: <b class="n">${esc(vm.anoLabel)}</b></span><input type="range" id="pjAno" min="1" max="10" step="1" value="${vm.ano}" aria-label="Ano em destaque" aria-valuetext="${esc(vm.anoLabel)}"></label>
</div>
<div class="frow prr">${vm.hasP ? num('pjRP', 'Ações, prudente (%/ano)', vm.rP, 'k-p') : ''}${num('pjRB', 'Ações, base (%/ano)', vm.rB, 'k-b')}${vm.hasF ? num('pjRF', 'Ações, favorável (%/ano)', vm.rF, 'k-f') : ''}<button class="btn ghost" type="button" id="pjReset">Repor valores</button></div>
<div class="evo pj">
<svg viewBox="0 0 640 282" width="100%" role="img" aria-label="Projeção a 10 anos${vm.hasP && vm.hasF ? ' com três cenários' : ' no cenário base'}">
${c.grid.map((g) => `<line x1="60" y1="${g.y.toFixed(1)}" x2="630" y2="${g.y.toFixed(1)}" class="g"/>`).join('')}
<line x1="60" y1="250" x2="630" y2="250" class="ax"/>
${c.area ? `<path d="${c.area}" class="p-area"/>` : ''}
<line x1="${c.mx}" y1="14" x2="${c.mx}" y2="250" class="p-mk"/>
<path d="${c.pInv}" class="p-inv"/>${c.pPru ? `<path d="${c.pPru}" class="p-pru"/>` : ''}${c.pFav ? `<path d="${c.pFav}" class="p-fav"/>` : ''}<path d="${c.pBase}" class="p-base"/>
${c.dots.map(([k, y]) => `<circle cx="${c.mx}" cy="${y.toFixed(1)}" r="${k === 'base' ? 6 : 5}" class="d-${k}"/>`).join('')}
</svg>
<div class="axl" aria-hidden="true">${c.grid.map((g) => axLab(52, g.y, g.lab, 'r')).join('')}${c.xl.map((t, i) => axLab(t.x, 270, t.lab, 'c', i === c.xl.length - 2 ? 'opt' : t.x > 600 ? 'end' : '')).join('')}</div>
<div class="hots">${cols}</div>
</div>
<div class="legend"><span><i class="k-inv"></i>${esc(vm.partidaLab)}</span>${vm.hasP ? '<span><i class="k-pru"></i>prudente</span>' : ''}<span><i class="k-base"></i>base</span>${vm.hasF ? '<span><i class="k-fav"></i>favorável</span>' : ''}${vm.hasP && vm.hasF ? '<span><i class="k-area"></i>intervalo prudente a favorável</span>' : ''}</div>
<section class="hcard"><div class="htbl"><table class="n pjt"><thead><tr>${th.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="hcard"><div class="hh"><h2>Composição no cenário base, ${esc(vm.anoLabel)}: ${cm.tot} €</h2></div>
<div class="pbar"${tipAttr(cm.tip)}><div class="pseg" style="width:${cm.a.toFixed(2)}%;background:var(--c-acoes)"><span>Ações ${esc(pct(cm.a))}</span></div><div class="pseg" style="width:${cm.d.toFixed(2)}%;background:var(--c-def)"><span>Defensivo ${esc(pct(cm.d))}</span></div><div class="pseg" style="width:${cm.c.toFixed(2)}%;background:var(--c-cash)"><span>Conta ${esc(pct(cm.c))}</span></div></div>
<p class="fine n">Ações ${cm.ae} € · Defensivo ${cm.de} € · Conta ${cm.cce} €</p></section>
<div class="pnotes">
<p>${esc(vm.projNota)}</p>
${vm.projInfl ? `<p>${esc(vm.projInfl)}</p>` : ''}
<p>${esc(vm.projQueda)}</p>
<p class="warn"><b>${esc(vm.irsLab)}</b> ${esc(vm.projIrs)}. <span class="state none">estimativa, não recalcula com os controlos</span></p>
${vm.projHist ? `<p>${esc(vm.projHist)}</p>` : ''}
</div>`;
}

export function renderProjEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
