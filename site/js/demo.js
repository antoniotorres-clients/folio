// The demo: a fictional portfolio of a person who does not exist, in the same shape as a CSV import (engine.js).
// Dates count back from today, so the demo never looks out of date: about two years of buys, deposits and interest,
// and a savings plan that started two months before the last movement. At today's fictional prices the total is
// 39.867,00 €: shares 24.801,00 €, defensive 8.766,00 €, account 6.300,00 €.
import { DEMO } from './settings.js';
import { addM, addY, isoToday } from './engine.js';

const SXR8 = 'IE00B5BMR087', VWCE = 'IE00BK5BQT80', IWDA = 'IE00B4L5Y983', XEON = 'LU0290358497';
const SRC = 'preço fictício da demonstração';

export function demoModel(now = new Date()) {
  const today = isoToday(now);
  const ref = addY(today, 0, -2);
  const back = (n) => addM(today, -n);
  const firstOf = (iso, m) => addM(iso.slice(0, 8) + '01', m);
  const tx = [], mov = [];
  const buy = (d, isin, un, amt) => tx.push({ d, t: 'B', isin, un, amt, fee: 1, tax: 0 });
  const dep = (d, v) => mov.push({ d, t: v < 0 ? 'LEV' : 'DEP', v });

  // [months back, deposit, ISIN, units, total cost with the order's cost]
  [
    [26, 6000, SXR8, 5, 2400], [24, 3000, VWCE, 20, 2400], [22, 3000, IWDA, 30, 2800], [20, 3000, SXR8, 4, 2200],
    [18, 4000, XEON, 21.505025, 3050], [16, 3000, IWDA, 25, 2500], [14, 3000, SXR8, 3.5, 2400], [12, 3000, VWCE, 20, 2700],
    [10, 1000], [9, 2000, IWDA, 15, 1700], [8, 3500, XEON, 22, 3150], [6, -3400], [4, 3000, VWCE, 20, 2900],
  ].forEach(([n, v, isin, un, amt]) => { const d = back(n); dep(d, v); if (isin) buy(d, isin, un, amt); });

  // The plan: 800 € a month into the defensive ETF, from the first day of each of the last three months.
  const inicio = firstOf(ref, -2);
  [[0, 5.517241], [1, 5.498282], [2, 5.479452]].forEach(([k, un]) => { const d = firstOf(ref, k - 2); dep(d, 800); buy(d, XEON, un, 800); });

  // Interest, paid on the first of each month: 400,00 € in all.
  let total = 0;
  for (let i = 0; i < 23; i++) {
    const v = i < 22 ? Math.round((10 + 0.6 * i) * 100) / 100 : Math.round((400 - total) * 100) / 100;
    total += v;
    mov.push({ d: firstOf(today, -(23 - i)), t: 'JUR', v });
  }

  const precos = {
    [SXR8]: { p: 640.2, d: today, src: SRC },
    [VWCE]: { p: 148.9, d: today, src: SRC },
    [IWDA]: { p: 112.35, d: today, src: SRC },
    [XEON]: { p: 146.1, d: today, src: SRC },
  };
  const model = { v: 1, fonte: 'demo', ref, nomes: {}, precos, tx, mov };
  const settings = structuredClone(DEMO);
  settings.plano.inicio = inicio;
  settings.revisao.desde = firstOf(ref, 1).slice(0, 8) + '15';
  settings.lembretes[0].d = firstOf(ref, 2).slice(0, 8) + '10';
  // The values outside Trade Republic, seen 0 to 5 months ago.
  [0, 1, 2, 5, 0].forEach((n, i) => { settings.fora[i].d = firstOf(today, -n); });
  // The tax report: the interest the German entity paid in the last two years before the move to the Portuguese
  // branch, as the CSV has it; the later year typed 1,50 € short, so Fiscalidade shows a difference.
  const jur = {};
  mov.forEach((m) => { if (m.t === 'JUR' && m.d < settings.sucursal) jur[m.d.slice(0, 4)] = (jur[m.d.slice(0, 4)] || 0) + m.v; });
  const anos = Object.keys(jur).sort().slice(-2);
  settings.relatorio = anos.map((a, i) => ({ ano: +a, juros: Math.round((jur[a] - (i === anos.length - 1 && anos.length > 1 ? 1.5 : 0)) * 100) / 100 }));
  settings.rendimento.ano = +today.slice(0, 4);
  // The move to the Portuguese branch, as the export records it (MIGRATION rows): Calendário asks to confirm it.
  model.mig = [SXR8, VWCE, IWDA, XEON].map((isin) => ({ d: settings.sucursal, isin, px: null }));
  // Monthly closes of the last 12 whole months, as the refresh would bring them: fictional, through a few anchor
  // prices (months back: price) with a small wobble. Older months stay at cost.
  const anchors = { [SXR8]: [[14, 685], [8, 598], [0, 640.2]], [VWCE]: [[12, 135], [4, 145], [0, 148.9]], [IWDA]: [[9, 113.3], [5, 104.6], [0, 112.35]], [XEON]: [[12, 142.6], [8, 143.2], [0, 146.1]] };
  const at = (pts, k) => { for (let i = 0; i < pts.length - 1; i++) { const [k0, p0] = pts[i], [k1, p1] = pts[i + 1]; if (k <= k0 && k >= k1) return p0 + (p1 - p0) * (k0 - k) / (k0 - k1); } return pts[0][1]; };
  const fechos = {};
  Object.entries(anchors).forEach(([isin, pts], j) => {
    fechos[isin] = {};
    for (let k = 1; k <= 12; k++) {
      const w = isin === XEON ? 0 : 0.018 * Math.sin(k * 1.7 + j);
      fechos[isin][addM(today.slice(0, 8) + '01', -k).slice(0, 7)] = Math.round(at(pts, k) * (1 + w) * 100) / 100;
    }
  });
  return { model, settings, fechos };
}
