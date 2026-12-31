// The Semelhanças tab: which equity ETFs of the portfolio hold the same companies, and whether joining them into one
// pays, and when. The decision comes first, in a sentence and the figures that make it; then three tables:
//   1. how much each pair has in common, estimated from the regions each kind of index covers (public facts: the focus
//      and the US weight of each ETF, and the rounded split of each kind of index between regions, UNIVERSOS);
//   2. selling each of the others into one ETF (the plan's, by default) against keeping it: the IRS of the sale today
//      (FIFO lots, exclusion by holding period, on top of the year's sales), the yearly cost saved (TER), and the value
//      after tax at the horizon, at the return of the base scenario;
//   3. when the tax is paid, and the days on which the sale costs less.
// With the series of Histórico, the tip of each pair compares the indices behind the ETFs since 1999. Personal parts
// come from the settings (the plan's equity ETF, the base scenario) and the CSV; nothing here is a rule of the owner.
import { fmt, pct, sg, dt, addY, excl, IRS } from './engine.js';
import { essencial, mais } from './mais.js';
import { stats, corr, lab as mesLab } from './historico.js';
import { taxaTxt, retidoTxt } from './residencia.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tip = (title, lines, note) => ({ title, lines: lines.map((q) => q.filter((v) => v !== null && v !== undefined)), note: note || '' });
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
const eur = (v, d = 2) => fmt(v, d) + ' €';

export const ORDEM = 1; // the cost of an order at Trade Republic, in euros: joining is a sale and a buy
export const MAX_ANOS = 30; // how far the year from which joining pays is searched
export const ANOS = [5, 10, 15, 20]; // the horizons offered
export const PARECIDO = 50, IGUAL = 85, PARTE = 15; // % in common: much alike, nearly the same, in part

// What the visitor chose on the page, for this visit only: the ETF to join into (null: the plan's) and the horizon.
export const UI = { dest: null, anos: 10 };

// The kinds of index. resto: how the part outside the US splits between Europe (eu), the other developed markets (od:
// Japan, Canada, the Pacific) and the emerging markets (em), in %; small: an index of small caps only; serie: the
// series of Histórico of an index of this kind, and indice its name. The splits are rounded from the indices'
// factsheets of 2026 (MSCI World at 30/11/2026: 72,8% US, and outside it about 57% in Europe; in the all-world
// indices the emerging markets are about 11% of the whole): they move with the markets and only size an estimate.
export const UNIVERSOS = {
  us: { nome: 'EUA, grandes empresas', indice: 'S&P 500', serie: 'sp', eua: true, resto: {} },
  dm: { nome: 'Mundo desenvolvido', indice: 'MSCI World', serie: 'wd', eua: true, resto: { eu: 57, od: 43 } },
  gl: { nome: 'Mundo, desenvolvidos e emergentes', indice: 'FTSE All-World', serie: 'aw', eua: true, resto: { eu: 39, od: 30, em: 31 } },
  eu: { nome: 'Europa', indice: 'STOXX Europe 600', serie: 'eu', resto: { eu: 100 } },
  xus: { nome: 'Mundo desenvolvido sem EUA', resto: { eu: 57, od: 43 } },
  em: { nome: 'Mercados emergentes', resto: { em: 100 } },
  scw: { nome: 'Small caps do mundo desenvolvido', small: true, eua: true, resto: { eu: 40, od: 60 } },
  sce: { nome: 'Small caps da Europa', small: true, resto: { eu: 100 } },
};
export const SMALL_IMI = 14; // % of small caps in an index of every size (MSCI: about 14% of each market's value)
export const COLS = [['us', 'EUA'], ['eu', 'Europa'], ['od', 'Outros desenvolvidos'], ['em', 'Emergentes'], ['sc', 'Small caps']];

// The kind of index, from the focus the public list gives each ETF (instruments.js): the text after "Ações," and
// without its notes in brackets has to be one of these, whole, and each note one the page knows (NOTAS). A focus it
// does not know (a sector, a factor, a single country, an index inside brackets) gives null, and the ETF stays out
// of the estimate instead of passing for a broad index.
const TIPOS = new Map(Object.entries({
  'eua': 'us', 'mundo desenvolvido': 'dm', 'mundo': 'gl', 'mundo, todas as dimensões': 'gl', 'europa': 'eu', 'europa desenvolvida': 'eu',
  'mundo desenvolvido sem eua': 'xus', 'mercados emergentes': 'em', 'emergentes': 'em', 'small caps do mundo desenvolvido': 'scw', 'small caps da europa': 'sce',
}));
const NOTAS = /^\((?:desenvolvidos e emergentes|inclui small caps|600 empresas, inclui médias|índice ftse: exclui a coreia do sul)\)$/;
export function universoDe(foco) {
  const t = String(foco || '').toLowerCase(), f = t.replace(/\([^)]*\)/g, ' ').replace(/^\s*ações\s*,/, '').replace(/\s+/g, ' ').trim();
  if (!(t.match(/\([^)]*\)/g) || []).every((n) => NOTAS.test(n))) return null;
  return TIPOS.get(f) || null;
}
const comSmall = (foco) => /inclui small caps|todas as dimensões/i.test(String(foco || ''));

