// The Semelhanças tab: which equity ETFs of the portfolio hold the same companies, and what joining them into one
// would cost and give. Four parts:
//   1. how much each pair has in common, estimated from the regions each kind of index covers (public facts: the focus
//      and the US weight of each ETF, and the rounded split of each kind of index between regions, UNIVERSOS);
//   2. the equity part by region, and the one ETF it is closest to;
//   3. a simulation of selling each of the others into one ETF (the plan's, by default): the IRS of the sale today
//      (FIFO lots, exclusion by holding period, on top of the year's sales), the yearly cost saved (TER), and the value
//      after tax against keeping both, at the return of the base scenario;
//   4. how much is paid and when, the dates on which the sale costs less, and the way to join without selling.
// With the series of Histórico, the indices behind the ETFs are compared since 1999. Personal parts come from the
// settings (the plan's equity ETF, the base scenario) and the CSV; nothing here is a rule of the page's owner.
import { fmt, pct, sg, dt, addY, excl, IRS } from './engine.js';
import { stats, corr, lab as mesLab } from './historico.js';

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
// factsheets of 2026 (MSCI World at 30/06/2026: 72,45% US, and outside it about 57% in Europe; in the all-world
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
const COLS = [['us', 'EUA'], ['eu', 'Europa'], ['od', 'Outros desenvolvidos'], ['em', 'Emergentes'], ['sc', 'Small caps']];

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
const colunas = (v) => { const c = { us: 0, eu: 0, od: 0, em: 0, sc: 0 }; for (const k in v) c[k[0] === 's' ? 'sc' : k] += v[k]; return c; };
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
  return C.pos.filter((p) => p.classe === 'Ações').map((p) => {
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
//   irs0: the IRS the sale adds to the year's (negative when a loss lowers it); irsSo: the IRS of the sale alone;
//   poupTer: euros a year saved in costs, at today's value; fica, junta: the value after tax at the horizon, keeping
//   and joining; delta: junta less fica; be: the first year from which joining is worth at least as much in every
//   year up to MAX_ANOS (null: none; a year in which it pays may be followed by one in which it does not, when a lot
//   kept reaches a rate the new lot has not yet); datas: the days on which a lot changes rate and the sale alone, at
//   today's values, costs less.
export function fusao(lots, terO, terD, { av, r = null, anos = 10, trAno = 0 }) {
  let V = 0, custo = 0, tr0 = 0;
  lots.forEach((l) => { V += l.valor; custo += l.custo; tr0 += (l.valor - l.custo) * (1 - excl(l.d, av)); });
  const irs0 = Math.max(0, IRS * (trAno + tr0)) - Math.max(0, IRS * trAno);
  const dTer = terO === null || terD === null ? null : terO - terD;
  const out = { V, custo, ganho: V - custo, tr0, irs0, irsSo: Math.max(0, IRS * tr0), dTer, poupTer: dTer === null ? null : V * dTer / 100, fica: null, junta: null, delta: null, be: null };
  const dias = new Set();
  lots.forEach((l) => [addY(l.d, 2, 1), addY(l.d, 5), addY(l.d, 8)].forEach((d) => { if (d > av) dias.add(d); }));
  let antes = out.irsSo;
  out.datas = [...dias].sort().map((d) => { let t = 0; lots.forEach((l) => { t += (l.valor - l.custo) * (1 - excl(l.d, d)); }); return { d, irs: Math.max(0, IRS * t) }; })
    .filter((x) => { const desce = x.irs < antes - 0.005; if (desce) antes = x.irs; return desce; });
  const curtos = lots.filter((l) => addY(l.d, 0, 365) > av).map((l) => addY(l.d, 0, 365)).sort();
  out.curtos = curtos.length;
  out.ate365 = curtos.length ? curtos[curtos.length - 1] : null;
  if (r === null || dTer === null) return out;
  const rD = r / 100, rO = rD - dTer / 100;
  const em = (H) => {
    const fim = addY(av, H), gO = Math.pow(1 + rO, H), gD = Math.pow(1 + rD, H);
    let t = 0;
    lots.forEach((l) => { t += (l.valor * gO - l.custo) * (1 - excl(l.d, fim)); });
    const fica = V * gO - Math.max(0, IRS * t);
    const compra = V - ORDEM - irs0, fimV = (compra - ORDEM) * gD;
    const junta = fimV - Math.max(0, IRS * (fimV - compra) * (1 - excl(av, fim)));
    return { fica, junta, delta: junta - fica };
  };
  let ult = 0; // the last year in which keeping is worth more
  for (let H = 1; H <= MAX_ANOS; H++) if (em(H).delta < 0) ult = H;
  out.be = ult < MAX_ANOS ? ult + 1 : null;
  return Object.assign(out, em(anos));
}

// C, M, S, inst: as in the other tabs; base: the ETF base, normalised, or null; D: the series of Histórico, prepared,
// or null; ui: UI.
export function semVM(C, M, S, inst, base, D, ui) {
  const f = fmt, AV = C.av, AC = C.AC;
  const F = fichas(C, M, inst, base);
  if (F.length < 2) return { falta: F.length ? 'Só tens um ETF de ações (' + F[0].tk + '): não há fundos repetidos a apontar.' : 'Não tens ETF de ações: não há fundos repetidos a apontar.' };
  const by = Object.fromEntries(F.map((x) => [x.isin, x]));
  const p1 = (v) => pct(v, 1), terTxt = (t) => (t === null ? 'n/d' : f(t, 2) + '%');
  const semTipo = F.filter((x) => !x.v).map((x) => x.tk), semEua = F.filter((x) => !x.v && x.u).map((x) => x.tk); // semEua: the kind is known, the US weight is not

  // Histórico: the index of each kind, once, since the first month of the series.
  const hist = {};
  if (D) F.forEach((x) => { const k = x.u && UNIVERSOS[x.u].serie; if (k && D.r[k] && !hist[k]) hist[k] = { k, nome: UNIVERSOS[x.u].indice, st: stats(D, { [k]: 1 }), tks: [] }; if (k && hist[k]) hist[k].tks.push(x.tk); });
  const desde = D ? mesLab(D, 1) : ''; // the month of the first return

  // 1. The pairs, the most alike first.
  const pares = [];
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const a = F[i], b = F[j], c = comum(a.v, b.v), o = c ? c.o : null, nv = nivel(o);
    const partes = c ? COLS.map(([k, nome]) => [nome, colunas(c.por)[k]]).filter((q) => q[1] >= 0.05) : [];
    const lin = [['Em comum', o === null ? 'n/d' : p1(o), nv.tone === 'none' ? null : nv.tone]];
    partes.forEach(([nome, v]) => lin.push([nome + ' em comum', p1(v)]));
    if (c) { const tot = (v) => Object.values(v).reduce((s, x) => s + x, 0); lin.push(['Só no ' + a.tk, p1(Math.max(0, tot(a.v) - o))], ['Só no ' + b.tk, p1(Math.max(0, tot(b.v) - o))]); }
    lin.push(['TER', a.tk + ' ' + terTxt(a.ter) + ' · ' + b.tk + ' ' + terTxt(b.ter)]);
    let passado = '';
    const ka = a.u && UNIVERSOS[a.u].serie, kb = b.u && UNIVERSOS[b.u].serie;
    if (hist[ka] && hist[kb] && ka !== kb) {
      const A = hist[ka], B = hist[kb], n = A.st.roll[10].an.length, mais = A.st.roll[10].an.filter((x, q) => x > B.st.roll[10].an[q]).length, cr = corr(D.r[ka], D.r[kb]);
      lin.push(['Correlação mensal desde ' + desde, f(cr, 2)], ['Retorno por ano', A.nome + ' ' + p1(A.st.cagr * 100) + ' · ' + B.nome + ' ' + p1(B.st.cagr * 100)], ['Períodos de 10 anos em que o ' + A.nome + ' rendeu mais', mais + ' de ' + n]);
      passado = A.nome + ' e ' + B.nome + ': correlação mensal de ' + f(cr, 2) + '; o ' + A.nome + ' rendeu mais em ' + mais + ' dos ' + n + ' períodos de 10 anos.';
    }
    pares.push({ a: a.tk, b: b.tk, ia: a.isin, ib: b.isin, oN: o, o: o === null ? 'n/d' : p1(o), st: nv.lab, tone: nv.tone, passado,
      comum: !c ? 'Sem o tipo de índice de ' + joinE([a, b].filter((x) => !x.v).map((x) => x.tk)) + '.' : partes.length ? partes.map(([nome, v]) => nome + ' ' + p1(v)).join(', ') : 'Nenhuma região em comum.',
      tip: tip(a.tk + ' e ' + b.tk, lin, (a.u && b.u ? UNIVERSOS[a.u].nome + (a.u === b.u ? ': o mesmo tipo de índice nos dois.' : ' e ' + UNIVERSOS[b.u].nome.toLowerCase() + '.') : '') + ' Estimativa pelas regiões de cada índice, não título a título.') });
  }
  pares.sort((x, y) => (y.oN === null ? -1 : y.oN) - (x.oN === null ? -1 : x.oN));
  const topo = pares[0].oN === null ? null : pares[0];

  // 2. The equity part by region, and the one ETF closest to all of it.
  const com = F.filter((x) => x.v), vCom = com.reduce((s, x) => s + x.valor, 0), mistura = {};
  com.forEach((x) => { for (const k in x.v) mistura[k] = (mistura[k] || 0) + x.v[k] * x.valor / vCom; });
  const cel = (v) => COLS.map(([k]) => { const c = colunas(v)[k]; return c >= 0.05 ? p1(c) : ''; });
  const regRows = F.map((x) => ({ tk: x.tk, nome: x.nome, tipo: x.u ? UNIVERSOS[x.u].nome + (x.imi ? ', com small caps' : '') : 'por classificar', peso: p1(AC ? x.valor / AC * 100 : 0), ter: terTxt(x.ter), cols: x.v ? cel(x.v) : COLS.map(() => 'n/d') }));
  const comTer = F.filter((x) => x.ter !== null), vTer = comTer.reduce((s, x) => s + x.valor, 0);
  const terMed = vTer ? comTer.reduce((s, x) => s + x.ter * x.valor, 0) / vTer : null;
  const regTot = { peso: '100%', ter: terMed === null ? 'n/d' : f(terMed, 2) + '%', cols: com.length ? cel(mistura) : COLS.map(() => 'n/d') };
  const umSo = com.map((x) => ({ x, o: comum(mistura, x.v).o })).sort((a, b) => b.o - a.o)[0] || null;

  // 3. Joining into one ETF: the visitor's choice, else the plan's equity ETF when it is held, else the closest one.
  const pl = S.plano || null, plEq = pl && by[pl.acoesIsin] ? pl.acoesIsin : null;
  const dest = by[ui.dest] || by[plEq] || (umSo ? umSo.x : F.slice().sort((a, b) => b.valor - a.valor)[0]);
  const anos = ANOS.includes(ui.anos) ? ui.anos : 10;
  const r = S.cenario && typeof S.cenario.acoes === 'number' ? S.cenario.acoes : null;
  const anoAV = AV.slice(0, 4), trAno = C.realized.filter((x) => x.ano === anoAV).reduce((s, x) => s + (x.rea - x.fee - x.aq) * (1 - x.excl), 0);
  const euaDe = (x) => (x.eua === null ? 60 : x.eua); // as the engine does for an ETF without the figure
  const usA = AC ? C.usac / AC * 100 : 0;
  const linhas = F.filter((x) => x !== dest).map((x) => {
    const c = comum(x.v, dest.v), o = c ? c.o : null, nv = nivel(o), parecido = o !== null && o >= PARECIDO;
    const m = fusao(x.lots, x.ter, dest.ter, { av: AV, r, anos, trAno });
    const usDepois = AC ? (C.usac - x.valor * euaDe(x) / 100 + x.valor * euaDe(dest) / 100) / AC * 100 : 0;
    const expo = 'EUA nas ações de ' + p1(usA) + ' para ' + p1(usDepois);
    const custos = m.dTer === null ? 'TER por indicar em Dados' : m.dTer > 0.0005 ? 'poupa ' + eur(m.poupTer) + ' por ano de TER (' + terTxt(x.ter) + ' contra ' + terTxt(dest.ter) + ')' : m.dTer < -0.0005 ? 'paga mais ' + eur(-m.poupTer) + ' por ano de TER (' + terTxt(x.ter) + ' contra ' + terTxt(dest.ter) + ')' : 'o TER é o mesmo (' + terTxt(dest.ter) + ')';
    const irsTxt = m.irs0 > 0.005 ? eur(m.irs0) + ' de IRS agora' : m.irs0 < -0.005 ? 'menos ' + eur(-m.irs0) + ' no IRS do ano (a menos-valia abate as vendas já feitas)' : 'sem IRS agora';
    const fim = 'ao fim de ' + anos + ' anos';
    let st, tone, txt;
    if (m.dTer === null) { st = 'sem TER'; tone = 'none'; txt = 'Vender o ' + x.tk + ' hoje: ' + irsTxt + '. Sem o TER dos dois ETF não há poupança a comparar: indica-o em Dados, nos instrumentos.'; }
    else if (m.dTer <= 0.0005) { st = 'não compensa'; tone = 'bad'; txt = 'O ' + dest.tk + ' não é mais barato: ' + custos + '. Vender o ' + x.tk + ' hoje: ' + irsTxt + ', e a antiguidade dos lotes volta a zero. Juntar só simplifica a carteira.'; }
    else if (r === null) { st = 'falta o cenário'; tone = 'none'; txt = 'Vender o ' + x.tk + ' hoje: ' + irsTxt + '; ' + custos + '. Com o cenário base das ações, a página diz ao fim de quantos anos a poupança paga a venda.'; }
    else if (m.be !== null && m.be <= anos) { st = 'compensa a partir do ano ' + m.be; tone = 'ok'; txt = 'Vender o ' + x.tk + ' hoje: ' + irsTxt + '; ' + custos + '. A partir do ano ' + m.be + ' juntar vale mais do que manter: ' + fim + ', mais ' + eur(m.delta) + ' depois de IRS.'; }
    else {
      // The horizon may fall on a year in which joining pays before it pays for good: said as it is.
      const noFim = m.delta >= 0 ? fim + ' dá mais ' + eur(m.delta) + ', mas volta a dar menos nos anos seguintes' : fim + (m.be === null ? '' : ' ainda') + ' ficas com menos ' + eur(-m.delta) + ' do que mantendo o ' + x.tk;
      if (m.be === null) { st = 'não compensa'; tone = 'bad'; txt = 'A poupança não paga a venda em ' + MAX_ANOS + ' anos: ' + irsTxt + ', a antiguidade dos lotes volta a zero, e só ' + custos + '. ' + noFim[0].toUpperCase() + noFim.slice(1) + '.'; }
      else { st = 'só a partir do ano ' + m.be; tone = 'warn'; txt = 'Vender o ' + x.tk + ' hoje: ' + irsTxt + '; ' + custos + '. Só a partir do ano ' + m.be + ' juntar vale sempre mais do que manter: ' + noFim + '.'; }
    }
    if (m.tr0 < -0.005 && m.irs0 > IRS * m.tr0 + 0.005) txt += ' A menos-valia do ' + x.tk + ' só abate mais-valias de vendas do mesmo ano: o que sobrar não passa para os anos seguintes, a não ser com englobamento.';
    if (x.pol && dest.pol && x.pol !== dest.pol) txt += dest.pol === 'distribuicao' ? ' O ' + dest.tk + ' distribui dividendos e o ' + x.tk + ' acumula: os dividendos pagam 28% de IRS no ano em que chegam, o que a conta não inclui.' : ' O ' + x.tk + ' distribui dividendos e o ' + dest.tk + ' acumula: deixas de pagar 28% de IRS sobre os dividendos em cada ano, o que a conta não inclui.';
    // Not much alike: the simulation's premise (the same return before costs) does not hold, so the costs give no verdict.
    const premissa = 'A conta supõe que os dois rendem o mesmo antes de custos, o que só vale entre fundos parecidos';
    if (!parecido) {
      st = o === null ? 'por classificar' : 'outra exposição'; tone = 'none';
      txt += o === null ? ' Sem o tipo de índice do ' + (x.v ? dest.tk : x.tk) + ', a página não estima quanto têm em comum. ' + premissa + '.'
        : ' Só ' + p1(o) + ' em comum com o ' + dest.tk + ': não é juntar dois fundos iguais, é trocar de exposição (' + expo + '). ' + premissa + ': essa escolha é do teu perfil, não dos custos.';
    } else if (Math.abs(usDepois - usA) >= 0.05) txt += ' Muda a exposição: ' + expo + '.';
    const lin = [['Em comum com o ' + dest.tk, o === null ? 'n/d' : p1(o)], ['Valor', eur(m.V)], ['Custo', eur(m.custo)], ['Mais-valia latente', sg(m.ganho) + ' €', m.ganho >= 0 ? 'ok' : 'bad'], ['Mais-valia tributável (com as exclusões)', eur(m.tr0)], ['IRS da venda hoje', eur(m.irs0)], ['Ordens (venda e compra)', eur(2 * ORDEM)]];
    if (m.poupTer !== null) lin.push(['TER poupado por ano', sg(m.poupTer) + ' €', m.poupTer >= 0 ? 'ok' : 'bad']);
    if (m.delta !== null) lin.push(['Manter, ao fim de ' + anos + ' anos, depois de IRS', eur(m.fica)], ['Juntar, ao fim de ' + anos + ' anos, depois de IRS', eur(m.junta)], ['Diferença', sg(m.delta) + ' €', m.delta >= 0 ? 'ok' : 'bad']);
    return { x, m, o, parecido, tk: x.tk, comum: o === null ? 'n/d' : p1(o), nivel: nv, valor: f(m.V, 2), ganho: sg(m.ganho), ganhoTone: m.ganho >= 0 ? 'ok' : 'bad', irs: f(m.irs0, 2),
      ter: terTxt(x.ter) + ' para ' + terTxt(dest.ter), poup: m.poupTer === null ? 'n/d' : sg(m.poupTer), poupTone: m.poupTer === null ? '' : m.poupTer > 0.005 ? 'ok' : m.poupTer < -0.005 ? 'bad' : '',
      delta: m.delta === null ? 'n/d' : sg(m.delta), deltaTone: m.delta === null ? '' : m.delta >= 0 ? 'ok' : 'bad', st, tone, txt,
      tip: tip('Juntar o ' + x.tk + ' no ' + dest.tk, lin, (r === null ? '' : 'Retorno de ' + f(r, 1) + '% ao ano no ' + dest.tk + '; ') + 'IRS à data de avaliação (' + dt(AV) + '); estimativa.') };
  });

  // The ones much alike the chosen ETF, sold together: their IRS is the year's with them less the year's without.
  const par = linhas.filter((l) => l.parecido), alvo = par.length ? par : linhas, tks = alvo.map((l) => l.tk);
  const trJ = alvo.reduce((s, l) => s + l.m.tr0, 0), irsJ = Math.max(0, IRS * (trAno + trJ)) - Math.max(0, IRS * trAno);
  const poupJ = alvo.every((l) => l.m.poupTer !== null) ? alvo.reduce((s, l) => s + l.m.poupTer, 0) : null;
  const vJ = alvo.reduce((s, l) => s + l.m.V, 0), gJ = alvo.reduce((s, l) => s + l.m.ganho, 0), irsLinhas = alvo.reduce((s, l) => s + l.m.irs0, 0);
  const os = (a) => joinE(a.map((t) => 'o ' + t));
  const juntas = (semTipo.length ? 'Sem contar ' + os(semTipo) + ', as tuas ações são ' : 'Juntas, as tuas ações são ') + (umSo ? p1(umSo.o) + ' iguais a um só ' + umSo.x.tk : '');
  const ano1 = +anoAV + 1;

  // In short: the answers to the three questions of the page.
  const muito = pares.filter((q) => q.oN !== null && q.oN >= PARECIDO);
  const resumo = [];
  resumo.push(muito.length ? 'Semelhança: ' + joinE(muito.slice(0, 3).map((q) => q.a + ' e ' + q.b + ' têm ' + q.o + ' em comum')) + (muito.length > 3 ? ', entre outros pares' : '') + '. ' + (umSo ? juntas + '.' : '')
    : topo ? 'Semelhança: os teus ETF de ações repetem-se pouco. O par mais parecido, ' + topo.a + ' e ' + topo.b + ', tem ' + topo.o + ' em comum.' : 'Semelhança: sem o tipo de índice destes ETF, a página não estima o que têm em comum.');
  resumo.push('Retorno: dois fundos com as mesmas empresas rendem o mesmo antes de custos. Juntar não muda o retorno esperado; muda o custo anual (TER) e, quando os índices diferem, a exposição a cada região.');
  if (par.length) {
    const sim = par.filter((l) => l.m.be !== null && l.m.be <= anos).map((l) => l.tk), nao = par.filter((l) => !sim.includes(l.tk)).map((l) => l.tk);
    resumo.push('Impostos: vender hoje ' + os(tks) + ' para comprar ' + dest.tk + ' ' + (irsJ > 0.005 ? 'custa ' + eur(irsJ) + ' de IRS' : 'não paga IRS') + ' e põe a antiguidade desses lotes a zero' + (poupJ === null ? '.' : poupJ > 0.005 ? '; em troca poupas ' + eur(poupJ) + ' por ano de TER.' : poupJ < -0.005 ? ', e ainda pagas mais ' + eur(-poupJ) + ' por ano de TER.' : ', sem poupar TER.') +
      (r === null ? '' : sim.length && !nao.length ? ' A ' + anos + ' anos, compensa.' : sim.length ? ' A ' + anos + ' anos, compensa vender ' + os(sim) + ' e não ' + os(nao) + '.' : ' A ' + anos + ' anos, não compensa.'));
    resumo.push('Sem vender: deixa de reforçar ' + os(tks) + ' e põe os reforços no ' + dest.tk + '. A carteira junta-se aos poucos, sem IRS e sem perder a antiguidade.');
  } else resumo.push('Impostos: nenhum dos outros ETF tem mais de ' + PARECIDO + '% em comum com o ' + dest.tk + '. Vender um para comprar o outro é trocar de exposição, e paga IRS sobre a mais-valia.');

  // 4. How much and when.
  const pagar = 'Juntar é vender um ETF e comprar outro, e a venda paga IRS: 28% da mais-valia de cada lote, menos a parte isenta pela antiguidade. Vender hoje ' + os(tks) + ' (' + eur(vJ) + ', ' + (gJ >= 0 ? 'mais-valia de ' + eur(gJ) : 'menos-valia de ' + eur(-gJ)) + '): ' + (irsJ > 0.005 ? eur(irsJ) + ' de IRS' : irsJ < -0.005 ? 'menos ' + eur(-irsJ) + ' no IRS do ano' : 'sem IRS') +
    (Math.abs(trAno) >= 0.005 ? ', contando com o saldo das vendas já feitas em ' + anoAV + ' (' + sg(trAno) + ' €)' : '') + '. O imposto não sai na venda: recebes o valor todo, declaras a venda no IRS de ' + anoAV + ', até 30/06/' + ano1 + ' (o anexo e o quadro estão na Fiscalidade), e pagas com a nota de cobrança, em regra até 31/08/' + ano1 + '. A simulação tira-o do que reinvestes, para a comparação ser justa.';
  const curtos = alvo.filter((l) => l.m.curtos);
  const zero = 'O ETF comprado com o dinheiro da venda é um lote novo: só tem 10% da mais-valia isenta daqui a 2 anos e 1 dia, 20% aos 5 anos e 30% aos 8. Os lotes vendidos perdem a antiguidade que já tinham.' +
    (curtos.length ? ' Atenção aos lotes com menos de 365 dias (' + curtos.map((l) => l.m.curtos + ' no ' + l.tk + ', até ' + dt(l.m.ate365)).join('; ') + '): vendê-los com mais-valia pode obrigar ao englobamento se o teu rendimento coletável chegar ao último escalão (ver Fiscalidade).' : '');
  const comData = alvo.filter((l) => l.m.datas.length);
  const quando = (comData.length ? 'Aos valores de hoje, o IRS da venda baixa quando um lote muda de taxa: ' + comData.map((l) => l.tk + ', ' + l.m.datas.slice(0, 2).map((d) => eur(d.irs) + ' a partir de ' + dt(d.d)).join(' e ') + ' (hoje ' + eur(l.m.irsSo) + ')').join('; ') + (Math.abs(trAno) >= 0.005 ? ', cada venda sozinha, sem o saldo das vendas já feitas em ' + anoAV : '') + '. '
    : alvo.some((l) => l.m.irsSo > 0.005) ? 'Nenhum destes lotes muda de taxa nos próximos anos. ' : '') +
    'Um ETF sem mais-valia vende-se sem IRS, e uma menos-valia abate as mais-valias de outras vendas do mesmo ano. Esperar por uma queda para vender não é um plano: o que compras caiu o mesmo.';
  const custoFicar = alvo.filter((l) => l.m.poupTer !== null && l.m.poupTer > 0.005);
  const semVender = 'Deixar de reforçar ' + os(tks) + ' e pôr os reforços no ' + dest.tk + ' não paga IRS: o peso ' + (tks.length > 1 ? 'deles' : 'dele') + ' desce com cada reforço e os lotes continuam a ganhar antiguidade. ' +
    (custoFicar.length ? 'Manter ' + os(custoFicar.map((l) => l.tk)) + ' custa mais ' + eur(custoFicar.reduce((s, l) => s + l.m.poupTer, 0)) + ' por ano de TER do que no ' + dest.tk + ', aos valores de hoje. ' : '') +
    (pl ? (pl.acoesIsin === dest.isin ? 'O teu plano já reforça as ações só no ' + dest.tk + '.' : 'O teu plano reforça as ações no ' + inst(pl.acoesIsin).tk + ': juntar no ' + dest.tk + ' é uma mudança ao plano, a decidir antes.') : 'Sem plano definido, a página não sabe para onde vão os teus reforços.');

  const hs = Object.values(hist);
  const histVM = hs.length ? { desde, rows: hs.map((h) => ({ nome: h.nome, tks: h.tks.join(', '), cagr: p1(h.st.cagr * 100), sd: p1(h.st.sd * 100), mdd: p1(h.st.mdd.dd * 100) })), pares: [...new Set(pares.map((q) => q.passado).filter(Boolean))] } : null;

  return {
    falta: '', resumo, semTipo: semTipo.length ? joinE(semTipo) + (semTipo.length > 1 ? ' ficam' : ' fica') + ' fora da estimativa: a página só compara índices gerais de ações (EUA, Europa, mundo, emergentes, small caps) dos ETF que conhece, e não adivinha os outros.' + (semEua.length ? ' Ao ' + joinE(semEua) + ' só falta o peso dos EUA: indica-o em Dados, nos instrumentos.' : '') : '',
    tiles: [
      { fig: topo ? pct(topo.oN, 0) : 'n/d', b: topo ? topo.a + ' e ' + topo.b + ': o par mais parecido' : 'Sem pares por comparar', p: 'A parte de cada fundo que é igual à do outro, estimada pelas regiões que cada índice cobre.' },
      { fig: umSo ? pct(umSo.o, 0) : 'n/d', b: umSo ? 'iguais a um só ' + umSo.x.tk : 'Sem estimativa', p: 'As tuas ações, todas juntas' + (semTipo.length ? ' (sem ' + os(semTipo) + ')' : '') + ', face a esse fundo sozinho' + (terMed !== null && umSo && umSo.x.ter !== null ? ': pagas ' + f(terMed, 2) + '% de TER em média, ele custa ' + f(umSo.x.ter, 2) + '%.' : '.') },
      { fig: f(Math.max(0, irsJ)) + ' €', b: 'de IRS para juntar hoje no ' + dest.tk, p: 'Vendendo ' + os(tks) + '.' + (poupJ === null ? '' : poupJ > 0.005 ? ' Poupança de TER: ' + eur(poupJ) + ' por ano.' : ' Sem poupança de TER.') },
    ],
    pares, colsLab: COLS.map((c) => c[1]), regRows, regTot,
    umSo: umSo ? juntas + (umSo.x.ter !== null && terMed !== null ? ', que custa ' + f(umSo.x.ter, 2) + '% por ano; hoje pagas em média ' + f(terMed, 2) + '%' : '') + '.' : '',
    dest: { isin: dest.isin, tk: dest.tk }, dests: F.map((x) => ({ isin: x.isin, tk: x.tk, sel: x === dest, plano: !!pl && pl.acoesIsin === x.isin })),
    anos, anosOpts: ANOS.map((a) => ({ a, sel: a === anos })), linhas, temCenario: r !== null,
    simNota: 'Cada linha é a venda desse ETF sozinha' + (alvo.length > 1 && Math.abs(irsLinhas - irsJ) > 0.005 ? ' (vendidos no mesmo ano, ' + os(tks) + ' somam as mais e as menos-valias com as do ano: ' + (irsJ > 0.005 ? eur(irsJ) + ' de IRS' : irsJ < -0.005 ? 'menos ' + eur(-irsJ) + ' no IRS do ano' : 'sem IRS') + ' no conjunto)' : '') + '. Pressupostos: os dois ETF rendem o mesmo antes de custos' + (r === null ? '' : ' (' + f(r, 1) + '% ao ano no ' + dest.tk + ', o cenário base das ações; o que vendes rende a diferença de TER a menos ou a mais)') + '; o IRS da venda sai do que reinvestes; ' + eur(ORDEM, 0) + ' por ordem; no fim do horizonte vende-se tudo nos dois casos, cada lote à taxa da sua antiguidade. Diferença: o valor depois de IRS ao juntar menos o de manter. IRS à data de avaliação (' + dt(AV) + ', a dos preços em uso).',
    notas: [['Quanto pagas e quando', pagar], ['A antiguidade volta a zero', zero], ['Quando custa menos', quando], ['Juntar sem vender', semVender]],
    hist: histVM, semHist: !D,
  };
}

export function renderSem(el, vm) {
  if (vm.falta) { el.innerHTML = `<div class="empty"><p>${esc(vm.falta)}</p></div>`; return; }
  const tiles = vm.tiles.map((t) => `<div class="ft"><div class="fig d n">${esc(t.fig)}</div><b>${esc(t.b)}</b><p>${esc(t.p)}</p></div>`).join('');
  const pares = vm.pares.map((p) => `<tr${tipAttr(p.tip)}><td><b>${esc(p.a)}</b> e <b>${esc(p.b)}</b></td><td class="r"><b>${p.o}</b></td><td class="wrap">${esc(p.comum)}</td><td><span class="state ${p.tone}">${esc(p.st)}</span></td></tr>`).join('');
  const reg = vm.regRows.map((r) => `<tr><td title="${esc(r.nome)}"><b>${esc(r.tk)}</b></td><td class="wrap">${esc(r.tipo)}</td><td class="r">${r.peso}</td>${r.cols.map((c) => `<td class="r">${c}</td>`).join('')}<td class="r">${r.ter}</td></tr>`).join('')
    + `<tr class="hi"><td colspan="2">As tuas ações</td><td class="r">${vm.regTot.peso}</td>${vm.regTot.cols.map((c) => `<td class="r">${c}</td>`).join('')}<td class="r">${vm.regTot.ter}</td></tr>`;
  const linhas = vm.linhas.map((l) => `<tr${tipAttr(l.tip)}><td><b>${esc(l.tk)}</b></td><td class="r">${l.comum}</td><td class="r">${l.valor} €</td><td class="r ${l.ganhoTone}">${l.ganho} €</td><td class="r">${l.irs} €</td><td class="r">${esc(l.ter)}</td><td class="r ${l.poupTone}">${l.poup}${l.poup === 'n/d' ? '' : ' €'}</td><td class="r ${l.deltaTone}">${l.delta}${l.delta === 'n/d' ? '' : ' €'}</td><td><span class="state ${l.tone}">${esc(l.st)}</span></td></tr>`).join('');
  const porque = vm.linhas.map((l) => `<p class="hmsg ${l.tone === 'none' ? '' : l.tone}"><b>${esc(l.tk)} no ${esc(vm.dest.tk)}:</b> ${esc(l.txt)}</p>`).join('');
  const hist = vm.hist ? `<section class="hcard"><div class="hh"><h2>Os índices por trás, desde ${esc(vm.hist.desde)}</h2></div>
<div class="htbl"><table class="n"><thead><tr><th>Índice</th><th>Os teus ETF deste tipo</th><th class="r">Retorno por ano</th><th class="r">Volatilidade</th><th class="r">Pior queda</th></tr></thead><tbody>${vm.hist.rows.map((h) => `<tr><td>${esc(h.nome)}</td><td>${esc(h.tks)}</td><td class="r">${h.cagr}</td><td class="r">${h.sd}</td><td class="r">${h.mdd}</td></tr>`).join('')}</tbody></table></div>
${vm.hist.pares.map((t) => `<p class="fine">${esc(t)}</p>`).join('')}
<p class="fine">Retornos mensais em euros de um índice de cada tipo, com dividendos reinvestidos e TER descontado (as séries do Histórico). O passado não diz qual vai render mais: mostra só que índices com as mesmas empresas andam juntos.</p></section>` : '';
  el.innerHTML = `<p class="hhead"><span class="state none">estimativa, não é aconselhamento financeiro</span></p>
<div class="ftiles">${tiles}</div>
<section class="hcard smr"><div class="hh"><h2>Em resumo</h2></div><ul>${vm.resumo.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>
<section class="hcard"><div class="hh"><h2>O que os teus ETF de ações têm em comum</h2></div>
<div class="htbl"><table class="n"><thead><tr><th>Par</th><th class="r">Em comum</th><th>Onde se repetem</th><th>Leitura</th></tr></thead><tbody>${pares}</tbody></table></div>
${vm.semTipo ? `<p class="hmsg warn">${esc(vm.semTipo)}</p>` : ''}
<p class="fine">Em comum: região a região, o menor dos dois pesos, somado. É uma estimativa pelas regiões que cada tipo de índice cobre, não uma comparação título a título: dentro da mesma região, dois índices de fornecedores diferentes não têm exatamente as mesmas empresas. Acima de ${IGUAL}%, quase o mesmo fundo; acima de ${PARECIDO}%, muito parecidos.</p></section>
<section class="hcard"><div class="hh"><h2>As tuas ações, por região</h2></div>
<div class="htbl"><table class="n"><thead><tr><th>ETF</th><th>Tipo de índice</th><th class="r">Peso nas ações</th>${vm.colsLab.map((c) => `<th class="r">${esc(c)}</th>`).join('')}<th class="r">TER</th></tr></thead><tbody>${reg}</tbody></table></div>
${vm.umSo ? `<p class="hmsg">${esc(vm.umSo)}</p>` : ''}</section>
<section class="hcard"><div class="hh"><h2>Juntar num só ETF: quanto custa e quanto rende</h2><span class="state none">simulação</span></div>
<div class="segs" role="group" aria-label="ETF onde juntar"><span>Juntar no</span>${vm.dests.map((d) => `<button type="button" class="seg" data-dest="${esc(d.isin)}" aria-pressed="${d.sel}">${esc(d.tk)}${d.plano ? ' (plano)' : ''}</button>`).join('')}</div>
<div class="segs" role="group" aria-label="Horizonte"><span>Ao fim de</span>${vm.anosOpts.map((o) => `<button type="button" class="seg" data-anos="${o.a}" aria-pressed="${o.sel}">${o.a} anos</button>`).join('')}</div>
<div class="htbl"><table class="n"><thead><tr><th>Vender</th><th class="r">Em comum com o ${esc(vm.dest.tk)}</th><th class="r">Valor</th><th class="r">Mais-valia</th><th class="r">IRS agora</th><th class="r">TER</th><th class="r">TER poupado por ano</th><th class="r">Diferença a ${vm.anos} anos</th><th>Compensa?</th></tr></thead><tbody>${linhas}</tbody></table></div>
${porque}
${vm.temCenario ? '' : '<p class="hmsg warn">Para ver ao fim de quantos anos a poupança paga a venda, falta o cenário base (o retorno anual das ações). <a href="#perfil" data-setup="falta">Completar o perfil</a></p>'}
<p class="fine">${esc(vm.simNota)}</p></section>
<div class="pnotes">${vm.notas.map(([b, p]) => `<div class="pn"><b>${esc(b)}</b><p>${esc(p)}</p></div>`).join('')}</div>
${hist}
<p class="fine">Tipo de índice, peso dos EUA e TER: a lista de ETF que a página conhece (ou a base de Recomendações, ou o que corrigiste em Dados). A repartição de cada tipo de índice pelas outras regiões é aproximada. ${vm.semHist ? 'Com as séries do Histórico, a página compara também os índices desde 1999. ' : ''}Confirma a composição de cada fundo na ficha do emitente antes de decidir.</p>`;
}

export function renderSemEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
