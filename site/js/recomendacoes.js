// The Recomendações tab: the best ETF of three categories (global base, diversify, diversify with more risk) from a
// base of ETF data collected on justETF, filtered by the user's own filters (Dados) and scored by the page's method.
// The calculations are those of the "Carteira TR" tool. The base is third-party data and is not in git
// (site/data/reco.js); the user can paste a newer one as JSON, kept in this browser.
import { fmt, dt, days, mLab } from './engine.js';
import { baseScenario } from './resumo.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tip = (title, lines, note) => ({ title, lines: lines.map((q) => q.filter((v) => v !== null && v !== undefined)), note: note || '' });
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
const KEY = 'money.reco.v1';

export const CATS = ['nucleo', 'diversificar', 'degrau'];
export const CAT_LAB = { ref: 'Referência', nucleo: 'Base global (ações)', diversificar: 'Diversificar', degrau: 'Diversificar com mais risco' };
// The page's method: the weight of each factor in the score, by category.
export const WEIGHTS = {
  nucleo: { eficiencia: 0.30, risco: 0.25, custo: 0.20, solidez: 0.15, divers: 0.10 },
  diversificar: { divers: 0.35, risco: 0.20, eficiencia: 0.20, custo: 0.15, solidez: 0.10 },
  degrau: { eficiencia: 0.30, divers: 0.25, custo: 0.20, solidez: 0.15, risco: 0.10 },
};
const DOM = { IE: ['Irlanda', 'na Irlanda'], LU: ['Luxemburgo', 'no Luxemburgo'], DE: ['Alemanha', 'na Alemanha'], FR: ['França', 'em França'], NL: ['Países Baixos', 'nos Países Baixos'] };
const domName = (c, i) => (DOM[c] ? DOM[c][i] : (i ? 'em ' : '') + c);

// The state of the visit: the pasted base (or null), the amount to simulate and the open parts.
export const UI = { ds: null, json: '', msgs: [], amount: null, ter: false, rest: false, upd: false, prompt: false, copy: '' };

// ---------- Reading a base (the embedded one or pasted JSON) ----------
export function recoNum(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[%\s€]/g, '').replace(/M$/i, '');
  const ic = s.lastIndexOf(','), id = s.lastIndexOf('.');
  if (ic >= 0 && id >= 0) s = ic > id ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (ic >= 0) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
function recoInt(v) {
  if (typeof v === 'string') {
    const t = v.replace(/[%\s€]/g, '').replace(/M$/i, '');
    if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return parseInt(t.replace(/[.,]/g, ''), 10);
  }
  return recoNum(v);
}

// root: { fonte, data, hora, data_ref, etfs: [...] }; base: the embedded root, for the category and names of known ISIN.
export function norm(root, base) {
  const msgs = [];
  if (!root || typeof root !== 'object' || !root.etfs || !root.etfs.length) return { ok: false, msgs: [{ t: 'O JSON não tem a lista "etfs".', tone: 'bad' }] };
  const cats = { ref: 1, nucleo: 1, diversificar: 1, degrau: 1 }, known = {}, seen = {}, etfs = [];
  if (base) base.etfs.forEach((e) => { known[e.isin] = e; });
  root.etfs.forEach((r, i) => {
    if (!r || typeof r !== 'object') { msgs.push({ t: 'Linha ' + (i + 1) + ' ignorada: não é um objeto.', tone: 'bad' }); return; }
    const isin = String(r.isin || '').trim().toUpperCase();
    if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) { msgs.push({ t: 'Linha ' + (i + 1) + ' ignorada: ISIN inválido (' + (r.isin || 'vazio') + ').', tone: 'bad' }); return; }
    if (seen[isin]) { msgs.push({ t: isin + ' repetido: ficou a primeira ocorrência.', tone: 'warn' }); return; }
    seen[isin] = 1;
    const k = known[isin] || {};
    let cat = String(r.categoria || '').trim().toLowerCase();
    if (!cats[cat]) cat = k.categoria || '';
    const pol = String(r.politica || '').toLowerCase();
    const m = (v) => { const x = recoNum(v); return x === null ? null : -Math.abs(x); };
    etfs.push({
      isin, tk: String(r.ticker || k.ticker || isin).trim(), nome: String(r.nome || k.nome || isin).trim(), cat, foco: String(r.foco || k.foco || '').trim(),
      ter: recoNum(r.ter), aum: recoInt(r.dimensao_meur), inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(r.lancamento || '')) ? String(r.lancamento) : null,
      dom: String(r.domicilio || '').trim().toUpperCase(), acc: pol.indexOf('acum') === 0 || pol.indexOf('acc') === 0, repl: String(r.replicacao || '').trim(),
      n: recoInt(r.posicoes), top10: recoNum(r.top10), eua: recoNum(r.eua),
      r1: recoNum(r.ret_1a), r3: recoNum(r.ret_3a), r5: recoNum(r.ret_5a), r22: recoNum(r.ret_2022),
      v1: recoNum(r.vol_1a), v3: recoNum(r.vol_3a), v5: recoNum(r.vol_5a), m3: m(r.mdd_3a), m5: m(r.mdd_5a), mmax: m(r.mdd_max),
    });
  });
  if (!etfs.length) return { ok: false, msgs: msgs.concat([{ t: 'Nenhum ETF válido no JSON.', tone: 'bad' }]) };
  etfs.forEach((e) => {
    const bad = [];
    if (e.eua === null && (e.cat === 'diversificar' || e.cat === 'degrau')) bad.push('peso dos EUA em falta (a análise assume 100% EUA)');
    if (e.ter !== null && (e.ter < 0 || e.ter > 1.5)) bad.push('TER fora do normal');
    [['v1', e.v1], ['v3', e.v3], ['v5', e.v5]].forEach((x) => { if (x[1] !== null && (x[1] <= 0 || x[1] > 60)) bad.push('volatilidade ' + x[0] + ' fora do normal'); });
    if (e.top10 !== null && (e.top10 < 0 || e.top10 > 100)) bad.push('top 10 fora de 0 a 100');
    if (e.eua !== null && (e.eua < 0 || e.eua > 100)) bad.push('EUA fora de 0 a 100');
    if (e.aum !== null && e.aum > 0 && e.aum < 5) bad.push('dimensão muito baixa: confirmar que está em milhões de euros');
    if (bad.length) msgs.push({ t: e.tk + ': ' + bad.join('; ') + '.', tone: 'warn' });
  });
  const iso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const data = iso(root.data) ? String(root.data) : null;
  if (!data) msgs.push({ t: 'Sem data válida no JSON: a idade dos dados fica por confirmar.', tone: 'warn' });
  return { ok: true, msgs, ds: { fonte: String(root.fonte || 'justETF'), data, dataRef: iso(root.data_ref) ? String(root.data_ref) : null, hora: /^\d{2}:\d{2}$/.test(String(root.hora || '')) ? String(root.hora) : null, etfs } };
}

