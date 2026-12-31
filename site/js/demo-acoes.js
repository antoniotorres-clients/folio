// The demo with shares added, at fictional prices: the plain demo stays as it is. Dev opens with Apple alone, 3% of the whole, because
// the demo is about ETFs (main.js); "?acoes" in the address brings the four companies. One gains and was sold in part, one pays
// dividends, one has its seat in a country that is not where it does business, and one is at a loss. At today's fictional prices
// Apple is worth 1.380,00 € and the four 4.590,00 €.
import { demoModel } from './demo.js';
import { addM, isoToday, r2 } from './engine.js';

export const APPLE = 'US0378331005';
const SAP = 'DE0007164600';
// [ISIN, name, months back, units, total cost with the order's cost, price today]
const COMPRAS = [
  [APPLE, 'Apple Inc.', 25, 10, 1401, 230], [SAP, 'SAP SE', 21, 8, 881, 240],
  ['IE00B4BNMY34', 'Accenture plc Class A', 13, 4, 1121, 210], ['PTGAL0AM0009', 'Galp Energia, SGPS, S.A.', 7, 50, 1001, 9],
];

// quais: the ISINs that come in; all of them when it is left out.
export function demoAcoes(now = new Date(), quais = COMPRAS.map(([isin]) => isin)) {
  const { model: M, settings, fechos } = demoModel(now), today = isoToday(now), back = (n) => addM(today, -n);
  M.classes = {};
  for (const [isin, nome, n, un, amt, p] of COMPRAS.filter(([i]) => quais.includes(i))) {
    M.nomes[isin] = nome; M.classes[isin] = 'STOCK'; M.precos[isin] = { p, d: today, src: 'preço fictício da demonstração' };
    M.mov.push({ d: back(n), t: 'DEP', v: amt });
    M.tx.push({ d: back(n), t: 'B', isin, un, amt, fee: 1, tax: 0 });
    // The closes of the last 12 whole months, in a straight line from the cost to today's price.
    fechos[isin] = {};
    for (let k = 1; k <= 12; k++) fechos[isin][addM(today.slice(0, 8) + '01', -k).slice(0, 7)] = r2(p + (amt / un - p) * Math.min(1, k / n));
  }
  // 4 of the 10 Apple shares sold, and two dividends, net of the tax withheld in the country of the company.
  if (quais.includes(APPLE)) M.tx.push({ d: back(3), t: 'S', isin: APPLE, un: 4, amt: 800, fee: 1, tax: 0 });
  M.mov.push(...[{ d: back(8), t: 'DIV', v: 17.3, tax: 6.2, isin: SAP }, { d: back(5), t: 'DIV', v: 1.95, tax: 0.35, isin: APPLE }].filter((m) => quais.includes(m.isin)));
  for (const l of [M.tx, M.mov]) l.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  return { model: M, settings, fechos };
}
