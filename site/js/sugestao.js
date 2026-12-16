// The profile of the setup (setup.js): the model profiles, the rule that suggests one, what the imported CSV already
// answers, the seven parts of a complete profile and the profile in words. Pure functions. The table is a method, not
// advice and not anyone's choice: the user picks, and can change every number in Dados.
//
// Equity weights: from the worst drop since 1999 of a portfolio of world shares (FTSE All-World, in euros) and euro
// money market, rebalanced once a year, measured on the index series of Histórico: 10% -2%, 25% -10%, 40% -20%,
// 60% -32%, 80% -44%. Horizons: the shortest rolling window after which that mix never ended below its start.
import { addM, fmt } from './engine.js';

export const NIVEIS = [
  { k: 'protecao', nome: 'Proteção', a: [10, 0, 15], d: [65, 55, 75], l: [25, 20, 35], queda: 2, ano: 2020, rec: '2 anos' },
  { k: 'prudente', nome: 'Prudente', a: [25, 15, 35], d: [55, 45, 65], l: [20, 15, 25], queda: 10, ano: 2009, rec: '4 anos' },
  { k: 'equilibrado', nome: 'Equilibrado', a: [40, 30, 50], d: [45, 35, 55], l: [15, 10, 20], queda: 20, ano: 2003, rec: '5 anos' },
  { k: 'crescimento', nome: 'Crescimento', a: [60, 50, 70], d: [30, 20, 40], l: [10, 5, 15], queda: 32, ano: 2003, rec: '6 anos' },
  { k: 'dinamico', nome: 'Dinâmico', a: [80, 70, 90], d: [12, 5, 20], l: [8, 3, 13], queda: 44, ano: 2003, rec: '7 anos' },
];
// What the money is for: [key, label, in the sentence, the date cannot wait].
export const OBJETIVOS = [
  ['reforma', 'Reforma', 'a reforma', false], ['liberdade', 'Independência financeira', 'a independência financeira', false],
  ['casa', 'Comprar casa', 'comprar casa', true], ['filhos', 'Filhos e estudos', 'os filhos', true], ['crescer', 'Fazer crescer, sem data', 'fazer crescer o dinheiro', false],
];
// When the money is needed: [key, label, in the sentence, the highest level the horizon allows].
export const PRAZOS = [
  ['p3', 'Menos de 3 anos', 'a menos de 3 anos', 0], ['p5', '3 a 5 anos', 'a 3 a 5 anos', 1], ['p10', '5 a 10 anos', 'a 5 a 10 anos', 2],
  ['p20', '10 a 20 anos', 'a 10 a 20 anos', 3], ['pmais', 'Mais de 20 anos', 'a mais de 20 anos', 4],
];
// The drop accepted, the level is its place in the list: [max %, min %] of the temporary drop (settings risco).
export const QUEDAS = [[5, 2], [10, 5], [20, 10], [35, 20], [45, 35]];
// The return of shares the user expects, % a year; the prudent and favourable scenarios are 2 points either side.
export const RETORNOS = [3, 4, 5, 6, 7];
export const FREQ = { 1: 'todos os meses', 3: 'de três em três meses', 6: 'de seis em seis meses', 12: 'uma vez por ano' };
// The ETF filters the setup sets: public market practice; the user only chooses accumulating or not.
export const FILTROS = { terMax: 0.25, aumMin: 300, anosMin: 3, domicilios: ['IE', 'LU'] };

const CL = ['acoes', 'defensivo', 'liquidez'];
const FUNCAO = { acoes: 'crescer a longo prazo', defensivo: 'amortecer quedas', liquidez: 'reserva à mão' };

// The settings perfil of a level. The user's own words for what each class is for are kept.
export function perfilDe(n, prev) {
  const c = (k, [alvo, min, max]) => ({ alvo, min, max, funcao: (prev && prev[k] && prev[k].funcao) || FUNCAO[k] });
  return { acoes: c('acoes', n.a), defensivo: c('defensivo', n.d), liquidez: c('liquidez', n.l) };
}
// The level of a profile, by its shares (the reserve may have moved the other two); -1 for a profile of one's own.
export function nivelDe(perfil) {
  const a = perfil && perfil.acoes;
  return a ? NIVEIS.findIndex((n) => n.a[0] === a.alvo && n.a[1] === a.min && n.a[2] === a.max) : -1;
}
export const quedaDe = (r) => (r ? QUEDAS.findIndex(([max, min]) => r.max === max && r.min === min) : -1);
export const cenarioDe = (r) => ({ acoes: r, defensivo: 2, prudente: { acoes: r - 2, defensivo: 1.5 }, favoravel: { acoes: r + 2, defensivo: 2.5 } });

