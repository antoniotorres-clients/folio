// The Projeção tab: the plan over 10, 20 or 30 years in three scenarios (prudent, base, favourable), from today's
// values, in the euros of each year or in today's. It opens on the horizon of the profile; the horizon, the monthly
// amount, the year in focus and the equity returns are adjustable on the page for the visit. The calculations are those of the "Carteira TR" tool (projM, its sale simulation); the amount, the returns, the phase rule and the
// profile come from the settings (S). The prudent and favourable scenarios are optional settings: without them only
// the base is drawn.
import { fmt, pct, sg, dt, mLab, addM, excl, projM } from './engine.js';
import { contaLiq } from './settings.js';
import { axLab } from './evolucao.js';
import { essencial, mais } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tip = (title, lines, note) => ({ title, lines: lines.map((q) => q.filter((v) => v !== null && v !== undefined)), note: note || '' });
const sgp = (v, base) => (v >= 0 ? '+' : '') + fmt(base ? v / base * 100 : 0, 1) + '%';
const tone = (v) => (v >= 0 ? 'ok' : 'bad');
export const CRASH_Y8 = 35; // the fall of the shares two years before the end, in the note, as the Risco simulator's starting point
export const INFL = 2; // % a year: the ECB's target, as in Fiscalidade and Histórico
export const PRAZOS_ANOS = [10, 20, 30];
// The end of the horizon the user chose in the profile (settings sobre.prazo, sugestao.js PRAZOS), in years.
const FIM = { p3: 3, p5: 5, p10: 10, p20: 20, pmais: 30 };
export const prazoDe = (S) => FIM[(S.sobre || {}).prazo] || 10;
// The goal of the settings (meta.js), with the months until the December of its year; null without one within 30 years.
export function metaDe(C, S) {
  if (!S.meta) return null;
  const n = (S.meta.ano - +C.ref.slice(0, 4)) * 12 + 12 - +C.ref.slice(5, 7);
  return n >= 1 && n <= 360 ? { ...S.meta, n } : null;
}
// Rows of the table and years of the sale's tax, by horizon.
const LINHAS = { 10: [1, 2, 5, 8, 10], 20: [1, 5, 10, 15, 20], 30: [1, 5, 10, 20, 30] };
const VENDAS = { 10: [2, 5, 8, 10], 20: [5, 10, 15, 20], 30: [5, 10, 20, 30] };
// An amount of year y in today's euros; and the start plus what goes in until then, each amount at its own date: to
// divide the whole sum by the inflation would show a gain in money that lost buying power.
export const deHoje = (v, y) => v / Math.pow(1 + INFL / 100, y);
export function postoHoje(T, mensal, y) { let s = T; for (let m = 1; m <= 12 * y; m++) s += deHoje(mensal, m / 12); return s; }

// What the visitor changed on the page, for this visit only; null takes the settings.
// anos: the horizon; ano: the year in focus; hoje: in today's euros.
export const UI = { reforco: null, anos: null, ano: null, hoje: false, rP: null, rB: null, rF: null };
// The settings with the equity returns typed on the page: Histórico compares history with these, as the tool did.
export function withRates(S, ui) {
  if (!S.cenario) return S;
  const c = { ...S.cenario };
  if (ui.rB != null) c.acoes = ui.rB;
  if (ui.rP != null && c.prudente) c.prudente = { ...c.prudente, acoes: ui.rP };
  if (ui.rF != null && c.favoravel) c.favoravel = { ...c.favoravel, acoes: ui.rF };
  return { ...S, cenario: c };
}
export function resetUI() { Object.assign(UI, { reforco: null, anos: null, ano: null, hoje: false, rP: null, rB: null, rF: null }); }

