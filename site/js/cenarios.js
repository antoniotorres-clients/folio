// The scenarios of Recomendações: what to do with an amount, without selling, in a prudent, a moderate and a more
// dynamic way, and, apart from these three, in two bolder ways at the limit of the profile (MAIS).
// Each is prudent or bold as a whole: all of them stay inside the bands of the user's profile and differ in
// how much goes to shares, in what the share buys are made of and in how the money goes in. A method, not advice: every
// limit is the user's (the profile, the drop accepted, the emergency fund, the horizon, the ETF filters, all from the
// settings); what is fixed here is the recipe of each scenario, which the Ficha Técnica (calculos.js) gives in words.
// Every buy names a product, with what is known about it: from the ETF base when the page has it, else from the
// public list (instruments.js). With the series of Histórico, each scenario is measured on its own history since 1999.
// The amount typed and the choices of the page are kept for the visit only.
import { fmt, pct, dt, addM, days } from './engine.js';
import { NIVEIS, PRAZOS } from './sugestao.js';
import { compras, PEQUENA } from './pontual.js';
import { fundoNaTR, fundoFora } from './fora.js';
import { ORDEM } from './semelhancas.js';
import { EQUITY, DEFENSIVE } from './instruments.js';
import { CLASSES } from './settings.js';
import { typedNum } from './csv.js';
import { stats, histMap, lab, dur } from './historico.js';
import { universoDe } from './semelhancas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const eur = (v) => fmt(v, Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2) + ' €';
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));

// div, deg, sat: the most of a scenario's share buys that goes to "diversificar", to "diversificar com mais risco" and
// to the high-risk satellite; fases: in how many monthly parts the share buys go in. lema: the scenario in a few words;
// lemaAlvo and lemaRisco take its place when the limits leave its shares at the profile's target, so that the words
// under the name are true for the amounts shown.
export const CENARIOS = [
  { k: 'prudente', nome: 'Prudente', lema: 'menos ações do que o alvo', lemaAlvo: 'as ações do alvo, sem partes de mais risco', div: 0, deg: 0, sat: 0, fases: 6 },
  { k: 'moderado', nome: 'Moderado', lema: 'os alvos do teu perfil', div: 0.2, deg: 0, sat: 0, fases: 3 },
  { k: 'dinamico', nome: 'Dinâmico', lema: 'mais ações, dentro da banda', lemaAlvo: 'as ações do alvo, entrada de uma vez', lemaRisco: 'as ações do alvo, compras com mais risco', div: 0.25, deg: 0.2, sat: 0.05, fases: 1 },
];
// The two bolder scenarios, apart from the three: the shares at the band's maximum, whatever the drop accepted (livre),
// and the buys in at once. The first buys as the dynamic one does when it has no riskier part, which then joins the
// diversifying one; the second has the riskier part and the satellite. lemaBandas: when the other bands keep the
// shares under their maximum.
export const MAIS = [
  { k: 'arrojado', nome: 'Arrojado', lema: 'ações no máximo da banda', lemaProcura: 'procura o máximo da banda de ações', lemaBandas: 'mais ações, até onde as outras bandas deixam', div: 0.45, deg: 0, sat: 0, fases: 1, livre: true },
  { k: 'agressivo', nome: 'Agressivo', lema: 'ações no máximo da banda', lemaProcura: 'procura o máximo da banda de ações', lemaBandas: 'mais ações, até onde as outras bandas deixam', div: 0.25, deg: 0.2, sat: 0.05, fases: 1, livre: true },
];
// The US weight of the shares as the page shows it, to one decimal place: a rise is one that changes it.
export const usVisto = (x) => Math.round(x * 10) / 10;
export const FASEAR = 5; // % of the portfolio after the buys: share buys above it go in monthly parts
export const VALORES = [5000, 10000, 25000, 50000]; // the amounts offered beside the field
// The weight of US companies in a world index, where "diversificar" stops: the FTSE All-World ETF of the public list.
export const EUA_MUNDO = EQUITY.find((e) => e.isin === 'IE00BK5BQT80').eua;

// The worst drop since 1999 of a portfolio with w% in world shares and the rest in euro money market, set back once a
// year: read between the five model profiles (sugestao.js), and past the last one on the same slope. An estimate.
const PONTOS = [[0, 0], ...NIVEIS.map((n) => [n.a[0], n.queda])];
export function piorQueda(w) {
  const P = PONTOS, n = P.length;
  if (!(w > 0)) return 0;
  for (let i = 1; i < n; i++) if (w <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (w - P[i - 1][0]) / (P[i][0] - P[i - 1][0]);
  return P[n - 1][1] + (P[n - 1][1] - P[n - 2][1]) / (P[n - 1][0] - P[n - 2][0]) * (w - P[n - 1][0]);
}
// The weight of shares whose worst drop was q%: the same reading, the other way round.
export function acoesDaQueda(q) {
  const P = PONTOS, n = P.length;
  if (!(q > 0)) return 0;
  for (let i = 1; i < n; i++) if (q <= P[i][1]) return P[i - 1][0] + (P[i][0] - P[i - 1][0]) * (q - P[i - 1][1]) / (P[i][1] - P[i - 1][1]);
  return Math.min(100, P[n - 1][0] + (P[n - 1][0] - P[n - 2][0]) / (P[n - 1][1] - P[n - 2][1]) * (q - P[n - 1][1]));
}

// The weights a scenario looks for, in % (shares, defensive, account). Moderate: the profile's targets. Prudent:
// shares halfway between the band's minimum and the target. Dynamic: halfway between the target and the maximum. teto,
// the weight of shares the drop accepted allows, takes the prudent one down as far as the band's minimum and keeps the
// dynamic one from going up, never under the target. The two bolder ones (MAIS): the band's maximum, or teto when it is
// lower, never under the target. What shares give up or take goes to or comes from the defensive class, inside its
// band, and only then the account.
export function alvosDe(pf, k, teto = Infinity) {
  const A = pf.acoes, D = pf.defensivo, L = pf.liquidez;
  let a = k === 'prudente' ? Math.max(A.min, Math.min((A.min + A.alvo) / 2, teto)) : k === 'dinamico' ? Math.max(A.alvo, Math.min((A.alvo + A.max) / 2, teto)) : MAIS.some((x) => x.k === k) ? Math.max(A.alvo, Math.min(A.max, teto)) : A.alvo;
  const d = Math.max(D.min, Math.min(D.max, D.alvo + A.alvo - a));
  let l = 100 - a - d;
  if (l > L.max) { a += l - L.max; l = L.max; } else if (l < L.min) { a -= L.min - l; l = L.min; }
  return [a, d, l];
}

// One scenario. def: its recipe (CENARIOS). P:
//   V: [shares, defensive, account] before, in euros (the account without the amount when the money is already in it);
//   X: the amount; pf: the profile; falta: what the account still needs for the emergency fund;
//   usac: the euros of US companies in the shares; R: the drop accepted { min, max }, or null; curto: a short horizon;
//   us: the weight of US companies, as a fraction, of the ETF of each part { nuc, div, deg }, null for a part with
//   no ETF to buy; satNao: why the page leaves the satellite out ('' when it may come in);
//   pior: the worst drop, as a fraction, of the portfolio after the buys ({ dep, v }) on its own history, when the
//   page has the series; without it the drop is read between the model profiles.
// Gives the euros of each part (v), the classes after (dep, w, fora), the US weight of the shares after (eua; euaSem,
// without the diversifying part; sobe, when it ends above today's and the world's), why there is a diversifying part
// (divPor: the recipe, or to keep the US weight from rising; sobePor, why it rises all the same), the worst drop (queda), the monthly parts (n, parte) and
// why a part of the recipe is missing (nao).
export function cenario(def, P) {
  // The two bolder ones stay inside the profile after the buys too: the most shares, from the band's maximum down in
  // half points and never under the target, that leave neither the defensive class nor the account under its band.
  if (def.livre && P.topo === undefined) {
    const A = P.pf.acoes, sob = (x) => x.fora[1] === 'abaixo' || x.fora[2] === 'abaixo', em = (i) => cenario(def, { ...P, topo: Math.max(A.alvo, A.max - i / 2) });
    const r0 = em(0);
    if (!sob(r0)) return r0;
    let lo = 1, hi = Math.max(1, Math.ceil((A.max - A.alvo) * 2));
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (sob(em(mid))) lo = mid + 1; else hi = mid; }
    return em(lo);
  }
  const { V, X, pf, falta = 0, usac = 0, R = null, curto = false, us, pior = null } = P;
  const livre = !!def.livre, lim = R ? acoesDaQueda(R.max) : Infinity, breve = curto && def.k === 'dinamico';
  const t = alvosDe(pf, def.k, livre ? P.topo : breve ? Math.min(lim, pf.acoes.alvo) : lim);
  // What kept the shares from where the recipe alone would put them: the drop accepted, or a short horizon; in the
  // bolder ones, the other bands.
  const teto = Math.abs(t[0] - alvosDe(pf, def.k)[0]) < 1e-9 ? '' : livre ? 'bandas' : breve && lim >= pf.acoes.alvo ? 'prazo' : 'queda';
  const { c, conta, fundo } = compras(V, X, t, falta);
  const G = c[0], m = EUA_MUNDO / 100, nao = { div: '', deg: '', sat: '' };
  const parte = (v) => { const r = Math.round(v); return r < PEQUENA ? 0 : r; };

  // In parts when the share buys weigh enough in the portfolio, each part of each ETF no smaller than a small buy.
  const nDe = (partes, sat) => {
    const e = partes.filter((x) => x > 0), Ge = e.reduce((a, x) => a + x, 0);
    return def.fases > 1 && Ge > FASEAR / 100 * (V[0] + V[1] + V[2] + X - sat) ? Math.max(1, Math.min(def.fases, Math.floor(Math.min(...e) / PEQUENA))) : 1;
  };

  const faz = (comSat, comDeg = true) => {
    const deg = us.deg === null || !comDeg ? 0 : parte(def.deg * G), sat = comSat ? parte(def.sat * G) : 0, B = G - deg - sat;
    // The diversifying part, after the riskier one: what brings the US weight of the shares down to the world's, and no
    // more than the recipe allows (receita: with the riskier part's share when it was taken out for the drop accepted
    // or, in the bolder ones, when there is none to buy); and never less than what keeps that weight from rising above today's, or
    // above the world's when today's is under it (manter), whatever the recipe, up to all of the base's buys. A rise
    // that does not change the weight shown is not one.
    const A1 = V[0] + G - sat, usMax = Math.max(m, V[0] > 0 ? usac / V[0] : m), semDiv = usac + B * us.nuc + deg * (us.deg || 0);
    const ate = (w) => (us.div !== null && us.nuc > us.div ? (semDiv - w * A1) / (us.nuc - us.div) : 0);
    const neutro = ate(m), receita = parte(Math.min((def.div + ((livre ? !deg : !comDeg) ? def.deg : 0)) * G, Math.max(0, neutro)));
    let manter = A1 > 0 && usVisto(semDiv / A1 * 100) > usVisto(usMax * 100) ? parte(Math.min(B, Math.ceil(Math.max(0, ate(usMax)) - 1e-6))) : 0;
    if (manter > receita) {
      // A part bought only to hold the US weight does not cost the entry its months: it grows to what each month needs,
      // and takes the whole of the base's buys when what is left for the base is less than a small buy.
      const n0 = nDe([B - receita, receita, deg], sat);
      if (manter < n0 * PEQUENA) manter = Math.min(B, n0 * PEQUENA);
      if (B - manter < PEQUENA) manter = B;
    }
    const div = Math.max(receita, manter), divPor = !div ? '' : manter > receita ? 'manter' : 'receita';
    nao.div = div ? '' : us.div === null ? (def.div ? 'sem' : '') : !def.div ? '' : neutro < PEQUENA ? 'neutro' : 'pequena';
    nao.deg = !def.deg || deg ? '' : us.deg === null ? 'sem' : comDeg ? 'pequena' : 'queda';
    const nuc = G - div - deg - sat, etfs = [nuc, div, deg].filter((x) => x > 0), Ge = nuc + div + deg;
    const n = nDe([nuc, div, deg], sat);
    // After, at today's prices and less the cost of each order. The satellite leaves the portfolio these pages measure.
    const dep = [V[0] + Ge - ORDEM * etfs.length * n, V[1] + c[1] - (c[1] ? ORDEM : 0), V[2] + conta], T1 = dep[0] + dep[1] + dep[2];
    const w = dep.map((x) => (T1 > 0 ? x / T1 * 100 : 0));
    const fora = CLASSES.map(([k], i) => (w[i] > pf[k].max + 0.05 ? 'acima' : w[i] < pf[k].min - 0.05 ? 'abaixo' : ''));
    const eua = V[0] + Ge > 0 ? (usac + nuc * us.nuc + div * (us.div || 0) + deg * (us.deg || 0)) / (V[0] + Ge) * 100 : null;
    // sobe: the buys leave the shares with more US than today and than the world, and why (sobePor): no fund to
    // diversify with, one with no less US than the base, a part too small to buy, or not enough even with all of the
    // base's buys. euaSem: that weight had the diversifying part gone to the base.
    const sobe = Ge > 0 && usVisto(eua) > usVisto(usMax * 100), euaSem = A1 > 0 ? semDiv / A1 * 100 : null;
    const sobePor = !sobe ? '' : us.div === null ? 'sem' : us.nuc <= us.div ? 'igual' : div ? 'curto' : 'pequena';
    const usTeto = usMax * 100;
    // The worst drop of a portfolio with these shares, with the satellite counted as lost whole.
    const fr = pior ? pior({ dep, v: { nuc, div, deg, def: c[1] } }) : piorQueda(w[0]) / 100;
    const perda = fr * T1 + sat, q = T1 + sat > 0 ? perda / (T1 + sat) * 100 : 0, q1 = Math.round(q * 10) / 10;
    const tone = !R ? 'none' : q1 < R.min ? 'ok' : q1 <= R.max ? 'warn' : 'bad';
    const noAlvo = Math.abs(t[0] - pf.acoes.alvo) < 0.05, lema = livre ? (Math.abs(t[0] - pf.acoes.max) >= 0.05 ? (Math.abs(w[0] - t[0]) < 0.05 ? '' : 'procura ') + def.lemaBandas : Math.abs(w[0] - t[0]) < 0.05 ? def.lema : def.lemaProcura) + (deg && sat ? ', com parte de mais risco e satélite' : deg ? ', com parte de mais risco' : sat ? ', com satélite de alto risco' : '')
      : def.k === 'moderado' || !noAlvo ? def.lema : (deg || sat) && def.lemaRisco ? def.lemaRisco : def.lemaAlvo;
    return { k: def.k, nome: def.nome, lema, t, teto, fundo, v: { nuc, div, deg, sat, def: c[1], conta }, G, Ge, n, parte: Ge / n, dep, T1, w, fora, eua, euaSem, usTeto, sobe, sobePor, divPor, queda: { pct: q, eur: perda, tone }, nao };
  };

  nao.sat = !def.sat ? '' : P.satNao || (falta - conta > 0.5 ? 'fundo' : '');
  // Over the drop accepted, the parts that add risk go: the satellite first, then the riskier ETF, whose share of the
  // recipe joins the diversifying part: left to the base, it would add to the US weight when the base is a US fund.
  // Not in the two bolder scenarios, which the drop accepted does not hold.
  const passa = () => !!R && !livre && Math.round(r.queda.pct * 10) / 10 > R.max;
  let r = faz(!!def.sat && !nao.sat);
  if (r.v.sat && passa()) { nao.sat = 'queda'; r = faz(false); }
  else if (def.sat && !nao.sat && !r.v.sat) nao.sat = 'pequena';
  if (r.v.deg && passa()) r = faz(false, false);
  return r;
}

