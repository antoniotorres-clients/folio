// The three scenarios of Recomendações: what to do with an amount, without selling, in a prudent, a moderate and a
// bolder way. Each is prudent or bold as a whole: all three stay inside the bands of the user's profile and differ in
// how much goes to shares, in what the share buys are made of and in how the money goes in. A method, not advice: every
// limit is the user's (the profile, the drop accepted, the emergency fund, the horizon, all from the settings); what is
// fixed here is the recipe of each scenario, which the Ficha Técnica (calculos.js) gives in words. The amount typed
// and the choices of the page are kept for the visit only.
import { fmt, pct, dt, addM } from './engine.js';
import { NIVEIS, PRAZOS } from './sugestao.js';
import { compras, PEQUENA } from './pontual.js';
import { fundoNaTR, fundoFora } from './fora.js';
import { ORDEM } from './semelhancas.js';
import { EQUITY } from './instruments.js';
import { CLASSES } from './settings.js';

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
//   no ETF to buy; satNao: why the page leaves the satellite out ('' when it may come in).
// Gives the euros of each part (v), the classes after (dep, w, fora), the US weight of the shares after (eua), the
// worst drop (queda), the monthly parts (n, parte) and why a part of the recipe is missing (nao).
export function cenario(def, P) {
  const { V, X, pf, falta = 0, usac = 0, R = null, curto = false, us } = P;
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
    const perda = piorQueda(w[0]) / 100 * T1 + sat, q = T1 + sat > 0 ? perda / (T1 + sat) * 100 : 0, q1 = Math.round(q * 10) / 10;
    const tone = !R ? 'none' : q1 < R.min ? 'ok' : q1 <= R.max ? 'warn' : 'bad';
    return { k: def.k, nome: def.nome, lema: def.lema, t, teto, fundo, v: { nuc, div, deg, sat, def: c[1], conta }, G, Ge, n, parte: Ge / n, dep, T1, w, fora, eua, queda: { pct: q, eur: perda, tone }, nao };
  };

  nao.sat = !def.sat ? '' : P.satNao || (falta - conta > 0.5 ? 'fundo' : '');
  let r = faz(!!def.sat && !nao.sat);
  if (r.v.sat && R && Math.round(r.queda.pct * 10) / 10 > R.max) { nao.sat = 'queda'; r = faz(false); }
  else if (def.sat && !nao.sat && !r.v.sat) nao.sat = 'pequena';
  return r;
}

// ---------- The view ----------
const NOMES = { nuc: 'Ações: base global', div: 'Ações: diversificar', deg: 'Ações: mais risco', sat: 'Satélite de alto risco', def: 'Defensivo', conta: 'Conta' };
const QUEDA_TAG = { ok: 'dentro do que aceitas', warn: 'no limite do que aceitas', bad: 'acima do que aceitas', none: 'sem limite definido' };

