// What an instrument is: ticker, name, class (Ações or Defensivo), weight of US companies and TER (as text, and as a
// number in terN, for Semelhanças), with the focus of its index when it is a known ETF. From the public list
// (instruments.js), then the user's own corrections (settings.instrumentos), then a guess by the name, as the
// "Carteira TR" tool did.
import { EQUITY, DEFENSIVE } from './instruments.js';
import { fmt } from './engine.js';

const KNOWN = {};
EQUITY.forEach((e) => { KNOWN[e.isin] = { ...e, classe: 'Ações' }; });
DEFENSIVE.forEach((e) => { KNOWN[e.isin] = { ...e, classe: 'Defensivo' }; });

const DEF_NAME = /overnight|money market|monet|€str|estr|cash|treasury|govt|government|bond|obriga|aggregate/i;
const terTxt = (t) => (t === null || t === undefined ? 'n/d' : fmt(t, 2) + '%');
// Distribution policy from the fund's name, when it is not a known ETF: Acc or 1C accumulate, Dist, Inc or 1D pay out.
const polOf = (nm) => (/\bacc\b|accumulating|\b1c\b/i.test(nm) ? 'acumulacao' : /\bdist\b|distributing|\binc\b|\b1d\b/i.test(nm) ? 'distribuicao' : null);

// mine: settings.instrumentos, { ISIN: { classe?, eua?, ter? } } as the user set them in Dados.
export function makeInst(mine = {}) {
  return function inst(isin, nome) {
    const k = KNOWN[isin], own = mine[isin] || {};
    let r;
    if (k) r = { tk: k.tk, nome: k.nome, classe: k.classe, eua: k.eua, ter: terTxt(k.ter), terN: k.ter ?? null, foco: k.foco || '', pol: k.politica || polOf(k.nome), auto: '' };
    else {
      const nm = nome || isin, def = DEF_NAME.test(nm);
      r = { tk: isin, nome: nm, classe: def ? 'Defensivo' : 'Ações', eua: def ? 0 : null, ter: 'n/d', terN: null, foco: '', pol: polOf(nm), auto: 'classificação automática pelo nome' };
    }
    if (own.classe || own.eua !== undefined || own.ter !== undefined) {
      if (own.classe) r.classe = own.classe;
      if (own.eua !== undefined) r.eua = own.eua;
      if (own.ter !== undefined) { r.ter = terTxt(own.ter); r.terN = own.ter; }
      if (own.tk) r.tk = own.tk;
      r.auto = 'definido por ti';
    }
    return r;
  };
}