// ---------- The products ----------
const LISTA = {};
EQUITY.forEach((e) => { LISTA[e.isin] = e; });
DEFENSIVE.forEach((e) => { LISTA[e.isin] = e; });
const PAISES = { IE: 'Irlanda', LU: 'Luxemburgo', DE: 'Alemanha', FR: 'França', NL: 'Países Baixos' };

// What is known about a product: from the ETF base (e, with size, age, returns and risk), else from the public list
// (name, focus, TER, policy; the domicile is the country of the ISIN), else only what the user's file says of it.
export function factos(isin, I, e, refDate) {
  const acc = e ? e.acc : I.pol === 'acumulacao' ? true : I.pol === 'distribuicao' ? false : null;
  const o = { isin, tk: e && I.tk === isin ? e.tk : I.tk, nome: e ? e.nome : I.nome, foco: (e && e.foco) || I.foco || '', ter: e && e.ter !== null ? e.ter : I.terN, dom: (e && e.dom) || isin.slice(0, 2), acc,
    eua: I.eua !== null && I.eua !== undefined ? I.eua : e ? e.eua : null, aum: e ? e.aum : null, inicio: e ? e.inicio : null, anos: e && e.inicio ? days(e.inicio, refDate) / 365.25 : null, repl: e ? e.repl : '',
    origem: e ? 'base' : LISTA[isin] ? 'lista' : 'extrato', hist: null };
  if (e) {
    const per = e.r5 !== null && e.v5 !== null && e.m5 !== null ? 5 : e.r3 !== null && e.v3 !== null && e.m3 !== null ? 3 : null;
    const d0 = e.desde && (!e.inicio || days(e.inicio, e.desde) > 366) ? e.desde : e.inicio;
    if (per) o.hist = { per, cagr: (Math.pow(1 + (per === 5 ? e.r5 : e.r3) / 100, 1 / per) - 1) * 100, v: per === 5 ? e.v5 : e.v3, m: per === 5 ? e.m5 : e.m3, mmax: e.mmax, desde: d0 ? d0.slice(0, 4) : '' };
  }
  return o;
}

// The user's ETF filters (Dados) against what is known of a product: what fails, and what only the ETF base can tell.
export function filtra(p, F, terLim) {
  if (!F) return { tone: 'none', t: 'filtros por definir em Dados', falha: [], falta: [] };
  const falha = [], falta = [], doms = F.domicilios && F.domicilios.length ? F.domicilios : null, lim = terLim || F.terMax;
  if (doms && !doms.includes(p.dom)) falha.push('domicílio ' + (PAISES[p.dom] ? (p.dom === 'IE' || p.dom === 'DE' || p.dom === 'FR' ? 'na ' : p.dom === 'LU' ? 'no ' : 'nos ') + PAISES[p.dom] : p.dom));
  if (F.acumulacao) { if (p.acc === false) falha.push('não é de acumulação'); else if (p.acc === null) falta.push('se é de acumulação'); }
  if (p.ter === null || p.ter === undefined) falta.push('a TER'); else if (p.ter > lim + 1e-9) falha.push('TER de ' + fmt(p.ter, 2) + '%, acima de ' + fmt(lim, 2) + '%');
  if (p.aum === null) falta.push('a dimensão'); else if (p.aum < F.aumMin) falha.push('dimensão de ' + fmt(p.aum) + ' M€, abaixo de ' + fmt(F.aumMin) + ' M€');
  if (p.anos === null) falta.push('os anos de histórico'); else if (p.anos < F.anosMin) falha.push('menos de ' + fmt(F.anosMin) + ' anos de histórico');
  return falha.length ? { tone: 'warn', t: 'fora dos teus filtros: ' + joinE(falha), falha, falta }
    : falta.length ? { tone: 'none', t: 'cumpre o que a lista pública mostra; por confirmar: ' + joinE(falta), falha, falta } : { tone: 'ok', t: 'cumpre os teus filtros', falha, falta };
}

// Without the ETF base, the product of a part comes from the public list: the cheapest fund of the focus the part
// asks for that fails none of the user's filters the list can show. nuc: a fund of the whole world, developed and
// emerging. div: developed markets outside the US, the world without the US before Europe, no small caps (emerging
// markets are a riskier part, and only the base measures risk). def: a euro money market fund.
export function daLista(papel, F, fora = []) {
  const eq = (re) => EQUITY.filter((e) => re.test(e.foco));
  const cand = papel === 'def' ? DEFENSIVE : papel === 'nuc' ? eq(/^Ações, mundo( \(desenvolvidos e emergentes\)|, todas)/) : EQUITY.filter((e) => e.eua === 0 && /sem EUA|Europa/.test(e.foco) && !/small/i.test(e.foco));
  const ordem = (e) => (papel === 'div' && !/sem EUA/.test(e.foco) ? 1 : 0);
  const ok = cand.filter((e) => !fora.includes(e.isin) && !filtra({ dom: e.isin.slice(0, 2), acc: e.politica === 'acumulacao', ter: e.ter, aum: null, anos: null }, F).falha.length);
  return ok.sort((a, b) => ordem(a) - ordem(b) || a.ter - b.ter || (a.tk < b.tk ? -1 : 1))[0] || null;
}

// ---------- The question ----------
const CAMPOS = { novo: 'Por depositar', conta: 'Já na conta (Cash)' };
export const GARANTIA = 100000; // euros: the limit of the deposit guarantee, by client and by bank
const REC_PERTO = 18; // months: recovery times closer than this get the note that says why
const OUTRO_PICO = 12; // months: peaks further apart than this are of different falls
export const SEGUNDA = 10; // %: the least each of two falls in a row has to be
export const QUASE = 5; // %: how near its peak a portfolio has to have been for a new fall to count as a second one