// an: the analysis of the ETF base (recomendacoes.js analyse), or null without the base or the filters.
// ui: { txt, valor, naConta, sat }, the question as the page keeps it for the visit (recomendacoes.js UI). Gives the conclusion (frase), what to see before investing (antes) and, with
// an amount, the three scenarios (cols), the rows of the table (linhas, indic) and why each one is as it is (porque).
export function cenariosVM(C, M, S, inst, an, ui, today) {
  const f = fmt, pf = S.perfil || null, pl = S.plano || null, R = S.risco || null, T = C.T, nomes = M.nomes || {};
  const w0 = [C.AC, C.DV, C.CASH].map((v) => (T > 0 ? v / T * 100 : 0)), us0 = C.AC > 0 ? C.usac / C.AC * 100 : null;
  const vm = { txt: ui.txt, naConta: ui.naConta, sat: ui.sat, valor: null, erro: '', cols: null, linhas: [], indic: [], porque: [], antes: [], satLigavel: false, chip: 'estimativa' };

  // ---- Before investing: what a careful answer checks first, from the settings.
  const naTR = fundoNaTR(S), ff = S.fundo ? fundoFora(S) : null, fe = S.fundo ? S.fundo.despesas * S.fundo.meses : null;
  const faltaHoje = naTR === null ? 0 : Math.max(0, naTR - C.CASH);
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
  if (ui.txt && ui.valor === null) { vm.erro = 'Escreve um valor em euros maior do que zero.'; return vm; }
  if (ui.valor === null) return vm;
  const X = ui.valor;
  if (ui.naConta && X > C.CASH + 0.005) { vm.erro = 'A conta só tem ' + f(C.CASH, 2) + ' €. Se o dinheiro ainda não entrou, escolhe «Dinheiro novo».'; return vm; }
  vm.valor = X;

  // ---- The ETF of each part: the plan's, one already held, then the pick of the base.
  const cat = {}, tkDe = (i) => inst(i, nomes[i]).tk;
  if (an) an.items.forEach((it) => { cat[it.isin] = it; });
  const pick = (i) => (an && an.picks[i].best ? an.picks[i].best : null), euaDe = (e) => (e.eua === null || e.eua === undefined ? 1 : e.eua / 100);
  const eqPos = C.pos.filter((p) => p.classe === 'Ações');
  let nuc = null, div = null, deg = null;
  if (pl) { const I = inst(pl.acoesIsin, nomes[pl.acoesIsin]); nuc = { isin: pl.acoesIsin, tk: I.tk, us: I.eua === null ? EUA_MUNDO / 100 : I.eua / 100, tem: !!C.posBy[pl.acoesIsin], plano: true }; }
  else if (pick(0)) nuc = { isin: pick(0).isin, tk: pick(0).tk, us: euaDe(pick(0)), tem: !!C.posBy[pick(0).isin] };
  else nuc = { isin: null, tk: '', us: EUA_MUNDO / 100, tem: false };
  const jaDiv = eqPos.filter((p) => p.isin !== nuc.isin && (cat[p.isin] ? cat[p.isin].cat === 'diversificar' : p.eua === 0)).sort((a, b) => b.valor - a.valor)[0];
  if (jaDiv) div = { isin: jaDiv.isin, tk: jaDiv.tk, us: (jaDiv.eua || 0) / 100, tem: true };
  else if (pick(1)) div = { isin: pick(1).isin, tk: pick(1).tk, us: euaDe(pick(1)), tem: false };
  else if (!an) div = { isin: null, tk: '', us: 0, tem: false }; // no base to pick from: a fund of shares outside the US, to choose
  if (pick(2)) deg = { isin: pick(2).isin, tk: pick(2).tk, us: euaDe(pick(2)), tem: !!C.posBy[pick(2).isin] };
  const tkD = pl ? tkDe(pl.defIsin) : '';
  const E = { nuc, div, deg, def: pl ? { isin: pl.defIsin, tk: tkD, tem: !!C.posBy[pl.defIsin] } : { isin: null, tk: '', tem: false } };

  // ---- The three scenarios.
  const V = [C.AC, C.DV, C.CASH - (ui.naConta ? X : 0)], falta = naTR === null ? 0 : Math.max(0, naTR - V[2]);
  const semSat = !R ? 'risco' : curto ? 'prazo' : fe === null ? 'semfundo' : '';
  const faz = (def, satNao) => cenario(def, { V, X, pf, falta, usac: C.usac, R, curto, satNao, us: { nuc: nuc.us, div: div ? div.us : null, deg: deg ? deg.us : null } });
  const cols = CENARIOS.map((def) => faz(def, ui.sat ? semSat : 'desligado'));
  const [pru, mod, arr] = cols;
  vm.cols = cols;
  // The switch shows when the satellite is in, or when only the switch keeps it out.
  vm.satLigavel = arr.v.sat > 0 || (!ui.sat && faz(CENARIOS[2], semSat).v.sat > 0);

  const onde = { nuc: nuc.tk || 'um ETF global de ações, por escolher', div: div ? div.tk || 'um ETF de ações sem EUA, por escolher' : '', deg: deg ? deg.tk : '', sat: 'cripto ou outro, opcional', def: tkD || 'um ETF defensivo, por escolher', conta: 'fica na conta' };
  vm.linhas = Object.keys(NOMES).filter((k) => k === 'nuc' || k === 'def' || k === 'conta' || cols.some((c) => c.v[k] > 0)).map((k) => ({ k, nome: NOMES[k], onde: onde[k], v: cols.map((c) => c.v[k]) }));
  const b = pf.acoes, chipFora = (c) => (c.fora[0] ? { t: c.fora[0] + ' da banda', tone: 'warn' } : null);
  const tipW = (c) => ({ title: c.nome + ': a carteira depois', lines: CLASSES.map(([k, nome], i) => [nome, pct(w0[i]) + ' para ' + pct(c.w[i]), c.fora[i] ? 'warn' : 'ok']).concat(CLASSES.map(([k, nome], i) => ['Procura em ' + nome.toLowerCase(), pct(c.t[i]) + ' (banda de ' + pf[k].min + ' a ' + pf[k].max + '%)'])), note: 'Aos preços em uso, sem vender nada.' });
  vm.indic = [
    { k: 'acoes', nome: 'Ações depois', sub: 'hoje ' + pct(w0[0]) + ' · banda de ' + b.min + ' a ' + b.max + '%', cel: cols.map((c) => ({ t: pct(c.w[0]), chip: chipFora(c), tip: tipW(c) })) },
    us0 !== null || cols.some((c) => c.eua !== null) ? { k: 'eua', nome: 'EUA nas ações', sub: us0 === null ? 'hoje sem ações' : 'hoje ' + pct(us0), cel: cols.map((c) => ({ t: c.eua === null ? 'sem ações' : pct(c.eua) })) } : null,
    { k: 'queda', nome: 'Pior queda desde 1999', sub: R ? 'aceitas até ' + R.max + '%' : 'sem limite definido', cel: cols.map((c) => ({ t: '-' + pct(c.queda.pct) + ' · -' + eur(Math.round(c.queda.eur)), chip: R ? { t: QUEDA_TAG[c.queda.tone], tone: c.queda.tone } : null })) },
    { k: 'entrada', nome: 'Como entrar', sub: 'as compras de ações', cel: cols.map((c) => ({ t: !c.Ge ? 'sem compras de ações' : c.n > 1 ? 'em ' + c.n + ' meses, ' + eur(Math.round(c.parte)) + ' por mês' : 'de uma vez' })) },
  ].filter(Boolean);

  // ---- The conclusion: the moderate scenario, which follows the profile, and how far the other two are from it.
  const buys = [mod.G > 0 && eur(mod.G) + ' de ações', mod.v.def > 0 && eur(mod.v.def) + ' de defensivo'].filter(Boolean);
  const dP = pru.G - mod.G, dA = arr.G - mod.G, dif = (d) => (d < 0 ? 'menos ' : 'mais ') + eur(Math.abs(d)) + ' de ações';
  const lado = !mod.G && !pru.G && !arr.G ? ' Nenhum dos três compra ações: já pesam mais do que qualquer cenário procura.'
    : !dP && !dA ? ' Com este valor, o prudente e o arrojado compram o mesmo de ações.'
      : ' ' + [dP && 'O prudente compra ' + dif(dP), dA && (dP ? 'o arrojado, ' : 'O arrojado compra ') + dif(dA)].filter(Boolean).join('; ') + '.';
  vm.frase = {
    tone: mod.fora.some(Boolean) || mod.queda.tone === 'bad' ? 'warn' : 'ok',
    t: 'Com ' + eur(X) + ', o cenário moderado, o que segue os alvos do teu perfil, ' + (buys.length ? 'compra ' + joinE(buys) + (mod.v.conta ? ' e deixa ' + eur(mod.v.conta) + ' na conta' : '') : 'deixa ' + eur(mod.v.conta) + ' na conta') + '.' + lado
      + (mod.fora.some(Boolean) ? ' Sem vender, este valor não chega para pôr todas as classes dentro das bandas.' : '')
      + (mod.queda.tone === 'bad' ? ' Uma carteira assim caiu ' + pct(mod.queda.pct) + ' na pior queda desde 1999, mais do que os ' + R.max + '% que aceitas.' : ''),
  };

  // ---- Why each scenario is as it is.
  const p0 = (v) => f(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1) + '%', tkOu = (e, alt) => (e && e.tk ? e.tk : alt);
  vm.porque = cols.map((c) => {
    const L = [], def = CENARIOS.find((x) => x.k === c.k);
    L.push('Procura ' + p0(c.t[0]) + ' de ações, ' + p0(c.t[1]) + ' de defensivo e ' + p0(c.t[2]) + ' na conta: ' + (c.k === 'prudente' ? (c.teto ? 'as ações descem até onde a banda deixa, por causa da queda que aceitas (' + R.max + '%).' : 'as ações a meio caminho entre o mínimo da banda e o alvo.') : c.k === 'moderado' ? 'os alvos do teu perfil.'
      : c.teto === 'prazo' ? 'com um prazo curto, as ações não passam do alvo.' : c.teto === 'queda' ? (c.t[0] > b.alvo + 0.05 ? 'as ações sobem só até onde a queda que aceitas (' + R.max + '%) deixa.' : 'as ações ficam no alvo, porque mais do que isso passava da queda que aceitas (' + R.max + '%).') : 'as ações a meio caminho entre o alvo e o máximo da banda.'));
    if (c.w[0] > c.t[0] + 0.15) L.push('Sem vender, as ações ficam em ' + pct(c.w[0]) + ', acima do que este cenário procura.');
    else if (c.w[0] < c.t[0] - 0.15) L.push(c.v.sat && (c.dep[0] + c.v.sat) / (c.T1 + c.v.sat) * 100 >= c.t[0] - 0.15 ? 'As ações ficam em ' + pct(c.w[0]) + ': o satélite não conta na carteira que o Folio mede.' : 'Este valor não chega para as ações subirem até lá: ficam em ' + pct(c.w[0]) + '.');
    if (c.fundo) L.push('O fundo de emergência vem primeiro: ' + eur(c.v.conta) + ' ficam na conta.');
    if (c.G > 0) {
      if (!def.div && !def.deg) L.push('As compras de ações vão todas para a base global' + (nuc.tk ? ' (' + nuc.tk + ')' : '') + ': um só fundo, o mais espalhado.');
      if (c.v.div) L.push(eur(c.v.div) + ' vão para fora dos EUA (' + tkOu(div, 'ETF por escolher') + '): as tuas ações têm ' + pct(us0 === null ? nuc.us * 100 : us0) + ' em empresas dos EUA, mais do que um índice mundial (' + pct(EUA_MUNDO) + '), e ficam com ' + pct(c.eua) + '.');
      else if (c.nao.div === 'neutro') L.push('Sem parte para diversificar: as tuas ações não têm mais EUA do que um índice mundial (' + pct(EUA_MUNDO) + ').');
      else if (c.nao.div === 'sem') L.push('Sem parte para diversificar: nenhum ETF dessa categoria passou os teus filtros.');
      else if (c.nao.div === 'pequena') L.push('A parte para diversificar ficava abaixo de ' + eur(PEQUENA) + ' e juntou-se à base global.');
      if (c.v.deg) L.push(eur(c.v.deg) + ' vão para «diversificar com mais risco» (' + deg.tk + '): oscila mais do que a base, dentro do limite de risco da categoria.');
      else if (c.nao.deg === 'sem') L.push(an ? 'Sem parte de mais risco: nenhum ETF dessa categoria passou os teus filtros e o limite de risco.' : 'Sem parte de mais risco: só com a base de ETF se mede o risco de cada fundo.');
      else if (c.nao.deg === 'pequena') L.push('A parte de mais risco ficava abaixo de ' + eur(PEQUENA) + ' e juntou-se à base global.');
      if (c.v.sat) L.push(eur(c.v.sat) + ' podem ir para um satélite de alto risco, como cripto: no teste da queda conta como perdido por inteiro. É opcional: sem ele, este valor vai para a base global.');
      else if (def.sat) L.push({ desligado: 'Sem satélite de alto risco: desligaste-o.', risco: 'Sem satélite de alto risco: falta definir a queda que aceitas.', prazo: 'Sem satélite de alto risco: o teu prazo é curto.', semfundo: 'Sem satélite de alto risco: falta definir o fundo de emergência.', fundo: 'Sem satélite de alto risco: o fundo de emergência ainda não fica completo.', queda: 'Sem satélite de alto risco: com ele, a pior queda passava do que aceitas (' + (R ? R.max : '') + '%).', pequena: 'Sem satélite de alto risco: ficava abaixo de ' + eur(PEQUENA) + '.' }[c.nao.sat] || '');
      L.push(c.n > 1 ? 'As compras de ações entram em ' + c.n + ' partes, uma por mês (' + eur(Math.round(c.parte)) + ' de cada vez): se o mercado cair logo a seguir, só uma parte já lá está. O que espera fica na conta; o defensivo compra-se de uma vez.'
        : def.fases > 1 ? 'As compras de ações entram de uma vez: são menos de ' + FASEAR + '% do património' + (c.Ge > FASEAR / 100 * (c.T1 + c.v.sat) ? ', ou as partes ficavam pequenas de mais' : '') + '.' : 'As compras de ações entram de uma vez.');
      const novos = [c.v.nuc && !nuc.tem && nuc.tk, c.v.div && div && !div.tem && (div.tk || 'o ETF sem EUA'), c.v.deg && deg && !deg.tem && deg.tk].filter(Boolean);
      if (novos.length) L.push('Acrescenta ' + (novos.length === 1 ? 'um fundo novo' : novos.length + ' fundos novos') + ' à carteira (' + joinE(novos) + '): confirma na app da Trade Republic que ' + (novos.length === 1 ? 'existe e lê o KID' : 'existem e lê o KID de cada um') + ' antes de comprar.');
    }
    if (c.fora.some(Boolean)) L.push('Depois, fora da banda: ' + joinE(CLASSES.map(([k, nome], i) => (c.fora[i] ? nome.toLowerCase() + ' ' + c.fora[i] + ' (' + pct(c.w[i]) + ', banda de ' + pf[k].min + ' a ' + pf[k].max + '%)' : '')).filter(Boolean)) + '.');
    return { k: c.k, nome: c.nome, lema: c.lema, linhas: L.filter(Boolean) };
  });

  // ---- Recording a scenario, so that the plan's execution leaves its buys out (settings `pontuais`, as in Plano): one
  // record a month, with the defensive buy in the first. Only with an ETF for every buy.
  vm.registos = cols.map((c) => {
    const partes = [['nuc', nuc], ['div', div], ['deg', deg]].filter(([k]) => c.v[k] > 0);
    if (!pl || (!partes.length && !c.v.def) || partes.some(([, e]) => !e || !e.isin)) return null;
    const lista = [];
    for (let i = 0; i < c.n; i++) {
      const cp = {};
      for (const [k, e] of partes) { const base = Math.floor(c.v[k] / c.n), v = i ? base : c.v[k] - base * (c.n - 1); cp[e.isin] = (cp[e.isin] || 0) + v; }
      if (!i && c.v.def) cp[pl.defIsin] = (cp[pl.defIsin] || 0) + c.v.def;
      if (Object.keys(cp).length) lista.push({ d: i ? addM(today, i) : today, v: Object.values(cp).reduce((a, x) => a + x, 0), compras: cp });
    }
    const tem = (r) => (S.pontuais || []).some((q) => q.d === r.d && q.v === r.v && JSON.stringify(q.compras) === JSON.stringify(r.compras));
    return { k: c.k, lista, feito: lista.every(tem) };
  });

  let pd = null;
  C.pos.forEach((q) => { if (pd === null || q.pd < pd) pd = q.pd; });
  if (pd) vm.chip += ' · preços de ' + dt(pd);
  vm.etfs = E;
  return vm;
}