// An ETF as weights by region, in % of the fund: { us, eu, od, em } for large and mid caps and { sus, seu, sod, sem }
// for small caps. eua: its US weight, from the public list or the user's correction; an index with US companies
// needs it. imi: the index also holds the small caps (SMALL_IMI of each region). null when it cannot be told.
export function regioes(u, eua, imi) {
  const U = UNIVERSOS[u];
  if (!U || (U.eua && typeof eua !== 'number')) return null;
  const e = U.eua ? eua : 0, v = {};
  if (e > 0) v.us = e;
  for (const k in U.resto) v[k] = (100 - e) * U.resto[k] / 100;
  const out = {};
  for (const k in v) {
    if (U.small) out['s' + k] = v[k];
    else if (imi) { out[k] = v[k] * (1 - SMALL_IMI / 100); out['s' + k] = v[k] * SMALL_IMI / 100; }
    else out[k] = v[k];
  }
  return out;
}

// What two ETFs have in common: region by region, the smaller of the two weights. { o: % in common, por: { region } }.
export function comum(a, b) {
  if (!a || !b) return null;
  const por = {};
  let o = 0;
  for (const k in a) if (b[k]) { por[k] = Math.min(a[k], b[k]); o += por[k]; }
  return { o, por };
}
// The regions as the tables show them: the small caps of every region in one column.
export const colunas = (v) => { const c = { us: 0, eu: 0, od: 0, em: 0, sc: 0 }; for (const k in v) c[k[0] === 's' ? 'sc' : k] += v[k]; return c; };
export function nivel(o) {
  if (o === null) return { lab: 'por classificar', tone: 'none' };
  if (o >= IGUAL) return { lab: 'quase o mesmo fundo', tone: 'bad' };
  if (o >= PARECIDO) return { lab: 'muito parecidos', tone: 'warn' };
  if (o >= PARTE) return { lab: 'parecidos em parte', tone: 'none' };
  return { lab: 'diferentes', tone: 'ok' };
}

// The equity ETFs held, each with its kind of index, its regions and its yearly cost. base: the ETF base of
// Recomendações, normalised (or null), for an ETF the public list does not know.
export function fichas(C, M, inst, base) {
  return C.pos.filter((p) => p.classe === 'Ações' && !p.acao).map((p) => {
    const I = inst(p.isin, (M.nomes || {})[p.isin]), b = base ? base.etfs.find((e) => e.isin === p.isin) : null;
    const foco = I.foco || (b && b.foco) || '', u = universoDe(foco), imi = comSmall(foco);
    const eua = p.eua !== null ? p.eua : b && typeof b.eua === 'number' ? b.eua : null;
    const ter = typeof I.terN === 'number' ? I.terN : b && typeof b.ter === 'number' ? b.ter : null;
    return { isin: p.isin, tk: p.tk, nome: p.nome, valor: p.valor, custo: p.custo, lots: p.lots, foco, u, imi, eua, ter, pol: I.pol || null, v: regioes(u, eua, imi) };
  });
}

