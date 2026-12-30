// The Evolução tab: what went in and where it is, month by month. The CSV gives the account, the deposits and the
// cost of every buy and sale on any date, but no market price of the past. The refresh brings the monthly closes of
// each ETF (EODHD, about a year back on the free plan; refresh.js keeps them in this browser, so the history grows):
// a month whose every ETF held has its close is shown at market value, the others at cost, marked. (The "Carteira TR"
// tool drew its owner's statements of past values here; those are personal and stay out.) The interest bars are the
// tool's, unchanged. A month whose start and end are both known also says how much of its change was the user's money
// and how much was gained; the Resumo repeats the last one.
import { fmt, sg, dt, mLab, saldoAte, r2 } from './engine.js';
import { essencial, mais } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tone = (v) => (v >= 0 ? 'ok' : 'bad');
const sgp = (v, base) => (v >= 0 ? '+' : '') + fmt(base ? v / base * 100 : 0, 1) + '%';
const tip = (title, lines, note) => ({ title, lines, note: note || '' });

// Chart box, in SVG units.
const W = 640, H = 282, X0 = 60, X1 = 630, Y0 = 250, YT = 20;

const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const nextYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); };

// The cost of the securities held at the end of a date: buys less the cost of what was sold, by FIFO lots as in calc.
export function costAt(txs, ate) {
  const open = {};
  let cost = 0;
  txs.forEach((t) => {
    if (t.d > ate) return;
    if (t.t === 'B') { (open[t.isin] = open[t.isin] || []).push({ un: t.un, custo: t.amt }); cost += t.amt; return; }
    let q = t.un;
    (open[t.isin] || []).forEach((L) => {
      if (q <= 1e-9 || L.un <= 1e-9) return;
      const take = Math.min(q, L.un), c = L.custo * take / L.un;
      L.custo -= c; L.un -= take; q -= take; cost -= c;
    });
  });
  return r2(cost);
}

// The units of each ETF held at the end of a date.
export function unitsAt(txs, ate) {
  const un = {};
  txs.forEach((t) => { if (t.d <= ate) un[t.isin] = (un[t.isin] || 0) + (t.t === 'B' ? t.un : -t.un); });
  return un;
}

// The securities at market value at the end of a whole month: units held times the month's close. Null when an ETF
// held has no close for that month. F: { ISIN: { 'YYYY-MM': close } }.
export function mktAt(txs, ym, F) {
  const un = unitsAt(txs, lastDay(ym));
  let v = 0;
  for (const [isin, u] of Object.entries(un)) {
    if (u <= 1e-9) continue;
    const c = F && F[isin] ? F[isin][ym] : undefined;
    if (!(c > 0)) return null;
    v += u * c;
  }
  return r2(v);
}

