// The Evolução tab: what went in and where it is, month by month, from the movements of the import only. The CSV
// gives the account, the deposits and the cost of every buy and sale on any date, but no market price of the past, so
// the past is shown at cost and only today at market value. (The "Carteira TR" tool drew its owner's statements of
// past values here; those are personal and stay out.) The interest bars are the tool's, unchanged.
import { fmt, sg, dt, mLab, saldoAte, r2 } from './engine.js';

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
function costAt(txs, ate) {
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

export function evoVM(M, C, inst) {
  const f = fmt;
  const nm = M.nomes || {};
  const txs = C.tx; // already in FIFO order (calc)
  // Money put in, as the Resumo counts it: every movement of the account except interest and dividends.
  const trf = M.mov.filter((m) => m.t !== 'JUR' && m.t !== 'DIV').map((m) => [m.d, m.v]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dates = M.mov.map((m) => m.d).concat(M.tx.map((t) => t.d)).sort();
  const REF = C.ref;
  const first = (dates[0] || REF).slice(0, 7);
  const depAt = (d) => { let c = 0; trf.forEach((t) => { if (t[0] <= d) c += t[1]; }); return r2(c); };

  // Months, from the first movement to the reference date; the last one ends on that date.
  const months = [];
  for (let ym = first; ym <= REF.slice(0, 7); ym = nextYm(ym)) months.push(ym);
  const rows = months.map((ym) => {
    const end = ym === REF.slice(0, 7) ? REF : lastDay(ym);
    const dep = depAt(end), tit = costAt(txs, end), din = saldoAte(M, end), inM = (d) => d.slice(0, 7) === ym;
    let depM = 0, buyM = 0, sellM = 0, jurM = 0, outM = 0;
    M.mov.forEach((m) => { if (!inM(m.d)) return; if (m.t === 'JUR') jurM += m.v; else if (m.t === 'DIV') outM += m.v; else depM += m.v; });
    M.tx.forEach((t) => { if (!inM(t.d)) return; if (t.t === 'B') buyM += t.amt; else sellM += t.amt - (t.fee || 0); });
    const l = [['Depósitos líquidos no mês', sg(depM) + ' €', depM ? tone(depM) : null], ['Compras no mês', f(buyM, 2) + ' €']];
    if (sellM) l.push(['Vendas no mês (líquidas)', f(sellM, 2) + ' €']);
    if (jurM) l.push(['Juros no mês', f(jurM, 2) + ' €']);
    if (outM) l.push(['Dividendos no mês', sg(outM) + ' €']);
    l.push(['Total a custo face aos depósitos', sg(tit + din - dep) + ' €', tone(tit + din - dep)]);
    return { ym, end, lab: ym === REF.slice(0, 7) ? 'até ' + dt(REF) : mLab(ym + '-01'), dep, tit, din, tot: r2(tit + din),
      tip: tip(mLab(ym + '-01') + (ym === REF.slice(0, 7) ? ', até ' + dt(REF) : ''), l.map((q) => q.filter((v) => v !== null)), 'Títulos ao custo de compra, com custos de ordem; o CSV não tem preços de mercado de datas passadas.') };
  });

  // Axis: from the first month to the month after the reference date.
  const t0 = Date.UTC(+first.slice(0, 4), +first.slice(5, 7) - 1, 1);
  const rN = nextYm(REF.slice(0, 7)), t1 = Date.UTC(+rN.slice(0, 4), +rN.slice(5, 7) - 1, 1);
  const tx = (iso) => { const p = iso.split('-'); return X0 + (Date.UTC(+p[0], +p[1] - 1, +p[2]) - t0) / (t1 - t0) * (X1 - X0); };
  let hi = 0, cum = 0;
  trf.forEach((t) => { cum += t[1]; hi = Math.max(hi, cum); });
  rows.forEach((r) => { hi = Math.max(hi, r.tit); });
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

  // Month ticks: about six, on January and July when the span is long.
  const span = months.length;
  const every = span <= 8 ? 1 : span <= 15 ? 3 : span <= 30 ? 6 : 12;
  const xt = months.filter((ym) => (+ym.slice(5, 7) - 1) % every === 0).map((ym) => ({ x: tx(ym + '-01'), lab: mLab(ym + '-01') }));

  const hp = (x, y, sz, t) => ({ l: x / W * 100, t: y / H * 100, s: sz, tip: t });
  const hot = [];
  // Deposit steps: one point a day, at the top corner of the step.
  const dDia = {}, dOrd = [];
  trf.forEach((t) => { if (!dDia[t[0]]) { dDia[t[0]] = []; dOrd.push(t[0]); } dDia[t[0]].push(t[1]); });
  let cumH = 0;
  dOrd.forEach((d) => {
    const vs = dDia[d];
    cumH += vs.reduce((a, b) => a + b, 0);
    const l = vs.map((v) => [v < 0 ? 'Levantamento' : 'Depósito', (v < 0 ? '-' : '+') + f(Math.abs(v), 2) + ' €', v < 0 ? 'bad' : 'ok']);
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
    hot.push(hp(tx(d), Y0, 16, tip('Compras de ' + dt(d), l, 'Valores com custos de ordem.')));
    return { x: tx(d), eq };
  });
  // Today, at market value: on top of everything.
  const depNow = depAt(REF), g = C.T - depNow;
  const hoje = tip(dt(REF), [['Património total', f(C.T, 2) + ' €'], ['ETF / títulos', f(C.AC + C.DV, 2) + ' €'], ['Dinheiro', f(C.CASH, 2) + ' €'], ['Depósitos líquidos até à data', f(depNow, 2) + ' €'], ['Ganho face aos depósitos', sg(g) + ' € (' + sgp(g, depNow) + ')', tone(g)]],
    'Valor de mercado aos preços em uso (página Dados).');
  const now = { x: tx(REF), y: ty(C.T), lab: f(C.T) + ' €' };
  hot.push(hp(now.x, now.y, 26, hoje));

  // Monthly interest.
  const jm = C.jurMes;
  let jMax = 0, jMin = null, jCum = 0;
  jm.forEach((j) => { if (j.v > jMax) jMax = j.v; if (jMin === null || j.v < jMin.v) jMin = j; });
  const juros = jm.map((j, i) => {
    jCum += j.v;
    return { lab: j.lab, h: jMax ? j.v / jMax * 100 : 0, alt: i % 2 === 1,
      tip: tip('Juros creditados em ' + j.lab, [['Juro creditado', f(j.v, 2) + ' €'], ['Acumulado desde ' + jm[0].lab, f(jCum, 2) + ' €'], i ? ['Face ao mês anterior', sg(j.v - jm[i - 1].v) + ' €', tone(j.v - jm[i - 1].v)] : ['Face ao mês anterior', 'n/d']],
        j === jMin ? 'Mês com o juro mais baixo.' : j.v === jMax ? 'Mês com o juro mais alto.' : '') };
  });
  const jl = (j) => (j ? j.lab + ' (' + f(j.v, 2) + ' €)' : '');

  return {
    pDep, pCost, buys, now, hot, xt, yl: [1, 2, 3].map((i) => ({ y: ty(ymax * i / 3), lab: k(ymax * i / 3) })),
    hojeRow: { dep: depNow, tit: r2(C.AC + C.DV), din: C.CASH, tot: C.T, tip: hoje },
    rows: rows.slice().reverse(),
    resumo: 'Depositaste ' + f(depNow, 2) + ' € (líquidos) desde ' + mLab(first + '-01') + '; hoje a carteira vale ' + f(C.T, 2) + ' €, ' + sg(g) + ' € (' + sgp(g, depNow) + ') face aos depósitos.',
    juros, jurTot: 'Total ' + f(C.jur, 2) + ' €', jurL1: jl(jm[0]), jurL2: jl(jMin), jurL3: jl(jm[jm.length - 1]),
  };
}

const eur = (v) => fmt(v, 2) + ' €';

export function renderEvo(el, vm) {
  const hot = vm.hot.map((h) => `<button type="button" class="hot" style="left:${h.l.toFixed(3)}%;top:${h.t.toFixed(3)}%;width:${h.s}px;height:${h.s}px" data-tip="${esc(JSON.stringify(h.tip))}" aria-label="${esc(h.tip.title + ': ' + h.tip.lines.map((q) => q[0] + ' ' + q[1]).join('; '))}"></button>`).join('');
  const buys = vm.buys.map((b) => `<circle cx="${b.x.toFixed(1)}" cy="${Y0}" r="4.5" class="${b.eq ? 'b-eq' : 'b-def'}"/>`).join('');
  const grid = vm.yl.map((g) => `<line x1="${X0}" y1="${g.y.toFixed(1)}" x2="${X1}" y2="${g.y.toFixed(1)}" class="g"/><text x="${X0 - 8}" y="${(g.y + 4).toFixed(1)}" text-anchor="end">${esc(g.lab)}</text>`).join('');
  const xt = vm.xt.map((t) => `<text x="${t.x.toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(t.lab)}</text>`).join('');
  const lx = Math.min(vm.now.x, X1 - 4);
  const row = (r, cls = '') => `<tr class="${cls}"${tipAttr(r.tip)}><td data-l="Mês">${esc(r.lab)}</td><td class="r" data-l="Depósitos líquidos">${eur(r.dep)}</td><td class="r" data-l="${cls ? 'Títulos, a valor de mercado' : 'Títulos, a custo'}">${eur(r.tit)}</td><td class="r" data-l="Dinheiro">${eur(r.din)}</td><td class="r" data-l="${cls ? 'Património' : 'Total a custo'}"><b>${eur(r.tot)}</b></td></tr>`;
  const bars = vm.juros.map((j) => `<div class="jb"${tipAttr(j.tip)} aria-label="${esc(j.lab)}"><i class="${j.alt ? 'alt' : ''}" style="height:${j.h.toFixed(1)}%"></i></div>`).join('');
  el.innerHTML = `
<p class="lede">${esc(vm.resumo)}</p>
<section class="hcard first"><div class="hh"><h3>Depósitos e títulos ao custo, mês a mês</h3></div>
<div class="evo">
<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Depósitos acumulados e títulos ao custo em degraus, datas de compra e o património de hoje">
${grid}<line x1="${X0}" y1="${Y0}" x2="${X1}" y2="${Y0}" class="ax"/>${xt}
<path d="${vm.pDep}" class="l-dep"/><path d="${vm.pCost}" class="l-cost"/>
${buys}
<circle cx="${vm.now.x.toFixed(1)}" cy="${vm.now.y.toFixed(1)}" r="8" class="now"/>
<text x="${lx.toFixed(1)}" y="${(vm.now.y - 14).toFixed(1)}" text-anchor="end" class="nowl">${esc(vm.now.lab)}</text>
</svg>
<div class="hots">${hot}</div>
</div>
<div class="legend"><span><i class="k-dep"></i>depósitos acumulados (líquidos)</span><span><i class="k-cost"></i>títulos ao custo de compra</span><span><i class="k-eq"></i>compras de ações</span><span><i class="k-def"></i>compras do defensivo</span><span><i class="k-now"></i>património hoje, a valor de mercado</span></div>
<p class="fine">O CSV da Trade Republic tem o custo de cada compra e venda, mas não preços de mercado de datas passadas: o passado aparece ao custo e só hoje a valor de mercado.</p>
</section>
<section class="hcard"><div class="hh"><h3>Mês a mês</h3></div>
<div class="htbl"><table class="n evt"><thead><tr><th>Mês</th><th class="r">Depósitos líquidos</th><th class="r">Títulos</th><th class="r">Dinheiro</th><th class="r">Total</th></tr></thead>
<tbody>${row({ ...vm.hojeRow, lab: 'Hoje, a valor de mercado' }, 'today')}${vm.rows.map((r) => row(r)).join('')}</tbody></table></div>
<p class="fine">Hoje: títulos a valor de mercado. Nos meses: títulos ao custo, no fim de cada mês; passa o rato ou o foco por uma linha para ver o que entrou e saiu.</p>
</section>
${vm.juros.length ? `<section class="hcard"><div class="hh"><h3>Juros mensais creditados na conta</h3><span class="state ok">${esc(vm.jurTot)}</span></div>
<div class="jbars">${bars}</div>
<div class="jl"><span>${esc(vm.jurL1)}</span><span>mín.: ${esc(vm.jurL2)}</span><span>${esc(vm.jurL3)}</span></div></section>` : ''}`;
}

export function renderEvoEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o Transaction export da Trade Republic (CSV) na página Dados.</p></div>';
}