// Selling an ETF today to buy another with the money, against keeping it. lots: its open lots ({ d, valor, custo });
// terO, terD: the yearly cost of the one sold and of the one bought, in % (null: not known); av: the valuation date;
// r: the yearly return of the one bought, in % (null: no projection); anos: the horizon; trAno: the taxable balance of
// the sales already made this year. The one kept returns r less the difference of cost. The tax of the sale comes out
// of what is reinvested, each order costs ORDEM, and at the end of the horizon everything is sold in both cases, each
// lot at the rate of its holding period (the lot bought today starts from zero).
//   mais: the residence's rate on gains; irs0: the IRS the sale adds to the year's (negative when a loss lowers it); irsSo: the IRS of the sale alone;
//   poupTer: euros a year saved in costs, at today's value; fica, junta: the value after tax at the horizon, keeping
//   and joining; delta: junta less fica; be: the first year from which joining is worth at least as much in every
//   year up to MAX_ANOS (null: none; a year in which it pays may be followed by one in which it does not, when a lot
//   kept reaches a rate the new lot has not yet); datas: the days on which a lot changes rate and the sale alone, at
//   today's values, costs less.
export function fusao(lots, terO, terD, { av, r = null, anos = 10, trAno = 0, mais = IRS }) {
  let V = 0, custo = 0, tr0 = 0;
  lots.forEach((l) => { V += l.valor; custo += l.custo; tr0 += (l.valor - l.custo) * (1 - excl(l.d, av, l.sx)); });
  const irs0 = Math.max(0, mais * (trAno + tr0)) - Math.max(0, mais * trAno);
  const dTer = terO === null || terD === null ? null : terO - terD;
  const out = { V, custo, ganho: V - custo, tr0, irs0, irsSo: Math.max(0, mais * tr0), dTer, poupTer: dTer === null ? null : V * dTer / 100, fica: null, junta: null, delta: null, be: null };
  const dias = new Set();
  lots.filter((l) => !l.sx).forEach((l) => [addY(l.d, 2, 1), addY(l.d, 5), addY(l.d, 8)].forEach((d) => { if (d > av) dias.add(d); }));
  let antes = out.irsSo;
  out.datas = [...dias].sort().map((d) => { let t = 0; lots.forEach((l) => { t += (l.valor - l.custo) * (1 - excl(l.d, d, l.sx)); }); return { d, irs: Math.max(0, mais * t) }; })
    .filter((x) => { const desce = x.irs < antes - 0.005; if (desce) antes = x.irs; return desce; });
  const curtos = lots.filter((l) => addY(l.d, 0, 365) > av).map((l) => addY(l.d, 0, 365)).sort();
  out.curtos = curtos.length;
  out.ate365 = curtos.length ? curtos[curtos.length - 1] : null;
  if (r === null || dTer === null) return out;
  const rD = r / 100, rO = rD - dTer / 100;
  const em = (H) => {
    const fim = addY(av, H), gO = Math.pow(1 + rO, H), gD = Math.pow(1 + rD, H);
    let t = 0;
    lots.forEach((l) => { t += (l.valor * gO - l.custo) * (1 - excl(l.d, fim, l.sx)); });
    const fica = V * gO - Math.max(0, mais * t);
    const compra = V - ORDEM - irs0, fimV = (compra - ORDEM) * gD;
    const junta = fimV - Math.max(0, mais * (fimV - compra) * (1 - excl(av, fim)));
    return { fica, junta, delta: junta - fica };
  };
  let ult = 0; // the last year in which keeping is worth more
  for (let H = 1; H <= MAX_ANOS; H++) if (em(H).delta < 0) ult = H;
  out.be = ult < MAX_ANOS ? ult + 1 : null;
  return Object.assign(out, em(anos));
}