export const cfgOf = (S, mensal, ra, rd) => {
  const p = S.perfil;
  return { mensal, ra: ra / 100, rd: rd / 100, rc: contaLiq(S) / 100, fase1: !!S.plano.fase1, alvoDef: p.defensivo.alvo / 100, split: { a: p.acoes.alvo / 100, d: p.defensivo.alvo / 100, c: p.liquidez.alvo / 100 } };
};
const yearly = (C, cfg, anos) => projM(C, cfg, 12 * anos).filter((o, i) => i % 12 === 0);
// The total after some months when, at the end of each year, shares above the profile's maximum are sold down to the
// targets: projM never sells, so over many years its shares outgrow the profile.
export function comPerfil(C, cfg, pf, meses) {
  let c = C;
  for (let i = 0; i < meses; i += 12) {
    const k = Math.min(12, meses - i), p = projM(c, cfg, k)[k], T = p.T;
    c = p.A > T * pf.acoes.max / 100 ? { AC: T * pf.acoes.alvo / 100, DV: T * pf.defensivo.alvo / 100, CASH: T * pf.liquidez.alvo / 100 } : { AC: p.A, DV: p.D, CASH: p.C };
  }
  return c.AC + c.DV + c.CASH;
}

// A total sale in the base scenario with the plan's amount, lot by lot (FIFO), with the exclusion of each holding
// period: the latent tax in some years (Fiscalidade: 2, 5, 8 and 10), or parts of a year counted in months (n / 12).
export function taxSim(C, S, anos = VENDAS[10]) {
  const cfg = cfgOf(S, S.plano.mensal, S.cenario.acoes, S.cenario.defensivo), tm = (r) => Math.pow(1 + r, 1 / 12) - 1;
  const ma = tm(cfg.ra), md = tm(cfg.rd), mc = tm(cfg.rc), ref = cfg.mensal;
  const lots = C.openLots.map((L) => ({ d: L.d, sx: L.sx, eq: C.posBy[L.isin].classe === 'Ações', v: L.valor, c: L.custo }));
  let A = C.AC, D = C.DV, K = C.CASH;
  const out = [{ n: 0, valor: C.T, irs: C.irs }];
  const irsAt = (dRef) => { let t = 0; lots.forEach((l) => { t += (l.v - l.c) * (1 - excl(l.d, dRef, l.sx)); }); return Math.max(0, C.taxas.mais * t); };
  for (let m = 1; m <= Math.round(12 * Math.max(...anos)); m++) {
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
    if (anos.includes(m / 12)) out.push({ n: m / 12, valor: A + D + K, irs: irsAt(d) });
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
  // The horizon, from the profile, or longer for the goal, until one is chosen here. The year in focus starts at the
  // goal's, or at the end of the profile's horizon.
  const meta = metaDe(C, S), prazo = meta ? Math.max(1, Math.round(meta.n / 12)) : prazoDe(S), N0 = PRAZOS_ANOS.find((n) => Math.max(prazo, prazoDe(S)) <= n), N = PRAZOS_ANOS.includes(ui.anos) ? ui.anos : N0;
  const ano = Math.max(1, Math.min(N, Math.round(ui.ano || (N === N0 ? prazo : N)))), hoje = !!ui.hoje, val = (v, y) => (hoje ? deHoje(v, y) : v);
  const rB = ui.rB == null ? ce.acoes : ui.rB;
  const rP = pru0 ? (ui.rP == null ? pru0.acoes : ui.rP) : null, rF = fav0 ? (ui.rF == null ? fav0.acoes : ui.rF) : null;
  const cfgB = cfgOf(S, ref, rB, ce.defensivo), bas = yearly(C, cfgB, N);
  const pru = pru0 ? yearly(C, cfgOf(S, ref, rP, pru0.defensivo), N) : null;
  const fav = fav0 ? yearly(C, cfgOf(S, ref, rF, fav0.defensivo), N) : null;
  const inv = [];
  for (let y = 0; y <= N; y++) inv.push(hoje ? postoHoje(T, ref, y) : T + ref * 12 * y);
  const tv = (p) => (p ? p.map((o, y) => val(o.T, y)) : null);
  const basT = tv(bas), pruT = tv(pru), favT = tv(fav);

  // Chart: one point a year, x from 60 to 630. In today's euros a line may fall, so the top is the highest of any year.
  let top = Math.max(...basT, ...inv, ...(pruT || []), ...(favT || []));
  // The goal, rising with the prices in the euros of each year; left out when so high that it would flatten the rest.
  const alvo = meta ? inv.map((_, y) => (hoje ? meta.v : meta.v / deHoje(1, y))) : null, cabe = !!alvo && alvo[N] <= 2 * top;
  if (cabe) top = Math.max(top, alvo[N]);
  // Four grid lines on a round step just above a quarter of the top.
  const q = Math.max(top / 4, 1), mag = Math.pow(10, Math.floor(Math.log10(q)));
  const ymax = 4 * mag * [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * mag >= q);
  const X = (i) => 60 + i * 570 / N, Y = (v) => 250 - v / ymax * 230;
  const path = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
  let area = '';
  if (pruT && favT) {
    const hi = favT.map((v, i) => Math.max(v, pruT[i])), lo = favT.map((v, i) => Math.min(v, pruT[i]));
    area = path(hi) + ' ' + lo.slice().reverse().map((v, j) => 'L' + X(N - j).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ') + ' Z';
  }
  const k = (v) => f(v / 1000) + ' mil';
  const yrLab = (i) => (i ? 'Ano ' + i + ' (' + mLab(REF, 12 * i) + ')' : 'Hoje (' + mLab(REF, 0) + ')');
  const anoTT = [], moeda = hoje ? 'em euros de hoje, antes de IRS' : 'antes de IRS e inflação';
  for (let i = 0; i <= N; i++) {
    const bb = bas[i], bbt = bb.A + bb.D + bb.C, gv = basT[i] - inv[i];
    const l = [['Partida + reforços', f(inv[i]) + ' €']];
    if (pruT) l.push(['Prudente (' + f(rP, 1) + '%)', f(pruT[i]) + ' €']);
    l.push(['Base (' + f(rB, 1) + '%)', f(basT[i]) + ' €']);
    if (favT) l.push(['Favorável (' + f(rF, 1) + '%)', f(favT[i]) + ' €']);
    if (alvo) l.push(['Objetivo', f(alvo[i]) + ' €']);
    l.push(['Valorização (base)', (Math.round(gv) >= 0 ? '+' : '') + f(gv) + ' € (' + sgp(gv, inv[i]) + ')', tone(gv)]);
    if (pruT && favT) l.push(['Intervalo prudente a favorável', f(Math.abs(favT[i] - pruT[i])) + ' €']);
    const w = (v) => pct(bbt ? v / bbt * 100 : 0);
    anoTT.push(tip(yrLab(i), l, 'Base: ações ' + w(bb.A) + ', defensivo ' + w(bb.D) + ', conta ' + w(bb.C) + '. Reforço de ' + f(ref) + ' € por mês; ' + moeda + '.'));
  }
  const y0 = +REF.slice(0, 4);
  // Six labels and eleven places to point at, whatever the horizon: more would be too narrow on a phone.
  const xl = [0, 1, 2, 3, 4, 5].map((i) => i * N / 5).map((y, i) => ({ x: X(y), lab: i === 0 || i === 5 ? mLab(REF, 12 * y) : String(y0 + y) }));
  const chart = {
    pBase: path(basT), pPru: pruT ? path(pruT) : '', pFav: favT ? path(favT) : '', pInv: path(inv), area,
    pMeta: cabe ? path(alvo) : '', meta: cabe && meta.n <= 12 * N ? { x: X(meta.n / 12), y: Y(hoje ? meta.v : meta.v / deHoje(1, meta.n / 12)) } : null,
    grid: [1, 2, 3, 4].map((i) => ({ y: Y(ymax * i / 4), lab: k(ymax * i / 4) })), xl, mx: X(ano),
    dots: [favT ? ['fav', Y(favT[ano])] : null, pruT ? ['pru', Y(pruT[ano])] : null, ['base', Y(basT[ano])]].filter(Boolean),
    cols: anoTT.map((t, i) => ({ l: Math.max(0, X(i) - 28.5) / 640 * 100, w: (Math.min(640, X(i) + 28.5) - Math.max(0, X(i) - 28.5)) / 640 * 100, tip: t, sel: i === ano })).filter((_, i) => i % (N / 10) === 0),
  };
  const sgn = (v) => (Math.round(v) > 0 ? '+' : '') + f(Math.round(v)); // the sign from the value: a negative return gives a loss
  const tabela = [...new Set([...LINHAS[N], ano])].sort((x, y) => x - y).map((y) => ({ ano: yrLab(y), inv: f(inv[y]), pru: pruT ? f(pruT[y]) : '', bas: f(basT[y]), fav: favT ? f(favT[y]) : '', ganho: sgn(basT[y] - inv[y]), ganhoTone: Math.round(basT[y] - inv[y]) < 0 ? 'bad' : 'ok', sel: y === ano, tip: anoTT[y] }));

  const b = bas[ano], bt = b.A + b.D + b.C;
  const sh = (v) => (bt ? v / bt * 100 : 0); // a total of zero has no shares
  const vb = (v) => f(val(v, ano));
  const comp = { tot: vb(bt), a: sh(b.A), d: sh(b.D), c: sh(b.C), ae: vb(b.A), de: vb(b.D), cce: vb(b.C),
    tip: tip('Cenário base, ' + mLab(REF, 12 * ano), [['Ações', vb(b.A) + ' € (' + pct(sh(b.A)) + ')'], ['Defensivo', vb(b.D) + ' € (' + pct(sh(b.D)) + ')'], ['Conta', vb(b.C) + ' € (' + pct(sh(b.C)) + ')'], ['Total', vb(bt) + ' €']],
      'Bandas do perfil: ações ' + pf.acoes.min + ' a ' + pf.acoes.max + '%, defensivo ' + pf.defensivo.min + ' a ' + pf.defensivo.max + '%, conta ' + pf.liquidez.min + ' a ' + pf.liquidez.max + '%.') };

  // The year in focus in both kinds of euros, and the shares above the profile's band.
  const quando = mLab(REF, 12 * ano), r100 = (v) => Math.round(v / 100) * 100;
  const frase = 'Em ' + quando + ', no cenário base: ' + f(bt) + ' €, que compram o que hoje compram ' + f(deHoje(bt, ano)) + ' €.';
  const acima = sh(b.A) > pf.acoes.max + 0.05 ? 'Nesse ano as ações seriam ' + pct(sh(b.A)) + ' da carteira, acima do máximo do teu perfil (' + pf.acoes.max + '%): o valor supõe mais risco do que escolheste. Se as repusesses no alvo uma vez por ano, sempre que passassem do máximo, seriam cerca de ' + f(r100(val(comPerfil(C, cfgB, pf, 12 * ano), ano))) + ' €' + (hoje ? ' de hoje' : '') + ', sem contar o IRS dessas vendas.' : '';

  // What the visitor changed on the page, said in the essential part: the assumptions are in a closed topic.
  const n1 = (v) => f(v, 1).replace(/,0$/, '') + '%', mudou = [
    ref !== pl.mensal && 'reforço de ' + f(ref) + ' € por mês (no plano, ' + f(pl.mensal) + ' €)',
    ...[[rP, pru0, 'prudente'], [rB, ce, 'base'], [rF, fav0, 'favorável']].map(([v, c, nome]) => c && v !== c.acoes && 'ações a ' + n1(v) + ' no cenário ' + nome + ' (nas preferências, ' + n1(c.acoes) + ')'),
    hoje && 'valores em euros de hoje',
  ].filter(Boolean);

  // Notes. The fall two years before the end and the tax use the plan's own amount and the base scenario of the settings.
  const yq = N - 2, b8 = yearly(C, cfgOf(S, pl.mensal, ce.acoes, ce.defensivo), yq)[yq];
  const rates = (sel) => [pru0, ce, fav0].filter(Boolean).map((c) => f(sel(c), 1) + '%').join(' / ');
  const intro = 'Retorno do defensivo: ' + rates((c) => c.defensivo) + '; conta: ' + f(contaLiq(S), 1) + '% líquido' + (pru0 || fav0 ? ' nos ' + (1 + !!pru0 + !!fav0) + ' cenários' : '') + '. Valores ' + moeda + '.' +
    (pru0 && fav0 ? '' : ' Define os cenários prudente e favorável em Dados para os comparar com o base.');
  const tax = taxSim(C, S, VENDAS[N]);
  return {
    falta: '', mudado: mudou.length ? 'Mudaste nesta visita: ' + mudou.join('; ') + '.' : '', intro, ref, refFmt: f(ref), refMax: Math.max(2000, Math.ceil(pl.mensal * 2 / 50) * 50), ano, anos: N, hoje, frase, acima, anoLabel: quando, rP, rB, rF, hasP: !!pru0, hasF: !!fav0,
    chart, tabela, comp,
    metaLab: cabe ? 'objetivo (' + f(meta.v) + ' € de hoje)' : '',
    partidaLab: 'partida (património de ' + dt(REF) + ', ' + f(T, 2) + ' €) mais reforços',
    projNota: 'A valorização conta a partir de ' + dt(REF) + '. Não inclui os ' + f(Math.abs(T - C.depLiq), 2) + ' € já ' + (T - C.depLiq < 0 ? 'perdidos' : 'ganhos') + ' até ' + dt(REF) + '; a página Fiscalidade mede o ganho face aos depósitos líquidos.',
    projQueda: 'Queda de ' + CRASH_Y8 + '% nas ações no ano ' + yq + ' (base): cerca de -' + f(r100(val(CRASH_Y8 / 100 * b8.A, yq))) + ' € (' + f(b8.T ? CRASH_Y8 / 100 * b8.A / b8.T * 100 : 0) + '% do património); o defensivo vale então cerca de ' + f(r100(val(b8.D, yq))) + ' €.',
    irsLab: 'IRS se vendesse tudo (base, ' + f(pl.mensal) + ' €/mês):', projIrs: tax.slice(1).map((t) => 'ano ' + t.n + ': ' + f(Math.round(val(t.irs, t.n) / 10) * 10) + ' €').join('; '), // to tens, as in the tool
    projReforco: ref > 0 ? 'O reforço fica sempre em ' + f(ref) + ' € por mês: em ' + mLab(REF, 12 * N) + ' compra o que hoje compram ' + f(deHoje(ref, N)) + ' €.' : '',
    projInfl: hist ? hist.infl : '', projHist: hist ? hist.projeta : '',
  };
}

// meta: the card of the goal (meta.js renderMeta).
export function renderProj(el, vm, meta = '') {
  if (vm.falta) { el.innerHTML = `<p class="hmsg warn">${esc(vm.falta)} <a href="#perfil" data-setup="falta">Completar o perfil</a></p>`; return; }
  const c = vm.chart;
  const num = (id, lab, v, cls) => `<label class="fld pr ${cls}"><span>${lab}</span><input class="in n" type="text" inputmode="decimal" id="${id}" value="${v === null ? '' : esc(String(v).replace('.', ','))}"></label>`;
  const cols = c.cols.map((h) => `<button type="button" class="pcol${h.sel ? ' sel' : ''}" style="left:${h.l.toFixed(3)}%;width:${h.w.toFixed(3)}%" data-tip="${esc(JSON.stringify(h.tip))}" aria-label="${esc(h.tip.title + ': ' + h.tip.lines.map((q) => q[0] + ' ' + q[1]).join('; '))}"></button>`).join('');
  const th = ['Ano', 'Partida + reforços'].concat(vm.hasP ? ['Prudente'] : [], ['Base'], vm.hasF ? ['Favorável'] : [], ['Valorização (base)']);
  const rows = vm.tabela.map((r) => `<tr class="${r.sel ? 'sel' : ''}"${tipAttr(r.tip)}><td>${esc(r.ano)}</td><td class="r">${r.inv} €</td>${vm.hasP ? `<td class="r">${r.pru} €</td>` : ''}<td class="r"><b>${r.bas} €</b></td>${vm.hasF ? `<td class="r">${r.fav} €</td>` : ''}<td class="r ${r.ganhoTone}">${r.ganho} €</td></tr>`).join('');
  const cm = vm.comp;
  const M = mais('projecao', [
    { id: 'pressupostos', t: 'Pressupostos: retornos e inflação', v: 'ações a ' + [vm.rP, vm.rB, vm.rF].filter((v) => v !== null).map((v) => String(v).replace('.', ',') + '%').join(', '), html: `<p class="lede">${esc(vm.intro)}</p>
<div class="segs" role="group" aria-label="Euros"><span>Valores</span><button type="button" class="seg" id="pjNom" data-pjhoje="0" aria-pressed="${!vm.hoje}">Em euros de cada ano</button><button type="button" class="seg" id="pjReal" data-pjhoje="1" aria-pressed="${vm.hoje}">Em euros de hoje</button></div>
<div class="frow prr">${vm.hasP ? num('pjRP', 'Ações, prudente (%/ano)', vm.rP, 'k-p') : ''}${num('pjRB', 'Ações, base (%/ano)', vm.rB, 'k-b')}${vm.hasF ? num('pjRF', 'Ações, favorável (%/ano)', vm.rF, 'k-f') : ''}<button class="btn ghost" type="button" id="pjReset">Repor valores</button></div>` },
    { id: 'anos', t: 'Ano a ano, em tabela', v: vm.anos + ' anos', html: `<div class="htbl"><table class="n pjt"><thead><tr>${th.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>` },
    { id: 'composicao', t: 'Composição da carteira em ' + vm.anoLabel, v: 'ações ' + pct(cm.a), html: `<p class="hint">No cenário base: ${cm.tot} €.</p>
<div class="pbar"${tipAttr(cm.tip)}><div class="pseg" style="width:${cm.a.toFixed(2)}%;background:var(--c-acoes)"><span>Ações ${esc(pct(cm.a))}</span></div><div class="pseg" style="width:${cm.d.toFixed(2)}%;background:var(--c-def)"><span>Defensivo ${esc(pct(cm.d))}</span></div><div class="pseg" style="width:${cm.c.toFixed(2)}%;background:var(--c-cash)"><span>Conta ${esc(pct(cm.c))}</span></div></div>
<p class="fine n">Ações ${cm.ae} € · Defensivo ${cm.de} € · Conta ${cm.cce} €</p>` },
    { id: 'notas', t: 'Uma queda perto do fim, o IRS e a inflação', v: 'no cenário base', html: `<div class="pnotes">
<p>${esc(vm.projNota)}</p>
${vm.projReforco ? `<p>${esc(vm.projReforco)}</p>` : ''}
${vm.projInfl ? `<p>${esc(vm.projInfl)}</p>` : ''}
<p>${esc(vm.projQueda)}</p>
<p class="warn"><b>${esc(vm.irsLab)}</b> ${esc(vm.projIrs)}. <span class="state none">estimativa, não recalcula com os controlos</span></p>
${vm.projHist ? `<p>${esc(vm.projHist)}</p>` : ''}
</div>` },
  ]);
  el.innerHTML = `<p class="hhead"><span class="state none">estimativa</span></p>
${essencial({ t: vm.frase })}
${vm.acima ? `<p class="hmsg warn" id="pjAcima">${esc(vm.acima)}</p>` : ''}
${vm.mudado ? `<p class="hmsg" id="pjMudado">${esc(vm.mudado)} <button class="textbtn" type="button" id="pjRepor">Repor</button></p>` : ''}
<div class="segs" role="group" aria-label="Prazo da projeção"><span>Prazo</span>${PRAZOS_ANOS.map((n) => `<button type="button" class="seg" id="pjN${n}" data-pjanos="${n}" aria-pressed="${n === vm.anos}">${n} anos</button>`).join('')}</div>
<div class="pctl">
<label class="slide"><span>Reforço mensal: <b class="n" id="pjRefL">${vm.refFmt} €</b></span><input type="range" id="pjRef" min="0" max="${vm.refMax}" step="50" value="${vm.ref}" aria-label="Reforço mensal em euros" aria-valuetext="${vm.refFmt} €"></label>
<label class="slide"><span>Ano em destaque: <b class="n">${esc(vm.anoLabel)}</b></span><input type="range" id="pjAno" min="1" max="${vm.anos}" step="1" value="${vm.ano}" aria-label="Ano em destaque" aria-valuetext="${esc(vm.anoLabel)}"></label>
</div>
<div class="evo pj">
<svg viewBox="0 0 640 282" width="100%" role="img" aria-label="Projeção a ${vm.anos} anos${vm.hasP && vm.hasF ? ' com três cenários' : ' no cenário base'}">
${c.grid.map((g) => `<line x1="60" y1="${g.y.toFixed(1)}" x2="630" y2="${g.y.toFixed(1)}" class="g"/>`).join('')}
<line x1="60" y1="250" x2="630" y2="250" class="ax"/>
${c.area ? `<path d="${c.area}" class="p-area"/>` : ''}
<line x1="${c.mx}" y1="14" x2="${c.mx}" y2="250" class="p-mk"/>
<path d="${c.pInv}" class="p-inv"/>${c.pMeta ? `<path d="${c.pMeta}" class="p-meta"/>` : ''}${c.pPru ? `<path d="${c.pPru}" class="p-pru"/>` : ''}${c.pFav ? `<path d="${c.pFav}" class="p-fav"/>` : ''}<path d="${c.pBase}" class="p-base"/>
${c.dots.map(([k, y]) => `<circle cx="${c.mx}" cy="${y.toFixed(1)}" r="${k === 'base' ? 6 : 5}" class="d-${k}"/>`).join('')}${c.meta ? `<circle cx="${c.meta.x.toFixed(1)}" cy="${c.meta.y.toFixed(1)}" r="8" class="d-meta"/>` : ''}
</svg>
<div class="axl" aria-hidden="true">${c.grid.map((g) => axLab(52, g.y, g.lab, 'r')).join('')}${c.xl.map((t, i) => axLab(t.x, 270, t.lab, 'c', i === c.xl.length - 2 ? 'opt' : t.x > 600 ? 'end' : '')).join('')}</div>
<div class="hots">${cols}</div>
</div>
<div class="legend"><span><i class="k-inv"></i>${esc(vm.partidaLab)}</span>${vm.metaLab ? `<span><i class="k-meta"></i>${esc(vm.metaLab)}</span>` : ''}${vm.hasP ? '<span><i class="k-pru"></i>prudente</span>' : ''}<span><i class="k-base"></i>base</span>${vm.hasF ? '<span><i class="k-fav"></i>favorável</span>' : ''}${vm.hasP && vm.hasF ? '<span><i class="k-area"></i>intervalo prudente a favorável</span>' : ''}</div>
${meta}
${M.ver}
${M.area}`;
}

export function renderProjEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