export function parse(text, base) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return { ok: false, msgs: [{ t: 'Não encontrei JSON no texto colado.', tone: 'bad' }] };
  let root;
  try { root = JSON.parse(s.slice(a, b + 1)); } catch (e) { return { ok: false, msgs: [{ t: 'JSON inválido: ' + e.message, tone: 'bad' }] }; }
  return norm(root, base);
}

// ---------- The analysis ----------
// F: the user's filters { terMax, terRisco?, aumMin, anosMin, acumulacao, domicilios }; excl: { ISIN: reason } left out
// by the plan; baseDs: the embedded base, for a reference missing from a pasted one.
export function analyse(ds, F, terExc, excl, baseDs, today) {
  const refDate = ds.data || today;
  let ref = null, refNote = '';
  ds.etfs.forEach((e) => { if (!ref && e.cat === 'ref') ref = e; });
  if ((!ref || ref.v5 === null || ref.m5 === null) && baseDs) {
    const b = baseDs.etfs.find((e) => e.cat === 'ref');
    if (b) { ref = b; refNote = 'Referência ' + b.tk + ' tirada da base guardada.'; }
  }
  if (!ref) return null;
  ref = { ...ref };
  const cagr = (r, y) => (r === null ? null : (Math.pow(1 + r / 100, 1 / y) - 1) * 100);
  ref.cagr = cagr(ref.r5, 5);
  ref.cagr3 = cagr(ref.r3, 3);
  const limV = ref.v5 + 4, limM = ref.m5 - 5;
  const limV3 = ref.v3 === null ? null : ref.v3 + 4, limM3 = ref.m3 === null ? null : ref.m3 - 5;
  const setPer = (it, per) => {
    it.per = per; it.short = per === 3;
    it.v = per === 5 ? it.v5 : per === 3 ? it.v3 : null;
    it.m = per === 5 ? it.m5 : per === 3 ? it.m3 : null;
    it.cagr = per === 5 ? cagr(it.r5, 5) : per === 3 ? cagr(it.r3, 3) : null;
    it.limV = it.short ? limV3 : limV;
    it.limM = it.short ? limM3 : limM;
  };
  const doms = F.domicilios && F.domicilios.length ? F.domicilios : null;
  const items = [];
  ds.etfs.forEach((e) => {
    if (e.isin === ref.isin) return;
    const it = { ...e };
    it.anos = e.inicio ? days(e.inicio, refDate) / 365.25 : null;
    it.has5 = e.r5 !== null && e.v5 !== null && e.m5 !== null;
    it.has3 = e.r3 !== null && e.v3 !== null && e.m3 !== null;
    setPer(it, it.has5 ? 5 : it.has3 ? 3 : null);
    const why = [], lim = e.cat === 'degrau' && terExc && F.terRisco ? F.terRisco : F.terMax;
    if (excl[e.isin]) why.push(excl[e.isin]);
    if (!WEIGHTS[e.cat]) why.push('Sem categoria (nucleo, diversificar ou degrau).');
    if (doms && doms.indexOf(e.dom) < 0) why.push('Domicílio ' + (e.dom || 'desconhecido') + ': só ' + doms.map((c) => domName(c, 0)).join(' ou ') + '.');
    if (F.acumulacao && !e.acc) why.push('Não é de acumulação.');
    if (e.ter === null) why.push('Sem TER.');
    else if (e.ter > lim + 1e-9) why.push('TER ' + fmt(e.ter, 2) + '% acima de ' + fmt(lim, 2) + '%.');
    if (e.aum === null || e.aum < F.aumMin) why.push('Dimensão ' + (e.aum === null ? 'desconhecida' : fmt(e.aum) + ' M€') + ', abaixo de ' + fmt(F.aumMin) + ' M€.');
    if (it.anos === null || it.anos < F.anosMin) why.push('Menos de ' + fmt(F.anosMin) + ' anos de histórico.');
    if (it.per === null) why.push('Sem volatilidade, queda máxima e retorno completos de 3 ou 5 anos.');
    it.why = why;
    it.ok = why.length === 0;
    items.push(it);
  });
  // A common period by category: when one eligible ETF has only 3 years, the whole category is compared over 3.
  const catPer = {};
  items.forEach((it) => { if (it.ok && it.per === 3) catPer[it.cat] = 3; });
  items.forEach((it) => {
    if (it.ok && catPer[it.cat] === 3 && it.per === 5 && it.has3) { setPer(it, 3); it.common3 = true; }
    if (it.ok && it.cat === 'degrau') {
      if (it.limV === null || it.limM === null) it.why.push('Sem dados de ' + it.per + ' anos do ' + ref.tk + ' para definir o limite de risco.');
      else {
        if (it.v > it.limV + 1e-9) it.why.push('Volatilidade ' + fmt(it.v, 1) + '% acima do limite desta categoria (' + fmt(it.limV, 1) + '%).');
        if (it.m < it.limM - 1e-9) it.why.push('Queda máxima ' + fmt(it.m, 1) + '% pior que o limite desta categoria (' + fmt(it.limM, 1) + '%).');
      }
      it.ok = it.why.length === 0;
    }
  });
  const c = (x) => Math.max(0, Math.min(1, x));
  items.forEach((it) => {
    if (!it.ok) { it.score = null; return; }
    const p = {
      custo: c((F.terMax - it.ter) / F.terMax),
      solidez: c(Math.log(it.aum / F.aumMin) / Math.LN10 / 2),
      divers: c(1 - (it.eua === null ? 100 : it.eua) / 100),
      risco: 0.5 * c(1 - (it.v - 10) / 10) + 0.5 * c(1 - (Math.abs(it.m) - 10) / 20),
      eficiencia: c(it.cagr / it.v),
    };
    const w = WEIGHTS[it.cat], contrib = {};
    let tot = 0;
    for (const k in w) { contrib[k] = w[k] * p[k] * 100; tot += w[k] * p[k]; }
    it.parts = p; it.contrib = contrib; it.score = Math.round(tot * 100);
  });
  const picks = CATS.map((cat) => {
    const el = items.filter((it) => it.ok && it.cat === cat);
    el.sort((a, b) => (b.score - a.score) || (a.ter - b.ter) || (b.aum - a.aum));
    el.forEach((it, i) => { it.pos = i + 1; });
    return { cat, best: el[0] || null, second: el[1] || null, n: el.length, list: el };
  });
  picks.forEach((p) => { if (p.best) p.best.top = true; });
  return { ref, refNote, items, picks, limV, limM, terExc: !!terExc };
}