// Two falls in a row: after a fall of SEGUNDA % or more from the peak p, the portfolio came back to less than QUASE %
// under that peak without reaching it (the high h), and then fell SEGUNDA % or more again, before the month it was back
// at the peak (fim; the last month when it never was). Gives the highest such high: h, how far under the peak it was
// (dist, %) and the fall after it (queda, %); null when there is none. conta(h) says which highs count (the page asks
// only for those that set a scenario apart, see separa): a rally inside one long fall can come this near the peak too.
// It is what makes a portfolio take years longer to recover than another that was back at its peak just before the
// second fall.
export function duasQuedas(V, p, fim, conta = () => true) {
  let best = null, lo = p;
  for (let h = p + 1; h < fim; h++) {
    if (V[h] < V[lo]) { lo = h; continue; }
    if (V[lo] > V[p] * (1 - SEGUNDA / 100) || V[h] >= V[p] || V[h] <= V[p] * (1 - QUASE / 100) || (best && V[h] <= V[best.h]) || !conta(h)) continue;
    let min = V[h];
    for (let k = h + 1; k <= fim; k++) if (V[k] < min) min = V[k];
    const queda = (1 - min / V[h]) * 100;
    if (queda >= SEGUNDA) best = { h, dist: (1 - V[h] / V[p]) * 100, queda };
  }
  return best;
}
// A fund of the whole world, by the kind of index its focus names (as Semelhanças reads it): the world, with or
// without emerging markets. null when the focus is not one the page knows: nothing is then said about the fund.
const mundial = (foco) => { const u = universoDe(foco); return u ? u === 'gl' || u === 'dm' : null; };
const perto = (d) => (d < 0.05 ? 'a menos de 0,1%' : 'a ' + pct(d));
const focoDe = (foco) => String(foco || '').replace(/^Ações, /, '').replace(/ \(.*$/, '');

// The two amounts as typed (txt, txtConta) into numbers: valor (new money, null while nothing was asked) and conta, and
// mau, the first field that is not an amount. An empty field is zero.
export function lePergunta(ui) {
  const le = (t) => {
    if (!String(t || '').trim()) return 0;
    const v = typedNum(t);
    return v !== null && v >= 0 && v <= 100000000 ? Math.round(v * 100) / 100 : null;
  };
  const q = { novo: le(ui.txt), conta: le(ui.txtConta) }, mau = Object.keys(q).find((k) => q[k] === null) || '';
  const vazio = ![ui.txt, ui.txtConta].some((t) => String(t || '').trim());
  return mau || vazio ? { valor: null, conta: 0, mau } : { valor: q.novo, conta: q.conta, mau: '' };
}

// ---------- The view ----------
const NOMES = { nuc: 'Ações: base', div: 'Ações: diversificar', deg: 'Ações: mais risco', sat: 'Satélite de alto risco', def: 'Defensivo', conta: 'Conta' };
const QUEDA_TAG = { ok: 'dentro do que aceitas', warn: 'no limite do que aceitas', bad: 'acima do que aceitas', none: 'sem limite definido' };

// an: the analysis of the ETF base (recomendacoes.js analyse), or null without the base or the filters.
// O: { ds: the ETF base itself (for what is known of each fund, also without the filters), D: the series of Histórico
// (historico.js prepare) }, each null when the page does not have it.
// ui: { txt, txtConta } as typed, { valor, conta, mau } as read (lePergunta) and sat: the question as the page keeps it for the visit (recomendacoes.js UI). Gives the conclusion (frase), what to see before investing (antes) and, with
// an amount, the three scenarios (cols), the rows of the table (linhas, indic) and why each one is as it is (porque).
export function cenariosVM(C, M, S, inst, an, ui, today, O = {}) {
  const f = fmt, pf = S.perfil || null, pl = S.plano || null, R = S.risco || null, nomes = M.nomes || {};
  const vm = { txt: ui.txt, txtConta: ui.txtConta || '', mau: '', sat: ui.sat, valor: null, novo: 0, naConta: 0, erro: '', cols: null, linhas: [], indic: [], porque: [], produtos: [], antes: [], notas: [], mais: null, satLigavel: false, chip: 'estimativa' };

  // ---- The money, by where it is: new money still to come in, and what the account already has.
  const pediu = !!pf && ui.valor !== null, novo = pediu ? ui.valor : 0, conta = (pediu && ui.conta) || 0, X = Math.round((novo + conta) * 100) / 100;
  if (ui.mau) { vm.mau = ui.mau; vm.erro = 'Escreve um valor em euros em «' + CAMPOS[ui.mau] + '», ou deixa o campo vazio.'; }
  else if (pediu && !X) { vm.mau = 'novo'; vm.erro = 'Escreve quanto tens para investir, por depositar ou já na conta: um valor maior do que zero.'; }
  else if (pediu && conta > C.CASH + 0.005) { vm.mau = 'conta'; vm.erro = 'A conta só tem ' + f(C.CASH, 2) + ' €. Se o dinheiro ainda não entrou, escreve-o em «' + CAMPOS.novo + '».'; }
  const H = [C.AC, C.DV, C.CASH], T = C.T;
  const w0 = H.map((v) => (T > 0 ? v / T * 100 : 0)), us0 = C.AC > 0 ? C.usac / C.AC * 100 : null;

  // ---- Before investing: what a careful answer checks first, from the settings.
  const naTR = fundoNaTR(S), ff = S.fundo ? fundoFora(S) : null, fe = S.fundo ? S.fundo.despesas * S.fundo.meses : null;
  const faltaHoje = naTR === null ? 0 : Math.max(0, naTR - H[2]);
  if (fe === null) vm.antes.push({ k: 'fundo', tone: 'none', t: 'Fundo de emergência por definir: sem ele, a página não sabe quanto deve ficar na conta antes de investir.' });
  else if (faltaHoje > 0.5) vm.antes.push({ k: 'fundo', tone: 'warn', t: 'Faltam ' + eur(Math.round(faltaHoje * 100) / 100) + ' na conta para o fundo de emergência de ' + eur(fe) + (ff && ff.v > 0 ? ' (' + eur(ff.v) + ' estão fora da Trade Republic)' : '') + ': nos três cenários, vêm primeiro.' });
  else vm.antes.push({ k: 'fundo', tone: 'ok', t: 'Fundo de emergência completo: ' + eur(fe) + (ff && ff.v > 0 ? (naTR > 0 ? ', ' + eur(ff.v) + ' fora da Trade Republic e o resto na conta' : ', fora da Trade Republic (' + ff.nomes + ')') : ', na conta') + '.' });
  const dividas = (Array.isArray(S.fora) ? S.fora : []).filter((x) => x.tipo === 'divida').reduce((a, x) => a + x.v, 0);
  if (dividas > 0) vm.antes.push({ k: 'dividas', tone: 'warn', t: 'Tens ' + eur(dividas) + ' em outras dívidas (as que escreveste em Dados). Pagar uma dívida que custa mais do que o defensivo rende é um ganho certo: vê isso antes de investir.' });
  const prazo = PRAZOS.find((x) => x[0] === (S.sobre || {}).prazo) || null, curto = !!prazo && prazo[3] <= 1;
  if (!prazo) vm.antes.push({ k: 'prazo', tone: 'none', t: 'Prazo do objetivo por definir: a página não sabe quando vais precisar deste dinheiro.' });
  else if (curto) vm.antes.push({ k: 'prazo', tone: 'warn', t: 'Precisas do dinheiro ' + prazo[2] + ': uma queda das ações pode não recuperar a tempo. O cenário dinâmico fica sem mais ações do que o alvo e sem satélite, e não há cenários mais arrojados.' });
  else vm.antes.push({ k: 'prazo', tone: 'ok', t: 'Precisas do dinheiro ' + prazo[2] + '. O que fores gastar antes disso não entra nesta conta.' });
  if (!R) vm.antes.push({ k: 'risco', tone: 'none', t: 'Queda que aceitas por definir: os cenários não são comparados com um limite teu, e não há satélite de alto risco.' });
  else if (pf && Math.round(piorQueda(pf.acoes.alvo) * 10) / 10 > R.max) vm.antes.push({ k: 'risco', tone: 'warn', t: 'Uma carteira com ' + pf.acoes.alvo + '% de ações, o alvo do teu perfil, caiu ' + pct(piorQueda(pf.acoes.alvo)) + ' na pior queda desde 1999: mais do que os ' + R.max + '% que aceitas. Os cenários seguem as bandas do perfil; decide primeiro se aceitas mais queda ou se queres menos ações.' });
  else vm.antes.push({ k: 'risco', tone: 'ok', t: 'Aceitas uma queda temporária de ' + R.min + ' a ' + R.max + '% do património: cada cenário é comparado com ela.' });
  if (pf) {
    const out = CLASSES.map(([k, nome], i) => (w0[i] > pf[k].max + 0.05 ? nome.toLowerCase() + ' acima da banda (' + pct(w0[i]) + ', máx. ' + pf[k].max + '%)' : w0[i] < pf[k].min - 0.05 ? nome.toLowerCase() + ' abaixo da banda (' + pct(w0[i]) + ', mín. ' + pf[k].min + '%)' : '')).filter(Boolean);
    vm.antes.push(out.length ? { k: 'bandas', tone: 'warn', t: 'Hoje, fora do teu perfil: ' + joinE(out) + '. Os cenários não vendem: corrigem com o dinheiro novo, até onde ele chegar.' } : { k: 'bandas', tone: 'ok', t: 'Hoje todas as classes estão dentro das bandas do teu perfil.' });
  }
  // Everything the bank holds for the client is added up against the limit of the deposit guarantee.
  const noBanco = H[2] + novo;
  if (pediu && !vm.erro && noBanco > GARANTIA) vm.antes.push({ k: 'garantia', tone: 'warn', t: (novo ? 'Quando os ' + eur(novo) + ' entrarem, ficas' : 'Tens') + (novo ? ' com ' : ' ') + eur(Math.round(noBanco)) + ' em depósitos na Trade Republic, até comprares. A garantia de depósitos cobre até ' + eur(GARANTIA) + ' por cliente em cada banco: ' + (novo ? 'deposita por partes, ou compra o defensivo logo que o dinheiro entre.' : 'o que compras em ETF sai desta conta.') });
  // The plan's equity ETF, by the same facts as its product card: the ETF base first, then the public list.
  const F = S.filtros || null, D = O.D || null, base = {}, refDate = (O.ds && O.ds.data) || today;
  if (O.ds) O.ds.etfs.forEach((e) => { base[e.isin] = e; });
  if (an) an.items.forEach((it) => { if (!base[it.isin]) base[it.isin] = it; });
  const base0 = pl && pl.acoesIsin ? factos(pl.acoesIsin, inst(pl.acoesIsin, nomes[pl.acoesIsin]), base[pl.acoesIsin] || null, refDate) : null;
  // What the scenarios did about the US weight is added once they are worked out (avisoBase).
  const avisoBase = (fim) => 'O ETF de ações do teu plano (' + base0.tk + ') segue só uma parte do mundo (' + focoDe(base0.foco) + ')' + (base0.eua > EUA_MUNDO ? ', com ' + pct(base0.eua) + ' em empresas dos EUA' : '') + ': não é uma base global. Os cenários compram-no porque é o teu plano' + fim + '. Trocar de base é uma mudança ao plano, que se faz em Dados.';
  if (base0 && mundial(base0.foco) === false) vm.antes.push({ k: 'base', tone: 'warn', t: avisoBase('') });
  const agir = () => { vm.agir = vm.antes.filter((x) => x.tone === 'warn').length; };
  agir();

  if (!pf) {
    vm.frase = { tone: 'none', t: 'Falta o teu perfil para dividir o dinheiro em cenários: são os alvos e as bandas de cada classe que dizem quanto risco cabe na carteira.' };
    vm.semPerfil = true;
    return vm;
  }

  // Without an amount: where new money goes first.
  const alvo = CLASSES.map(([k]) => pf[k].alvo), gap = alvo.map((a, i) => a - w0[i]), gi = gap.indexOf(Math.max(...gap));
  const primeiro = faltaHoje > 0.5 ? 'Dinheiro novo vai primeiro para a conta: faltam ' + eur(Math.round(faltaHoje * 100) / 100) + ' no fundo de emergência.'
    : gap[gi] > 0.05 ? 'Dinheiro novo vai primeiro para ' + ['as ações', 'o defensivo', 'a conta'][gi] + ', a classe mais abaixo do alvo (' + pct(w0[gi]) + ' para um alvo de ' + alvo[gi] + '%).' : 'A carteira está nos alvos do teu perfil.';
  vm.frase = { tone: '', t: 'Escreve quanto tens para investir: a página divide-o em três cenários, do prudente ao dinâmico, todos dentro das bandas do teu perfil. ' + primeiro };
  if (vm.erro || !pediu) return vm;
  Object.assign(vm, { valor: X, novo, naConta: conta });

  // ---- The product of each part: the plan's, one already held, the pick of the ETF base, then the public list.
  const prod = (isin, k, extra = {}) => {
    const q = factos(isin, inst(isin, nomes[isin]), base[isin] || null, refDate);
    return { ...q, k, us: q.eua === null || q.eua === undefined ? (k === 'nuc' ? EUA_MUNDO / 100 : k === 'def' ? 0 : 1) : q.eua / 100, tem: !!C.posBy[isin], ...extra };
  };
  const pick = (i) => (an && an.picks[i].best ? an.picks[i].best.isin : null), daL = (k, fora) => (daLista(k, F, fora) || {}).isin || null;
  const nucI = pl ? pl.acoesIsin : pick(0) || daL('nuc'), nuc = nucI ? prod(nucI, 'nuc', { plano: !!pl }) : { k: 'nuc', isin: null, tk: '', us: EUA_MUNDO / 100, tem: false };
  const jaDiv = C.pos.filter((q) => q.classe === 'Ações' && !q.acao && q.isin !== nucI && (base[q.isin] && base[q.isin].cat ? base[q.isin].cat === 'diversificar' : q.eua === 0)).sort((x, y) => y.valor - x.valor)[0];
  const divI = jaDiv ? jaDiv.isin : pick(1) || (an ? null : daL('div', [nucI])), div = divI ? prod(divI, 'div') : null;
  const deg = pick(2) ? prod(pick(2), 'deg') : null;
  const dvI = pl ? pl.defIsin : daL('def'), dv = dvI ? prod(dvI, 'def', { plano: !!pl }) : { k: 'def', isin: null, tk: '', us: 0, tem: false };
  const E = { nuc, div, deg, def: dv };
  // The base is called global only when it is a fund of the whole world.
  const eGlobal = mundial(nuc.foco), baseNome = eGlobal ? 'base global' : 'base', nomeDe = { ...NOMES, nuc: eGlobal ? 'Ações: base global' : nuc.plano ? 'Ações: ETF do plano' : NOMES.nuc };

  // ---- Each scenario on its own history, when the page has the series: the euros of each series after the buys. A
  // fund without a series of its own uses the FTSE All-World, or the STOXX Europe 600 when it is a fund of Europe.
  const serie = (q, classe) => { const m = histMap(q.isin || '', classe, q.nome || ''); return m.own || classe !== 'Ações' || !/Europa/.test(q.foco || '') ? m : { k: 'eu', own: false }; };
  const sK = { nuc: serie(nuc, 'Ações'), div: div ? serie(div, 'Ações') : null, deg: deg ? serie(deg, 'Ações') : null, def: serie(dv, 'Defensivo') }, eur0 = {};
  C.pos.forEach((q) => { const k = histMap(q.isin, q.classe, q.nome).k; eur0[k] = (eur0[k] || 0) + q.valor; });
  const pesos = (r) => {
    const e = { ...eur0, ca: (eur0.ca || 0) + r.dep[2] }, w = {};
    for (const k of ['nuc', 'div', 'deg', 'def']) if (r.v[k] && sK[k]) e[sK[k].k] = (e[sK[k].k] || 0) + r.v[k];
    const t = Object.values(e).reduce((x, y) => x + y, 0);
    if (!(t > 0)) return { ca: 1 };
    for (const k in e) if (e[k] > 0) w[k] = e[k] / t;
    return w;
  };
  const pior = D ? (r) => -stats(D, pesos(r)).mdd.dd : null;

  // ---- The three scenarios, and the two bolder ones (MAIS), apart from them: not with a short horizon, nor when the
  // bands leave them no more shares than the dynamic one looks for. The second is shown only when it has something the
  // first has not: a riskier part or the satellite.
  const V = [H[0], H[1], H[2] - conta], falta = naTR === null ? 0 : Math.max(0, naTR - V[2]);
  const semSat = !R ? 'risco' : curto ? 'prazo' : fe === null ? 'semfundo' : '';
  const faz = (def, satNao) => cenario(def, { V, X, pf, falta, usac: C.usac, R, curto, satNao, pior, us: { nuc: nuc.us, div: div ? div.us : null, deg: deg ? deg.us : null } });
  // Why there is no satellite: what is missing comes before the switch, which is then not even shown.
  const satNao = semSat || (ui.sat ? '' : 'desligado');
  const cols = CENARIOS.map((def) => faz(def, satNao));
  const [pru, mod, din] = cols;
  vm.cols = cols;
  // The switch shows when the satellite is in, or when only the switch keeps it out.
  vm.satLigavel = din.v.sat > 0 || (!ui.sat && faz(CENARIOS[2], semSat).v.sat > 0);
  const tTopo = alvosDe(pf, MAIS[0].k), semBanda = tTopo[0] <= din.t[0] + 0.05;
  const [arr, agr] = curto || semBanda ? [null, null] : MAIS.map((def) => faz(def, satNao));
  // valor: with this amount, more shares than the dynamic one looks for would leave another class under its band.
  const maisPor = curto ? 'prazo' : semBanda ? 'banda' : arr.t[0] <= din.t[0] + 0.05 ? 'valor' : '';
  const bold = maisPor ? [] : agr.v.deg || agr.v.sat ? [arr, agr] : [arr], todos = cols.concat(bold);
  const sinal = (v) => (v >= 0 ? '+' : '') + pct(v), per = D ? { de: lab(D, 1), ate: lab(D, D.r.sp.length) } : null;
  if (D) todos.forEach((c) => {
    const st = stats(D, pesos(c)), ys = st.years.filter((y) => !y.parcial), wy = ys.reduce((x, y) => (y.r < x.r ? y : x), ys[0]), r10 = st.roll[10], Vh = st.V, { p, t, rec } = st.mdd;
    c.hist = { cagr: st.cagr * 100, real: st.real * 100, dd: st.mdd.dd * 100, de: lab(D, p), ate: lab(D, t), rec: rec === null ? null : rec - p, volta: rec === null ? '' : lab(D, rec), pI: p, recI: rec, V: Vh, seg: null, ano: wy.y, anoR: wy.r * 100, n10: r10.n, loss10: r10.loss };
  });

  // Two falls in a row matter here only where they set a scenario apart, at the high h: another one was already back from
  // the same fall, or has its own worst fall from there on. When every scenario went through the same months without a
  // return to the peak, it was one fall for all of them, whatever the rallies in it. Each of the three against the
  // other two, as before there were more; each of the bolder ones against all the others.
  const voltou = (x, p, h) => x.recI !== null && x.recI > p && x.recI <= h, separa = (c, h, L) => L.some((x) => x !== c && (voltou(x.hist, c.hist.pI, h) || x.hist.pI >= h));
  if (D) todos.forEach((c) => {
    const { V: Vh, pI, recI } = c.hist, L = cols.includes(c) ? cols : todos, seg = duasQuedas(Vh, pI, recI === null ? Vh.length - 1 : recI, (h) => separa(c, h, L));
    if (seg) c.hist.seg = { h: seg.h, alto: lab(D, seg.h), dist: seg.dist, queda: seg.queda };
  });

  // What each row buys, by name: the ticker, or what is still to choose.
  const rot = { nuc: nuc.tk || 'um ETF global de ações, por escolher', div: div ? div.tk : '', deg: deg ? deg.tk : '', sat: 'Bitcoin, na app da Trade Republic (opcional)', def: dv.tk || 'um ETF defensivo, por escolher', conta: 'fica na conta' };
  const linhasDe = (L) => Object.keys(NOMES).filter((k) => k === 'nuc' || k === 'def' || k === 'conta' || L.some((c) => c.v[k] > 0)).map((k) => ({ k, nome: nomeDe[k], onde: k === 'nuc' && nuc.tk && eGlobal === false ? nuc.tk + ' · só ' + focoDe(nuc.foco) : rot[k], v: L.map((c) => c.v[k]) }));
  vm.linhas = linhasDe(cols);
  const b = pf.acoes, chipFora = (c) => (c.fora[0] ? { t: c.fora[0] + ' da banda', tone: 'warn' } : null);
  const tipW = (c) => ({ title: c.nome + ': a carteira depois', lines: CLASSES.map(([k, nome], i) => [nome, pct(w0[i]) + ' para ' + pct(c.w[i]), c.fora[i] ? 'warn' : 'ok']).concat(CLASSES.map(([k, nome], i) => ['Procura em ' + nome.toLowerCase(), pct(c.t[i]) + ' (banda de ' + pf[k].min + ' a ' + pf[k].max + '%)'])), note: 'Aos preços em uso, sem vender nada.' });
  const SN = { aw: 'o FTSE All-World', eu: 'o STOXX Europe 600', ca: 'o monetário', ob: 'as obrigações do Estado da zona euro' };
  const semSerieDe = (L) => ['nuc', 'div', 'deg', 'def'].filter((k) => E[k] && E[k].isin && sK[k] && !sK[k].own && L.some((c) => c.v[k] > 0)).map((k) => E[k].tk + ' (usa ' + SN[sK[k].k] + ')');
  const semSerie = semSerieDe(cols), semSerieM = semSerieDe(bold), semDe = (c) => (cols.includes(c) ? semSerie : semSerieM);
  const tipH = (c) => ({ title: c.nome + ': de ' + per.de + ' a ' + per.ate, lines: [['Retorno por ano', sinal(c.hist.cagr)], ['Acima da inflação', sinal(c.hist.real)], ['Pior queda', pct(c.hist.dd) + ', de ' + c.hist.de + ' a ' + c.hist.ate, 'bad'],
    ['Até voltar ao pico', c.hist.rec === null ? 'ainda não voltou' : dur(c.hist.rec) + ', em ' + c.hist.volta]].concat(c.hist.seg ? [['Outra queda antes disso', pct(c.hist.seg.queda) + ', desde ' + c.hist.seg.alto + ' (' + perto(c.hist.seg.dist) + ' do pico)', 'warn']] : []).concat([ ['Pior ano civil', c.hist.ano + ': ' + pct(c.hist.anoR)], ['Períodos de 10 anos com perda', c.hist.loss10 + ' de ' + c.hist.n10]]),
    note: 'A carteira depois das compras, com os pesos repostos uma vez por ano, sem impostos.' + (semDe(c).length ? ' Sem série própria: ' + joinE(semDe(c)) + '.' : '') + (c.v.sat ? ' O satélite não entra aqui.' : '') });
  const anoChip = (c) => (R && R.ano ? (-c.hist.anoR > R.ano + 0.05 ? { t: 'acima do que aceitas', tone: 'bad' } : { t: 'dentro do que aceitas', tone: 'ok' }) : null);
  const indicDe = (L) => [
    { k: 'acoes', nome: 'Ações depois', sub: 'hoje ' + pct(w0[0]) + ' · banda de ' + b.min + ' a ' + b.max + '%', cel: L.map((c) => ({ t: pct(c.w[0]), chip: chipFora(c), tip: tipW(c) })) },
    us0 !== null || L.some((c) => c.eua !== null) ? { k: 'eua', nome: 'EUA nas ações', sub: (us0 === null ? 'hoje sem ações' : 'hoje ' + pct(us0)) + ' · índice mundial ' + pct(EUA_MUNDO), cel: L.map((c) => ({ t: c.eua === null ? 'sem ações' : pct(c.eua), chip: c.sobe ? { t: 'sobe', tone: 'warn' } : null })) } : null,
    D ? { k: 'retorno', nome: 'Retorno desde ' + per.de.slice(3), sub: 'por ano · acima da inflação', cel: L.map((c) => ({ t: sinal(c.hist.cagr) + ' · ' + sinal(c.hist.real), tip: tipH(c) })) } : null,
    { k: 'queda', nome: 'Pior queda desde 1999', sub: R ? 'aceitas até ' + R.max + '%' : 'sem limite definido', cel: L.map((c) => ({ t: '-' + pct(c.queda.pct) + ' · -' + eur(Math.round(c.queda.eur)), chip: R ? { t: QUEDA_TAG[c.queda.tone], tone: c.queda.tone } : null, tip: D ? tipH(c) : null })) },
    D ? { k: 'recupera', nome: 'Tempo até recuperar', sub: 'da pior queda, desde o pico', cel: L.map((c) => ({ t: c.hist.rec === null ? 'ainda não voltou' : dur(c.hist.rec), sub: c.hist.rec === null ? 'pico em ' + c.hist.de : 'de ' + c.hist.de + ' a ' + c.hist.volta, chip: c.hist.seg ? { t: 'duas quedas seguidas', tone: 'none' } : null, tip: tipH(c) })) } : null,
    D ? { k: 'ano', nome: 'Pior ano civil', sub: R && R.ano ? 'aceitas até ' + R.ano + '%' : 'desde ' + per.de.slice(3), cel: L.map((c) => ({ t: c.hist.ano + ': ' + pct(c.hist.anoR), chip: anoChip(c) })) } : null,
    { k: 'entrada', nome: 'Como entrar', sub: 'as compras de ações', cel: L.map((c) => ({ t: !c.Ge ? 'sem compras de ações' : c.n > 1 ? 'em ' + c.n + ' meses, ' + eur(Math.round(c.parte)) + ' por mês' : 'de uma vez' })) },
  ].filter(Boolean);
  vm.indic = indicDe(cols);

  // ---- The products, with what is known of each and the user's filters against it.
  const terDe = (k) => (k === 'deg' && an && an.terExc && F && F.terRisco ? F.terRisco : null);
  const carac = (q) => [q.dom ? 'domicílio: ' + (PAISES[q.dom] || q.dom) : '', q.acc === true ? 'acumulação' : q.acc === false ? 'distribuição' : '', q.ter !== null && q.ter !== undefined ? 'TER ' + f(q.ter, 2) + '%' : '', q.aum !== null ? f(q.aum) + ' M€' : '',
    q.inicio ? 'desde ' + q.inicio.slice(0, 4) : '', q.repl ? 'réplica ' + q.repl.toLowerCase() : '', q.k !== 'def' && q.eua !== null && q.eua !== undefined ? 'EUA ' + pct(q.eua) : ''].filter(Boolean);
  const histTxt = (q) => (q.hist ? 'A ' + q.hist.per + ' anos: ' + sinal(q.hist.cagr) + ' por ano, volatilidade de ' + pct(q.hist.v) + ', queda máxima de ' + pct(q.hist.m) + '.' + (q.hist.mmax !== null && q.hist.desde ? ' Pior queda desde ' + q.hist.desde + ': ' + pct(q.hist.mmax) + '.' : '') : '');
  const longoTxt = (q) => { const x = D && Array.isArray(D.longo) ? D.longo.find((y) => y[0] === q.tk) : null; return x ? 'O índice desde ' + x[2] + ': ' + x[3] + ' por ano, pior queda de ' + x[5] + '.' : ''; };
  const estado = (q) => (q.plano ? (q.tem ? 'já tens, é o do teu plano' : 'é o do teu plano') : q.tem ? 'já tens' : 'novo na carteira');
  const produtosDe = (L) => ['nuc', 'div', 'deg', 'def'].filter((k) => E[k] && E[k].isin && L.some((c) => c.v[k] > 0)).map((k) => {
    const q = E[k];
    return { k, papel: nomeDe[k], isin: q.isin, tk: q.tk, nome: q.nome, foco: q.foco, carac: carac(q), filtros: filtra(q, F, terDe(k)), hist: histTxt(q), longo: longoTxt(q), origem: { base: 'dados da base de ETF', lista: 'dados da lista pública', extrato: 'só o que o teu extrato diz' }[q.origem], estado: estado(q), v: L.map((c) => c.v[k]) };
  }).concat(!L.some((c) => c.v.sat > 0) ? [] : [{ k: 'sat', papel: NOMES.sat, isin: '', tk: 'Bitcoin', nome: 'comprado na app da Trade Republic, opcional', foco: 'Criptoativo', carac: ['sem ISIN', 'não é um fundo', 'não dá juros nem dividendos'], filtros: { tone: 'warn', t: 'fora dos teus filtros: não é um ETF' }, hist: '', longo: '', origem: '', estado: 'fora do que o Folio acompanha', v: L.map((c) => c.v.sat) }]);
  vm.produtos = produtosDe(cols);

  // ---- The orders of each scenario, month by month: the share buys in equal parts, the defensive buy in the first.
  const meses = (c) => {
    const partes = [['nuc', nuc], ['div', div], ['deg', deg]].filter(([k]) => c.v[k] > 0), out = [];
    for (let i = 0; i < c.n; i++) {
      const it = partes.map(([k, q]) => { const p0 = Math.floor(c.v[k] / c.n); return { q, tk: rot[k], v: i ? p0 : c.v[k] - p0 * (c.n - 1) }; });
      if (!i && c.v.def) it.push({ q: dv, tk: rot.def, v: c.v.def });
      if (it.length) out.push(it);
    }
    return out;
  };
  const lista = (it) => joinE(it.map((x) => eur(x.v) + ' de ' + x.tk));
  const ordens = (c) => {
    const m = meses(c);
    if (!m.length) return 'Nenhuma compra: ' + eur(c.v.conta) + ' ficam na conta.';
    const resto = m.length > 1 ? ' Nos ' + (m.length - 1) + ' meses seguintes: ' + lista(m[1]) + ' por mês.' : '';
    const { ja, depois } = hoje(c);
    const inicio = ja.length ? 'Hoje, com o que já está na conta: ' + lista(ja) + '.' + (depois.length ? ' Quando os ' + eur(novo) + ' entrarem: ' + lista(depois) + '.' : '') : (m.length > 1 ? 'No primeiro mês: ' : 'De uma vez: ') + lista(m[0]) + '.';
    return inicio + resto + (c.v.sat ? ' Opcional: ' + eur(c.v.sat) + ' de Bitcoin.' : '') + (c.v.conta ? ' Ficam na conta ' + eur(c.v.conta) + (m.length > 1 ? ', mais o que espera pelas partes seguintes.' : '.') : '');
  };

  // With money in both places, what the first month buys today with the account's, after the emergency fund: first the
  // class that is furthest under what the scenario looks for, so that the account's money never adds to a class that is
  // already above it while the other waits. An order is split in two only when both parts are worth it.
  const hoje = (c) => {
    let r = conta && novo ? Math.floor(Math.max(0, conta - falta)) : 0;
    const m0 = meses(c)[0] || [], defP = c.t[1] - w0[1] > c.t[0] - w0[0], ja = [], depois = [];
    const fila = defP ? m0.filter((x) => x.q === dv).concat(m0.filter((x) => x.q !== dv)) : m0;
    for (const x of fila) {
      let v = Math.min(r, x.v);
      if (v < x.v && (v < PEQUENA || x.v - v < PEQUENA)) v = 0;
      if (v) ja.push({ ...x, v });
      if (v < x.v) { depois.push({ ...x, v: x.v - v }); r = 0; } else r -= v;
    }
    return { ja, depois };
  };
  const comJa = (ind, L) => {
    const jaTot = L.map((c) => hoje(c).ja.reduce((x, y) => x + y.v, 0));
    if (jaTot.some(Boolean)) ind.splice(-1, 0, { k: 'hoje', nome: 'Comprar já', sub: 'com o que está na conta', cel: jaTot.map((v) => ({ t: v ? eur(v) : 'nada' })) });
    return ind;
  };
  comJa(vm.indic, cols);

  // ---- The conclusion: the moderate scenario, which follows the profile, and how far the other two are from it.
  const buys = meses({ ...mod, n: 1 })[0] || [];
  const nenhum = !!R && cols.every((c) => c.queda.tone === 'bad'), cabe = R ? acoesDaQueda(R.max) : 0, caiu = D ? 'caiu' : 'teria caído cerca de';
  const dP = pru.G - mod.G, dA = din.G - mod.G, dif = (d) => (d < 0 ? 'menos ' : 'mais ') + eur(Math.abs(d)) + ' de ações';
  const lado = !mod.G && !pru.G && !din.G ? ' Nenhum dos três compra ações: já pesam mais do que qualquer cenário procura.'
    : !dP && !dA ? ' Com este valor, o prudente e o dinâmico compram o mesmo de ações.'
      : ' ' + [dP && 'O prudente compra ' + dif(dP), dA && (dP ? 'o dinâmico, ' : 'O dinâmico compra ') + dif(dA)].filter(Boolean).join('; ') + '.';
  vm.frase = {
    tone: mod.fora.some(Boolean) || mod.queda.tone === 'bad' ? 'warn' : 'ok',
    t: 'Com ' + eur(X) + (novo && conta ? ' (' + eur(novo) + ' por depositar e ' + eur(conta) + ' na conta)' : '') + ', o cenário moderado, o que segue os alvos do teu perfil, ' + (buys.length ? 'compra ' + lista(buys) + (mod.v.conta ? ' e deixa ' + eur(mod.v.conta) + ' na conta' : '') : 'deixa ' + eur(mod.v.conta) + ' na conta') + '.' + lado
      + (mod.fora.some(Boolean) ? ' Sem vender, este valor não chega para pôr todas as classes dentro das bandas.' : '')
      + (nenhum ? ' Nenhum dos três cabe nos ' + R.max + '% de queda que aceitas: até o prudente' + (pru.w[0] < mod.w[0] - 0.05 ? ', o de menos ações, ' : ' ') + caiu + ' ' + pct(pru.queda.pct) + ' na pior queda desde 1999.' + (cabe < b.min - 0.05 ? ' Pelas carteiras-modelo, só com cerca de ' + f(cabe) + '% de ações é que cabia, e a tua banda começa em ' + b.min + '%.' : '') + ' Decide primeiro, no Perfil, se aceitas mais queda ou se queres menos ações.'
        : mod.queda.tone === 'bad' ? ' Uma carteira assim ' + caiu + ' ' + pct(mod.queda.pct) + ' na pior queda desde 1999, mais do que os ' + R.max + '% que aceitas.' : ''),
  };
  // "Antes de investir", with the scenarios worked out. The drop of the scenario that follows the profile, as the table
  // has it; when only the estimate for the profile's target is over the limit, both figures, each with its source, and
  // still a point to see. And what the scenarios did about the US weight of a base that is not a world fund.
  const ri = vm.antes.findIndex((x) => x.k === 'risco'), modTxt = 'epois das compras do moderado, o cenário que segue os alvos do teu perfil, a carteira fica com ' + pct(mod.w[0]) + ' de ações e ' + caiu + ' ' + pct(mod.queda.pct) + ' na pior queda desde 1999: ';
  if (R && mod.queda.tone === 'bad') vm.antes[ri] = { k: 'risco', tone: 'warn', t: 'D' + modTxt + 'mais do que os ' + R.max + '% que aceitas.' + (nenhum ? ' Nenhum dos três cenários cabe nesse limite.' : '') + ' Os cenários seguem as bandas do perfil; decide primeiro se aceitas mais queda ou se queres menos ações.' };
  else if (R && vm.antes[ri].tone === 'warn') vm.antes[ri] = { k: 'risco', tone: 'warn', t: 'Pelas carteiras-modelo do Perfil, uma carteira com ' + pf.acoes.alvo + '% de ações, o alvo do teu perfil, caiu ' + pct(piorQueda(pf.acoes.alvo)) + ' na pior queda desde 1999: mais do que os ' + R.max + '% que aceitas. D' + modTxt + 'dentro desse limite. Decide primeiro se aceitas mais queda ou se queres menos ações no alvo.' };
  const bi = vm.antes.findIndex((x) => x.k === 'base');
  if (bi >= 0 && base0.eua > EUA_MUNDO) {
    const sobem = cols.filter((c) => c.sobe), comprou = cols.some((c) => c.Ge > 0);
    vm.antes[bi] = { ...vm.antes[bi], t: avisoBase(!comprou ? '' : sobem.length ? ', e ' + (sobem.length === cols.length ? 'nos três cenários' : 'no ' + joinE(sobem.map((c) => c.nome.toLowerCase()))) + ' as compras sobem o peso dos EUA nas tuas ações (linha «EUA nas ações»)'
      : us0 !== null && us0 >= EUA_MUNDO ? ', e juntam-lhe o que é preciso para o peso dos EUA nas tuas ações não subir' : ', e juntam-lhe o que é preciso para as tuas ações não ficarem com mais EUA do que um índice mundial (' + pct(EUA_MUNDO) + ')') };
  }
  agir();

  // ---- Why each scenario is as it is.
  const p0 = (v) => f(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1) + '%';
  const porqueDe = (c) => {
    const L = [], def = CENARIOS.concat(MAIS).find((x) => x.k === c.k);
    L.push('Procura ' + p0(c.t[0]) + ' de ações, ' + p0(c.t[1]) + ' de defensivo e ' + p0(c.t[2]) + ' na conta: ' + (c.k === 'prudente' ? (c.teto ? 'as ações descem até onde a banda deixa, por causa da queda que aceitas (' + R.max + '%).' : 'as ações a meio caminho entre o mínimo da banda e o alvo.') : c.k === 'moderado' ? 'os alvos do teu perfil.'
      : def.livre ? (Math.abs(c.t[0] - b.max) < 0.05 ? 'as ações no máximo da banda' : 'as ações até onde o defensivo e a conta ficam dentro das bandas deles') + (R && c.queda.tone === 'bad' ? ', sem parar na queda que aceitas (' + R.max + '%).' : '.')
      : c.teto === 'prazo' ? 'com um prazo curto, as ações não passam do alvo.' : c.teto === 'queda' ? (c.t[0] > b.alvo + 0.05 ? 'as ações sobem só até onde a queda que aceitas (' + R.max + '%) deixa.' : 'as ações ficam no alvo, porque mais do que isso passava da queda que aceitas (' + R.max + '%).') : 'as ações a meio caminho entre o alvo e o máximo da banda.'));
    if (c.w[0] > c.t[0] + 0.15) L.push('Sem vender, as ações ficam em ' + pct(c.w[0]) + ', acima do que este cenário procura.');
    else if (c.w[0] < c.t[0] - 0.15) L.push(c.v.sat && (c.dep[0] + c.v.sat) / (c.T1 + c.v.sat) * 100 >= c.t[0] - 0.15 ? 'As ações ficam em ' + pct(c.w[0]) + ': o satélite não conta na carteira que o Folio mede.' : 'Este valor não chega para as ações subirem até lá: ficam em ' + pct(c.w[0]) + '.');
    if (c.fundo) L.push('O fundo de emergência vem primeiro: ' + eur(c.v.conta) + ' ficam na conta.');
    if (c.G > 0) {
      const baseTxt = nuc.tk ? ' (' + nuc.tk + ')' : '';
      if (eGlobal === false) L.push((nuc.plano ? 'A base é o ETF de ações do teu plano' : 'A base') + baseTxt + (nuc.plano ? ', de foco «' : ' tem o foco «') + focoDe(nuc.foco) + '»: não é um fundo do mundo inteiro.');
      else if (!def.div && !def.deg && !c.v.div) L.push('As compras de ações vão todas para a base' + (eGlobal ? ' global' : '') + baseTxt + (eGlobal ? ': um só fundo, o mais espalhado.' : '.'));
      const subia = us0 !== null && us0 >= EUA_MUNDO, mundoTxt = 'um índice mundial (' + pct(EUA_MUNDO) + ')';
      if (c.v.div) {
        const para = eur(c.v.div) + (div.us > 0 ? ' vão para um fundo com menos EUA (' : ' vão para fora dos EUA (') + div.tk + (div.foco ? ': ' + div.foco.replace(/^Ações, /, '') : '') + '): ';
        // Each sentence only as far as the figures go: what the shares would have without this part, and what they have with it.
        const porque = c.divPor === 'receita' && subia ? 'as tuas ações têm ' + pct(us0) + ' em empresas dos EUA, mais do que ' + mundoTxt
          : 'sem esta parte, as tuas ações ' + (subia ? 'passavam de ' + pct(us0) + ' para ' + pct(c.euaSem) + ' em empresas dos EUA' : 'ficavam com ' + pct(c.euaSem) + ' em empresas dos EUA, mais do que ' + mundoTxt);
        const fica = c.divPor === 'receita' ? (subia ? ', e ficam com ' + pct(c.eua) + '.' : '. Assim ficam com ' + pct(c.eua) + '.')
          : c.sobe ? '.' : subia ? '. Assim ficam com ' + pct(c.eua) + ': este cenário não aumenta o peso dos EUA.' : '. Assim ficam com ' + pct(c.eua) + ', sem passar de ' + mundoTxt + '.';
        L.push(para + porque + fica);
      }
      if (c.sobe) L.push((subia ? (c.v.div ? 'Mesmo assim, as compras sobem' : 'As compras em ' + nuc.tk + ' sobem') + ' o peso dos EUA nas tuas ações de ' + pct(us0) + ' para ' + pct(c.eua) : (c.v.div ? 'Mesmo assim, as' : 'As') + ' compras deixam as tuas ações com ' + pct(c.eua) + ' em empresas dos EUA, mais do que ' + mundoTxt)
        + { sem: ': não há um fundo sem EUA que passe os teus filtros para o evitar.', igual: div && (div.eua === null || div.eua === undefined) ? ': não se sabe o peso dos EUA do fundo para diversificar (' + div.tk + ').' : ': o fundo para diversificar (' + (div ? div.tk : '') + ') não tem menos EUA do que a base.',
          pequena: ': a parte para o evitar ficava abaixo de ' + eur(PEQUENA) + '.', curto: ': a parte com menos EUA não chega para o evitar.' }[c.sobePor]);
      else if (c.nao.div === 'neutro') L.push('Sem parte para diversificar: depois destas compras, as tuas ações ficam com ' + pct(c.eua) + ' em empresas dos EUA' + (usVisto(c.eua) <= usVisto(EUA_MUNDO) ? ', não mais do que ' + mundoTxt + '.' : ', a menos de ' + eur(PEQUENA) + ' de compras do peso de ' + mundoTxt + '.'));
      else if (c.nao.div === 'sem') L.push('Sem parte para diversificar: nenhum ETF dessa categoria passou os teus filtros.');
      else if (c.nao.div === 'pequena') L.push('A parte para diversificar ficava abaixo de ' + eur(PEQUENA) + ' e juntou-se à ' + baseNome + '.');
      if (c.v.deg) L.push(eur(c.v.deg) + ' vão para «diversificar com mais risco» (' + deg.tk + (deg.foco ? ': ' + deg.foco.replace(/^Ações, /, '') : '') + '): oscila mais do que a base, dentro do limite de risco da categoria.');
      else if (c.nao.deg === 'sem') L.push(an ? 'Sem parte de mais risco: nenhum ETF dessa categoria passou os teus filtros e o limite de risco.' : 'Sem parte de mais risco: só com a base de ETF se mede o risco de cada fundo.');
      else if (c.nao.deg === 'queda') L.push('Sem parte de mais risco: com ela, a pior queda passava do que aceitas (' + R.max + '%). O valor dela vai para ' + (div ? 'diversificar, até ao peso dos EUA de um índice mundial, e o resto para a ' : 'a ') + baseNome + '.');
      else if (c.nao.deg === 'pequena') L.push('A parte de mais risco ficava abaixo de ' + eur(PEQUENA) + ' e juntou-se à ' + baseNome + '.');
      if (c.v.sat) L.push(eur(c.v.sat) + ' podem ir para um satélite de alto risco, como Bitcoin: no teste da queda conta como perdido por inteiro. É opcional: sem ele, este valor vai para a ' + baseNome + '.');
      else if (def.sat) L.push({ desligado: 'Sem satélite de alto risco: desligaste-o.', risco: 'Sem satélite de alto risco: falta definir a queda que aceitas.', prazo: 'Sem satélite de alto risco: o teu prazo é curto.', semfundo: 'Sem satélite de alto risco: falta definir o fundo de emergência.', fundo: 'Sem satélite de alto risco: o fundo de emergência ainda não fica completo.', queda: 'Sem satélite de alto risco: com ele, a pior queda passava do que aceitas (' + (R ? R.max : '') + '%).', pequena: 'Sem satélite de alto risco: ficava abaixo de ' + eur(PEQUENA) + '.' }[c.nao.sat] || '');
      L.push(c.n > 1 ? 'As compras de ações entram em ' + c.n + ' partes, uma por mês (' + eur(Math.round(c.parte)) + ' de cada vez): se o mercado cair logo a seguir, só uma parte já lá está. O que espera fica na conta; o defensivo compra-se de uma vez.'
        : def.fases > 1 ? 'As compras de ações entram de uma vez: são menos de ' + FASEAR + '% do património' + (c.Ge > FASEAR / 100 * (c.T1 + c.v.sat) ? ', ou as partes ficavam pequenas de mais' : '') + '.' : 'As compras de ações entram de uma vez.');
      const novos = [c.v.nuc && !nuc.tem && nuc.tk, c.v.div && div && !div.tem && div.tk, c.v.deg && deg && !deg.tem && deg.tk].filter(Boolean);
      if (novos.length) L.push('Acrescenta ' + (novos.length === 1 ? 'um fundo novo' : novos.length + ' fundos novos') + ' à carteira (' + joinE(novos) + '): confirma na app da Trade Republic que ' + (novos.length === 1 ? 'existe e lê o KID' : 'existem e lê o KID de cada um') + ' antes de comprar.');
    }
    if (c.hist) L.push((c.hist.seg ? 'Duas quedas seguidas: em ' + c.hist.seg.alto + ' a carteira estava ' + perto(c.hist.seg.dist) + ' do pico de ' + c.hist.de + ' quando caiu outra vez, ' + pct(c.hist.seg.queda) + '. ' : '') + 'De ' + per.de + ' a ' + per.ate + ', uma carteira assim rendeu ' + sinal(c.hist.cagr) + ' por ano (' + sinal(c.hist.real) + ' acima da inflação); a pior queda foi de ' + pct(c.hist.dd) + ', de ' + c.hist.de + ' a ' + c.hist.ate + (c.hist.rec === null ? ', e ainda não voltou ao pico' : ', e voltou ao pico ' + dur(c.hist.rec) + ' depois dele') + '; o pior ano foi ' + c.hist.ano + ' (' + pct(c.hist.anoR) + ').');
    if (c.fora.some(Boolean)) L.push('Depois, fora da banda: ' + joinE(CLASSES.map(([k, nome], i) => (c.fora[i] ? nome.toLowerCase() + ' ' + c.fora[i] + ' (' + pct(c.w[i]) + ', banda de ' + pf[k].min + ' a ' + pf[k].max + '%)' : '')).filter(Boolean)) + '.');
    return { k: c.k, nome: c.nome, lema: c.lema, ordens: ordens(c), linhas: L.filter(Boolean) };
  };
  vm.porque = todos.map(porqueDe);

  // ---- Recording a scenario, so that the plan's execution leaves its buys out (settings `pontuais`, as in Plano): one
  // record a month, with the defensive buy in the first. Only with a product for every buy.
  const registoDe = (c) => {
    const m = meses(c);
    if (!pl || !m.length || m.some((it) => it.some((x) => !x.q || !x.q.isin))) return null;
    const lista = m.map((it, i) => {
      const cp = {};
      it.forEach((x) => { cp[x.q.isin] = (cp[x.q.isin] || 0) + x.v; });
      return { d: i ? addM(today, i) : today, v: Object.values(cp).reduce((x, y) => x + y, 0), compras: cp };
    });
    const tem = (r) => (S.pontuais || []).some((q) => q.d === r.d && q.v === r.v && JSON.stringify(q.compras) === JSON.stringify(r.compras));
    return { k: c.k, lista, feito: lista.every(tem) };
  };
  vm.registos = cols.map(registoDe);

  // The notes under the table. The time to recover: a second fall before the portfolio was back at its peak is said, with
  // how near the peak it was; otherwise, when the times hardly differ, why. Then the funds measured on another index.
  vm.notas = [];
  const o = (c) => 'o ' + c.nome.toLowerCase(), no = (c) => 'no ' + c.nome.toLowerCase(), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  // com: the scenarios marked with two falls in a row; L: the ones each was held against.
  const duasTxt = (com, L) => com.map((c, i) => {
      const h = c.hist;
      let t = cap(o(c)) + ' estava ' + perto(h.seg.dist) + ' do pico de ' + h.de + ' em ' + h.seg.alto + ', quando veio outra queda, de ' + pct(h.seg.queda) + ': ' + (h.rec === null ? 'ainda não voltou a esse pico.' : 'só voltou a esse pico em ' + h.volta + ', ' + dur(h.rec) + ' depois.');
      if (i === com.length - 1) {
        // The others, by their own months: back at the peak of their worst fall by then, or with a worst fall that
        // starts at that high or after it. Nothing is said of a scenario that is neither.
        const resto = L.filter((x) => !x.hist.seg), antes = resto.filter((x) => voltou(x.hist, h.pI, h.seg.h)), segunda = resto.filter((x) => x.hist.pI >= h.seg.h);
        if (antes.length) t += ' ' + cap(joinE(antes.map(o))) + ' já ' + (antes.length > 1 ? 'tinham' : 'tinha') + ' voltado ao pico nessa altura: a diferença no tempo até recuperar vem dessa segunda queda.';
        if (segunda.length) t += ' ' + cap(joinE(segunda.map((x) => no(x) + ' (pico em ' + x.hist.de + ')'))) + ' a pior queda é a segunda: os tempos não contam desde o mesmo pico.';
      }
      return t;
    });
  if (D) {
    const com = cols.filter((c) => c.hist.seg), picos = cols.map((c) => c.hist.pI), outros = Math.max(...picos) - Math.min(...picos) > OUTRO_PICO;
    vm.notas.push(...duasTxt(com, cols));
    // Without two falls in a row: worst falls that start more than a year apart are not the same fall.
    if (!com.length && outros) vm.notas.push('A pior queda não é a mesma em todos os cenários: ' + joinE(cols.map((c) => no(c) + ' começa em ' + c.hist.de)) + '. Os tempos até recuperar não contam desde o mesmo pico.');
    const rec = cols.map((c) => c.hist.rec), dw = din.w[0] - pru.w[0];
    if (!com.length && !outros && rec.every((x) => x !== null) && dw > 0.5 && Math.max(...rec) - Math.min(...rec) <= REC_PERTO) vm.notas.push('O tempo até recuperar muda pouco entre os cenários porque todos caem e recuperam com as mesmas ações: com menos ações a carteira cai menos, mas também sobe mais devagar. O que muda é a perda pelo caminho: ' + eur(Math.round(pru.queda.eur)) + ' no prudente (' + pct(pru.w[0]) + ' de ações) e ' + eur(Math.round(din.queda.eur)) + ' no dinâmico (' + pct(din.w[0]) + ').');
    if (semSerie.length) vm.notas.push('No histórico, ' + joinE(semSerie.map((x) => x.replace(/ \(usa (.*)\)$/, ' conta como $1'))) + ', por não ' + (semSerie.length > 1 ? 'terem' : 'ter') + ' série própria.');
  }

  // ---- The two bolder scenarios, in a topic of their own: the same rows, what each one gains and risks (pesar: the
  // first against the moderate one, which follows the profile; the second against the first), and what is not measured.
  // Every sentence is read from the figures of the table.
  const M2 = { por: maisPor, topo: p0(arr ? arr.t[0] : tTopo[0]), cols: bold, intro: '', linhas: [], indic: [], notas: [], pesar: [], produtos: [], registos: [], falta: '', sat: false };
  vm.mais = M2;
  if (maisPor === 'prazo') M2.intro = 'Precisas do dinheiro ' + prazo[2] + ': a página não propõe cenários mais arrojados, porque uma queda das ações pode não recuperar a tempo.';
  else if (maisPor === 'valor') M2.intro = 'Com este valor, procurar mais ações do que o dinâmico procura (' + p0(din.t[0]) + ') deixava o defensivo ou a conta abaixo da banda do teu perfil: não há cenários mais arrojados.';
  else if (maisPor) M2.intro = 'As bandas do teu perfil não deixam procurar mais ações do que o dinâmico procura (' + p0(din.t[0]) + '): não há cenários mais arrojados dentro do teu perfil.';
  else {
    const dois = bold.length > 1, r1 = (x) => Math.round(x * 10) / 10, quedaTxt = (c) => pct(c.queda.pct) + ' (' + eur(Math.round(c.queda.eur)) + ')';
    M2.intro = (dois ? 'Dois cenários' : 'Um cenário') + ' no limite do teu perfil: ' + (dois ? 'procuram ' : 'procura ') + (bold.every((c) => Math.abs(c.t[0] - b.max) < 0.05) ? 'o máximo da tua banda de ações (' + p0(b.max) + ')' : (dois && Math.abs(agr.t[0] - arr.t[0]) >= 0.05 ? p0(arr.t[0]) + ' e ' + p0(agr.t[0]) : p0(arr.t[0])) + ' de ações, o mais que as outras bandas do teu perfil deixam com este valor')
      + (R && bold.some((c) => c.queda.tone === 'bad') ? ' e não ' + (dois ? 'param' : 'para') + ' na queda que aceitas (' + R.max + '%)' : '') + '. São ideias para analisar, comparadas com o moderado, o cenário que segue os alvos do teu perfil.';
    M2.linhas = linhasDe(bold);
    M2.indic = comJa(indicDe(bold), bold);
    M2.registos = bold.map(registoDe);
    M2.produtos = produtosDe(bold).filter((q) => !vm.produtos.some((x) => x.k === q.k)).map((q) => ({ ...q, so: true }));
    M2.sat = !vm.satLigavel && (agr.v.sat > 0 || (!ui.sat && faz(MAIS[1], semSat).v.sat > 0));
    if (!dois) {
      const porque = !agr.G ? ['com este valor não há compras de ações'] : [
        agr.nao.deg === 'sem' ? (an ? 'nenhum ETF de «diversificar com mais risco» passou os teus filtros e o limite de risco' : 'só com a base de ETF se mede o risco de cada fundo') : agr.nao.deg === 'pequena' ? 'a parte de mais risco ficava abaixo de ' + eur(PEQUENA) : '',
        { desligado: 'desligaste o satélite', risco: 'falta definir a queda que aceitas para haver satélite', semfundo: 'falta definir o fundo de emergência para haver satélite', fundo: 'o fundo de emergência ainda não fica completo', pequena: 'o satélite ficava abaixo de ' + eur(PEQUENA) }[agr.nao.sat] || ''].filter(Boolean);
      M2.falta = 'O agressivo, que junta ao arrojado uma parte de mais risco e um satélite de alto risco, não aparece: ' + joinE(porque) + '.';
    }
    // The bold one against the moderate one. With no more shares than it, that is all there is to say.
    const pro = [], con = [], maisAcoes = r1(arr.w[0]) > r1(mod.w[0]);
    const piorTxt = (c, ref, nome) => (D ? 'A pior queda desde 1999 foi de ' : 'A pior queda desde 1999, estimada, é de ') + quedaTxt(c) + ', em vez de ' + pct(ref.queda.pct) + ' no ' + nome + (R && c.queda.tone === 'bad' ? ': acima dos ' + R.max + '% que aceitas.' : '.');
    if (!maisAcoes) con.push('Com este valor, não fica com mais ações do que o moderado (' + pct(arr.w[0]) + (r1(arr.w[0]) < r1(mod.w[0]) ? ', contra ' + pct(mod.w[0]) : '') + '): a diferença só aparece com um valor maior.');
    else {
      pro.push('Mais ações do que o moderado: ' + pct(arr.w[0]) + ' da carteira, em vez de ' + pct(mod.w[0]) + '.');
      if (D) {
        const d = r1(arr.hist.cagr) - r1(mod.hist.cagr);
        if (d > 0.05) pro.push('Desde ' + per.de.slice(3) + ', uma carteira assim rendeu ' + sinal(arr.hist.cagr) + ' por ano, mais ' + f(d, 1) + ' pontos percentuais do que o moderado (' + sinal(mod.hist.cagr) + ').');
        else con.push('Desde ' + per.de.slice(3) + ', uma carteira assim não rendeu mais do que o moderado: ' + sinal(arr.hist.cagr) + ' por ano, contra ' + sinal(mod.hist.cagr) + '.');
      }
      if (r1(arr.queda.pct) > r1(mod.queda.pct)) con.push(piorTxt(arr, mod, 'moderado'));
      if (arr.Ge > 0 && mod.n > 1) con.push('As compras de ações entram de uma vez, e não em ' + mod.n + ' meses como no moderado.');
    }
    M2.pesar.push({ k: arr.k, nome: arr.nome, face: '', pro, con });
    // The aggressive one against the bold one: what it adds, by the figures of each part.
    if (dois) {
      const pro2 = [], con2 = [], partes = [agr.v.deg && eur(agr.v.deg) + ' de ' + deg.tk + (deg.foco ? ' (' + focoDe(deg.foco) + ')' : ''), agr.v.sat && eur(agr.v.sat) + ' de Bitcoin, opcional'].filter(Boolean);
      pro2.push('Junta ao arrojado ' + joinE(partes) + ': ' + (partes.length > 1 ? 'são as partes' : 'é a parte') + ' em que pode haver mais retorno do que no resto das ações.');
      con2.push((partes.length > 1 ? 'São também as partes' : 'É também a parte') + ' em que pode haver mais perda.');
      const hd = agr.v.deg && deg.hist && nuc.hist && deg.hist.per === nuc.hist.per ? [deg.hist, nuc.hist] : null;
      // The riskier fund against the plan's, by the figures of the ETF base, over the same years: said both ways.
      const rd = hd ? Math.sign(r1(hd[0].cagr) - r1(hd[1].cagr)) : 0, vd = !!hd && r1(hd[0].v) > r1(hd[1].v), anos = hd ? 'A ' + hd[0].per + ' anos, ' + deg.tk + ' ' : '';
      const rTxt = (como) => 'rendeu ' + como + ' do que ' + nuc.tk + ' (' + sinal(hd[0].cagr) + ' por ano, contra ' + sinal(hd[1].cagr) + ')', vTxt = () => 'oscilou mais' + (rd < 0 ? '' : ' do que ' + nuc.tk) + ' (volatilidade de ' + pct(hd[0].v) + ', contra ' + pct(hd[1].v) + ')';
      if (rd > 0) pro2.push(anos + rTxt('mais') + '.');
      if (agr.v.sat) con2.push('O satélite pode perder-se por inteiro: na pior queda conta como ' + eur(agr.v.sat) + ' perdidos' + (r1(agr.queda.pct) > r1(arr.queda.pct) ? ', e ela passa de ' + pct(arr.queda.pct) + ' para ' + quedaTxt(agr) : '') + '.');
      else if (r1(agr.queda.pct) > r1(arr.queda.pct)) con2.push(piorTxt(agr, arr, 'arrojado'));
      if (agr.Ge > 0 && arr.Ge > 0 && usVisto(agr.eua) > usVisto(arr.eua)) con2.push('As ações ficam com mais peso dos EUA: ' + pct(agr.eua) + ', em vez de ' + pct(arr.eua) + ' no arrojado.');
      if (D && agr.v.deg && sK.deg && !sK.deg.own) con2.push('O histórico não mede ' + deg.tk + ': conta como ' + SN[sK.deg.k] + '.');
      if (rd < 0 || vd) con2.push(anos + [rd < 0 && rTxt('menos'), vd && vTxt()].filter(Boolean).join(' e ') + '.');
      M2.pesar.push({ k: agr.k, nome: agr.nome, face: 'face ao arrojado', pro: pro2, con: con2 });
    }
    if (D) {
      M2.notas.push(...duasTxt(bold.filter((c) => c.hist.seg), todos));
      // The moderate one, which the two are held against: caught by a second fall that they were not. Said here, since
      // the table of the three marks a scenario only against the other two.
      const hm = mod.hist, sm = duasQuedas(hm.V, hm.pI, hm.recI === null ? hm.V.length - 1 : hm.recI, (h) => separa(mod, h, bold)), face = [mod].concat(bold), picos = face.map((c) => c.hist.pI);
      if (sm) M2.notas.push(...duasTxt([{ ...mod, hist: { ...hm, seg: { h: sm.h, alto: lab(D, sm.h), dist: sm.dist, queda: sm.queda } } }], bold));
      if (!M2.notas.length && Math.max(...picos) - Math.min(...picos) > OUTRO_PICO) M2.notas.push('A pior queda não é a mesma em todos os cenários: ' + joinE(face.map((c) => no(c) + ' começa em ' + c.hist.de)) + '. Os tempos até recuperar não contam desde o mesmo pico.');
      if (semSerieM.length) M2.notas.push('No histórico, ' + joinE(semSerieM.map((x) => x.replace(/ \(usa (.*)\)$/, ' conta como $1'))) + ', por não ' + (semSerieM.length > 1 ? 'terem' : 'ter') + ' série própria.');
    }
    if (dois && agr.v.sat) M2.notas.push((D ? 'O satélite não entra no retorno, no tempo até recuperar nem no pior ano: o Folio não o mede. ' : '') + 'Na pior queda, o satélite conta como perdido por inteiro.');
  }

  let pd = null;
  C.pos.forEach((q) => { if (pd === null || q.pd < pd) pd = q.pd; });
  vm.chip = (D ? 'histórico de ' + per.de + ' a ' + per.ate : 'pior queda estimada') + (pd ? ' · preços de ' + dt(pd) : '');
  vm.etfs = E;
  return vm;
}

// ---------- Rendering ----------
// The parts the page puts in its two levels: topo (the question, the three scenarios side by side and the products
// they buy), and the topics of "Informação complementar": mais (the two bolder scenarios, with maisV, the figure of the
// topic), porque (the orders and the reasons), produtos (what is known of each product), antes and outros.
export function renderCenarios(vm) {
  const campo = (k, id, txt) => `<label class="fld"><span>${CAMPOS[k]} (€)</span><input class="in n" id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(txt)}"${vm.mau === k ? ' aria-describedby="rcErr" aria-invalid="true"' : ''}></label>`;
  const form = vm.semPerfil ? '' : `<form id="rcForm"><div class="row">${campo('novo', 'rcAmt', vm.txt)}${campo('conta', 'rcConta', vm.txtConta)}<button class="btn ghost" type="submit" id="rcBtn">Ver os cenários</button></div>
<div class="segs soecra" role="group" aria-label="Exemplos de valor por depositar" data-nomask><span>Exemplos</span>${VALORES.map((v) => `<button type="button" class="seg" data-rcv="${v}" aria-pressed="${vm.novo === v}">${eur(v)}</button>`).join('')}</div></form>
<div role="status">${vm.erro ? `<p class="hmsg warn" id="rcErr">${esc(vm.erro)}</p>` : ''}</div>`;
  const chip = (c) => (c ? `<br><span class="state ${c.tone}">${esc(c.t)}</span>` : '');
  // The table of a list of scenarios: T has cols, linhas, indic and registos (the view, or its bolder part).
  const grelha = (T) => {
    const head = `<thead><tr><th scope="col"><span class="vh">Para onde vai o dinheiro</span></th>${T.cols.map((c) => `<th scope="col"><span class="t d">${esc(c.nome)}</span><span class="nm">${esc(c.lema)}</span></th>`).join('')}</tr></thead>`;
    const money = T.linhas.map((l) => `<tr><th scope="row">${esc(l.nome)}<small>${esc(l.onde)}</small></th>${l.v.map((v) => `<td>${v ? `<b>${eur(v)}</b>` : '<span class="nil">nada</span>'}</td>`).join('')}</tr>`).join('');
    const ind = T.indic.map((r) => `<tr class="ci"><th scope="row">${esc(r.nome)}<small>${esc(r.sub)}</small></th>${r.cel.map((x) => `<td${tipAttr(x.tip)}>${esc(x.t).replace(/ €/g, '\u00a0€')}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}${x.sub ? chip(x.chip).replace('<br>', '') : chip(x.chip)}</td>`).join('')}</tr>`).join('');
    const reg = T.registos.some(Boolean) ? `<tr class="soecra"><th scope="row">${T.cols.length > 1 ? 'Vais seguir um?' : 'Vais segui-lo?'}<small>para o Plano o saber</small></th>${T.registos.map((r, i) => `<td>${!r ? '' : r.feito ? `<span class="state ok" id="rcFeito-${r.k}" tabindex="-1">registado</span>` : `<button type="button" class="btn ghost" data-rcreg="${r.k}" aria-label="Registar o cenário ${esc(T.cols[i].nome.toLowerCase())}">Registar</button>`}</td>`).join('')}</tr>` : '';
    return `<div class="rcmp curta cen"><table class="n">${head}<tbody>${money}${ind}${reg}</tbody></table></div>`;
  };
  const cartoes = (P) => `<ul class="cprod">${P.map((q) => `<li><p class="cp1"><b>${esc(q.tk)}</b> ${esc(q.nome)}</p><p class="cp2">${esc(q.papel)}${q.isin ? ` · ISIN <span class="n" data-nomask>${esc(q.isin)}</span>` : ''} · ${esc(q.estado)}</p><p class="cp2">${esc(q.carac.join(' · '))}</p><p class="cp3"><span class="state ${q.filtros.tone}">${esc(q.filtros.t)}</span></p></li>`).join('')}</ul>`;
  const satBtn = `<p><button type="button" class="btn ghost" id="rcSat" aria-pressed="${vm.sat}">${vm.sat ? 'Satélite de alto risco incluído' : 'Sem satélite de alto risco'}</button></p>`;
  const registados = '<p class="fine">Os reforços registados veem-se e removem-se em <a href="#plano/pontual">Plano, «Reforço pontual»</a>.</p>';
  const B = vm.mais;
  let tabela = '';
  if (vm.cols) {
    tabela = `<p class="hint cnh"><span class="state none">${esc(vm.chip)}</span></p>
${grelha(vm)}
${vm.notas.map((t) => `<p class="hint cnota">${esc(t)}</p>`).join('')}
${B.cols.length ? `<p class="hint cmais">Com mais risco, no limite do teu perfil: <a href="#recomendacoes/arrojados">${B.cols.length > 1 ? 'dois cenários mais arrojados' : 'um cenário mais arrojado'}</a>.</p>` : ''}
${vm.produtos.length ? `<p class="cph">Os produtos</p>${cartoes(vm.produtos)}` : ''}
${vm.satLigavel ? satBtn : ''}
${vm.registos.some((r) => r && r.feito) ? registados : vm.registos.some(Boolean) ? '<p class="fine soecra">Regista o cenário que fores seguir: sem isso, a «Execução do plano» conta estas compras como um desvio do plano mensal.</p>' : ''}`;
  }
  // The bolder scenarios: the same table, then what each one gains and risks, in two short lines.
  const pesa = (x) => `<section><h3>${esc(x.nome)}${x.face ? ', ' + esc(x.face) : ''}</h3>${x.pro.length ? `<p><b>Vantagem.</b> ${esc(x.pro.join(' '))}</p>` : ''}${x.con.length ? `<p><b>Desvantagem.</b> ${esc(x.con.join(' '))}</p>` : ''}</section>`;
  const mais = !B ? '<p class="hint">Escreve um valor no topo da página para veres os cenários mais arrojados.</p>' : `<p class="hint">${esc(B.intro)}</p>${!B.cols.length ? '' : `${grelha(B)}
${B.notas.concat(B.falta || []).map((t) => `<p class="hint cnota">${esc(t)}</p>`).join('')}
<div class="rwhy">${B.pesar.map(pesa).join('')}</div>
${B.produtos.length ? `<p class="cph">${B.produtos.length > 1 ? 'Os produtos' : 'O produto'} a mais</p>${cartoes(B.produtos)}` : ''}
${B.sat ? satBtn : ''}
<p class="fine">As ordens e as razões de cada um estão em <a href="#recomendacoes/cenarios">«Como se chega a cada cenário»</a>.</p>
${B.registos.some((r) => r && r.feito) ? registados : ''}`}`;
  const maisV = !B ? 'falta o valor' : B.por === 'prazo' ? 'prazo curto' : B.por === 'valor' ? 'sem espaço com este valor' : B.por ? 'sem espaço na banda' : 'ações até ' + B.topo;
  const porque = vm.porque.length ? `<div class="rwhy">${vm.porque.map((p) => `<section><h3>${esc(p.nome)}: ${esc(p.lema)}</h3><p class="n"><b>As ordens.</b> ${esc(p.ordens)}</p><ul>${p.linhas.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>`).join('')}</div>`
    : '<p class="hint">Escreve um valor no topo da página para veres como se chega a cada cenário.</p>';
  const antes = `<ul class="cant">${vm.antes.map((x) => `<li><span class="state ${x.tone}">${{ ok: 'em ordem', warn: 'a ver', none: 'por definir' }[x.tone]}</span> ${esc(x.t)}</li>`).join('')}</ul>`;
  const outros = `<div class="htbl"><table class="n cout"><thead><tr><th>Investimento</th><th>Onde cabe</th><th>O que pesar</th></tr></thead><tbody>${OUTROS.map(([a, b, c]) => `<tr><td class="wrap"><b>${a}</b></td><td class="wrap">${b}</td><td class="wrap">${c}</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Nenhum destes é preciso para um bom resultado: os cenários funcionam só com ETF. O satélite é para quem quer esse risco, com um teto.</p>`;
  const todosP = vm.produtos.concat(B ? B.produtos : []);
  const produtos = todosP.length ? `<div class="htbl"><table class="n cout"><thead><tr><th>Produto</th><th>Custos e estrutura</th><th>Retorno e risco</th><th>Os teus filtros</th></tr></thead><tbody>${todosP.map((q) => `<tr><td class="wrap"><b>${esc(q.tk)}</b> ${esc(q.nome)}<br><span class="ind">${esc(q.papel)}${q.so ? ', só nos cenários mais arrojados' : ''}${q.isin ? ' · <span data-nomask>' + esc(q.isin) + '</span>' : ''}</span></td><td class="wrap">${esc([q.foco].concat(q.carac).filter(Boolean).join(' · '))}${q.origem ? `<br><span class="ind">${esc(q.origem)}</span>` : ''}</td><td class="wrap">${esc([q.hist, q.longo].filter(Boolean).join(' ') || (q.k === 'sat' ? 'O Folio não o mede: conta como se pudesse perder-se por inteiro.' : 'Sem números deste fundo: só a base de ETF os tem.'))}</td><td class="wrap"><span class="state ${q.filtros.tone}">${esc(q.filtros.t)}</span></td></tr>`).join('')}</tbody></table></div>`
    : vm.cols && vm.cols.length ? '<p class="hint">Com este valor, nenhum cenário compra um produto.</p>' : '<p class="hint">Escreve um valor no topo da página para veres os produtos de cada cenário.</p>';
  return { topo: form + tabela, porque, produtos, produtosV: todosP.length ? todosP.map((q) => q.tk).join(', ') : vm.cols && vm.cols.length ? 'nenhum com este valor' : 'falta o valor', antes, outros, mais, maisV };
}

// What else there is besides ETFs, and where each fits: [what, where, what to weigh].
const OUTROS = [
  ['Bitcoin, comprado na app da Trade Republic', 'Só como satélite, no dinâmico e no agressivo: até ' + fmt(CENARIOS[2].sat * 100) + '% das compras de ações.', 'É o criptoativo mais antigo. Não dá juros nem dividendos: só vale o que o próximo comprador pagar, e pode cair muito e depressa. Conta aqui como se pudesse perder-se por inteiro. O Folio não acompanha cripto: fica fora das posições e das bandas, e o IRS dela segue regras próprias, que o Folio não calcula. Outras criptomoedas juntam a este risco o de serem mais pequenas.'],
  ['Ouro (ETC com ouro físico)', 'Só no lugar do satélite.', 'Não dá rendimento: o ganho depende só do preço. O Folio lê-o como ação, até corrigires a classe em Dados, e no IRS deixa-o sem a parte isenta pela antiguidade.'],
  ['Ações de uma empresa, ETF de um setor ou de um tema', 'Só no lugar do satélite.', 'Juntam o risco num só nome ou numa só ideia, que um ETF global já tem no seu peso. Contam na classe das ações.'],
  ['Depósitos a prazo e certificados do Estado', 'Em qualquer cenário, fora da Trade Republic, no papel do defensivo.', 'O Folio só os conhece se os escreveres em Dados, no património fora da Trade Republic, e não entram nas bandas do perfil.'],
];