export function evoVM(M, C, inst, F = null) {
  const f = fmt;
  const nm = M.nomes || {};
  const txs = C.tx; // already in FIFO order (calc)
  // Money put in, as the Resumo counts it: every movement of the account except interest and dividends.
  const trf = M.mov.filter((m) => m.t !== 'JUR' && m.t !== 'DIV').map((m) => [m.d, m.v, m.t]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dates = M.mov.map((m) => m.d).concat(M.tx.map((t) => t.d)).sort();
  const REF = C.ref;
  const first = (dates[0] || REF).slice(0, 7);
  const depAt = (d) => { let c = 0; trf.forEach((t) => { if (t[0] <= d) c += t[1]; }); return r2(c); };

  // Months, from the first movement to the reference date; the last one ends on that date.
  const months = [];
  for (let ym = first; ym <= REF.slice(0, 7); ym = nextYm(ym)) months.push(ym);
  let ant = { tot: 0, dep: 0, g: 0 }, fim = null; // the month before, when its total is exact; the last exact one
  const rows = months.map((ym) => {
    const end = ym === REF.slice(0, 7) ? REF : lastDay(ym);
    const dep = depAt(end), cost = costAt(txs, end), din = saldoAte(M, end), inM = (d) => d.slice(0, 7) === ym;
    // Market value only for a whole month (the last row ends on the last movement) with a close for every ETF held.
    const mk = end === lastDay(ym) && cost > 0.005 ? mktAt(txs, ym, F) : null;
    const tit = mk === null ? cost : mk, base = mk === null ? (cost > 0.005 ? 'custo' : '') : 'mercado';
    let depM = 0, buyM = 0, sellM = 0, jurM = 0, outM = 0;
    M.mov.forEach((m) => { if (!inM(m.d)) return; if (m.t === 'JUR') jurM += m.v; else if (m.t === 'DIV') outM += m.v; else depM += m.v; });
    M.tx.forEach((t) => { if (!inM(t.d)) return; if (t.t === 'B') buyM += t.amt; else sellM += t.amt - (t.fee || 0); });
    const l = [['Depósitos líquidos no mês', sg(depM) + ' €', depM ? tone(depM) : null], ['Compras no mês', f(buyM, 2) + ' €']];
    if (sellM) l.push(['Vendas no mês (líquidas)', f(sellM, 2) + ' €']);
    if (jurM) l.push(['Juros no mês', f(jurM, 2) + ' €']);
    if (outM) l.push(['Dividendos no mês', sg(outM) + ' €']);
    // The total is exact at market value, or with no securities held at the end of a whole month. The gain is what the
    // total changed less the money put in, and only between two exact ends: a month at cost has no gain to compare.
    const exato = base === 'mercado' || (end === lastDay(ym) && !Object.values(unitsAt(txs, end)).some((u) => u > 1e-9));
    const cur = { end, tot: r2(tit + din), dep, g: r2(tit + din - dep) }, mes = exato && ant ? { total: r2(cur.tot - ant.tot), put: r2(dep - ant.dep), gain: r2(cur.g - ant.g), jur: r2(jurM), div: r2(outM) } : null;
    if (mes) {
      mes.mkt = r2(mes.gain - mes.jur - mes.div);
      l.push(['Do mercado, com custos de ordem', sg(mes.mkt) + ' €', tone(mes.mkt)], ['Ganho do mês', sg(mes.gain) + ' €', tone(mes.gain)]);
    }
    ant = exato ? cur : null;
    if (exato) fim = { ...cur, mes, ym };
    if (base === 'mercado') {
      l.push(['Títulos ao custo', f(cost, 2) + ' €'], ['Títulos a valor de mercado', f(mk, 2) + ' €', tone(mk - cost)]);
      l.push(['Total face aos depósitos', sg(tit + din - dep) + ' €', tone(tit + din - dep)]);
    } else l.push(['Total a custo face aos depósitos', sg(tit + din - dep) + ' €', tone(tit + din - dep)]);
    const note = base === 'custo' ? (end === lastDay(ym) ? 'Títulos ao custo de compra: falta o fecho deste mês de algum ' + (C.temAcoes ? 'título.' : 'ETF.') : 'Títulos ao custo de compra: o mês ainda não fechou.') : '';
    return { ym, end, lab: ym === REF.slice(0, 7) ? 'até ' + dt(REF) : mLab(ym + '-01'), dep, tit, din, tot: r2(tit + din), base, g: r2(tit + din - dep), mes,
      tip: tip(mLab(ym + '-01') + (ym === REF.slice(0, 7) ? ', até ' + dt(REF) : ''), l.map((q) => q.filter((v) => v !== null)), note) };
  });

  // Axis: from the first month to the month after the reference date.
  const t0 = Date.UTC(+first.slice(0, 4), +first.slice(5, 7) - 1, 1);
  const rN = nextYm(REF.slice(0, 7)), t1 = Date.UTC(+rN.slice(0, 4), +rN.slice(5, 7) - 1, 1);
  const tx = (iso) => { const p = iso.split('-'); return X0 + (Date.UTC(+p[0], +p[1] - 1, +p[2]) - t0) / (t1 - t0) * (X1 - X0); };
  let hi = 0, cum = 0;
  trf.forEach((t) => { cum += t[1]; hi = Math.max(hi, cum); });
  rows.forEach((r) => { hi = Math.max(hi, r.tit, r.base === 'mercado' ? r.tot : 0); });
  hi = Math.max(hi, C.T);
  const step = hi <= 3000 ? 1000 : hi <= 15000 ? 5000 : hi <= 45000 ? 15000 : Math.ceil(hi / 3 / 15000) * 15000;
  const ymax = Math.max(step * 3, Math.ceil(hi / step) * step);
  const ty = (v) => Y0 - v / ymax * (Y0 - YT);
  const k = (v) => (v >= 1000 ? f(v / 1000, v % 1000 ? 1 : 0) + ' mil' : f(v));

  cum = 0;
  let pDep = `M${X0} ${Y0}`;
  trf.forEach((t) => { cum += t[1]; pDep += ` H${tx(t[0]).toFixed(1)} V${ty(cum).toFixed(1)}`; });
  pDep += ` H${tx(REF).toFixed(1)}`;
  // Securities at cost: a step at every buy or sale.
  const tDays = [...new Set(txs.map((t) => t.d))];
  let pCost = `M${X0} ${Y0}`;
  tDays.forEach((d) => { pCost += ` H${tx(d).toFixed(1)} V${ty(costAt(txs, d)).toFixed(1)}`; });
  pCost += ` H${tx(REF).toFixed(1)}`;
  // Wealth at market value at the end of each month that has every close, then today: a line, broken where a month
  // is missing.
  const mrows = rows.filter((r) => r.base === 'mercado');
  let pMkt = '', prev = null;
  rows.forEach((r) => {
    if (r.base !== 'mercado') { prev = null; return; }
    const x = tx(r.end).toFixed(1), y = ty(r.tot).toFixed(1);
    pMkt += (prev ? ` L${x} ${y}` : ` M${x} ${y}`);
    prev = r;
  });
  // On to today's point when the last whole month is at market value.
  const lastWhole = rows.filter((r) => r.end === lastDay(r.ym)).at(-1);
  if (mrows.length && mrows.at(-1) === lastWhole) pMkt += ` L${tx(REF).toFixed(1)} ${ty(C.T).toFixed(1)}`;
  const mDots = mrows.map((r) => ({ x: tx(r.end), y: ty(r.tot) }));

  // Month ticks: about six, on January and July when the span is long.
  const span = months.length;
  const every = span <= 8 ? 1 : span <= 15 ? 3 : span <= 30 ? 6 : 12;
  const xt = months.filter((ym) => (+ym.slice(5, 7) - 1) % every === 0).map((ym) => ({ x: tx(ym + '-01'), lab: mLab(ym + '-01') }));

  const hp = (x, y, sz, t) => ({ l: x / W * 100, t: y / H * 100, s: sz, tip: t });
  const hot = [];
  // Deposit steps: one point a day, at the top corner of the step.
  const dDia = {}, dOrd = [];
  trf.forEach((t) => { if (!dDia[t[0]]) { dDia[t[0]] = []; dOrd.push(t[0]); } dDia[t[0]].push(t); });
  let cumH = 0;
  dOrd.forEach((d) => {
    const vs = dDia[d];
    cumH += vs.reduce((a, t) => a + t[1], 0);
    // Other movements of the account (a card payment, a refund) count as money put in or taken out, under their own name.
    const l = vs.map(([, v, t]) => [t === 'DEP' ? 'Depósito' : t === 'LEV' ? 'Levantamento' : 'Outro movimento da conta', (v < 0 ? '-' : '+') + f(Math.abs(v), 2) + ' €', v < 0 ? 'bad' : 'ok']);
    l.push(['Depósitos líquidos acumulados', f(cumH, 2) + ' €']);
    hot.push(hp(tx(d), ty(cumH), 16, tip(dt(d), l, '')));
  });
  // Buy dates: one point a day, on the axis, in the colour of the class.
  const bDia = {}, bOrd = [];
  txs.forEach((t) => { if (t.t !== 'B') return; if (!bDia[t.d]) { bDia[t.d] = []; bOrd.push(t.d); } bDia[t.d].push(t); });
  const buys = bOrd.map((d) => {
    let tot = 0;
    const l = bDia[d].map((t) => { tot += t.amt; return [inst(t.isin, nm[t.isin]).tk + ', ' + f(t.un, 4) + ' un.', f(t.amt, 2) + ' €']; });
    if (bDia[d].length > 1) l.push(['Total', f(tot, 2) + ' €']);
    const eq = bDia[d].some((t) => { const p = C.posBy[t.isin]; return (p ? p.classe : inst(t.isin, nm[t.isin]).classe) === 'Ações'; });
    hot.push(hp(tx(d), Y0, 16, tip('Compras de ' + dt(d), l, '')));
    return { x: tx(d), eq };
  });
  // Today, at market value: on top of everything.
  const depNow = depAt(REF), g = C.T - depNow;
  // The gain since the last exact month end, only with every price newer than it.
  const desde = fim && C.pos.length && C.pos.every((p) => p.pd > fim.end) ? { d: fim.end, gain: r2(g - fim.g) } : null;
  const hoje = tip(dt(REF), [['Património total', f(C.T, 2) + ' €'], ['ETF / títulos', f(C.AC + C.DV, 2) + ' €'], ['Dinheiro', f(C.CASH, 2) + ' €'], ['Depósitos líquidos até à data', f(depNow, 2) + ' €'], ['Ganho face aos depósitos', sg(g) + ' € (' + sgp(g, depNow) + ')', tone(g)]],
    'Valor de mercado aos preços em uso (página Dados).');
  const now = { x: tx(REF), y: ty(C.T), lab: f(C.T) + ' €' };
  mrows.forEach((r) => hot.push(hp(tx(r.end), ty(r.tot), 14, tip('Fim de ' + mLab(r.ym + '-01'), [['Património a valor de mercado', f(r.tot, 2) + ' €'], ['Depósitos líquidos até à data', f(r.dep, 2) + ' €'], ['Ganho face aos depósitos', sg(r.g) + ' € (' + sgp(r.g, r.dep) + ')', tone(r.g)]], ''))));
  hot.push(hp(now.x, now.y, 26, hoje));

  // Monthly interest.
  const jm = C.jurMes;
  let jMax = 0, jMin = null, jCum = 0;
  jm.forEach((j) => { if (j.v > jMax) jMax = j.v; if (jMin === null || j.v < jMin.v) jMin = j; });
  const juros = jm.map((j, i) => {
    jCum += j.v;
    return { lab: j.lab, h: jMax ? j.v / jMax * 100 : 0, alt: i % 2 === 1,
      tip: tip('Juros creditados em ' + j.lab, [['Juro creditado', f(j.v, 2) + ' €'], ['Acumulado desde ' + jm[0].lab, f(jCum, 2) + ' €'], i ? ['Face a ' + jm[i - 1].lab, sg(j.v - jm[i - 1].v) + ' €', tone(j.v - jm[i - 1].v)] : ['Face ao mês anterior', 'n/d']],
        j === jMin ? 'Mês com o juro mais baixo.' : j.v === jMax ? 'Mês com o juro mais alto.' : '') };
  });
  const jl = (j) => (j ? j.lab + ' (' + f(j.v, 2) + ' €)' : '');

  // Since when the months are at market value, and what is still at cost.
  const custo = rows.filter((r) => r.base === 'custo' && r.end === lastDay(r.ym));
  const mercado = mrows.length ? 'Os meses de ' + mLab(mrows[0].ym + '-01') + ' a ' + mLab(mrows.at(-1).ym + '-01') + ' aparecem a valor de mercado' + (custo.length ? '; ' + (custo.length === 1 ? 'o outro aparece' : 'os outros ' + custo.length + ' aparecem') + ' ao custo de compra.' : '.') : '';
  return {
    temAcoes: C.temAcoes, pDep, pCost, pMkt: pMkt.trim(), mDots, mercado, buys, now, hot, xt, yl: [1, 2, 3].map((i) => ({ y: ty(ymax * i / 3), lab: k(ymax * i / 3) })),
    hojeRow: { dep: depNow, tit: r2(C.AC + C.DV), din: C.CASH, tot: C.T, g: r2(g), base: 'mercado', desde, tip: hoje },
    temMes: rows.some((r) => r.mes && r.base === 'mercado'), mes: mesNota(lastWhole, fim, desde), mesGanho: lastWhole && lastWhole.base === 'mercado' && lastWhole.mes ? sg(lastWhole.mes.gain) + ' €' : '',
    rows: rows.slice().reverse(),
    // The conclusion, and the rest of what resumo says.
    frase: { tone: '', t: 'A carteira vale ' + f(C.T, 2) + ' €' + (depNow <= 0 ? ', e já tiraste dela tanto ou mais do que depositaste.' : Math.abs(g) < 0.005 ? ', o mesmo que depositaste.' : ', ' + f(Math.abs(g), 2) + ' € ' + (g > 0 ? 'mais' : 'menos') + ' do que depositaste (' + sgp(g, depNow) + ').') },
    desde: 'Depósitos líquidos desde ' + mLab(first + '-01') + ': ' + f(depNow, 2) + ' €.' + (depNow > 0 && C.tir !== null ? ' Contando a data de cada depósito, a carteira rendeu ' + sgp(C.tir, 1) + ' por ano (TIR).' : ''),
    resumo: 'Depositaste ' + f(depNow, 2) + ' € (líquidos) desde ' + mLab(first + '-01') + '; hoje a carteira vale ' + f(C.T, 2) + ' €, ' + sg(g) + ' €' + (depNow > 0 ? ' (' + sgp(g, depNow) + ')' : '') + ' face aos depósitos.' +
      (depNow > 0 && C.tir !== null ? ' Contando a data de cada depósito, rendeu ' + sgp(C.tir, 1) + ' por ano (TIR).' : ''),
    juros, jurTot: 'Total ' + f(C.jur, 2) + ' €', jurL1: jl(jm[0]), jurL2: jl(jMin), jurL3: jl(jm[jm.length - 1]),
  };
}

const eur = (v) => fmt(v, 2) + ' €';

// The note of the Resumo: the last whole month, when its gain is known, and the gain since then. '' with neither.
function mesNota(ultimo, fim, desde) {
  const m = ultimo && ultimo.base === 'mercado' ? ultimo.mes : null, out = [];
  if (m) {
    const partes = [m.put ? 'depósitos líquidos de ' + sg(m.put) + ' €' : 'sem depósitos', m.jur ? 'juros de ' + sg(m.jur) + ' €' : '', m.div ? 'dividendos de ' + sg(m.div) + ' €' : '', 'mercado de ' + sg(m.mkt) + ' €'].filter(Boolean);
    out.push('Em ' + mLab(ultimo.ym + '-01') + ' a carteira ' + (m.total < 0 ? 'desceu ' : 'subiu ') + eur(Math.abs(m.total)) + ': ' + partes.slice(0, -1).join(', ') + ' e ' + partes.at(-1) + '. O ganho do mês foi de ' + sg(m.gain) + ' €.');
  }
  if (desde && ultimo && fim.ym === ultimo.ym) out.push('Desde ' + dt(desde.d) + ', o ganho é de ' + sg(desde.gain) + ' €.');
  return out.join(' ');
}

// The chart's words in HTML over the SVG, placed in SVG units: the SVG scales with the column, so text inside it would
// shrink with it (to about 5 px on a phone), while these keep a readable size (CSS, .axl). x: the anchor in SVG units;
// at: 'r' ends the label there, 'c' centres it. A shared helper of Evolução and Projeção.
export const axLab = (x, y, lab, at, cls = '') => `<span class="${at === 'r' ? 'ly' : 'lx'}${cls ? ' ' + cls : ''}" style="${at === 'r' ? `right:${((W - x) / W * 100).toFixed(3)}%` : `left:${(x / W * 100).toFixed(3)}%`};top:${(y / H * 100).toFixed(3)}%">${esc(lab)}</span>`;

// indice: the card of the comparison with one world ETF, already drawn (indice.js).
export function renderEvo(el, vm, indice = '') {
  // The small points (deposits, buys, month ends) are 14 to 16 px and close together: on a phone they overlap and
  // cannot be told apart, so a narrow chart leaves them out (CSS, .hot.sm) and keeps today's; the table under it has
  // each month.
  const hot = vm.hot.map((h) => `<button type="button" class="hot${h.s < 20 ? ' sm' : ''}" style="left:${h.l.toFixed(3)}%;top:${h.t.toFixed(3)}%;width:${h.s}px;height:${h.s}px" data-tip="${esc(JSON.stringify(h.tip))}" aria-label="${esc(h.tip.title + ': ' + h.tip.lines.map((q) => q[0] + ' ' + q[1]).join('; '))}"></button>`).join('');
  const buys = vm.buys.map((b) => `<circle cx="${b.x.toFixed(1)}" cy="${Y0}" r="4.5" class="${b.eq ? 'b-eq' : 'b-def'}"/>`).join('');
  const grid = vm.yl.map((g) => `<line x1="${X0}" y1="${g.y.toFixed(1)}" x2="${X1}" y2="${g.y.toFixed(1)}" class="g"/>`).join('');
  const lx = Math.min(vm.now.x, X1 - 4);
  const labs = vm.yl.map((g) => axLab(X0 - 8, g.y, g.lab, 'r')).join('')
    + vm.xt.map((t, i) => axLab(t.x, H - 12, t.lab, 'c', i % 2 ? 'opt' : '')).join('')
    + axLab(lx, vm.now.y - 12, vm.now.lab, 'r', 'nowl');
  const mk = vm.mDots.length > 0;
  // The month's gain; in today's row, the gain since the last month end; n/d where a month end is not known.
  const ganho = (r) => { const x = r.mes || r.desde; return x ? `<td class="r ${x.gain >= 0 ? 'up' : 'down'}" data-l="Ganho do mês">${r.desde ? `<span class="acusto">desde ${dt(r.desde.d).slice(0, 5)}</span> ` : ''}${sg(x.gain)} €</td>` : '<td class="r muted" data-l="Ganho do mês">n/d</td>'; };
  const row = (r, cls = '') => `<tr class="${cls}"${tipAttr(r.tip)}><td data-l="Mês">${esc(r.lab)}</td><td class="r" data-l="Depósitos líquidos">${eur(r.dep)}</td><td class="r" data-l="${r.base === 'mercado' ? 'Títulos, a valor de mercado' : 'Títulos, a custo'}">${r.base === 'custo' && mk ? '<span class="acusto">a custo</span> ' : ''}${eur(r.tit)}</td><td class="r" data-l="Dinheiro">${eur(r.din)}</td><td class="r" data-l="${cls ? 'Património' : r.base === 'mercado' ? 'Total' : 'Total a custo'}"><b>${eur(r.tot)}</b></td>${mk ? `<td class="r ${r.base === 'custo' ? 'muted' : r.g >= 0 ? 'up' : 'down'}" data-l="${r.base === 'custo' ? 'Face aos depósitos, a custo' : 'Face aos depósitos'}">${sg(r.g)} €</td>` : ''}${vm.temMes ? ganho(r) : ''}</tr>`;
  const bars = vm.juros.map((j) => `<div class="jb"${tipAttr(j.tip)} aria-label="${esc(j.lab)}"><i class="${j.alt ? 'alt' : ''}" style="height:${j.h.toFixed(1)}%"></i></div>`).join('');
  const M = mais('evolucao', [
    { id: 'meses', t: 'Mês a mês, em tabela', v: vm.rows.length + (vm.rows.length === 1 ? ' mês' : ' meses'), html: `<div class="htbl"><table class="n evt"><thead><tr><th>Mês</th><th class="r">Depósitos líquidos</th><th class="r">Títulos</th><th class="r">Dinheiro</th><th class="r">Total</th>${mk ? '<th class="r">Face aos depósitos</th>' : ''}${vm.temMes ? '<th class="r">Ganho do mês</th>' : ''}</tr></thead>
<tbody>${row({ ...vm.hojeRow, lab: 'Hoje, a valor de mercado' }, 'today')}${vm.rows.map((r) => row(r)).join('')}</tbody></table></div>
<p class="fine"><span class="soecra">Passa o rato ou o foco por uma linha para ver o que entrou e saiu.</span>${vm.temMes ? ' O ganho do mês fica «n/d» quando o fim desse mês ou o do anterior não está a valor de mercado.' : ''}</p>` },
    { id: 'mundial', t: 'Face a um só ETF mundial', v: 'simulação', html: indice },
    vm.juros.length && { id: 'juros', t: 'Juros mensais creditados na conta', v: vm.jurTot, html: `<div class="jbars">${bars}</div>
<div class="jl"><span>${esc(vm.jurL1)}</span><span>mín.: ${esc(vm.jurL2)}</span><span>${esc(vm.jurL3)}</span></div>` },
  ]);
  el.innerHTML = `${essencial(vm.frase, `<p class="hint">${esc(vm.desde)}</p>${vm.mes ? `<p class="hint">${esc(vm.mes)}</p>` : ''}`)}
<section class="hcard first"><div class="hh"><h2>${mk ? 'Depósitos, custo e valor de mercado, mês a mês' : 'Depósitos e títulos ao custo, mês a mês'}</h2></div>
<div class="evo">
<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Depósitos acumulados e títulos ao custo em degraus, datas de compra e o património de hoje">
${grid}<line x1="${X0}" y1="${Y0}" x2="${X1}" y2="${Y0}" class="ax"/>
<path d="${vm.pDep}" class="l-dep"/><path d="${vm.pCost}" class="l-cost"/>${vm.pMkt ? `<path d="${vm.pMkt}" class="l-mkt"/>` : ''}${vm.mDots.map((d) => `<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="3.2" class="m-dot"/>`).join('')}
${buys}
<circle cx="${vm.now.x.toFixed(1)}" cy="${vm.now.y.toFixed(1)}" r="8" class="now"/>
</svg>
<div class="axl" aria-hidden="true">${labs}</div>
<div class="hots">${hot}</div>
</div>
<div class="legend"><span><i class="k-dep"></i>depósitos acumulados (líquidos)</span><span><i class="k-cost"></i>títulos ao custo de compra</span><span><i class="k-eq"></i>compras de ações</span><span><i class="k-def"></i>compras do defensivo</span>${mk ? '<span><i class="k-mkt"></i>património a valor de mercado, no fim de cada mês</span>' : ''}<span><i class="k-now"></i>património hoje, a valor de mercado</span></div>
<p class="fine">${mk ? esc(vm.mercado) + ' <span class="soecra">O botão de atualizar traz os fechos que faltam, até um ano para trás; os que já vieram ficam neste navegador.</span>' : 'O passado aparece ao custo de compra e só hoje a valor de mercado. <span class="soecra">O botão de atualizar traz os fechos mensais de cada ' + (vm.temAcoes ? 'título' : 'ETF') + ', até um ano para trás.</span>'}</p>
</section>
${M.ver}
${M.area}`;
}

export function renderEvoEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
