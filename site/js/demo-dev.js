// What the demo has only in dev (main.js uses it when the pages of dev are there): the stops of its visit, and the example that
// Aprender, Empresas, Calendário and Radar de Fundos open with. The accounts and the funds are the real ones; the price is fictional
// and says so. It lives in memory and is gone with the visit.
import { STOPS, PRIMEIRA } from './visita.js';
import { VAZIO as APR } from './aprender-escolhas.js';
import { VAZIO as EMP } from './empresas-precos.js';
import { NADA } from './radar-escolhas.js';

// The stops of /folio, with the shares named in Posições and the pages to study companies before the last one.
const POSICOES = { t: 'Cada posição que tens',
  p: 'Quanto vale cada ETF e cada ação hoje, quanto ganhou e quanto pesa. O custo anual e o peso dos EUA estão na informação complementar.' };
const ESTUDAR = [
  { page: 'aprender', at: '#aprCorpo', t: 'Estudar uma empresa',
    p: 'Cinco passos, sem pressa. A Apple serve de exemplo: só falta ver o que o preço já pede.' },
  { page: 'descobrir', at: '#dsF', t: 'O que conta para ti',
    p: 'Dá mais peso ao que te importa, como o crescimento, a margem ou a dívida, e a lista das maiores dos EUA muda de ordem. Estar em primeiro não quer dizer que seja boa compra.' },
  { page: 'empresas', at: '#empresas .etbl', t: 'As contas de uma empresa',
    p: 'O que entregou ao regulador, ao lado das maiores dos EUA. As contas são verdadeiras; o preço da ação é fictício.' },
  { page: 'radar', at: '#rdCorpo .hcard', t: 'O que os fundos declaram',
    p: 'O que alguns fundos conhecidos tinham no fim do trimestre, e o que mudaram. Chega com semanas de atraso.' },
];
export const STOPS_DEV = [...STOPS.slice(0, -1).map((s) => (s.page === 'posicoes' ? { ...s, ...POSICOES } : s)), ...ESTUDAR, STOPS.at(-1)];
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
