// Choosing aggregation (englobamento) instead of the autonomous rate (28% in the mainland): would it cost less? In
// Fiscalidade, for the sales already made in the year of the income typed in Dados and for a total sale today. Public
// law, read on 2026-12-21:
//   - CIRS art. 72, no. 13 (the option) and no. 14 (when it is mandatory); art. 22, no. 5 (all income of the category);
//   - art. 43, no. 5: the exclusion by holding period is on the balance itself, with or without the option;
//   - art. 55, no. 1, d): a loss passes to the next five years only with aggregation, and lowers no other category;
//   - art. 68-A: 2,5% more over 80.000 €, 5% over 250.000 €.
import { fmt, addY, r2 } from './engine.js';
import { CONTINENTE, taxaTxt } from './residencia.js';

// The brackets of art. 68, no. 1: [upper limit, rate in %]. 2026: Decreto-Lei 212/2026, for the income of the whole year.
// 2027: the budget voted on 24/11/2026, not published yet; confirm it when the law comes out, then take it off POR_PUBLICAR.
export const ESCALOES = {
  2026: [[8342, 12.2], [12587, 15.2], [17838, 20.7], [23089, 23.6], [29397, 30.6], [43090, 34.6], [46566, 43.1], [86634, 44.6], [Infinity, 48]],
  2027: [[8666, 12.2], [13075, 15.2], [18530, 20.7], [23985, 23.6], [30538, 30.6], [44762, 34.6], [48373, 43.1], [89995, 44.6], [Infinity, 48]],
};
const POR_PUBLICAR = [2027];
// Where the top bracket starts, for the mandatory rule.
export const TOPO = Object.fromEntries(Object.entries(ESCALOES).map(([a, t]) => [a, t[t.length - 2][0]]));

// The brackets of a year where the user lives (t: residencia.js): the national ones, 30% lower in the Azores and in
// Madeira, to the two decimals of the region's own table. null: none known for that year.
export function escaloesDe(ano, t = CONTINENTE) {
  if (!ESCALOES[ano] || t.porConfirmar.includes(ano)) return null;
  return t.escaloes === 1 ? ESCALOES[ano] : ESCALOES[ano].map(([lim, tx]) => [lim, Math.round(tx * t.escaloes * 100) / 100]);
}
// The tax on a taxable income, bracket by bracket (within 0,25 € of the law's table of average rates, which are rounded).
export function coletaDe(R, ano, taxas = CONTINENTE) {
  let t = 0, a = 0;
  for (const [lim, tx] of escaloesDe(ano, taxas)) { if (R <= a) break; t += (Math.min(R, lim) - a) * tx / 100; a = lim; }
  return t + Math.max(0, Math.min(R, 250000) - 80000) * 0.025 + Math.max(0, R - 250000) * 0.05;
}
// The income from which the option never pays: the next euro already costs more than the autonomous rate.
export const limiteDe = (ano, taxas = CONTINENTE) => escaloesDe(ano, taxas).filter(([, tx]) => tx / 100 < taxas.mais).pop()[0];
// The taxable gain up to which the option pays, with an income of R: what the low brackets save, the high ones spend.
// The solidarity rate counts: in Madeira the gain can pass 80.000 €.
export function ganhoMax(R, ano, taxas = CONTINENTE) {
  if (R >= limiteDe(ano, taxas)) return 0;
  const E = escaloesDe(ano, taxas), cortes = [...new Set([80000, 250000, ...E.map(([l]) => l)])].sort((x, y) => x - y);
  let a = R, s = 0;
  for (const lim of cortes) {
    if (lim <= R) continue;
    const k = taxas.mais - E.find(([l]) => l >= lim)[1] / 100 - (lim > 250000 ? 0.05 : lim > 80000 ? 0.025 : 0);
    if (s + (lim - a) * k < 0) return a - R + s / -k;
    s += (lim - a) * k; a = lim;
  }
  return 0;
}
// The tax on a taxable gain, at the autonomous rate and with the option.
export const compara = (R, g, ano, taxas = CONTINENTE) => {
  const autonoma = r2(taxas.mais * g), englobada = r2(coletaDe(R + g, ano, taxas) - coletaDe(R, ano, taxas));
  return { autonoma, englobada, poupa: r2(autonoma - englobada) };
};

const eur = (v, d = 2) => fmt(v, d) + ' €';