// ---------- Rendering ----------
// The parts the page puts in its two levels: topo (the question and the three scenarios side by side), porque, antes
// and outros (topics of "Informação complementar").
export function renderCenarios(vm) {
  const op = (id, v, on, lab) => `<label class="chk"><input type="radio" name="rcOnde" id="${id}" value="${v}"${on ? ' checked' : ''}><span>${lab}</span></label>`;
  const form = vm.semPerfil ? '' : `<form id="rcForm"><div class="row rpq" role="radiogroup" aria-label="Onde está o dinheiro">${op('rcNovo', 'novo', !vm.naConta, 'Dinheiro novo')}${op('rcConta', 'conta', vm.naConta, 'Já está na conta da Trade Republic')}</div>
<div class="row"><label class="fld"><span>Quanto tens para investir (€)</span><input class="in n" id="rcAmt" type="text" inputmode="decimal" autocomplete="off" value="${esc(vm.txt)}"${vm.erro ? ' aria-invalid="true" aria-describedby="rcErr"' : ''}></label><button class="btn ghost" type="submit" id="rcBtn">Ver os cenários</button></div>
<div class="segs soecra" role="group" aria-label="Valores de exemplo" data-nomask><span>ou</span>${VALORES.map((v) => `<button type="button" class="seg" data-rcv="${v}" aria-pressed="${vm.valor === v}">${eur(v)}</button>`).join('')}</div></form>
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
${vm.satLigavel ? `<p><button type="button" class="btn ghost" id="rcSat" aria-pressed="${vm.sat}">${vm.sat ? 'Satélite de alto risco incluído no arrojado' : 'Sem satélite de alto risco'}</button></p>` : ''}
${vm.registos.some((r) => r && r.feito) ? '<p class="fine">Os reforços registados veem-se e removem-se em <a href="#plano/pontual">Plano, «Reforço pontual»</a>.</p>' : vm.registos.some(Boolean) ? '<p class="fine soecra">Regista o cenário que fores seguir: sem isso, a «Execução do plano» conta estas compras como um desvio do plano mensal.</p>' : ''}`;
  }
  const porque = vm.porque.length ? `<div class="rwhy">${vm.porque.map((p) => `<section><h3>${esc(p.nome)}: ${esc(p.lema)}</h3><ul>${p.linhas.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>`).join('')}</div>`
    : '<p class="hint">Escreve um valor no topo da página para veres como se chega a cada cenário.</p>';
  const antes = `<ul class="cant">${vm.antes.map((x) => `<li><span class="state ${x.tone}">${{ ok: 'em ordem', warn: 'a ver', none: 'por definir' }[x.tone]}</span> ${esc(x.t)}</li>`).join('')}</ul>`;
  const outros = `<div class="htbl"><table class="n cout"><thead><tr><th>Investimento</th><th>Onde cabe</th><th>O que pesar</th></tr></thead><tbody>${OUTROS.map(([a, b, c]) => `<tr><td class="wrap"><b>${a}</b></td><td class="wrap">${b}</td><td class="wrap">${c}</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Nenhum destes é preciso para um bom resultado: os três cenários funcionam só com ETF. O satélite é para quem quer esse risco, com um teto.</p>`;
  return { topo: form + tabela, porque, antes, outros };
}

// What else there is besides ETFs, and where each fits: [what, where, what to weigh].
const OUTROS = [
  ['Cripto (Bitcoin, Ether)', 'Só no arrojado, como satélite: até ' + fmt(CENARIOS[2].sat * 100) + '% das compras de ações.', 'Não dá juros nem dividendos: só vale o que o próximo comprador pagar, e pode cair muito e depressa. Conta aqui como se pudesse perder-se por inteiro. O Folio não a acompanha: fica fora das posições e das bandas, e o IRS dela segue regras próprias, que o Folio não calcula.'],
  ['Ouro (ETC com ouro físico)', 'Só no arrojado, no lugar do satélite.', 'Não dá rendimento: o ganho depende só do preço. O Folio lê-o como ação, até corrigires a classe em Dados, e no IRS deixa-o sem a parte isenta pela antiguidade.'],
  ['Ações de uma empresa, ETF de um setor ou de um tema', 'Só no arrojado, no lugar do satélite.', 'Juntam o risco num só nome ou numa só ideia, que um ETF global já tem no seu peso. Contam na classe das ações.'],
  ['Depósitos a prazo e certificados do Estado', 'Em qualquer cenário, fora da Trade Republic, no papel do defensivo.', 'O Folio só os conhece se os escreveres em Dados, no património fora da Trade Republic, e não entram nas bandas do perfil.'],
];