// The level the answers suggest, the more careful of the horizon and the drop accepted: { n, porque }, or null while
// an answer is missing. A goal with a date that cannot wait takes one level off the horizon.
export function sugere(sobre, queda) {
  const o = OBJETIVOS.find((x) => x[0] === (sobre || {}).objetivo), p = PRAZOS.find((x) => x[0] === (sobre || {}).prazo);
  if (!o || !p || !(queda >= 0)) return null;
  const tempo = Math.max(0, p[3] - (o[3] ? 1 : 0)), n = Math.min(tempo, queda);
  const porque = tempo < queda
    ? (o[3] && p[3] <= queda ? 'A data não espera, por isso o prazo pesa mais do que a queda que aguentas.' : 'Aguentavas mais quedas, mas o prazo é curto para recuperar delas.')
    : tempo > queda ? 'O prazo permitia mais ações, mas a queda que aguentas decide.' : 'O prazo e a queda que aguentas apontam para o mesmo.';
  return { n, porque };
}

// A reserve kept in the Trade Republic account that is more than the account's target: the target goes up to hold
// it, and the defensive class gives up the difference. Only for a level of the table (a profile of one's own is the
// user's). fe: the reserve (€); T: the portfolio today. { perfil, de, para, defDe, defPara, curto } or null when it
// fits.
export function comReserva(perfil, fe, T) {
  const i = nivelDe(perfil);
  if (i < 0 || !(fe > 0) || !(T > 0)) return null;
  const base = perfilDe(NIVEIS[i], perfil), L = base.liquidez, D = base.defensivo;
  const precisa = Math.ceil(fe / T * 100);
  if (precisa <= L.alvo) return null;
  const mais = Math.min(precisa - L.alvo, D.alvo), novo = { ...base };
  novo.liquidez = { ...L, alvo: L.alvo + mais, min: L.min + mais, max: Math.min(100, L.max + mais) };
  novo.defensivo = { ...D, alvo: D.alvo - mais, min: Math.max(0, D.min - mais), max: Math.max(D.alvo - mais, D.max - mais) };
  return { perfil: novo, de: L.alvo, para: L.alvo + mais, defDe: D.alvo, defPara: D.alvo - mais, curto: L.alvo + mais < precisa };
}

// The usual monthly contribution: per ETF, the buys that come back at about the same amount (within 10%) in at least
// 3 months of the last six, a savings plan or the same buy made by hand, added across ETFs. One-off buys, the first
// build-up of the portfolio and the money of a sale put into another ETF are left out. null when nothing recurs.
export function mensalDe(tx, today) {
  const de = addM(today, -6), by = {};
  for (const t of tx || []) {
    if (t.t !== 'B' || t.d < de) continue;
    const o = by[t.isin] = by[t.isin] || {}, m = t.d.slice(0, 7);
    o[m] = (o[m] || 0) + t.amt;
  }
  let soma = 0;
  for (const meses of Object.values(by)) {
    const v = Object.values(meses);
    let igual = [];
    for (const x of v) { const perto = v.filter((y) => Math.abs(y - x) <= 0.1 * x); if (perto.length > igual.length) igual = perto; }
    if (igual.length >= 3) soma += igual.sort((a, b) => a - b)[Math.floor((igual.length - 1) / 2)];
  }
  return soma > 0 ? Math.round(soma / 10) * 10 : null;
}

// What the imported movements already say: the main ETF of each class, the usual monthly contribution (mensalDe),
// the day of the move to the Portuguese branch, the weight of each class today.
export function doCsv(C, M, today) {
  if (!C || !M) return {};
  const out = {}, big = (cl) => C.pos.filter((p) => p.classe === cl).sort((a, b) => b.valor - a.valor)[0];
  const eq = big('Ações'), df = big('Defensivo');
  if (eq) out.acoesIsin = eq.isin;
  if (df) out.defIsin = df.isin;
  const mensal = mensalDe(C.tx, today);
  if (mensal) out.mensal = mensal;
  if (M.mig && M.mig.length) out.sucursal = M.mig.map((m) => m.d).sort()[0];
  const first = C.tx.map((t) => t.d).concat(M.mov.map((m) => m.d)).sort()[0];
  if (first) out.inicio = first;
  if (C.T) out.peso = { acoes: C.AC / C.T * 100, defensivo: C.DV / C.T * 100, liquidez: C.CASH / C.T * 100 };
  return out;
}