// { linhas: [{ chip, tone, txt, feita }], nota } for the income { ano, v } of Dados, or null when there is nothing to choose.
export function opcaoVM(C, S, AV) {
  const RD = S.rendimento;
  if (!RD || typeof RD.v !== 'number' || !isFinite(RD.v)) return null;
  const X = C.taxas, tx = taxaTxt(X.mais), { ano, v: R } = RD, vendas = C.realized.filter((r) => r.ano === String(ano)), casos = [];
  const base = vendas.reduce((a, r) => a + (r.rea - r.fee - r.aq) * (1 - r.excl), 0);
  // The balance of the lots under 365 days, which can make aggregation mandatory.
  const curto = vendas.filter((r) => addY(r.dAq, 0, 365) > r.d).reduce((a, r) => a + r.rea - r.fee - r.aq, 0);
  if (vendas.length) casos.push({ quem: 'As vendas já feitas em ' + ano, g: r2(base), curto });
  if (+AV.slice(0, 4) === ano && C.openLots.length) casos.push({ quem: 'Vender hoje toda a carteira' + (vendas.length ? ', com as vendas já feitas em ' + ano : ''), g: r2(base + C.taxable),
    curto: curto + C.openLots.filter((l) => addY(l.d, 0, 365) > AV).reduce((a, l) => a + l.valor - l.custo, 0), hoje: true });
  if (!casos.length) return null;
  if (!escaloesDe(ano, X)) return { linhas: [{ chip: 'escalões por confirmar', tone: 'none', txt: 'A página não tem os escalões de ' + ano + (X === CONTINENTE ? '' : ' para quem reside ' + X.em) + ' para comparar os ' + tx + ' com o englobamento por opção.' }], nota: '' };
  const lim = limiteDe(ano, X), max = Math.floor(ganhoMax(R, ano, X));
  const uteis = casos.filter((c) => Math.abs(c.g) >= 0.005), linhas = uteis.map(({ quem, g, curto: cu, hoje }) => {
    if (g < 0) return { chip: 'guarda a menos-valia', tone: 'warn', txt: quem + (hoje ? ' daria' : ' deram') + ' uma menos-valia de ' + eur(-g) + ', depois da exclusão pela antiguidade. Escolher o englobamento na declaração de ' + ano + ' não aumenta o IRS dos ETF e guarda-a por 5 anos: pode baixar o IRS de mais-valias futuras até ' + eur(r2(-g * X.mais)) + '. Sem essa opção, perde-se.' };
    if (cu > 0 && R + cu >= TOPO[ano]) return { chip: 'sem escolha', tone: 'none', txt: quem + ': o englobamento é obrigatório para os lotes com menos de 365 dias, por isso não comparo com os ' + tx + '.' };
    const x = compara(R, g, ano, X), conta = quem + (hoje ? ' daria ' : ' deram ') + eur(g) + ' de mais-valia tributável: ' + eur(x.autonoma) + ' de IRS a ' + tx + ', ' + eur(x.englobada) + ' com englobamento';
    if (Math.abs(x.poupa) < 1) return { chip: 'dá quase o mesmo', tone: 'none', txt: conta + '.' };
    if (x.poupa > 0) return { chip: 'englobamento compensa', tone: 'ok', txt: conta + ', menos ' + eur(x.poupa) + '. Compensa até ' + eur(max, 0) + ' de mais-valia tributável no ano.' };
    return { chip: tx + ' sai mais barato', tone: 'none', txt: conta + ', mais ' + eur(-x.poupa) + '. ' + (R >= lim ? 'Com um rendimento coletável de ' + eur(lim, 0) + ' ou mais, nunca compensa.' : 'Só compensaria até ' + eur(max, 0) + ' de mais-valia tributável no ano.') };
  });
  if (!linhas.length) return null;
  linhas.forEach((l, i) => { l.feita = !uteis[i].hoje; }); // about sales already made, not about one today
  return { linhas, nota: 'Conta com o rendimento coletável de ' + ano + ' que indicaste (' + eur(R, 0) + '), numa declaração individual' + (X === CONTINENTE ? '' : ' de quem reside ' + X.em) + (POR_PUBLICAR.includes(ano) ? ', e com os escalões de ' + ano + ', votados no Orçamento e ainda por publicar' : '') + '. Só conhece esta carteira, e a opção junta também as vendas noutras corretoras: confirma no simulador do Portal das Finanças antes de entregar a declaração.' };
}