const NAMES = { eficiencia: 'retorno por risco', risco: 'risco', custo: 'custo', solidez: 'dimensão', divers: 'menos EUA' };
function whyLines(p, ref, second, cat, planTxt) {
  const f = fmt, pc = (v, d) => f(v, d === undefined ? 1 : d) + '%', L = [];
  const rv = p.short ? ref.v3 : ref.v5, rm = p.short ? ref.m3 : ref.m5, yr = (d) => (d ? d.slice(0, 4) : 'n/d');
  const risk = 'A ' + (p.short ? '3' : '5') + ' anos oscilou ' + (p.v <= rv ? 'menos' : 'mais') + ' que o ' + ref.tk + ' (' + pc(p.v) + ' contra ' + pc(rv) + ') e a queda máxima foi ' + pc(p.m) + ' contra ' + pc(rm) + ' no mesmo período.';
  const tail = p.mmax !== null && ref.mmax !== null ? 'Pior queda desde o lançamento (' + yr(p.inicio) + '): ' + pc(p.mmax) + '; ' + ref.tk + ' desde ' + yr(ref.inicio) + ': ' + pc(ref.mmax) + '. Períodos diferentes: compara com cuidado.' : null;
  const cost = 'Custa ' + pc(p.ter, 2) + ' ao ano; fundo de ' + f(p.aum) + ' M€ com ' + Math.floor(p.anos) + ' anos' + (p.n !== null ? ' e ' + f(p.n) + ' posições' : '') + '.';
  let gap = '';
  if (second && p.contrib && second.contrib) {
    let dk = null, dv = 0;
    for (const k in p.contrib) { const d = p.contrib[k] - second.contrib[k]; if (d > dv) { dv = d; dk = k; } }
    if (p.score === second.score) gap = '; mesma nota arredondada, desempate pelo ' + (p.ter !== second.ter ? 'TER (' + pc(p.ter, 2) + ' contra ' + pc(second.ter, 2) + ')' : 'tamanho do fundo (' + f(p.aum) + ' contra ' + f(second.aum) + ' M€)');
    else gap = '; diferença de ' + (p.score - second.score) + (p.score - second.score === 1 ? ' ponto' : ' pontos') + (dk ? ', sobretudo por ' + NAMES[dk] : '');
  }
  const best = 'Melhor nota da categoria: ' + p.score + '/100' + (second ? ' (a seguir: ' + second.tk + ', ' + second.score + gap + ').' : ' (único elegível).');
  if (cat === 'nucleo') {
    L.push(best, risk);
    if (tail) L.push(tail);
    if (p.eua !== null) L.push('Espalha o risco: ' + pc(p.eua) + ' em empresas dos EUA, contra ' + pc(ref.eua) + ' no ' + ref.tk + '.');
    L.push(cost);
    if (planTxt) L.push(planTxt);
  } else if (cat === 'diversificar') {
    L.push(p.eua === 0 ? 'Sem empresas dos EUA: cada euro aqui baixa a concentração da carteira.' : 'Só ' + pc(p.eua) + ' em empresas dos EUA.', risk);
    if (tail) L.push(tail);
    if (p.r22 !== null && ref.r22 !== null) L.push('Em 2022 ' + (p.r22 < 0 ? 'caiu ' : 'subiu ') + pc(Math.abs(p.r22)) + ' em euros; o ' + ref.tk + ' ' + (ref.r22 < 0 ? 'caiu ' : 'subiu ') + pc(Math.abs(ref.r22)) + '.');
    L.push(cost, best);
  } else {
    L.push('Foco: ' + (p.foco || 'n/d') + '; ' + (p.eua === null ? 'peso dos EUA desconhecido' : pc(p.eua) + ' em EUA') + '.');
    L.push('Dentro do limite de risco a ' + (p.short ? '3' : '5') + ' anos: queda máxima ' + pc(p.m) + ' (limite ' + pc(p.limM) + ') e volatilidade ' + pc(p.v) + ' (limite ' + pc(p.limV) + ').');
    if (tail) L.push(tail);
    if (p.v1 !== null && ref.v1 !== null) L.push('No último ano oscilou ' + pc(p.v1) + ' contra ' + pc(ref.v1) + ' do ' + ref.tk + (p.v1 > ref.v1 ? ': é aqui que está o risco extra.' : '.'));
    L.push(cost, best);
  }
  return L;
}
function warnTxt(p, ref, cat) {
  const pc = (v) => fmt(v, 1) + '%', rc = p.short ? ref.cagr3 : ref.cagr;
  const slow = p.cagr !== null && rc !== null && p.cagr < rc;
  const perf = 'Rendeu ' + pc(p.cagr) + ' ao ano a ' + (p.short ? '3' : '5') + ' anos, contra ' + pc(rc) + ' do ' + ref.tk + ' no mesmo período.';
  if (cat === 'nucleo') return 'Continua com ' + pc(p.eua === null ? 0 : p.eua) + ' em empresas dos EUA: reduz a concentração, não a elimina.' + (slow ? ' ' + perf : '');
  if (cat === 'diversificar') return (slow ? perf + ' Serve para equilibrar a carteira, não para a acelerar.' : perf) + ' Sem cobertura cambial: fica exposto a outras moedas além do euro.';
  return perf + (p.top10 !== null ? ' As 10 maiores posições pesam ' + pc(p.top10) + '.' : '') + ' Fixa um peso máximo para esta categoria antes de comprar.';
}

