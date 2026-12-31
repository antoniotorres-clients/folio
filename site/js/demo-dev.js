// What the demo has only in dev (main.js uses it when the pages of dev are there): the stops of its visit with their figures, and the
// example that Aprender, Empresas, Calendário and Radar de Fundos open with. The accounts and the funds are the real ones; the price is
// fictional and says so. It lives in memory and is gone with the visit.
import { fmt, pct } from './engine.js';
import { PRIMEIRA } from './visita.js';
import { VAZIO as APR } from './aprender-escolhas.js';
import { VAZIO as EMP } from './empresas-precos.js';
import { NADA } from './radar-escolhas.js';
import { evoVM } from './evolucao.js';
import { custosDe } from './posicoes.js';
import { dentroVM } from './dentro.js';
import { riscoVM } from './risco.js';
import { projVM } from './projecao.js';

// Six stops, about ETFs, each on a chart; not in the order of the menu: the companies come right after the ETFs that hold them. The
// other pages, those to study a company among them, are in the menu.
export const STOPS_DEV = [
  { page: 'resumo', at: '#resumo .alloc', t: 'A carteira numa página',
    p: 'Quanto vale, quanto rendeu e se cada classe está dentro do teu perfil.' },
  { page: 'evolucao', at: '#evolucao .evo', t: 'O que puseste e o que vale',
    p: 'Mês a mês, os depósitos ao lado do valor de mercado.' },
  { page: 'posicoes', at: '#posDentro', t: 'Por dentro dos teus ETF',
    p: 'Quanto pesam, onde investem e o que têm em comum.' },
  { page: 'mapa', at: '#mapa .mapa', t: 'As empresas por trás dos ETF',
    p: 'O tamanho é o lucro, a cor é o crescimento das vendas.' },
  { page: 'risco', at: '#risco .crash', t: 'E se a bolsa cair?',
    p: 'Arrasta a queda e vê quanto perderias, e se terias de vender ações.' },
  { page: 'projecao', at: '#projecao .evo', t: 'Até ao teu prazo',
    p: 'Três cenários. Importa o teu extrato e vê os teus: ficam só neste navegador.' },
];

// The figures in the card of each stop: [figure, what it is], at most three. They are read from the same models as the pages, each time
// something is changed on them. x: { C, M, S, inst, base, crash, ui (of Projeção), fechos, mapa: () => the map drawn from the accounts }.
const eur = (v) => fmt(v, 0) + ' €';
export async function numeros(page, x) {
  const { C, M, S, inst } = x, g = C.T - C.depLiq, mais = (v, t) => (v >= 0 ? '+' : '') + t;
  const N = {
    resumo: () => [[eur(C.T), 'vale a carteira'], [mais(g, eur(g)), 'face aos depósitos'], C.tir !== null && [mais(C.tir, pct(C.tir * 100)), 'por ano (TIR)']],
    evolucao: () => { const e = evoVM(M, C, inst, x.fechos); return [[eur(C.depLiq), 'depositados'], e.mesGanho && [e.mesGanho.replace(/,\d\d /, ' '), 'ganho do último mês'], [mais(C.jur, eur(C.jur)), 'de juros da conta']]; },
    posicoes: () => { const d = dentroVM(C, M, inst, x.base), k = custosDe(C, M, inst), [par] = d ? d.pares : []; return [d && d.eua !== null && [fmt(d.eua, 0) + '%', 'dos ETF de ações nos EUA'], par && [fmt(par.o, 0) + '%', 'em comum: ' + par.a + ' e ' + par.b], k.ter !== null && [fmt(k.ter, 2) + '%', 'de custo por ano']]; },
    mapa: async () => { const m = await x.mapa(); return m ? [[fmt(m.n, 0), 'empresas, contas reais'], [fmt(m.lucro / 1000, 0) + ' mil M$', 'de lucro num ano'], [fmt(m.sobem, 0), 'a vender mais']] : []; },
    risco: () => { const v = riscoVM(C, S, x.crash), tapa = C.AC ? Math.min(100, v.cob / C.AC * 100) : 0; return [[v.lossEur + ' €', 'se as ações caírem ' + x.crash + '%'], [v.lossPct, 'da carteira'], C.AC > 0 && ['-' + fmt(tapa, 0) + '%', 'queda coberta sem vender']]; },
    projecao: () => { const v = projVM(C, S, x.ui, null); return v.falta ? [] : [[v.comp.tot + ' €', 'em ' + v.anoLabel + ', cenário base'], [projVM(C, S, { ...x.ui, hoje: true }, null).comp.tot + ' €', 'em poder de compra de hoje'], [v.refFmt + ' €', 'de reforço por mês']]; },
  };
  return (N[page] ? await N[page]() : []).filter(Boolean);
}

export const PRIMEIRA_DEV = PRIMEIRA.map((s) => (s.at === '.nav' ? { ...s, t: 'O menu, em cinco áreas',
  p: 'A carteira hoje, risco e passado, plano e futuro, impostos, estudar. No fim, a Ficha Técnica explica cada número e diz de onde vem.' } : s));

// B: the accounts (empresas.js, prepara). One object for the visit, which the pages change as the visitor does: { emp, apr }, as
// Empresas and Aprender keep them. Without Apple in the accounts both are empty. The price is the one of the portfolio (demo-acoes.js).
const T = 'AAPL', PRECO = 230, LADO = ['MSFT', 'GOOGL'];
const NOTA = 'Exemplo de nota. Vende bem e gera muita caixa. O que pode correr mal: depender demasiado do iPhone. Falta ver se o preço já conta com isso.';
export function exemplo(B, hoje) {
  const c = B.E.get(T);
  if (!c) return { emp: { ...EMP, precos: {}, lado: [], notas: {}, demo: true }, apr: APR() };
  return {
    emp: { ...EMP, t: T, precos: { [T]: { p: PRECO, d: hoje, ficticio: true } }, lado: LADO.filter((t) => B.E.has(t)), notas: { [T]: { x: NOTA, d: hoje } }, demo: true },
    apr: { t: T, feitos: { [T]: { contas: c.ate, lado: c.ate } } },
  };
}
// F: the funds of the file. Two that are followed, to show what they have in common: both, or none.
const FUNDOS = ['berkshire', 'soros'];
export const fundosExemplo = (F) => (FUNDOS.every((id) => F.some((f) => f.id === id)) ? { f: FUNDOS[0], segue: [...FUNDOS] } : NADA());