// C, M, S, inst: as in the other tabs; base: the ETF base, normalised, or null; D: the series of Histórico, prepared,
// or null (it adds the indices' past to the tip of each pair); ui: UI.
// The page answers one question, "do I join these ETFs, and when?": the decision first, in a sentence and a few lines
// of figures; then three tables, each one comparison: the pairs, selling each ETF into the one chosen against keeping
// it, and when the sale costs less. The detail of each row is in its tip.
export function semVM(C, M, S, inst, base, D, ui) {
  const f = fmt, AV = C.av, AC = C.AC;
  const irsDiv = taxaTxt(C.taxas.mais) + ' de IRS' + (retidoTxt(C.taxas) ? ' (' + retidoTxt(C.taxas) + ')' : '');
  const F = fichas(C, M, inst, base);
  if (F.length < 2) return { falta: F.length ? 'Só tens um ETF de ações (' + F[0].tk + '): não há fundos repetidos a apontar.' : 'Não tens ETF de ações: não há fundos repetidos a apontar.' };
  const by = Object.fromEntries(F.map((x) => [x.isin, x]));
  const p1 = (v) => pct(v, 1), terTxt = (t) => (t === null ? 'n/d' : f(t, 2) + '%');
  const os = (a) => joinE(a.map((t) => 'o ' + t));
  const semTipo = F.filter((x) => !x.v).map((x) => x.tk), semEua = F.filter((x) => !x.v && x.u).map((x) => x.tk); // semEua: the kind is known, the US weight is not

  // Histórico, for the tips: the index of each kind, since the first month of the series.
  const hist = {};
  if (D) F.forEach((x) => { const k = x.u && UNIVERSOS[x.u].serie; if (k && D.r[k] && !hist[k]) hist[k] = { nome: UNIVERSOS[x.u].indice, st: stats(D, { [k]: 1 }) }; });
  const desde = D ? mesLab(D, 1) : ''; // the month of the first return

  // 1. The pairs, the most alike first; the regions and the indices' past in the tip.
  const pares = [];
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const a = F[i], b = F[j], c = comum(a.v, b.v), o = c ? c.o : null, nv = nivel(o);
    const lin = [['Em comum', o === null ? 'n/d' : p1(o), nv.tone === 'none' ? null : nv.tone]];
    if (c) COLS.forEach(([k, nome]) => { const v = colunas(c.por)[k]; if (v >= 0.05) lin.push([nome + ' em comum', p1(v)]); });
    if (c) { const tot = (v) => Object.values(v).reduce((t, x) => t + x, 0); lin.push(['Só no ' + a.tk, p1(Math.max(0, tot(a.v) - o))], ['Só no ' + b.tk, p1(Math.max(0, tot(b.v) - o))]); }
    lin.push(['TER', a.tk + ' ' + terTxt(a.ter) + ' · ' + b.tk + ' ' + terTxt(b.ter)]);
    const ka = a.u && UNIVERSOS[a.u].serie, kb = b.u && UNIVERSOS[b.u].serie;
    if (hist[ka] && hist[kb] && ka !== kb) {
      const A = hist[ka], B = hist[kb], n = A.st.roll[10].an.length, mais = A.st.roll[10].an.filter((x, q) => x > B.st.roll[10].an[q]).length;
      lin.push(['Correlação mensal desde ' + desde, f(corr(D.r[ka], D.r[kb]), 2)], ['Retorno por ano', A.nome + ' ' + p1(A.st.cagr * 100) + ' · ' + B.nome + ' ' + p1(B.st.cagr * 100)], ['Períodos de 10 anos em que o ' + A.nome + ' rendeu mais', mais + ' de ' + n]);
    }
    pares.push({ a: a.tk, b: b.tk, oN: o, o: o === null ? 'n/d' : p1(o), st: nv.lab, tone: nv.tone,
      tip: tip(a.tk + ' e ' + b.tk, lin, (a.u && b.u ? UNIVERSOS[a.u].nome + (a.u === b.u ? ': o mesmo tipo de índice nos dois.' : ' e ' + UNIVERSOS[b.u].nome.toLowerCase() + '.') : '') + ' Estimativa.') });
  }
  pares.sort((x, y) => (y.oN === null ? -1 : y.oN) - (x.oN === null ? -1 : x.oN));
  const topo = pares[0].oN === null ? null : pares[0];

  // The whole equity part against each ETF held: the one it is closest to.
  const com = F.filter((x) => x.v), vCom = com.reduce((t, x) => t + x.valor, 0), mistura = {};
  com.forEach((x) => { for (const k in x.v) mistura[k] = (mistura[k] || 0) + x.v[k] * x.valor / vCom; });
  const umSo = com.map((x) => ({ x, o: comum(mistura, x.v).o })).sort((a, b) => b.o - a.o)[0] || null;
  const comTer = F.filter((x) => x.ter !== null), vTer = comTer.reduce((t, x) => t + x.valor, 0);
  const terMed = vTer ? comTer.reduce((t, x) => t + x.ter * x.valor, 0) / vTer : null;

  // 2. Joining into one ETF: the visitor's choice, else the plan's equity ETF when it is held, else the closest one.
  const pl = S.plano || null, plEq = pl && by[pl.acoesIsin] ? pl.acoesIsin : null;
  const dest = by[ui.dest] || by[plEq] || (umSo ? umSo.x : F.slice().sort((a, b) => b.valor - a.valor)[0]);
  const anos = ANOS.includes(ui.anos) ? ui.anos : 10;
  const r = S.cenario && typeof S.cenario.acoes === 'number' ? S.cenario.acoes : null;
  const anoAV = AV.slice(0, 4), trAno = C.realized.filter((x) => x.ano === anoAV).reduce((t, x) => t + (x.rea - x.fee - x.aq) * (1 - x.excl), 0);
  const euaDe = (x) => (x.eua === null ? 60 : x.eua); // as the engine does for an ETF without the figure
  const usA = AC ? C.usac / AC * 100 : 0;
  const avisos = [];
  const linhas = F.filter((x) => x !== dest).map((x) => {
    const c = comum(x.v, dest.v), o = c ? c.o : null, parecido = o !== null && o >= PARECIDO;
    const m = fusao(x.lots, x.ter, dest.ter, { av: AV, r, anos, trAno, mais: C.taxas.mais });
    const usDepois = AC ? (C.usac - x.valor * euaDe(x) / 100 + x.valor * euaDe(dest) / 100) / AC * 100 : 0;
    // The decision, by the costs, between funds alike only: the simulation supposes the same return before costs.
    let st, tone, porque;
    if (!parecido) { st = o === null ? 'por classificar' : 'outra exposição'; tone = 'none'; }
    else if (m.dTer === null) { st = 'falta o TER'; tone = 'none'; }
    else if (r === null) { st = 'falta o cenário'; tone = 'none'; }
    else if (m.dTer <= 0.0005) { st = 'mantém'; tone = ''; porque = 'o ' + dest.tk + (m.dTer < -0.0005 ? ' é mais caro do que o ' : ' custa o mesmo que o ') + x.tk; }
    else if (m.be !== null && m.be <= anos) { st = 'junta'; tone = 'ok'; porque = 'no ' + x.tk + ' compensa a partir do ano ' + m.be; }
    else if (m.be !== null) { st = 'só a partir do ano ' + m.be; tone = 'warn'; porque = 'no ' + x.tk + ' só compensa a partir do ano ' + m.be; }
    else { st = 'mantém'; tone = ''; porque = 'no ' + x.tk + ' a poupança não paga o imposto em ' + MAX_ANOS + ' anos'; }
    if (porque && m.dTer > 0.0005 && m.be !== null && m.be > anos && m.delta >= 0) avisos.push(x.tk + ': ao fim de ' + anos + ' anos juntar dá mais, mas volta a dar menos nos anos seguintes; só compensa de vez a partir do ano ' + m.be + '.');
    // What the figures leave out, said once below the table.
    if (!parecido) avisos.push(o === null ? x.tk + ': sem o tipo de índice' + (x.v ? ' do ' + dest.tk : '') + ', a página não compara.' : x.tk + ': só ' + p1(o) + ' em comum com o ' + dest.tk + '. Juntar é trocar de exposição, não juntar fundos iguais: decide pelo teu perfil, não pelos custos.');
    else {
      if (m.dTer === null) avisos.push(x.tk + ': falta o TER de um dos dois. Indica-o em Dados, nos instrumentos.');
      if (Math.abs(usDepois - usA) >= 1) avisos.push(x.tk + ': juntar muda os EUA nas tuas ações de ' + p1(usA) + ' para ' + p1(usDepois) + '.');
      if (m.curtos) avisos.push(x.tk + ': ' + m.curtos + (m.curtos > 1 ? ' lotes têm' : ' lote tem') + ' menos de 365 dias, até ' + dt(m.ate365) + '. Vendidos com mais-valia, podem obrigar ao englobamento (ver Fiscalidade).');
    }
    if (m.tr0 < -0.005 && m.irs0 > C.taxas.mais * m.tr0 + 0.005) avisos.push(x.tk + ': a menos-valia só abate mais-valias do mesmo ano; o resto só passa para os anos seguintes com englobamento.');
    if (x.pol && dest.pol && x.pol !== dest.pol) avisos.push(dest.pol === 'distribuicao' ? x.tk + ': o ' + dest.tk + ' distribui dividendos, que pagam ' + irsDiv + ' no ano em que chegam. A conta não o inclui.' : x.tk + ': distribui dividendos e o ' + dest.tk + ' acumula; deixas de pagar ' + irsDiv + ' sobre eles em cada ano. A conta não o inclui.');
    const lin = [['Valor', eur(m.V)], ['Custo', eur(m.custo)], ['Mais-valia latente', sg(m.ganho) + ' €', m.ganho >= 0 ? 'ok' : 'bad'], ['Mais-valia tributável (com as exclusões)', eur(m.tr0)], ['IRS da venda hoje', eur(m.irs0)], ['Ordens (venda e compra)', eur(2 * ORDEM)], ['TER', terTxt(x.ter) + ' para ' + terTxt(dest.ter)]];
    if (m.delta !== null) lin.push(['Manter, ao fim de ' + anos + ' anos, depois de IRS', eur(m.fica)], ['Juntar, ao fim de ' + anos + ' anos, depois de IRS', eur(m.junta)]);
    if (m.dTer !== null && m.dTer > 0.0005 && r !== null) lin.push(['Compensa a partir do ano', m.be === null ? 'nenhum até ao ' + MAX_ANOS : String(m.be)]);
    return { x, m, o, parecido, porque, tk: x.tk, comum: o === null ? 'n/d' : p1(o), valor: f(m.V, 2), irs: f(m.irs0, 2),
      poup: m.poupTer === null ? 'n/d' : sg(m.poupTer), poupTone: m.poupTer === null ? '' : m.poupTer > 0.005 ? 'ok' : m.poupTer < -0.005 ? 'bad' : '',
      delta: m.delta === null ? 'n/d' : sg(m.delta), deltaTone: m.delta === null ? '' : m.delta >= 0 ? 'ok' : 'bad', st, tone,
      tip: tip('Juntar o ' + x.tk + ' no ' + dest.tk, lin, (r === null ? '' : 'Retorno de ' + f(r, 1) + '% ao ano no ' + dest.tk + '; ') + 'IRS à data de avaliação (' + dt(AV) + '); estimativa.') };
  });

  // The ones much alike the chosen ETF, sold in the same year: their IRS is the year's with them less the year's without.
  const par = linhas.filter((l) => l.parecido), tks = par.map((l) => l.tk);
  const trJ = par.reduce((t, l) => t + l.m.tr0, 0), irsJ = Math.max(0, C.taxas.mais * (trAno + trJ)) - Math.max(0, C.taxas.mais * trAno);
  const poupJ = par.length && par.every((l) => l.m.poupTer !== null) ? par.reduce((t, l) => t + l.m.poupTer, 0) : null;
  const irsLinhas = par.reduce((t, l) => t + l.m.irs0, 0);
  const ano1 = +anoAV + 1;
  const muito = pares.filter((q) => q.oN !== null && q.oN >= PARECIDO);

  // 3. The decision: a sentence, then the figures that make it.
  const custo = 'Juntar hoje ' + os(tks) + ' custa ' + (irsJ > 0.005 ? eur(irsJ) + ' de IRS' : irsJ < -0.005 ? 'menos ' + eur(-irsJ) + ' de IRS no ano (a menos-valia abate as vendas já feitas)' : '0 € de IRS') +
    (poupJ === null ? '.' : poupJ > 0.005 ? ' e poupa ' + eur(poupJ) + ' por ano de TER.' : poupJ < -0.005 ? ' e ainda sobe o TER em ' + eur(-poupJ) + ' por ano.' : ', sem poupar TER.');
  const semIrs = 'Para simplificar sem pagar IRS: deixa de reforçar ' + os(tks) + ' e reforça só o ' + dest.tk + '. ' + (tks.length > 1 ? 'O peso deles desce' : 'O peso dele desce') + ' com cada reforço e os lotes continuam a ganhar antiguidade.';
  const plano = pl && plEq && pl.acoesIsin !== dest.isin ? 'O teu plano reforça o ' + by[pl.acoesIsin].tk + ': juntar no ' + dest.tk + ' obriga a mudar o plano.' : '';
  let decisao, agir = [];
  if (!par.length) {
    decisao = muito.length ? { tone: 'none', frase: 'Nenhum dos outros ETF se parece com o ' + dest.tk + ': escolhe abaixo outro ETF onde juntar.', linhas: [] }
      : topo ? { tone: 'ok', frase: 'Nada a juntar: os teus ETF de ações não se repetem.', linhas: ['O par mais parecido, ' + topo.a + ' e ' + topo.b + ', tem só ' + topo.o + ' em comum.'] }
      : { tone: 'none', frase: 'Sem o tipo de índice destes ETF, a página não diz se se repetem.', linhas: [] };
  } else {
    const sim = par.filter((l) => l.st === 'junta'), dec = par.filter((l) => l.porque), falta = par.filter((l) => !l.porque), nao = dec.filter((l) => l.st !== 'junta');
    const frase = r === null ? 'Falta o cenário base para decidir se juntar compensa.'
      : !dec.length ? 'Falta o TER para decidir se juntar compensa.'
      : !sim.length ? (nao.some((l) => l.tone === 'warn') ? 'A ' + anos + ' anos, não vendas' : 'Não vendas') + ' para juntar no ' + dest.tk + ': mantém ' + os(nao.map((l) => l.tk)) + '.'
      : !nao.length ? 'Junta ' + os(sim.map((l) => l.tk)) + ' no ' + dest.tk + '.'
      : 'Junta ' + os(sim.map((l) => l.tk)) + ' no ' + dest.tk + '; mantém ' + os(nao.map((l) => l.tk)) + '.';
    const porque = dec.map((l) => l.porque).join('; ');
    const L = [custo];
    if (porque) L.push(porque[0].toUpperCase() + porque.slice(1) + '.');
    const comDelta = dec.filter((l) => l.m.delta !== null);
    if (comDelta.length) L.push('Ao fim de ' + anos + ' anos, juntar face a manter, depois de IRS: ' + comDelta.map((l) => l.tk + ' ' + sg(l.m.delta) + ' €').join('; ') + '.');
    if (falta.length && dec.length) L.push('Falta o ' + (r === null ? 'cenário base' : 'TER') + ' para decidir ' + os(falta.map((l) => l.tk)) + '.');
    if (nao.length || r === null) L.push(semIrs);
    if (plano) L.push(plano);
    agir = L.filter((t) => t === semIrs || t === plano || t.startsWith('Falta o ')); // what to do; the others are the figures
    decisao = { tone: r === null || !dec.length ? 'none' : !sim.length ? 'bad' : !nao.length ? 'ok' : 'warn', frase, linhas: L };
  }

  // The three figures of the decision, side by side.
  const tiles = [{ fig: topo ? pct(topo.oN, 0) : 'n/d', b: topo ? 'em comum entre o ' + topo.a + ' e o ' + topo.b : 'sem pares por comparar', p: topo ? nivel(topo.oN).lab[0].toUpperCase() + nivel(topo.oN).lab.slice(1) + '.' : '' }];
  if (par.length) tiles.push({ fig: f(Math.max(0, irsJ)) + ' €', b: 'de IRS para juntar hoje no ' + dest.tk, p: 'Vendendo ' + os(tks) + '. Pagas no IRS de ' + anoAV + ', até 31/08/' + ano1 + '.' },
    { fig: poupJ === null ? 'n/d' : sg(poupJ) + ' €', b: 'por ano de TER ao juntar', p: poupJ === null ? 'Falta o TER de um dos ETF.' : 'Aos valores de hoje. ' + (poupJ > 0.005 ? 'É o que juntar poupa todos os anos.' : 'Juntar não poupa custos.') });
  else if (umSo) tiles.push({ fig: pct(umSo.o, 0), b: 'das tuas ações iguais a um só ' + umSo.x.tk, p: 'Todas juntas, face a esse fundo sozinho.' });

  // 4. When the sale costs less: the days a lot changes rate, each sale alone at today's values.
  const quando = [];
  par.forEach((l) => l.m.datas.slice(0, 2).forEach((d) => quando.push({ tk: l.tk, hoje: f(l.m.irsSo, 2), d: dt(d.d), irs: f(d.irs, 2), menos: f(l.m.irsSo - d.irs, 2) })));
  const pagar = par.some((l) => l.m.irsSo > 0.005) ? 'Uma venda em ' + anoAV + ' declara-se no IRS de ' + anoAV + ', até 30/06/' + ano1 + ' (o anexo está na Fiscalidade), e paga-se com a nota de cobrança, em regra até 31/08/' + ano1 + '. Na venda não há retenção.' : '';

  return {
    falta: '', decisao, agir, nSem: semTipo.length, proxima: quando.map((q) => q.d).sort((a, b) => a.slice(6).localeCompare(b.slice(6)) || a.slice(3, 5).localeCompare(b.slice(3, 5)) || a.localeCompare(b))[0] || '', tiles, pares,
    umSo: umSo ? (semTipo.length ? 'Sem contar ' + os(semTipo) + ', as tuas ações são ' : 'Juntas, as tuas ações são ') + p1(umSo.o) + ' iguais a um só ' + umSo.x.tk + (umSo.x.ter !== null && terMed !== null ? ', que custa ' + f(umSo.x.ter, 2) + '% por ano; hoje pagas em média ' + f(terMed, 2) + '%' : '') + '.' : '',
    semTipo: semTipo.length ? joinE(semTipo) + (semTipo.length > 1 ? ' ficam' : ' fica') + ' fora da comparação: a página só compara índices gerais de ações (EUA, Europa, mundo, emergentes, small caps) dos ETF que conhece.' + (semEua.length ? ' Ao ' + joinE(semEua) + ' só falta o peso dos EUA: indica-o em Dados, nos instrumentos.' : '') : '',
    dest: { isin: dest.isin, tk: dest.tk }, dests: F.map((x) => ({ isin: x.isin, tk: x.tk, sel: x === dest, plano: !!pl && pl.acoesIsin === x.isin })),
    anos, anosOpts: ANOS.map((a) => ({ a, sel: a === anos })), linhas, avisos, temCenario: r !== null,
    conjunto: par.length > 1 && Math.abs(irsLinhas - irsJ) > 0.005 ? 'Cada linha é a venda desse ETF sozinha; vendidos no mesmo ano, ' + os(tks) + ' somam as mais e as menos-valias: ' + (irsJ > 0.005 ? eur(irsJ) + ' de IRS' : 'sem IRS') + ' no conjunto.' : '',
    quando, pagar,
    nota: 'Estimativa, aos preços de ' + dt(AV) + (r === null ? '' : ' e com ' + f(r, 1) + '% ao ano nas ações, o teu cenário base') + '.',
  };
}

