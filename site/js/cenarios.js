// The three scenarios of Recomendações: what to do with an amount, without selling, in a prudent, a moderate and a
// bolder way. Each is prudent or bold as a whole: all three stay inside the bands of the user's profile and differ in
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

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const eur = (v) => fmt(v, Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2) + ' €';
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));

// div, deg, sat: the most of a scenario's share buys that goes to "diversificar", to "diversificar com mais risco" and
// to the high-risk satellite; fases: in how many monthly parts the share buys go in.
export const CENARIOS = [
  { k: 'prudente', nome: 'Prudente', lema: 'menos ações do que o alvo', div: 0, deg: 0, sat: 0, fases: 6 },
  { k: 'moderado', nome: 'Moderado', lema: 'os alvos do teu perfil', div: 0.2, deg: 0, sat: 0, fases: 3 },
  { k: 'arrojado', nome: 'Arrojado', lema: 'mais ações, dentro da banda', div: 0.25, deg: 0.2, sat: 0.05, fases: 1 },
];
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
// shares halfway between the band's minimum and the target. Bolder: halfway between the target and the maximum. teto,
// the weight of shares the drop accepted allows, takes the prudent one down as far as the band's minimum and keeps the
// bolder one from going up, never under the target. What shares give up or take goes to or comes from the defensive
// class, inside its band, and only then the account.
export function alvosDe(pf, k, teto = Infinity) {
  const A = pf.acoes, D = pf.defensivo, L = pf.liquidez;
  let a = k === 'prudente' ? Math.max(A.min, Math.min((A.min + A.alvo) / 2, teto)) : k === 'arrojado' ? Math.max(A.alvo, Math.min((A.alvo + A.max) / 2, teto)) : A.alvo;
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
// Gives the euros of each part (v), the classes after (dep, w, fora), the US weight of the shares after (eua), the
// worst drop (queda), the monthly parts (n, parte) and why a part of the recipe is missing (nao).
export function cenario(def, P) {
  const { V, X, pf, falta = 0, usac = 0, R = null, curto = false, us, pior = null } = P;
  const lim = R ? acoesDaQueda(R.max) : Infinity, breve = curto && def.k === 'arrojado';
  const t = alvosDe(pf, def.k, breve ? Math.min(lim, pf.acoes.alvo) : lim);
  // What kept the shares from where the recipe alone would put them: the drop accepted, or a short horizon.
  const teto = Math.abs(t[0] - alvosDe(pf, def.k)[0]) < 1e-9 ? '' : breve && lim >= pf.acoes.alvo ? 'prazo' : 'queda';
  const { c, conta, fundo } = compras(V, X, t, falta);
  const G = c[0], m = EUA_MUNDO / 100, nao = { div: '', deg: '', sat: '' };
  const parte = (v) => { const r = Math.round(v); return r < PEQUENA ? 0 : r; };

  const faz = (comSat) => {
    const deg = us.deg === null ? 0 : parte(def.deg * G), sat = comSat ? parte(def.sat * G) : 0, B = G - deg - sat;
    // What brings the US weight of the shares down to the world's, after the riskier part, and no more than the recipe
    // allows.
    const neutro = us.div !== null && us.nuc > us.div ? (usac + B * us.nuc + deg * (us.deg || 0) - m * (V[0] + G - sat)) / (us.nuc - us.div) : 0;
    const div = parte(Math.min(def.div * G, Math.max(0, neutro)));
    nao.div = !def.div || div ? '' : us.div === null ? 'sem' : neutro < PEQUENA ? 'neutro' : 'pequena';
    nao.deg = !def.deg || deg ? '' : us.deg === null ? 'sem' : 'pequena';
    const nuc = G - div - deg - sat, etfs = [nuc, div, deg].filter((x) => x > 0), Ge = nuc + div + deg;
    // In parts when the share buys weigh enough in the portfolio, each part of each ETF no smaller than a small buy.
    const n = def.fases > 1 && Ge > FASEAR / 100 * (V[0] + V[1] + V[2] + X - sat) ? Math.max(1, Math.min(def.fases, Math.floor(Math.min(...etfs) / PEQUENA))) : 1;
    // After, at today's prices and less the cost of each order. The satellite leaves the portfolio these pages measure.
    const dep = [V[0] + Ge - ORDEM * etfs.length * n, V[1] + c[1] - (c[1] ? ORDEM : 0), V[2] + conta], T1 = dep[0] + dep[1] + dep[2];
    const w = dep.map((x) => (T1 > 0 ? x / T1 * 100 : 0));
    const fora = CLASSES.map(([k], i) => (w[i] > pf[k].max + 0.05 ? 'acima' : w[i] < pf[k].min - 0.05 ? 'abaixo' : ''));
    const eua = V[0] + Ge > 0 ? (usac + nuc * us.nuc + div * (us.div || 0) + deg * (us.deg || 0)) / (V[0] + Ge) * 100 : null;
    // The worst drop of a portfolio with these shares, with the satellite counted as lost whole.
    const fr = pior ? pior({ dep, v: { nuc, div, deg, def: c[1] } }) : piorQueda(w[0]) / 100;
    const perda = fr * T1 + sat, q = T1 + sat > 0 ? perda / (T1 + sat) * 100 : 0, q1 = Math.round(q * 10) / 10;
    const tone = !R ? 'none' : q1 < R.min ? 'ok' : q1 <= R.max ? 'warn' : 'bad';
    return { k: def.k, nome: def.nome, lema: def.lema, t, teto, fundo, v: { nuc, div, deg, sat, def: c[1], conta }, G, Ge, n, parte: Ge / n, dep, T1, w, fora, eua, queda: { pct: q, eur: perda, tone }, nao };
  };

  nao.sat = !def.sat ? '' : P.satNao || (falta - conta > 0.5 ? 'fundo' : '');
  let r = faz(!!def.sat && !nao.sat);
  if (r.v.sat && R && Math.round(r.queda.pct * 10) / 10 > R.max) { nao.sat = 'queda'; r = faz(false); }
  else if (def.sat && !nao.sat && !r.v.sat) nao.sat = 'pequena';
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
const CAMPOS = { novo: 'Por depositar', conta: 'Já na conta', prazo: 'A prazo na Trade Republic' };
export const GARANTIA = 100000; // euros: the limit of the deposit guarantee, by client and by bank
const REC_PERTO = 18; // months: recovery times closer than this get the note that says why

// The three amounts as typed (txt, txtConta, txtPrazo) into numbers: valor (new money, null while nothing was asked),
// conta and prazo, and mau, the first field that is not an amount. An empty field is zero.
export function lePergunta(ui) {
  const le = (t) => {
    if (!String(t || '').trim()) return 0;
    const v = typedNum(t);
    return v !== null && v >= 0 && v <= 100000000 ? Math.round(v * 100) / 100 : null;
  };
  const q = { novo: le(ui.txt), conta: le(ui.txtConta), prazo: le(ui.txtPrazo) }, mau = Object.keys(q).find((k) => q[k] === null) || '';
  const vazio = ![ui.txt, ui.txtConta, ui.txtPrazo].some((t) => String(t || '').trim());
  return mau || vazio ? { valor: null, conta: 0, prazo: 0, mau } : { valor: q.novo, conta: q.conta, prazo: q.prazo, mau: '' };
}

// ---------- The view ----------
const NOMES = { nuc: 'Ações: base global', div: 'Ações: diversificar', deg: 'Ações: mais risco', sat: 'Satélite de alto risco', def: 'Defensivo', conta: 'Conta' };
const QUEDA_TAG = { ok: 'dentro do que aceitas', warn: 'no limite do que aceitas', bad: 'acima do que aceitas', none: 'sem limite definido' };

// an: the analysis of the ETF base (recomendacoes.js analyse), or null without the base or the filters.
// O: { ds: the ETF base itself (for what is known of each fund, also without the filters), D: the series of Histórico
// (historico.js prepare) }, each null when the page does not have it.
// ui: { txt, txtConta, txtPrazo } as typed, { valor, conta, prazo, mau } as read (lePergunta), incl (the balance already
// has the term deposit) and sat: the question as the page keeps it for the visit (recomendacoes.js UI). Gives the conclusion (frase), what to see before investing (antes) and, with
// an amount, the three scenarios (cols), the rows of the table (linhas, indic) and why each one is as it is (porque).
export function cenariosVM(C, M, S, inst, an, ui, today, O = {}) {
  const f = fmt, pf = S.perfil || null, pl = S.plano || null, R = S.risco || null, nomes = M.nomes || {};
  const vm = { txt: ui.txt, txtConta: ui.txtConta || '', txtPrazo: ui.txtPrazo || '', incl: !!ui.incl, mau: '', sat: ui.sat, valor: null, novo: 0, naConta: 0, prazo: 0, saldo: C.CASH, erro: '', cols: null, linhas: [], indic: [], porque: [], produtos: [], antes: [], nota: '', satLigavel: false, chip: 'estimativa' };

  // ---- The money, by where it is: new money still to come in, what the account already has, and a term deposit at
  // Trade Republic. The deposit cannot be spent until it ends, so it is never invested: it counts as defensive, on top of
  // what the page follows, or taken from the account when the balance already has it (incl).
  const pediu = !!pf && ui.valor !== null, novo = pediu ? ui.valor : 0, conta = (pediu && ui.conta) || 0, pz = (pediu && ui.prazo) || 0, X = Math.round((novo + conta) * 100) / 100;
  const livre = C.CASH - (ui.incl ? pz : 0);
  if (ui.mau) { vm.mau = ui.mau; vm.erro = 'Escreve um valor em euros em «' + CAMPOS[ui.mau] + '», ou deixa o campo vazio.'; }
  else if (pediu && livre < -0.005) { vm.mau = 'prazo'; vm.erro = 'O saldo da conta no Folio é de ' + f(C.CASH, 2) + ' €: não pode incluir um depósito a prazo de ' + f(pz, 2) + ' €. Tira essa marca.'; }
  else if (pediu && !X) { vm.mau = 'novo'; vm.erro = 'Escreve quanto tens para investir, por depositar ou já na conta: um valor maior do que zero.'; }
  else if (pediu && conta > livre + 0.005) { vm.mau = 'conta'; vm.erro = 'A conta só tem ' + f(livre, 2) + ' €' + (ui.incl && pz ? ' além do depósito a prazo' : '') + '. Se o dinheiro ainda não entrou, escreve-o em «' + CAMPOS.novo + '».'; }
  const P = vm.erro ? 0 : pz, H = [C.AC, C.DV + P, C.CASH - (ui.incl ? P : 0)], T = H[0] + H[1] + H[2];
  vm.prazo = pz;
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
  else if (curto) vm.antes.push({ k: 'prazo', tone: 'warn', t: 'Precisas do dinheiro ' + prazo[2] + ': uma queda das ações pode não recuperar a tempo. O cenário arrojado fica sem mais ações do que o alvo e sem satélite.' });
  else vm.antes.push({ k: 'prazo', tone: 'ok', t: 'Precisas do dinheiro ' + prazo[2] + '. O que fores gastar antes disso não entra nesta conta.' });
  if (!R) vm.antes.push({ k: 'risco', tone: 'none', t: 'Queda que aceitas por definir: os cenários não são comparados com um limite teu, e não há satélite de alto risco.' });
  else if (pf && Math.round(piorQueda(pf.acoes.alvo) * 10) / 10 > R.max) vm.antes.push({ k: 'risco', tone: 'warn', t: 'Uma carteira com ' + pf.acoes.alvo + '% de ações, o alvo do teu perfil, caiu ' + pct(piorQueda(pf.acoes.alvo)) + ' na pior queda desde 1999: mais do que os ' + R.max + '% que aceitas. Os cenários seguem as bandas do perfil; decide primeiro se aceitas mais queda ou se queres menos ações.' });
  else vm.antes.push({ k: 'risco', tone: 'ok', t: 'Aceitas uma queda temporária de ' + R.min + ' a ' + R.max + '% do património: cada cenário é comparado com ela.' });
  if (pf) {
    const out = CLASSES.map(([k, nome], i) => (w0[i] > pf[k].max + 0.05 ? nome.toLowerCase() + ' acima da banda (' + pct(w0[i]) + ', máx. ' + pf[k].max + '%)' : w0[i] < pf[k].min - 0.05 ? nome.toLowerCase() + ' abaixo da banda (' + pct(w0[i]) + ', mín. ' + pf[k].min + '%)' : '')).filter(Boolean);
    vm.antes.push(out.length ? { k: 'bandas', tone: 'warn', t: 'Hoje, fora do teu perfil: ' + joinE(out) + '. Os cenários não vendem: corrigem com o dinheiro novo, até onde ele chegar.' } : { k: 'bandas', tone: 'ok', t: 'Hoje todas as classes estão dentro das bandas do teu perfil.' });
  }
  if (P) vm.antes.push({ k: 'aprazo', tone: 'warn', t: 'Os ' + eur(P) + ' a prazo contam como defensivo e não contam para o fundo de emergência, porque podem não estar disponíveis. Confirma na app quando acaba o prazo e o que perdes se levantares antes. Quando o dinheiro voltar à conta, refaz esta pergunta.' });
  // Everything the bank holds for the client is added up against the limit of the deposit guarantee.
  const noBanco = H[2] + novo + P;
  if (pediu && !vm.erro && noBanco > GARANTIA) vm.antes.push({ k: 'garantia', tone: 'warn', t: (novo ? 'Quando os ' + eur(novo) + ' entrarem, ficas' : 'Tens') + (novo ? ' com ' : ' ') + eur(Math.round(noBanco)) + ' em depósitos na Trade Republic, até comprares. A garantia de depósitos cobre até ' + eur(GARANTIA) + ' por cliente em cada banco: ' + (novo ? 'deposita por partes, ou compra o defensivo logo que o dinheiro entre.' : 'o que compras em ETF sai desta conta.') });
  vm.agir = vm.antes.filter((x) => x.tone === 'warn').length;

  if (!pf) {
    vm.frase = { tone: 'none', t: 'Falta o teu perfil para dividir o dinheiro em cenários: são os alvos e as bandas de cada classe que dizem quanto risco cabe na carteira.' };
    vm.semPerfil = true;
    return vm;
  }

  // Without an amount: where new money goes first.
  const alvo = CLASSES.map(([k]) => pf[k].alvo), gap = alvo.map((a, i) => a - w0[i]), gi = gap.indexOf(Math.max(...gap));
  const primeiro = faltaHoje > 0.5 ? 'Dinheiro novo vai primeiro para a conta: faltam ' + eur(Math.round(faltaHoje * 100) / 100) + ' no fundo de emergência.'
    : gap[gi] > 0.05 ? 'Dinheiro novo vai primeiro para ' + ['as ações', 'o defensivo', 'a conta'][gi] + ', a classe mais abaixo do alvo (' + pct(w0[gi]) + ' para um alvo de ' + alvo[gi] + '%).' : 'A carteira está nos alvos do teu perfil.';
  vm.frase = { tone: '', t: 'Escreve quanto tens para investir: a página divide-o em três cenários, do prudente ao arrojado, todos dentro das bandas do teu perfil. ' + primeiro };
  if (vm.erro || !pediu) return vm;
  Object.assign(vm, { valor: X, novo, naConta: conta });

  // ---- The product of each part: the plan's, one already held, the pick of the ETF base, then the public list.
  const F = S.filtros || null, D = O.D || null, base = {}, refDate = (O.ds && O.ds.data) || today;
  if (O.ds) O.ds.etfs.forEach((e) => { base[e.isin] = e; });
  if (an) an.items.forEach((it) => { if (!base[it.isin]) base[it.isin] = it; });
  const prod = (isin, k, extra = {}) => {
    const q = factos(isin, inst(isin, nomes[isin]), base[isin] || null, refDate);
    return { ...q, k, us: q.eua === null || q.eua === undefined ? (k === 'nuc' ? EUA_MUNDO / 100 : k === 'def' ? 0 : 1) : q.eua / 100, tem: !!C.posBy[isin], ...extra };
  };
  const pick = (i) => (an && an.picks[i].best ? an.picks[i].best.isin : null), daL = (k, fora) => (daLista(k, F, fora) || {}).isin || null;
  const nucI = pl ? pl.acoesIsin : pick(0) || daL('nuc'), nuc = nucI ? prod(nucI, 'nuc', { plano: !!pl }) : { k: 'nuc', isin: null, tk: '', us: EUA_MUNDO / 100, tem: false };
  const jaDiv = C.pos.filter((q) => q.classe === 'Ações' && q.isin !== nucI && (base[q.isin] && base[q.isin].cat ? base[q.isin].cat === 'diversificar' : q.eua === 0)).sort((x, y) => y.valor - x.valor)[0];
  const divI = jaDiv ? jaDiv.isin : pick(1) || (an ? null : daL('div', [nucI])), div = divI ? prod(divI, 'div') : null;
  const deg = pick(2) ? prod(pick(2), 'deg') : null;
  const dvI = pl ? pl.defIsin : daL('def'), dv = dvI ? prod(dvI, 'def', { plano: !!pl }) : { k: 'def', isin: null, tk: '', us: 0, tem: false };
  const E = { nuc, div, deg, def: dv };

  // ---- Each scenario on its own history, when the page has the series: the euros of each series after the buys. A
  // fund without a series of its own uses the FTSE All-World, or the STOXX Europe 600 when it is a fund of Europe.
  const serie = (q, classe) => { const m = histMap(q.isin || '', classe, q.nome || ''); return m.own || classe !== 'Ações' || !/Europa/.test(q.foco || '') ? m : { k: 'eu', own: false }; };
  const sK = { nuc: serie(nuc, 'Ações'), div: div ? serie(div, 'Ações') : null, deg: deg ? serie(deg, 'Ações') : null, def: serie(dv, 'Defensivo') }, eur0 = {};
  C.pos.forEach((q) => { const k = histMap(q.isin, q.classe, q.nome).k; eur0[k] = (eur0[k] || 0) + q.valor; });
  const pesos = (r) => {
    const e = { ...eur0, ca: (eur0.ca || 0) + r.dep[2] + P }, w = {}; // the term deposit earns as the money market
    for (const k of ['nuc', 'div', 'deg', 'def']) if (r.v[k] && sK[k]) e[sK[k].k] = (e[sK[k].k] || 0) + r.v[k];
    const t = Object.values(e).reduce((x, y) => x + y, 0);
    if (!(t > 0)) return { ca: 1 };
    for (const k in e) if (e[k] > 0) w[k] = e[k] / t;
    return w;
  };
  const pior = D ? (r) => -stats(D, pesos(r)).mdd.dd : null;

  // ---- The three scenarios.
  const V = [H[0], H[1], H[2] - conta], falta = naTR === null ? 0 : Math.max(0, naTR - V[2]);
  const semSat = !R ? 'risco' : curto ? 'prazo' : fe === null ? 'semfundo' : '';
  const faz = (def, satNao) => cenario(def, { V, X, pf, falta, usac: C.usac, R, curto, satNao, pior, us: { nuc: nuc.us, div: div ? div.us : null, deg: deg ? deg.us : null } });
  const cols = CENARIOS.map((def) => faz(def, ui.sat ? semSat : 'desligado'));
  const [pru, mod, arr] = cols;
  vm.cols = cols;
  // The switch shows when the satellite is in, or when only the switch keeps it out.
  vm.satLigavel = arr.v.sat > 0 || (!ui.sat && faz(CENARIOS[2], semSat).v.sat > 0);
  const sinal = (v) => (v >= 0 ? '+' : '') + pct(v), per = D ? { de: lab(D, 1), ate: lab(D, D.r.sp.length) } : null;
  if (D) cols.forEach((c) => {
    const st = stats(D, pesos(c)), ys = st.years.filter((y) => !y.parcial), wy = ys.reduce((x, y) => (y.r < x.r ? y : x), ys[0]), r10 = st.roll[10];
    c.hist = { cagr: st.cagr * 100, real: st.real * 100, dd: st.mdd.dd * 100, de: lab(D, st.mdd.p), ate: lab(D, st.mdd.t), rec: st.mdd.rec === null ? null : st.mdd.rec - st.mdd.p, ano: wy.y, anoR: wy.r * 100, n10: r10.n, loss10: r10.loss };
  });

  // What each row buys, by name: the ticker, or what is still to choose.
  const rot = { nuc: nuc.tk || 'um ETF global de ações, por escolher', div: div ? div.tk : '', deg: deg ? deg.tk : '', sat: 'Bitcoin, na app da Trade Republic (opcional)', def: dv.tk || 'um ETF defensivo, por escolher', conta: 'fica na conta' };
  vm.linhas = Object.keys(NOMES).filter((k) => k === 'nuc' || k === 'def' || k === 'conta' || cols.some((c) => c.v[k] > 0)).map((k) => ({ k, nome: NOMES[k], onde: rot[k], v: cols.map((c) => c.v[k]) }));
  const b = pf.acoes, chipFora = (c) => (c.fora[0] ? { t: c.fora[0] + ' da banda', tone: 'warn' } : null);
  const tipW = (c) => ({ title: c.nome + ': a carteira depois', lines: CLASSES.map(([k, nome], i) => [nome, pct(w0[i]) + ' para ' + pct(c.w[i]), c.fora[i] ? 'warn' : 'ok']).concat(CLASSES.map(([k, nome], i) => ['Procura em ' + nome.toLowerCase(), pct(c.t[i]) + ' (banda de ' + pf[k].min + ' a ' + pf[k].max + '%)'])), note: 'Aos preços em uso, sem vender nada.' });
  const SN = { aw: 'o FTSE All-World', eu: 'o STOXX Europe 600', ca: 'o monetário', ob: 'as obrigações do Estado da zona euro' };
  const semSerie = ['nuc', 'div', 'deg', 'def'].filter((k) => E[k] && E[k].isin && sK[k] && !sK[k].own && cols.some((c) => c.v[k] > 0)).map((k) => E[k].tk + ' (usa ' + SN[sK[k].k] + ')');
  const tipH = (c) => ({ title: c.nome + ': de ' + per.de + ' a ' + per.ate, lines: [['Retorno por ano', sinal(c.hist.cagr)], ['Acima da inflação', sinal(c.hist.real)], ['Pior queda', pct(c.hist.dd) + ', de ' + c.hist.de + ' a ' + c.hist.ate, 'bad'],
    ['Até voltar ao pico', c.hist.rec === null ? 'ainda não voltou' : dur(c.hist.rec)], ['Pior ano civil', c.hist.ano + ': ' + pct(c.hist.anoR)], ['Períodos de 10 anos com perda', c.hist.loss10 + ' de ' + c.hist.n10]],
    note: 'A carteira depois das compras, com os pesos repostos uma vez por ano, sem impostos.' + (semSerie.length ? ' Sem série própria: ' + joinE(semSerie) + '.' : '') + (c.v.sat ? ' O satélite não entra aqui.' : '') });
  const anoChip = (c) => (R && R.ano ? (-c.hist.anoR > R.ano + 0.05 ? { t: 'acima do que aceitas', tone: 'bad' } : { t: 'dentro do que aceitas', tone: 'ok' }) : null);
  vm.indic = [
    { k: 'acoes', nome: 'Ações depois', sub: 'hoje ' + pct(w0[0]) + ' · banda de ' + b.min + ' a ' + b.max + '%', cel: cols.map((c) => ({ t: pct(c.w[0]), chip: chipFora(c), tip: tipW(c) })) },
    us0 !== null || cols.some((c) => c.eua !== null) ? { k: 'eua', nome: 'EUA nas ações', sub: us0 === null ? 'hoje sem ações' : 'hoje ' + pct(us0), cel: cols.map((c) => ({ t: c.eua === null ? 'sem ações' : pct(c.eua) })) } : null,
    D ? { k: 'retorno', nome: 'Retorno desde ' + per.de.slice(3), sub: 'por ano · acima da inflação', cel: cols.map((c) => ({ t: sinal(c.hist.cagr) + ' · ' + sinal(c.hist.real), tip: tipH(c) })) } : null,
    { k: 'queda', nome: 'Pior queda desde 1999', sub: R ? 'aceitas até ' + R.max + '%' : 'sem limite definido', cel: cols.map((c) => ({ t: '-' + pct(c.queda.pct) + ' · -' + eur(Math.round(c.queda.eur)), chip: R ? { t: QUEDA_TAG[c.queda.tone], tone: c.queda.tone } : null, tip: D ? tipH(c) : null })) },
    D ? { k: 'recupera', nome: 'Tempo até recuperar', sub: 'da pior queda, desde o pico', cel: cols.map((c) => ({ t: c.hist.rec === null ? 'ainda não voltou' : dur(c.hist.rec) })) } : null,
    D ? { k: 'ano', nome: 'Pior ano civil', sub: R && R.ano ? 'aceitas até ' + R.ano + '%' : 'desde ' + per.de.slice(3), cel: cols.map((c) => ({ t: c.hist.ano + ': ' + pct(c.hist.anoR), chip: anoChip(c) })) } : null,
    { k: 'entrada', nome: 'Como entrar', sub: 'as compras de ações', cel: cols.map((c) => ({ t: !c.Ge ? 'sem compras de ações' : c.n > 1 ? 'em ' + c.n + ' meses, ' + eur(Math.round(c.parte)) + ' por mês' : 'de uma vez' })) },
  ].filter(Boolean);

  // ---- The products, with what is known of each and the user's filters against it.
  const terDe = (k) => (k === 'deg' && an && an.terExc && F && F.terRisco ? F.terRisco : null);
  const carac = (q) => [q.dom ? 'domicílio: ' + (PAISES[q.dom] || q.dom) : '', q.acc === true ? 'acumulação' : q.acc === false ? 'distribuição' : '', q.ter !== null && q.ter !== undefined ? 'TER ' + f(q.ter, 2) + '%' : '', q.aum !== null ? f(q.aum) + ' M€' : '',
    q.inicio ? 'desde ' + q.inicio.slice(0, 4) : '', q.repl ? 'réplica ' + q.repl.toLowerCase() : '', q.k !== 'def' && q.eua !== null && q.eua !== undefined ? 'EUA ' + pct(q.eua) : ''].filter(Boolean);
  const histTxt = (q) => (q.hist ? 'A ' + q.hist.per + ' anos: ' + sinal(q.hist.cagr) + ' por ano, volatilidade de ' + pct(q.hist.v) + ', queda máxima de ' + pct(q.hist.m) + '.' + (q.hist.mmax !== null && q.hist.desde ? ' Pior queda desde ' + q.hist.desde + ': ' + pct(q.hist.mmax) + '.' : '') : '');
  const longoTxt = (q) => { const x = D && Array.isArray(D.longo) ? D.longo.find((y) => y[0] === q.tk) : null; return x ? 'O índice desde ' + x[2] + ': ' + x[3] + ' por ano, pior queda de ' + x[5] + '.' : ''; };
  const estado = (q) => (q.plano ? (q.tem ? 'já tens, é o do teu plano' : 'é o do teu plano') : q.tem ? 'já tens' : 'novo na carteira');
  vm.produtos = ['nuc', 'div', 'deg', 'def'].filter((k) => E[k] && E[k].isin && cols.some((c) => c.v[k] > 0)).map((k) => {
    const q = E[k];
    return { k, papel: NOMES[k], isin: q.isin, tk: q.tk, nome: q.nome, foco: q.foco, carac: carac(q), filtros: filtra(q, F, terDe(k)), hist: histTxt(q), longo: longoTxt(q), origem: { base: 'dados da base de ETF', lista: 'dados da lista pública', extrato: 'só o que o teu extrato diz' }[q.origem], estado: estado(q), v: cols.map((c) => c.v[k]) };
  });
  if (cols.some((c) => c.v.sat > 0)) vm.produtos.push({ k: 'sat', papel: NOMES.sat, isin: '', tk: 'Bitcoin', nome: 'comprado na app da Trade Republic, opcional', foco: 'Criptoativo', carac: ['sem ISIN', 'não é um fundo', 'não dá juros nem dividendos'], filtros: { tone: 'warn', t: 'fora dos teus filtros: não é um ETF' }, hist: '', longo: '', origem: '', estado: 'fora do que o Folio acompanha', v: cols.map((c) => c.v.sat) });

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

  // With money in both places, what the first month buys today with the account's, after the emergency fund: the shares
  // first, whose entry is already in parts, then the defensive. An order is split in two only when both are worth it.
  const hoje = (c) => {
    let r = conta && novo ? Math.floor(Math.max(0, conta - falta)) : 0;
    const ja = [], depois = [];
    for (const x of meses(c)[0] || []) {
      let v = Math.min(r, x.v);
      if (v < x.v && (v < PEQUENA || x.v - v < PEQUENA)) v = 0;
      if (v) ja.push({ ...x, v });
      if (v < x.v) { depois.push({ ...x, v: x.v - v }); r = 0; } else r -= v;
    }
    return { ja, depois };
  };
  const jaTot = cols.map((c) => hoje(c).ja.reduce((x, y) => x + y.v, 0));
  if (jaTot.some(Boolean)) vm.indic.splice(-1, 0, { k: 'hoje', nome: 'Comprar já', sub: 'com o que está na conta', cel: jaTot.map((v) => ({ t: v ? eur(v) : 'nada' })) });

  // ---- The conclusion: the moderate scenario, which follows the profile, and how far the other two are from it.
  const buys = meses({ ...mod, n: 1 })[0] || [];
  const dP = pru.G - mod.G, dA = arr.G - mod.G, dif = (d) => (d < 0 ? 'menos ' : 'mais ') + eur(Math.abs(d)) + ' de ações';
  const lado = !mod.G && !pru.G && !arr.G ? ' Nenhum dos três compra ações: já pesam mais do que qualquer cenário procura.'
    : !dP && !dA ? ' Com este valor, o prudente e o arrojado compram o mesmo de ações.'
      : ' ' + [dP && 'O prudente compra ' + dif(dP), dA && (dP ? 'o arrojado, ' : 'O arrojado compra ') + dif(dA)].filter(Boolean).join('; ') + '.';
  vm.frase = {
    tone: mod.fora.some(Boolean) || mod.queda.tone === 'bad' ? 'warn' : 'ok',
    t: 'Com ' + eur(X) + (novo && conta ? ' (' + eur(novo) + ' por depositar e ' + eur(conta) + ' na conta)' : '') + ', o cenário moderado, o que segue os alvos do teu perfil, ' + (buys.length ? 'compra ' + lista(buys) + (mod.v.conta ? ' e deixa ' + eur(mod.v.conta) + ' na conta' : '') : 'deixa ' + eur(mod.v.conta) + ' na conta') + '.' + lado + (P ? ' Os ' + eur(P) + ' a prazo ficam onde estão e contam como defensivo.' : '')
      + (mod.fora.some(Boolean) ? ' Sem vender, este valor não chega para pôr todas as classes dentro das bandas.' : '')
      + (mod.queda.tone === 'bad' ? ' Uma carteira assim caiu ' + pct(mod.queda.pct) + ' na pior queda desde 1999, mais do que os ' + R.max + '% que aceitas.' : ''),
  };

  // ---- Why each scenario is as it is.
  const p0 = (v) => f(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1) + '%';
  vm.porque = cols.map((c) => {
    const L = [], def = CENARIOS.find((x) => x.k === c.k);
    L.push('Procura ' + p0(c.t[0]) + ' de ações, ' + p0(c.t[1]) + ' de defensivo e ' + p0(c.t[2]) + ' na conta: ' + (c.k === 'prudente' ? (c.teto ? 'as ações descem até onde a banda deixa, por causa da queda que aceitas (' + R.max + '%).' : 'as ações a meio caminho entre o mínimo da banda e o alvo.') : c.k === 'moderado' ? 'os alvos do teu perfil.'
      : c.teto === 'prazo' ? 'com um prazo curto, as ações não passam do alvo.' : c.teto === 'queda' ? (c.t[0] > b.alvo + 0.05 ? 'as ações sobem só até onde a queda que aceitas (' + R.max + '%) deixa.' : 'as ações ficam no alvo, porque mais do que isso passava da queda que aceitas (' + R.max + '%).') : 'as ações a meio caminho entre o alvo e o máximo da banda.'));
    if (c.w[0] > c.t[0] + 0.15) L.push('Sem vender, as ações ficam em ' + pct(c.w[0]) + ', acima do que este cenário procura.');
    else if (c.w[0] < c.t[0] - 0.15) L.push(c.v.sat && (c.dep[0] + c.v.sat) / (c.T1 + c.v.sat) * 100 >= c.t[0] - 0.15 ? 'As ações ficam em ' + pct(c.w[0]) + ': o satélite não conta na carteira que o Folio mede.' : 'Este valor não chega para as ações subirem até lá: ficam em ' + pct(c.w[0]) + '.');
    if (P) L.push('Os ' + eur(P) + ' a prazo contam como defensivo: este cenário já os desconta no que compra.');
    if (c.fundo) L.push('O fundo de emergência vem primeiro: ' + eur(c.v.conta) + ' ficam na conta.');
    if (c.G > 0) {
      if (!def.div && !def.deg) L.push('As compras de ações vão todas para a base global' + (nuc.tk ? ' (' + nuc.tk + ')' : '') + ': um só fundo, o mais espalhado.');
      if (c.v.div) L.push(eur(c.v.div) + ' vão para fora dos EUA (' + div.tk + (div.foco ? ': ' + div.foco.replace(/^Ações, /, '') : '') + '): as tuas ações têm ' + pct(us0 === null ? nuc.us * 100 : us0) + ' em empresas dos EUA, mais do que um índice mundial (' + pct(EUA_MUNDO) + '), e ficam com ' + pct(c.eua) + '.');
      else if (c.nao.div === 'neutro') L.push('Sem parte para diversificar: as tuas ações não têm mais EUA do que um índice mundial (' + pct(EUA_MUNDO) + ').');
      else if (c.nao.div === 'sem') L.push('Sem parte para diversificar: nenhum ETF dessa categoria passou os teus filtros.');
      else if (c.nao.div === 'pequena') L.push('A parte para diversificar ficava abaixo de ' + eur(PEQUENA) + ' e juntou-se à base global.');
      if (c.v.deg) L.push(eur(c.v.deg) + ' vão para «diversificar com mais risco» (' + deg.tk + (deg.foco ? ': ' + deg.foco.replace(/^Ações, /, '') : '') + '): oscila mais do que a base, dentro do limite de risco da categoria.');
      else if (c.nao.deg === 'sem') L.push(an ? 'Sem parte de mais risco: nenhum ETF dessa categoria passou os teus filtros e o limite de risco.' : 'Sem parte de mais risco: só com a base de ETF se mede o risco de cada fundo.');
      else if (c.nao.deg === 'pequena') L.push('A parte de mais risco ficava abaixo de ' + eur(PEQUENA) + ' e juntou-se à base global.');
      if (c.v.sat) L.push(eur(c.v.sat) + ' podem ir para um satélite de alto risco, como Bitcoin: no teste da queda conta como perdido por inteiro. É opcional: sem ele, este valor vai para a base global.');
      else if (def.sat) L.push({ desligado: 'Sem satélite de alto risco: desligaste-o.', risco: 'Sem satélite de alto risco: falta definir a queda que aceitas.', prazo: 'Sem satélite de alto risco: o teu prazo é curto.', semfundo: 'Sem satélite de alto risco: falta definir o fundo de emergência.', fundo: 'Sem satélite de alto risco: o fundo de emergência ainda não fica completo.', queda: 'Sem satélite de alto risco: com ele, a pior queda passava do que aceitas (' + (R ? R.max : '') + '%).', pequena: 'Sem satélite de alto risco: ficava abaixo de ' + eur(PEQUENA) + '.' }[c.nao.sat] || '');
      L.push(c.n > 1 ? 'As compras de ações entram em ' + c.n + ' partes, uma por mês (' + eur(Math.round(c.parte)) + ' de cada vez): se o mercado cair logo a seguir, só uma parte já lá está. O que espera fica na conta; o defensivo compra-se de uma vez.'
        : def.fases > 1 ? 'As compras de ações entram de uma vez: são menos de ' + FASEAR + '% do património' + (c.Ge > FASEAR / 100 * (c.T1 + c.v.sat) ? ', ou as partes ficavam pequenas de mais' : '') + '.' : 'As compras de ações entram de uma vez.');
      const novos = [c.v.nuc && !nuc.tem && nuc.tk, c.v.div && div && !div.tem && div.tk, c.v.deg && deg && !deg.tem && deg.tk].filter(Boolean);
      if (novos.length) L.push('Acrescenta ' + (novos.length === 1 ? 'um fundo novo' : novos.length + ' fundos novos') + ' à carteira (' + joinE(novos) + '): confirma na app da Trade Republic que ' + (novos.length === 1 ? 'existe e lê o KID' : 'existem e lê o KID de cada um') + ' antes de comprar.');
    }
    if (c.hist) L.push('De ' + per.de + ' a ' + per.ate + ', uma carteira assim rendeu ' + sinal(c.hist.cagr) + ' por ano (' + sinal(c.hist.real) + ' acima da inflação); a pior queda foi de ' + pct(c.hist.dd) + ', de ' + c.hist.de + ' a ' + c.hist.ate + (c.hist.rec === null ? ', e ainda não voltou ao pico' : ', e voltou ao pico ' + dur(c.hist.rec) + ' depois dele') + '; o pior ano foi ' + c.hist.ano + ' (' + pct(c.hist.anoR) + ').');
    if (c.fora.some(Boolean)) L.push('Depois, fora da banda: ' + joinE(CLASSES.map(([k, nome], i) => (c.fora[i] ? nome.toLowerCase() + ' ' + c.fora[i] + ' (' + pct(c.w[i]) + ', banda de ' + pf[k].min + ' a ' + pf[k].max + '%)' : '')).filter(Boolean)) + '.');
    return { k: c.k, nome: c.nome, lema: c.lema, ordens: ordens(c), linhas: L.filter(Boolean) };
  });

  // ---- Recording a scenario, so that the plan's execution leaves its buys out (settings `pontuais`, as in Plano): one
  // record a month, with the defensive buy in the first. Only with a product for every buy.
  vm.registos = cols.map((c) => {
    const m = meses(c);
    if (!pl || !m.length || m.some((it) => it.some((x) => !x.q || !x.q.isin))) return null;
    const lista = m.map((it, i) => {
      const cp = {};
      it.forEach((x) => { cp[x.q.isin] = (cp[x.q.isin] || 0) + x.v; });
      return { d: i ? addM(today, i) : today, v: Object.values(cp).reduce((x, y) => x + y, 0), compras: cp };
    });
    const tem = (r) => (S.pontuais || []).some((q) => q.d === r.d && q.v === r.v && JSON.stringify(q.compras) === JSON.stringify(r.compras));
    return { k: c.k, lista, feito: lista.every(tem) };
  });

  // The time to recover hardly tells the scenarios apart, and the page says why: fewer shares fall less, but the way back
  // up comes from the same shares.
  if (D && cols.every((c) => c.hist.rec !== null)) {
    const rec = cols.map((c) => c.hist.rec), dw = arr.w[0] - pru.w[0];
    if (dw > 0.5 && Math.max(...rec) - Math.min(...rec) <= REC_PERTO) vm.nota = 'O tempo até recuperar muda pouco entre os cenários porque todos caem e recuperam com as mesmas ações: com menos ações a carteira cai menos, mas também sobe mais devagar. O que muda é a perda pelo caminho: ' + eur(Math.round(pru.queda.eur)) + ' no prudente (' + pct(pru.w[0]) + ' de ações) e ' + eur(Math.round(arr.queda.eur)) + ' no arrojado (' + pct(arr.w[0]) + ').';
  }

  let pd = null;
  C.pos.forEach((q) => { if (pd === null || q.pd < pd) pd = q.pd; });
  vm.chip = (D ? 'histórico de ' + per.de + ' a ' + per.ate : 'pior queda estimada') + (pd ? ' · preços de ' + dt(pd) : '');
  vm.etfs = E;
  return vm;
}

// ---------- Rendering ----------
// The parts the page puts in its two levels: topo (the question, the three scenarios side by side and the products
// they buy), and the topics of "Informação complementar": porque (the orders and the reasons), produtos (what is known
// of each product), antes and outros.
export function renderCenarios(vm) {
  const campo = (k, id, txt) => `<label class="fld"><span>${CAMPOS[k]} (€)</span><input class="in n" id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(txt)}" aria-describedby="rcDica${vm.mau === k ? ' rcErr" aria-invalid="true' : ''}"></label>`;
  const form = vm.semPerfil ? '' : `<form id="rcForm"><div class="row">${campo('novo', 'rcAmt', vm.txt)}${campo('conta', 'rcConta', vm.txtConta)}${campo('prazo', 'rcPrazo', vm.txtPrazo)}<button class="btn ghost" type="submit" id="rcBtn">Ver os cenários</button></div>
<p class="hint" id="rcDica">Preenche só o que tens. O que está por depositar compra quando entrar; o que está na conta pode comprar já; um depósito a prazo fica onde está e conta como defensivo.</p>
${vm.prazo ? `<p><label class="chk"><input type="checkbox" id="rcIncl"${vm.incl ? ' checked' : ''}><span>O saldo da conta no Folio (${fmt(vm.saldo, 2)} €) já inclui este depósito a prazo</span></label></p>` : ''}
<div class="segs soecra" role="group" aria-label="Valores de exemplo" data-nomask><span>por depositar</span>${VALORES.map((v) => `<button type="button" class="seg" data-rcv="${v}" aria-pressed="${vm.novo === v}">${eur(v)}</button>`).join('')}</div></form>
<div role="status">${vm.erro ? `<p class="hmsg warn" id="rcErr">${esc(vm.erro)}</p>` : ''}</div>`;
  let tabela = '';
  if (vm.cols) {
    const chip = (c) => (c ? `<br><span class="state ${c.tone}">${esc(c.t)}</span>` : '');
    const head = `<thead><tr><th scope="col"><span class="vh">Para onde vai o dinheiro</span></th>${vm.cols.map((c) => `<th scope="col"><span class="t d">${esc(c.nome)}</span><span class="nm">${esc(c.lema)}</span></th>`).join('')}</tr></thead>`;
    const money = vm.linhas.map((l) => `<tr><th scope="row">${esc(l.nome)}<small>${esc(l.onde)}</small></th>${l.v.map((v) => `<td>${v ? `<b>${eur(v)}</b>` : '<span class="nil">nada</span>'}</td>`).join('')}</tr>`).join('');
    const ind = vm.indic.map((r) => `<tr class="ci"><th scope="row">${esc(r.nome)}<small>${esc(r.sub)}</small></th>${r.cel.map((x) => `<td${tipAttr(x.tip)}>${esc(x.t)}${chip(x.chip)}</td>`).join('')}</tr>`).join('');
    const reg = vm.registos.some(Boolean) ? `<tr class="soecra"><th scope="row">Vais seguir um?<small>para o Plano o saber</small></th>${vm.registos.map((r, i) => `<td>${!r ? '' : r.feito ? `<span class="state ok" id="rcFeito-${r.k}" tabindex="-1">registado</span>` : `<button type="button" class="btn ghost" data-rcreg="${r.k}" aria-label="Registar o cenário ${esc(vm.cols[i].nome.toLowerCase())}">Registar</button>`}</td>`).join('')}</tr>` : '';
    tabela = `<p class="hint cnh"><span class="state none">${esc(vm.chip)}</span></p>
<div class="rcmp curta cen"><table class="n">${head}<tbody>${money}${ind}${reg}</tbody></table></div>
${vm.nota ? `<p class="hint">${esc(vm.nota)}</p>` : ''}
${vm.produtos.length ? `<p class="cph">Os produtos</p><ul class="cprod">${vm.produtos.map((q) => `<li><p class="cp1"><b>${esc(q.tk)}</b> ${esc(q.nome)}</p><p class="cp2">${esc(q.papel)}${q.isin ? ` · ISIN <span class="n" data-nomask>${esc(q.isin)}</span>` : ''} · ${esc(q.estado)}</p><p class="cp2">${esc(q.carac.join(' · '))}</p><p class="cp3"><span class="state ${q.filtros.tone}">${esc(q.filtros.t)}</span></p></li>`).join('')}</ul>` : ''}
${vm.satLigavel ? `<p><button type="button" class="btn ghost" id="rcSat" aria-pressed="${vm.sat}">${vm.sat ? 'Satélite de alto risco incluído no arrojado' : 'Sem satélite de alto risco'}</button></p>` : ''}
${vm.registos.some((r) => r && r.feito) ? '<p class="fine">Os reforços registados veem-se e removem-se em <a href="#plano/pontual">Plano, «Reforço pontual»</a>.</p>' : vm.registos.some(Boolean) ? '<p class="fine soecra">Regista o cenário que fores seguir: sem isso, a «Execução do plano» conta estas compras como um desvio do plano mensal.</p>' : ''}`;
  }
  const porque = vm.porque.length ? `<div class="rwhy">${vm.porque.map((p) => `<section><h3>${esc(p.nome)}: ${esc(p.lema)}</h3><p class="n"><b>As ordens.</b> ${esc(p.ordens)}</p><ul>${p.linhas.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>`).join('')}</div>`
    : '<p class="hint">Escreve um valor no topo da página para veres como se chega a cada cenário.</p>';
  const antes = `<ul class="cant">${vm.antes.map((x) => `<li><span class="state ${x.tone}">${{ ok: 'em ordem', warn: 'a ver', none: 'por definir' }[x.tone]}</span> ${esc(x.t)}</li>`).join('')}</ul>`;
  const outros = `<div class="htbl"><table class="n cout"><thead><tr><th>Investimento</th><th>Onde cabe</th><th>O que pesar</th></tr></thead><tbody>${OUTROS.map(([a, b, c]) => `<tr><td class="wrap"><b>${a}</b></td><td class="wrap">${b}</td><td class="wrap">${c}</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Nenhum destes é preciso para um bom resultado: os três cenários funcionam só com ETF. O satélite é para quem quer esse risco, com um teto.</p>`;
  const produtos = vm.produtos.length ? `<div class="htbl"><table class="n cout"><thead><tr><th>Produto</th><th>Custos e estrutura</th><th>Retorno e risco</th><th>Os teus filtros</th></tr></thead><tbody>${vm.produtos.map((q) => `<tr><td class="wrap"><b>${esc(q.tk)}</b> ${esc(q.nome)}<br><span class="ind">${esc(q.papel)}${q.isin ? ' · <span data-nomask>' + esc(q.isin) + '</span>' : ''}</span></td><td class="wrap">${esc([q.foco].concat(q.carac).filter(Boolean).join(' · '))}${q.origem ? `<br><span class="ind">${esc(q.origem)}</span>` : ''}</td><td class="wrap">${esc([q.hist, q.longo].filter(Boolean).join(' ') || (q.k === 'sat' ? 'O Folio não o mede: conta como se pudesse perder-se por inteiro.' : 'Sem números deste fundo: só a base de ETF os tem.'))}</td><td class="wrap"><span class="state ${q.filtros.tone}">${esc(q.filtros.t)}</span></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="hint">Escreve um valor no topo da página para veres os produtos de cada cenário.</p>';
  return { topo: form + tabela, porque, produtos, antes, outros };
}

// What else there is besides ETFs, and where each fits: [what, where, what to weigh].
const OUTROS = [
  ['Bitcoin, comprado na app da Trade Republic', 'Só no arrojado, como satélite: até ' + fmt(CENARIOS[2].sat * 100) + '% das compras de ações.', 'É o criptoativo mais antigo. Não dá juros nem dividendos: só vale o que o próximo comprador pagar, e pode cair muito e depressa. Conta aqui como se pudesse perder-se por inteiro. O Folio não acompanha cripto: fica fora das posições e das bandas, e o IRS dela segue regras próprias, que o Folio não calcula. Outras criptomoedas juntam a este risco o de serem mais pequenas.'],
  ['Ouro (ETC com ouro físico)', 'Só no arrojado, no lugar do satélite.', 'Não dá rendimento: o ganho depende só do preço. O Folio lê-o como ação, até corrigires a classe em Dados, e no IRS deixa-o sem a parte isenta pela antiguidade.'],
  ['Ações de uma empresa, ETF de um setor ou de um tema', 'Só no arrojado, no lugar do satélite.', 'Juntam o risco num só nome ou numa só ideia, que um ETF global já tem no seu peso. Contam na classe das ações.'],
  ['Depósitos a prazo e certificados do Estado', 'Em qualquer cenário, no papel do defensivo.', 'Um depósito a prazo na Trade Republic escreve-se no topo desta página e conta como defensivo nos cenários. Os de outros bancos e os certificados escrevem-se em Dados, no património fora da Trade Republic, e não entram nas bandas do perfil.'],
];