// ---------- the seven parts ----------
// [short name, what is missing without it]
export const PARTES = [
  ['Carteira', 'Sem a carteira, todas as páginas ficam vazias.'],
  ['Objetivo', 'Sem isto, não há perfil sugerido nem limite de queda no Risco.'],
  ['Perfil', 'Sem perfil, o Plano, a Projeção e o Calendário não fazem contas.'],
  ['Reserva', 'Sem isto, o Resumo, o Risco e o Calendário não dizem se a reserva chega.'],
  ['Plano', 'Sem plano, a Projeção fica vazia e o Calendário perde as datas do reforço.'],
  ['Hábitos', 'Sem isto, faltam as revisões no Calendário e os filtros das Recomendações.'],
  ['Ligações', 'Sem isto, os preços ficam parados até importares outro extrato.'],
];
// Which parts are done: true, false, or null for a part that does not apply (the links, in the demo). The reference
// data file is not a part: Histórico and Recomendações say what they lack, and it is imported in Dados.
export function estado({ S, M, code, demo }) {
  return [!!M, !!S.risco, !!(S.perfil && S.cenario), !!S.fundo, !!S.plano, !!(S.revisao && S.filtros && S.conta), demo ? null : !!code];
}
export const contagem = (F) => ({ feitas: F.filter((x) => x === true).length, total: F.filter((x) => x !== null).length });

// The profile in words: per part, a list of [text] (printed), [text, 1] (filled in) and [null, width] (a blank).
export function porExtenso({ S, C, inst, code, demo }) {
  const f = fmt, so = S.sobre || {}, gap = (w) => [null, w], v = (t, w) => (t ? [t, 1] : gap(w));
  const o = OBJETIVOS.find((x) => x[0] === so.objetivo), p = PRAZOS.find((x) => x[0] === so.prazo);
  const pf = S.perfil, n = pf ? NIVEIS[nivelDe(pf)] : null, fu = S.fundo, pl = S.plano, rv = S.revisao, co = S.conta;
  const fora = (S.fora || []).some((x) => x.fundo);
  const tk = (i) => (i ? inst(i).tk : '');
  return [
    [['Tenho '], v(C && f(C.T) + ' €', 8), [' na Trade Republic.']],
    [['Invisto para '], v(o && o[2], 9), [', daqui '], v(p && p[2], 11), [', e aguento uma queda de '], v(S.risco && 'até ' + f(S.risco.max) + '%', 6), [' sem vender.']],
    [['O meu perfil é '], v(pf && (n ? n.nome : 'à medida'), 9), [': '], v(pf && f(pf.acoes.alvo) + '%', 4), [' em ações, '], v(pf && f(pf.defensivo.alvo) + '%', 4), [' no defensivo e '], v(pf && f(pf.liquidez.alvo) + '%', 4), [' na conta.']],
    [['Quero de lado '], v(fu && f(fu.meses) + (fu.meses === 1 ? ' mês' : ' meses'), 6), [' de despesas, '], v(fu && f(fu.meses * fu.despesas) + ' €', 7), [', '], v(fu && (fora ? 'noutro banco' : 'na Trade Republic'), 10), ['.']],
    [['Reforço '], v(pl && f(pl.mensal) + ' €', 6), [' por mês, em '], v(pl && tk(pl.acoesIsin), 5), [' e '], v(pl && tk(pl.defIsin), 5), ['.']],
    [['Revejo tudo '], v(rv && FREQ[rv.freq], 12), ['. A conta rende-me '], v(co && f(co.bruta, 2).replace(/,?0+$/, '') + '%', 4), [' ao ano.']],
    demo ? [['Na demonstração, os preços são inventados e não se atualizam.']]
      : [['Os preços '], v(code && 'atualizam-se com um toque', 12), ['.']],
  ];
}