export function renderSem(el, vm) {
  if (vm.falta) { el.innerHTML = `<div class="empty"><p>${esc(vm.falta)}</p></div>`; return; }
  const d = vm.decisao;
  const tiles = vm.tiles.map((t) => `<div class="ft"><div class="fig d n">${esc(t.fig)}</div><b>${esc(t.b)}</b><p>${esc(t.p)}</p></div>`).join('');
  const pares = vm.pares.map((p) => `<tr${tipAttr(p.tip)}><td><b>${esc(p.a)}</b> e <b>${esc(p.b)}</b></td><td class="r"><b>${p.o}</b></td><td><span class="state ${p.tone}">${esc(p.st)}</span></td></tr>`).join('');
  const linhas = vm.linhas.map((l) => `<tr${tipAttr(l.tip)}><td><b>${esc(l.tk)}</b></td><td class="r">${l.comum}</td><td class="r">${l.valor} €</td><td class="r">${l.irs} €</td><td class="r ${l.poupTone}">${l.poup}${l.poup === 'n/d' ? '' : ' €'}</td><td class="r ${l.deltaTone}">${l.delta}${l.delta === 'n/d' ? '' : ' €'}</td><td><span class="state ${l.tone}">${esc(l.st)}</span></td></tr>`).join('');
  const quando = vm.quando.length ? `<div class="htbl"><table class="n"><thead><tr><th>ETF</th><th class="r">IRS hoje</th><th>A partir de</th><th class="r">IRS nesse dia</th><th class="r">Poupas</th></tr></thead><tbody>${vm.quando.map((q) => `<tr><td><b>${esc(q.tk)}</b></td><td class="r">${q.hoje} €</td><td>${q.d}</td><td class="r">${q.irs} €</td><td class="r ok">${q.menos} €</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Esperar por uma queda para vender não é um plano: o que compras caiu o mesmo.</p>` : '';
  const resto = d.linhas.filter((t) => !vm.agir.includes(t));
  const M = mais('semelhancas', [
    { id: 'repete', t: 'O que se repete, par a par', v: vm.pares.length + (vm.pares.length === 1 ? ' par' : ' pares'), ...(vm.nSem ? { tone: 'warn', chip: vm.nSem + ' por classificar' } : {}), html: `<div class="htbl"><table class="n"><thead><tr><th>Par</th><th class="r">Em comum</th><th>Leitura</th></tr></thead><tbody>${pares}</tbody></table></div>
${vm.umSo ? `<p class="hmsg">${esc(vm.umSo)}</p>` : ''}${vm.semTipo ? `<p class="hmsg warn">${esc(vm.semTipo)}</p>` : ''}` },
    { id: 'juntar', t: 'Juntar no ' + vm.dest.tk + ' ou manter, ETF a ETF', v: 'ao fim de ' + vm.anos + ' anos', html: `${resto.map((t) => `<p class="hint">${esc(t)}</p>`).join('')}
<div class="htbl"><table class="n"><thead><tr><th>Vender</th><th class="r">Em comum</th><th class="r">Valor</th><th class="r">IRS hoje</th><th class="r">TER por ano</th><th class="r">Juntar a ${vm.anos} anos</th><th>Decisão</th></tr></thead><tbody>${linhas}</tbody></table></div>
${vm.conjunto ? `<p class="fine">${esc(vm.conjunto)}</p>\n` : ''}${vm.avisos.map((t) => `<p class="fine">${esc(t)}</p>`).join('')}` },
    (vm.quando.length || vm.pagar) && { id: 'quando', t: 'Quando pagas, e quando custa menos', v: vm.proxima ? 'próxima descida a ' + vm.proxima : '', html: `${vm.pagar ? `<p class="hint">${esc(vm.pagar)}</p>` : ''}${quando}` },
  ]);
  el.innerHTML = `<p class="hhead"><span class="state none">estimativa, não é aconselhamento financeiro</span></p>
${essencial({ t: d.frase, tone: d.tone }, vm.agir.map((t) => `<p class="hint">${esc(t)}</p>`).join(''))}
<div class="segs" role="group" aria-label="ETF onde juntar"><span>Juntar no</span>${vm.dests.map((x) => `<button type="button" class="seg" data-dest="${esc(x.isin)}" aria-pressed="${x.sel}">${esc(x.tk)}${x.plano ? ' (plano)' : ''}</button>`).join('')}</div>
<div class="segs" role="group" aria-label="Horizonte"><span>Ao fim de</span>${vm.anosOpts.map((o) => `<button type="button" class="seg" data-anos="${o.a}" aria-pressed="${o.sel}">${o.a} anos</button>`).join('')}</div>
<div class="ftiles">${tiles}</div>
${vm.temCenario ? '' : '<p class="hmsg warn">Para decidir, falta o cenário base (o retorno anual das ações). <a href="#perfil" data-setup="falta">Completar o perfil</a></p>'}
<p class="fine">${esc(vm.nota)}</p>
${M.ver}
${M.area}`;
}

export function renderSemEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