// ---------- The view ----------
// R: { base (embedded base, normalised, or null), fonte (its note) }; today: YYYY-MM-DD.
export function recoVM(C, M, S, inst, R, ui, today) {
  const f = fmt, T = C.T, AC = C.AC, USAC = C.usac, REF = C.ref;
  const pl = S.plano || null, pf = S.perfil || null, F = S.filtros || null;
  const baseDs = R.base || null, ds = ui.ds || baseDs;
  const tkA = pl ? inst(pl.acoesIsin).tk : '', fase = pl && pl.fase1 ? ' (fase 2)' : '';
  const amount = ui.amount == null ? (pl ? pl.mensal : 1000) : ui.amount;

  // Before buying: the equity against the profile and what the plan does next.
  let antes = '';
  if (pf) {
    const wA = AC / T * 100, b = pf.acoes;
    antes = 'Antes de comprar: as ações estão a ' + f(wA, 1) + '% do património, ' + (wA > b.max + 1e-9 ? 'acima da banda (máx. ' + b.max + '%)' : wA < b.min - 1e-9 ? 'abaixo da banda (mín. ' + b.min + '%)' : 'dentro da banda (' + b.min + ' a ' + b.max + '%)') + '.';
    if (pl) {
      const mb = baseScenario(C, S);
      if (pl.fase1 && mb) {
        let tm = -1;
        for (let i = 0; i < mb.length; i++) if (mb[i].D / mb[i].T >= pf.defensivo.alvo / 100) { tm = i; break; }
        const parts = [[pf.acoes.alvo, tkA], [pf.defensivo.alvo, inst(pl.defIsin).tk], [pf.liquidez.alvo, 'conta']].filter((p) => p[0] > 0).map((p) => f(pl.mensal * p[0] / 100) + ' € ' + p[1]).join(', ');
        antes += ' ' + (tm > 0 ? 'Pelo plano, os reforços vão para ' + inst(pl.defIsin).tk + ' até ' + mLab(REF, tm) + ' (estimativa).' : tm === 0 ? 'O plano está na fase 2 (' + parts + ').' : 'Pelo plano, os reforços vão para ' + inst(pl.defIsin).tk + ' durante mais de 10 anos (estimativa).');
      }
      antes += ' O plano reforça as ações em ' + tkA + ': escolher outro ETF desta página é uma mudança ao plano, a decidir antes.';
      const fora = {}, ord = [];
      C.tx.forEach((t) => { if (t.t !== 'B' || t.d < pl.inicio || t.isin === pl.acoesIsin) return; const I = inst(t.isin, (M.nomes || {})[t.isin]); if (I.classe !== 'Ações') return; if (!fora[I.tk]) { fora[I.tk] = []; ord.push(I.tk); } fora[I.tk].push(dt(t.d)); });
      if (ord.length) antes += ' Compras de ações fora do ETF de reforço desde ' + dt(pl.inicio) + ': ' + ord.map((k) => k + ' a ' + joinE(fora[k])) .join('; ') + '.';
    }
  }

  const vm = { antes, msgs: ui.msgs, json: ui.json, upd: ui.upd, showPrompt: ui.prompt, copy: ui.copy, hasBase: !!baseDs, pasted: !!ui.ds, fonte: ui.ds ? '' : R.fonte || '' };
  if (!ds) return { ...vm, falta: 'Sem base de ETF neste navegador. Importa o ficheiro de dados de referência na página Dados, ou cola em baixo o JSON com os dados do justETF.', upd: true };
  const age = (ds.dataRef || ds.data) ? days(ds.dataRef || ds.data, today) : null;
  const whenLab = (ds.dataRef ? 'fecho de ' + dt(ds.dataRef) + ' · recolhidos a ' : 'recolhidos a ') + (ds.data ? dt(ds.data) : 'data desconhecida') + (ds.hora ? ', ' + ds.hora : '');
  vm.dataLab = 'Dados do ' + (ds.fonte || 'justETF') + ': ' + whenLab + (ui.ds ? ' (colados)' : '') + ' · ' + (age === null ? 'idade desconhecida' : (ds.dataRef ? 'fecho ' : 'recolha ') + (age <= 0 ? 'de hoje' : 'há ' + age + (age === 1 ? ' dia' : ' dias'))) + ' · não é tempo real';
  vm.dataTone = age === null || age > 90 ? 'bad' : age > 35 ? 'warn' : 'ok';
  vm.nEtf = ds.etfs.length;
  vm.prompt = ui.prompt || ui.copy === 'ko' ? promptTxt(baseDs, ui.ds, F, today) : '';
  if (!F) return { ...vm, falta: 'Para escolher os ETF, define em Dados os teus filtros (TER máxima, dimensão mínima, anos de histórico, acumulação e domicílio).' };

  // Left out by the plan: equity ETF already held, other than the plan's equity ETF.
  const excl = {}, exclTk = [];
  if (pl) C.pos.forEach((p) => { if (p.classe === 'Ações' && p.isin !== pl.acoesIsin) { excl[p.isin] = 'Já em carteira e fora do plano, que reforça as ações em ' + tkA + '.'; exclTk.push(p.tk); } });
  const an = analyse(ds, F, ui.ter && F.terRisco > F.terMax, excl, baseDs, today);
  if (!an) return { ...vm, falta: 'A base não tem o ETF de referência (categoria "ref").' };
  const basePct = T ? AC / T * 100 : 0, baseUS = AC ? USAC / AC * 100 : 0;
  const fNm = { eficiencia: 'Retorno por risco', risco: 'Risco', custo: 'Custo', solidez: 'Dimensão', divers: 'Menos EUA' };
  const itTip = (it, cat) => {
    const l = [['ISIN', it.isin || 'n/d']];
    if (it.ok && it.contrib && WEIGHTS[cat]) { l.push(['Nota', it.score + '/100', 'ok']); for (const k in WEIGHTS[cat]) l.push([fNm[k] + ' (peso ' + Math.round(WEIGHTS[cat][k] * 100) + '%)', f(it.contrib[k] || 0, 1) + ' pts']); }
    else if (it.ok === false) l.push(['Estado', 'excluído', 'bad']);
    if (it.eua !== undefined) {
      const nP = (AC + amount) / (T + amount) * 100, nU = (USAC + amount * (it.eua === null ? 1 : it.eua / 100)) / (AC + amount) * 100;
      l.push(['Com ' + f(amount) + ' € aqui: ações', f(basePct, 1) + '% para ' + f(nP, 1) + '%'], ['EUA nas ações', f(baseUS, 1) + '% para ' + f(nU, 1) + '%']);
    }
    return tip(it.tk + (it.nome ? ' · ' + it.nome : ''), l, (it.foco ? it.foco + '. ' : '') + 'Pontos: contribuição de cada fator para a nota. Montante a simular editável por cima da comparação.');
  };
  const eqPx = 'ações a preços de ' + ([...new Set(C.pos.filter((p) => p.classe === 'Ações').map((p) => dt(p.pd)))].join(', ') || 'n/d');
  vm.picks = an.picks.map((pk, i) => {
    const p = pk.best, o = { rank: String(i + 1), cat: pk.cat, catLab: CAT_LAB[pk.cat] };
    if (!p) return o;
    const inPlan = pl && p.isin === pl.acoesIsin;
    const newPct = (AC + amount) / (T + amount) * 100, newUS = (USAC + amount * (p.eua === null ? 1 : p.eua / 100)) / (AC + amount) * 100;
    const tags = [];
    if (C.posBy[p.isin]) tags.push({ t: inPlan ? 'Já em carteira e no plano' + fase : 'Já em carteira', tone: 'ok' });
    else if (inPlan) tags.push({ t: 'Já no plano' + fase, tone: 'ok' });
    tags.push(inPlan ? { t: 'Na Trade Republic', tone: '' } : { t: 'Confirmar na app TR e ler o KID', tone: 'warn' });
    if (/small/i.test(p.foco)) tags.push({ t: 'Inclui small caps', tone: '' });
    if (/sint/i.test(p.repl)) tags.push({ t: 'Réplica sintética: ler swap e colateral no KID', tone: 'bad' });
    if (p.short) tags.push({ t: p.common3 ? 'Comparado a 3 anos (há um elegível só com 3)' : 'Só 3 anos de histórico', tone: 'bad' });
    return { ...o, tk: p.tk, nome: p.nome, isin: p.isin, foco: p.foco || '', tip: itTip(p, pk.cat), score: p.score,
      stats: [['TER', f(p.ter, 2) + '%'], ['Dimensão', f(p.aum) + ' M€'], ['EUA', p.eua === null ? 'n/d' : f(p.eua, 1) + '%'], ['Vol. ' + (p.short ? '3a' : '5a'), f(p.v, 1) + '%'], ['Queda máx. ' + (p.short ? '3a' : '5a'), f(p.m, 1) + '%'], ['Ret. anual ' + (p.short ? '3a' : '5a'), f(p.cagr, 1) + '%'], ['Vol. 1a', p.v1 === null ? 'n/d' : f(p.v1, 1) + '%'], ['Queda máx. desde ' + (p.inicio ? p.inicio.slice(0, 4) : 'início'), p.mmax === null ? 'n/d' : f(p.mmax, 1) + '%'], ['Posições', p.n === null ? 'n/d' : f(p.n)]],
      motivos: whyLines(p, an.ref, pk.second, pk.cat, inPlan ? (C.posBy[p.isin] ? 'Já está na carteira e no plano' : 'Já está no plano') + fase + ': reforçar não acrescenta um produto novo.' : ''),
      atencao: warnTxt(p, an.ref, pk.cat), amountFmt: f(amount),
      impacto: 'ações no património passam de ' + f(basePct, 1) + '% para ' + f(newPct, 1) + '%' + (pf ? ' (banda ' + pf.acoes.min + ' a ' + pf.acoes.max + '%)' : '') + '; EUA nas ações de ' + f(baseUS, 1) + '% para ' + f(newUS, 1) + '% (estimativa com a carteira de ' + dt(REF) + ', ' + eqPx + ').',
      tags };
  });

  const rank = { nucleo: 0, diversificar: 1, degrau: 2 };
  const sorted = an.items.slice().sort((a, b) => {
    const ra = rank[a.cat] === undefined ? 3 : rank[a.cat], rb = rank[b.cat] === undefined ? 3 : rank[b.cat];
    if (ra !== rb) return ra - rb;
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (a.ok && b.ok) return a.pos - b.pos;
    return (b.score || 0) - (a.score || 0);
  });
  const cell = (v, d, suf) => (v === null || v === undefined ? 'n/d' : f(v, d) + (suf || ''));
  const R0 = an.ref;
  const refRow = { tk: R0.tk, nome: R0.nome, cat: 'ref', catLab: CAT_LAB.ref, ter: cell(R0.ter, 2, '%'), aum: cell(R0.aum, 0), anos: R0.inicio ? String(Math.floor(days(R0.inicio, ds.data || today) / 365.25)) : 'n/d', v5: cell(R0.v5, 1, '%'), m5: cell(R0.m5, 1, '%'), cagr5: cell(R0.cagr, 1, '%'), eua: cell(R0.eua, 1, '%'), repl: /sint/i.test(R0.repl) ? 'Sintética' : 'Física', per: '5a', score: '', st: 'Referência', stTone: 'ref', why: (C.posBy[R0.isin] ? 'O ETF que já tens; serve' : 'Serve') + ' de régua para o risco.' + (an.refNote ? ' ' + an.refNote : ''), tip: itTip(R0, 'ref') };
  const toRow = (it) => ({
    tk: it.tk, nome: it.nome, cat: it.cat, catLab: CAT_LAB[it.cat] || 'Sem categoria', ter: cell(it.ter, 2, '%'), aum: cell(it.aum, 0), anos: it.anos === null ? 'n/d' : String(Math.floor(it.anos)),
    v5: cell(it.v, 1, '%'), m5: cell(it.m, 1, '%'), cagr5: cell(it.cagr, 1, '%'), eua: cell(it.eua, 1, '%'), repl: /sint/i.test(it.repl) ? 'Sintética' : 'Física', per: it.per ? it.per + 'a' : 'n/d',
    score: it.ok ? String(it.score) : '', st: it.ok ? it.pos + '.º' + (it.pos === 1 ? ' · escolha' : '') : 'Excluído', stTone: !it.ok ? 'none' : it.pos === 1 ? 'ok' : '',
    tip: itTip(it, it.cat),
    why: (C.posBy[it.isin] ? 'Já em carteira. ' : '') + (it.ok ? (it.pos > 3 ? 'Elegível, mas abaixo do 3.º lugar. ' : '') + (it.short ? (it.common3 ? 'Pontuado a 3 anos para comparar com um ETF que só tem 3.' : 'Pontuado com 3 anos de histórico.') : '') : it.why.join(' ')) + (it.ok && /sint/i.test(it.repl) ? ' Réplica sintética (swap): antes de comprar, ler no KID o swap, a contraparte e o colateral.' : ''),
  });
  vm.rows = []; vm.rest = [refRow];
  sorted.forEach((it) => { if (it.ok && it.pos <= 3) vm.rows.push(toRow(it)); else vm.rest.push(toRow(it)); });
  const nOk = an.items.filter((it) => it.ok).length;
  vm.meta = 'Dados do justETF: ' + whenLab + (age === null ? '' : ' (' + (ds.dataRef ? 'fecho ' : 'recolha ') + (age <= 0 ? 'de hoje' : 'há ' + age + (age === 1 ? ' dia' : ' dias')) + ')') + ', não são em tempo real · ' + an.items.length + ' candidatos · ' + nOk + ' elegíveis · ' + (an.items.length - nOk) + ' excluídos · régua: ' + R0.tk;
  vm.amount = amount;
  vm.showRest = ui.rest;
  vm.terToggle = F.terRisco > F.terMax ? { on: !!ui.ter, lab: ui.ter ? 'Exceção ativa: mais risco com TER até ' + f(F.terRisco, 2) + '%' : 'TER até ' + f(F.terMax, 2) + '% (os teus filtros)' } : null;

  const wl = (cat) => { const nm = { eficiencia: 'retorno por risco', risco: 'risco (volatilidade e queda máxima)', custo: 'custo', solidez: 'dimensão', divers: 'menos EUA' }; return Object.keys(WEIGHTS[cat]).map((k) => nm[k] + ' ' + Math.round(WEIGHTS[cat][k] * 100) + '%').join(', '); };
  const r1 = (x) => Math.round(x * 10 + 1e-9) / 10;
  const lim3V = R0.v3 === null ? null : R0.v3 + 4, lim3M = R0.m3 === null ? null : R0.m3 - 5;
  const degPer = an.picks[2].best ? an.picks[2].best.per : 5;
  const doms = F.domicilios && F.domicilios.length ? F.domicilios : null;
  vm.metodo = [
    'Os teus filtros (página Dados): UCITS' + (doms ? ', domicílio ' + doms.map((c) => domName(c, 1)).join(' ou ') : '') + (F.acumulacao ? ', acumulação' : '') + ', TER até ' + f(F.terMax, 2) + '%, mais de ' + f(F.aumMin) + ' M€ e ' + f(F.anosMin) + ' anos de histórico.' + (exclTk.length ? ' ' + joinE(exclTk) + (exclTk.length > 1 ? ' ficam' : ' fica') + ' de fora: já ' + (exclTk.length > 1 ? 'estão' : 'está') + ' na carteira e o plano reforça as ações em ' + tkA + '.' : '') + ' ETF de réplica sintética (swap) entram e são pontuados como os físicos: ficam assinalados na coluna Réplica e no cartão.',
    'Base global (ações): ' + wl('nucleo') + '.',
    'Diversificar: ' + wl('diversificar') + '.',
    'Diversificar com mais risco: ' + wl('degrau') + '. Limite: volatilidade do ' + R0.tk + ' mais 4 pontos e queda máxima do ' + R0.tk + ' menos 5 pontos, no período usado: a 5 anos, ' + f(r1(an.limV), 1) + '% e ' + f(r1(an.limM), 1) + '%; a 3 anos, ' + (lim3V === null ? 'n/d' : f(r1(lim3V), 1) + '% e ' + f(r1(lim3M), 1) + '%') + '. Período em uso nesta categoria: ' + degPer + ' anos.',
    'Custo e dimensão contam a partir dos teus limites: a nota do custo é zero na TER máxima, a da dimensão sobe até 100 vezes a dimensão mínima.',
    'Usa dados de 5 anos (3 anos se não houver 5, comparando sempre com o ' + R0.tk + ' no mesmo período) e ignora o retorno do último ano, para não correr atrás de modas.',
    'Exposição atual aos EUA: a mesma estimativa do Resumo (' + f(baseUS, 1) + '% das ações, com os pesos dos EUA do justETF a 30/09/2026: ' + C.pos.filter((p) => p.classe === 'Ações').map((p) => (p.eua === null ? 'n/d' : (p.eua % 1 === 0 ? String(p.eua) : f(p.eua, 1)) + '%') + ' no ' + p.tk).join(', ') + (C.usEst ? '; produtos sem peso conhecido contam com 60%' : '') + '). Carteira de ' + dt(REF) + ', ' + eqPx + '.',
    'Retornos, volatilidade e quedas máximas são calculados pelo justETF com o fecho do dia útil anterior à recolha, em euros. A janela de 5 anos não inclui as quedas de 2020 nem de 2008: por isso os cartões mostram também a pior queda desde o lançamento de cada ETF.',
    'O justETF só mostra os 4 maiores países. Para ETF de índices que excluem os EUA por construção (Europa, mundo sem EUA, emergentes), o peso dos EUA é 0 pela regra do índice.',
    'Notas próximas entre ETF de índices parecidos (por exemplo VWCE, SPYY e IUSQ) refletem sobretudo dimensão e custo, não exposições diferentes. O "porquê" de cada ETF diz qual o fator que mais pesou na diferença.',
  ];
  return vm;
}

