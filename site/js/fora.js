// Wealth outside Trade Republic: the lines the user writes in Dados (settings `fora`) and the monthly saving
// (`poupanca`). They never enter the profile, the bands or the projections, which measure the Trade Republic portfolio
// only; Resumo shows the net worth, Risco the loss against it, and an account marked as the emergency fund takes the
// fund off the Trade Republic account. With no line written, every page gives what it gave before.
import { fmt, dt } from './engine.js';

export const MAX_FORA = 12;
export const TIPOS = [
  ['conta', 'Conta ou depósito'],
  ['ppr', 'PPR ou fundo'],
  ['outro', 'Outro investimento'],
  ['imovel', 'Imóvel'],
  ['credito', 'Crédito à habitação'],
  ['divida', 'Outra dívida'],
];
export const TIPO_NOME = Object.fromEntries(TIPOS);
const DIVIDA = new Set(['credito', 'divida']);

const lines = (S) => (S && Array.isArray(S.fora) ? S.fora : []);

// The accounts marked as the emergency fund: their names and what they hold; null when none is marked.
export function fundoFora(S) {
  const m = lines(S).filter((x) => x.tipo === 'conta' && x.fundo);
  if (!m.length) return null;
  return { v: m.reduce((a, x) => a + x.v, 0), nomes: m.map((x) => x.nome).join(', ') };
}

// The part of the emergency fund the Trade Republic account still has to hold: the whole fund with no account marked,
// what the marked accounts leave uncovered otherwise. null when there is no fund.
export function fundoNaTR(S) {
  if (!S || !S.fundo) return null;
  const fe = S.fundo.despesas * S.fundo.meses, ff = fundoFora(S);
  return ff ? Math.max(0, fe - ff.v) : fe;
}

// The net worth: the Trade Republic total (T) plus the lines outside, less the debts. null with no line written.
export function patrimonio(S, T) {
  const L = lines(S);
  if (!L.length) return null;
  const sum = (tipos) => L.filter((x) => tipos.includes(x.tipo)).reduce((a, x) => a + x.v, 0);
  const contas = sum(['conta']), inv = sum(['ppr', 'outro']), imoveis = sum(['imovel']), credito = sum(['credito']), outras = sum(['divida']);
  const liq = T + contas + inv + imoveis - credito - outras;
  const casa = imoveis > 0 || credito > 0;
  const dated = L.filter((x) => x.d).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  return {
    n: L.length, nContas: L.filter((x) => x.tipo === 'conta').length, contas, inv, imoveis, dividas: credito + outras,
    liq, casa, semCasa: liq - imoveis + credito, antigo: dated.length ? dated[0] : null, fundo: fundoFora(S),
    temDivida: L.some((x) => DIVIDA.has(x.tipo)),
  };
}

// The Resumo block. null with no line written.
export function patrimonioVM(S, T) {
  const P = patrimonio(S, T);
  if (!P) return null;
  const f = fmt, rows = [{ k: 'Trade Republic', sub: 'a carteira destas páginas', v: f(T, 2) + ' €' }];
  if (P.contas) rows.push({ k: 'Contas e depósitos', sub: P.nContas + (P.nContas === 1 ? ' linha' : ' linhas') + (P.fundo ? (P.nContas === 1 ? ', o fundo de emergência' : ', com o fundo de emergência') : ''), v: f(P.contas, 2) + ' €' });
  if (P.inv) rows.push({ k: 'PPR e outros investimentos', v: f(P.inv, 2) + ' €' });
  if (P.imoveis) rows.push({ k: 'Imóveis', v: f(P.imoveis, 2) + ' €' });
  if (P.dividas) rows.push({ k: 'Dívidas', v: '-' + f(P.dividas, 2) + ' €', cls: 'neg' });
  rows.push({ k: 'Património líquido', v: f(P.liq, 2) + ' €', cls: 'tot' });
  if (P.casa) rows.push({ k: 'Sem a casa e o crédito à habitação', sub: 'o que tens sem vender a casa', v: f(P.semCasa, 2) + ' €', cls: 'alt' });
  const base = P.casa ? P.semCasa : P.liq;
  const peso = base > 0 ? 'A Trade Republic é ' + f(T / base * 100) + '% do património' + (P.casa ? ' sem a casa' : ' líquido') + '. ' : '';
  const antigo = P.antigo ? 'O valor mais antigo é de ' + dt(P.antigo.d) + ' (' + P.antigo.nome + ').' : 'Os valores de fora não têm data.';
  return { rows, nota: peso + 'Os valores de fora são os que escreveste em Dados. ' + antigo + ' O perfil e as bandas medem só a carteira da Trade Republic.' };
}

// Risco: what a loss of lossE € is in the net worth. '' with no line written.
export function perdaNoPatrimonio(S, T, lossE) {
  const P = patrimonio(S, T);
  if (!P) return '';
  const f = fmt, p = (base) => f(lossE / base * 100, 1) + '%';
  if (P.liq <= 0) return 'O património líquido (' + f(P.liq) + ' €) não é positivo: as dívidas pesam mais do que o que tens. Esta perda de ' + f(lossE) + ' € aumenta essa diferença.';
  const sem = P.casa && P.semCasa > 0 ? ' e ' + p(P.semCasa) + ' sem a casa e o crédito à habitação (' + f(P.semCasa) + ' €)' : '';
  return 'Esta perda é ' + p(P.liq) + ' do património líquido (' + f(P.liq) + ' €)' + sem + '. O que tens fora da Trade Republic fica igual nesta simulação: a queda aplica-se só às ações daqui.';
}

// Plano: the monthly plan against the monthly saving. null without both.
export function reforcoVM(S) {
  const pl = S && S.plano, po = S && S.poupanca;
  if (!pl || typeof po !== 'number' || !(po > 0) || !(pl.mensal > 0)) return null;
  const f = fmt, ok = pl.mensal <= po + 1e-9;
  return ok
    ? { chip: 'cabe na poupança', tone: 'ok', txt: 'O reforço de ' + f(pl.mensal) + ' € por mês usa ' + f(pl.mensal / po * 100) + '% da poupança mensal de ' + f(po) + ' €. Ficam ' + f(po - pl.mensal) + ' € por mês para o resto.' }
    : { chip: 'maior do que a poupança', tone: 'warn', txt: 'O reforço de ' + f(pl.mensal) + ' € por mês é maior do que a poupança mensal de ' + f(po) + ' €: faltam ' + f(pl.mensal - po) + ' € por mês, que saem do que já tens.' };
}