function promptTxt(baseDs, pasted, F, today) {
  const all = baseDs ? baseDs.etfs.slice() : [], have = {};
  all.forEach((e) => { have[e.isin] = 1; });
  if (pasted) pasted.etfs.forEach((e) => { if (!have[e.isin]) { have[e.isin] = 1; all.push(e); } });
  const crit = F ? 'UCITS' + (F.domicilios && F.domicilios.length ? '; domicílio ' + F.domicilios.map((c) => domName(c, 0)).join(' ou ') : '') + (F.acumulacao ? '; acumulação' : '') + '; TER até ' + fmt(Math.max(F.terMax, F.terRisco || 0), 2).replace(',', '.') + '%; mais de ' + F.aumMin + ' M€; lançados há mais de ' + F.anosMin + ' anos' : 'UCITS';
  return [
    'Tarefa: recolher dados atuais do justETF para uma análise de ETF. Não inventes valores.',
    '',
    '1. Para cada ISIN da lista no fim, abre https://www.justetf.com/en/etf-profile.html?isin=ISIN e lê os valores mostrados em EUR (dados de base, países, desempenho e risco).',
    '2. No screener do justETF (https://www.justetf.com/en/find-etf.html) e nos guias de índices amplos do justETF (mundo, mundo desenvolvido, Europa, mundo sem EUA, emergentes, small caps), procura todos os ETF de ações que ainda não estejam na lista e que cumpram: ' + crit + '; índice amplo (mundo, Europa, mundo sem EUA, mercados emergentes ou small caps). Classifica cada um como "nucleo" (mundo inteiro), "diversificar" (sem EUA, risco parecido) ou "degrau" (emergentes ou small caps).' + (all.some((e) => e.cat === 'ref') ? '' : ' Junta também o iShares Core S&P 500 (IE00B5BMR087) com a categoria "ref": é a régua do risco.'),
    '3. Se um valor não aparecer na página, usa null. Percentagens como número com ponto decimal (12.5 para 12,5%). Quedas máximas com sinal menos. Dimensão em milhões de euros, sem separador de milhares. Datas no formato AAAA-MM-DD. "data_ref" é a data indicada no gráfico do justETF ("date: DD/MM/AAAA"), ou seja, o fecho a que os retornos se referem. "eua" é o peso dos Estados Unidos na secção de países (0 se o ETF não tiver EUA).',
    '4. Responde apenas com JSON válido, sem texto antes ou depois, neste formato:',
    '{"fonte":"justETF","data":"' + today + '","hora":"HH:MM","data_ref":"AAAA-MM-DD","etfs":[{"isin":"","ticker":"","nome":"","categoria":"nucleo","foco":"","ter":0.0,"dimensao_meur":0,"lancamento":"AAAA-MM-DD","domicilio":"IE","politica":"acumulacao","replicacao":"","posicoes":0,"top10":0.0,"eua":0.0,"ret_1a":0.0,"ret_3a":0.0,"ret_5a":0.0,"ret_2022":0.0,"vol_1a":0.0,"vol_3a":0.0,"vol_5a":0.0,"mdd_3a":0.0,"mdd_5a":0.0,"mdd_max":0.0}]}',
    '',
    'Lista (ISIN, categoria, ticker):',
  ].concat(all.map((e) => e.isin + ' ' + (e.cat || 'sem categoria') + ' (' + e.tk + ')')).join('\n');
}

// ---------- The pasted base, kept in this browser (not in the demo) ----------
export function loadPasted(base, rawBase, keep) {
  if (!keep) return;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const r = parse(raw, rawBase);
    if (!r.ok) return;
    const colado = r.ds.dataRef || r.ds.data || '', embutido = base ? base.dataRef || base.data : '';
    if (base && colado < embutido) {
      localStorage.removeItem(KEY);
      UI.msgs = [{ t: 'Os dados colados antes (' + (colado ? dt(colado) : 'sem data') + ') eram mais antigos do que a base guardada (' + dt(embutido) + '): ficou a base.', tone: 'warn' }];
      return;
    }
    Object.assign(UI, { ds: r.ds, json: raw, msgs: [{ t: 'Repostos os dados colados antes (' + (r.ds.data ? dt(r.ds.data) : 'sem data') + '). Para voltar à base guardada, usa Repor.', tone: 'ok' }] });
  } catch { /* nothing kept */ }
}
export function applyPasted(rawBase, keep) {
  const r = parse(UI.json, rawBase);
  if (!r.ok) { UI.msgs = r.msgs; return false; }
  if (keep) try { localStorage.setItem(KEY, UI.json); } catch { /* the visit only */ }
  Object.assign(UI, { ds: r.ds, msgs: [{ t: 'Dados aplicados: ' + r.ds.etfs.length + ' ETF de ' + (r.ds.data ? dt(r.ds.data) : 'data desconhecida') + '.', tone: 'ok' }].concat(r.msgs) });
  return true;
}
export function resetPasted(base) {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
  Object.assign(UI, { ds: null, json: '', msgs: base ? [{ t: 'Base guardada reposta (justETF, ' + dt(base.data) + ').', tone: 'ok' }] : [] });
}

// ---------- Rendering ----------
const statTone = { ok: 'ok', '': '', none: 'none', ref: 'ref' };
export function renderReco(el, vm) {
  const row = (r) => `<tr class="rr"${tipAttr(r.tip)}><td class="nm"><b>${esc(r.tk)}</b><div class="sub">${esc(r.nome)}</div></td><td><span class="cat ${r.cat || ''}">${esc(r.catLab)}</span></td><td class="r">${r.ter}</td><td class="r">${r.aum}</td><td class="r">${r.anos}</td><td>${r.repl}</td><td class="r">${r.per}</td><td class="r">${r.v5}</td><td class="r">${r.m5}</td><td class="r">${r.cagr5}</td><td class="r">${r.eua}</td><td class="r"><b>${r.score}</b></td><td><span class="state ${statTone[r.stTone] || 'none'}">${esc(r.st)}</span></td></tr>${r.why ? `<tr class="rw"><td colspan="13">${esc(r.why)}</td></tr>` : ''}`;
  const head = '<thead><tr><th>ETF</th><th>Categoria</th><th class="r">TER</th><th class="r">M€</th><th class="r">Anos</th><th>Réplica</th><th class="r">Período</th><th class="r">Vol.</th><th class="r">Queda máx.</th><th class="r">Ret. anual</th><th class="r">EUA</th><th class="r">Nota</th><th>Estado</th></tr></thead>';
  // The three picks side by side: one ruled table (a row per figure, a column per ETF), then why each one, in text.
  // Where a pick's figure covers another period than the first pick's (3 or 5 years, since launch), the cell says so.
  const picks = vm.picks || []; // none while the base is missing or loading (vm.falta)
  const named = picks.find((p) => p.tk);
  const colHead = (p) => `<th scope="col"><span class="k">${p.rank} · ${esc(p.catLab)}</span>${p.tk ? `<span class="t d">${esc(p.tk)}</span><span class="nm">${esc(p.nome)}</span><span class="sub n">${esc(p.isin)}</span>` : '<span class="nm">Nenhum elegível</span>'}</th>`;
  const scoreRow = `<tr class="nota"><th scope="row">Nota</th>${picks.map((p) => `<td${p.tk ? tipAttr(p.tip) : ''}>${p.tk ? p.score + '/100' : '<span class="nil">sem nota</span>'}</td>`).join('')}</tr>`;
  const statRows = named ? named.stats.map(([k], i) => `<tr><th scope="row">${esc(k)}</th>${picks.map((p) => {
    if (!p.tk) return '<td></td>';
    const [pk, v] = p.stats[i];
    return `<td>${esc(v)}${pk !== k ? `<small>${esc(pk.replace(/^.*?(\d+a|desde \S+|início)$/, '$1'))}</small>` : ''}</td>`;
  }).join('')}</tr>`).join('') : '';
  const why = (p) => `<section><h3>${p.tk ? esc(p.tk) + ': porquê' : esc(p.rank + ' · ' + p.catLab)}</h3>${p.tk ? `<ul>${p.motivos.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
<p><b>Atenção:</b> ${esc(p.atencao)}</p>
<p class="n"><b>Com ${p.amountFmt} € novos:</b> ${esc(p.impacto)}</p>
<p class="rtags">${p.tags.map((g) => `<span class="state ${g.tone || 'none'}">${esc(g.t)}</span>`).join(' · ')}</p>` : '<p>Nenhum ETF desta categoria passou os filtros com os dados atuais. Vê a tabela abaixo para os motivos.</p>'}</section>`;
  const compare = `<div class="rcmp"><table class="n"><thead><tr><th scope="col"><span class="vh">Indicador</span></th>${picks.map(colHead).join('')}</tr></thead><tbody>${scoreRow}${statRows}</tbody></table></div>
<div class="rwhy">${picks.map(why).join('')}</div>`;
  const msgs = vm.msgs.map((q) => `<p class="rmsg ${q.tone}">${esc(q.t)}</p>`).join('');
  const upd = `<section class="hcard"><div class="hh"><h2>Atualizar os dados do justETF (opcional)</h2><button type="button" class="btn ghost" id="rcUpd" aria-expanded="${vm.upd}">${vm.upd ? 'Fechar' : 'Abrir'}</button></div>
${vm.upd ? `<p class="hint">O botão de atualizar, ao lado do total, não renova estes dados: os termos do justETF não permitem pedidos automáticos, por isso a página usa dados guardados. Para os renovar: 1) copia o prompt e cola-o no Claude in Chrome; 2) cola aqui o JSON que ele devolver e carrega em Aplicar.</p>
<div class="rbtns"><button type="button" class="btn" id="rcCopy">Copiar prompt para o Claude in Chrome</button><button type="button" class="btn ghost" id="rcShowPrompt" aria-expanded="${!!vm.showPrompt}">${vm.showPrompt ? 'Esconder prompt' : 'Ver prompt'}</button><span role="status" class="rmsg ${vm.copy === 'ko' ? 'bad' : 'ok'}">${vm.copy === 'ok' ? 'Prompt copiado.' : vm.copy === 'ko' ? 'Não deu para copiar: seleciona o texto abaixo.' : ''}</span></div>
${vm.prompt ? `<textarea class="in mono" readonly aria-label="Prompt para o Claude in Chrome" rows="12">${esc(vm.prompt)}</textarea>` : ''}
<label class="fld wide"><span>JSON devolvido pelo Claude in Chrome</span><textarea class="in mono" id="rcJson" rows="6" placeholder="Cola aqui o JSON">${esc(vm.json)}</textarea></label>
<div class="rbtns"><button type="button" class="btn" id="rcApply">Aplicar dados</button>${vm.hasBase && vm.pasted ? '<button type="button" class="btn ghost" id="rcReset">Repor a base guardada</button>' : ''}</div>` : ''}
${msgs}</section>`;
  const intro = `<div class="rhead"><h2>Os 3 melhores ETF para a tua carteira</h2><p>Filtra os ETF pelos teus filtros (página Dados) e escolhe o melhor de cada categoria: base global (ações), diversificar, e diversificar com mais risco. O botão de atualizar, ao lado do total, não renova estes dados: os termos do justETF não permitem pedidos automáticos. Para os renovar, usa a caixa "Atualizar os dados do justETF".</p>${vm.dataLab ? `<span class="state ${vm.dataTone}">${esc(vm.dataLab)}</span> <span class="state none">${vm.nEtf} ETF na base</span>` : ''}</div>`;
  if (vm.falta) {
    el.innerHTML = `<p class="hhead"><span class="state none">indicativo, não é aconselhamento financeiro</span></p>${intro}<p class="hmsg warn">${esc(vm.falta)} <a href="#perfil" data-setup="falta">Completar o perfil</a></p>${upd}`;
    return;
  }
  el.innerHTML = `<p class="hhead"><span class="state none">indicativo, não é aconselhamento financeiro</span></p>
${intro}
${vm.antes ? `<p class="hmsg bad">${esc(vm.antes)}</p>` : ''}
<div class="rmeta"><p class="fine n">${esc(vm.meta)}</p><label class="fld"><span>Montante a simular (€)</span><input class="in n" id="rcAmt" inputmode="decimal" value="${vm.amount}"></label></div>
${compare}
<section class="hcard"><div class="hh"><h2>Top 3 por categoria (${vm.rows.length} ETF)</h2>${vm.terToggle ? `<button type="button" class="btn ghost" id="rcTer" aria-pressed="${vm.terToggle.on}">${esc(vm.terToggle.lab)}</button>` : ''}</div>
<div class="htbl rtbl"><table class="n">${head}<tbody>${vm.rows.map(row).join('')}</tbody></table></div>
<button type="button" class="btn ghost rrest" id="rcRest" aria-expanded="${vm.showRest}">${vm.showRest ? 'Esconder os restantes' : 'Ver os restantes ' + vm.rest.length + ' (referência, excluídos e abaixo do 3.º lugar)'}</button>
${vm.showRest ? `<div class="htbl rtbl"><table class="n">${head}<tbody>${vm.rest.map(row).join('')}</tbody></table></div>` : ''}
<p class="fine">Período: anos usados na nota (5, ou 3 quando algum elegível da categoria só tem 3; nesse caso toda a categoria é comparada a 3 anos, janela que não inclui a queda de 2022). Vol., queda máx. e ret. anual (média anual composta) são desse período. Réplica sintética (swap): antes de comprar, ler no KID o swap, a contraparte e o colateral. EUA: 0% nos índices que excluem os EUA por construção.${vm.terToggle ? ' A exceção de TER só se aplica a diversificar com mais risco.' : ''}</p></section>
<section class="hcard"><div class="hh"><h2>Como a nota é calculada</h2></div>${vm.metodo.map((t) => `<p class="rmet">${esc(t)}</p>`).join('')}</section>
${upd}
<p class="fine">${vm.fonte ? esc(vm.fonte) + ' ' : ''}A nota é um critério de seleção, não uma previsão. Confirmar o KID e a disponibilidade na Trade Republic antes de comprar.</p>`;
}

export function renderRecoEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
