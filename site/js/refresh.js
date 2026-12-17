// The refresh button (the icon beside the total, "Atualizar agora" in Dados): today's price of each position, the
// monthly closes Evolução still needs (about a year back), the ECB deposit rate and the month's returns and risk of
// the ETF base of Recomendações, through the page's own Worker (worker/site.js), which holds the keys and answers only
// to the refresh code. The browser talks to its own address only, and sends ISINs and tickers, never units or
// amounts. What comes back stays in this browser: the prices in the portfolio (store.js); the tickers, the monthly
// closes, the ECB rate and the time of the last refresh in MKT_KEY (in the backup, so the history of closes grows
// past the free plan's year); the ETF base with the reference data (refdata.js); the refresh code apart, in
// TOKEN_KEY (never in the backup, like the login). The movements (CSV) are not refreshed: Trade Republic has no API
// for them. The costs and fichas of the ETF base come only with the reference file (tools/etf-base.mjs). Pure
// functions, the request, and the drawing of the report.
import { dt, fmt, days, addM } from './engine.js';
import { unitsAt } from './evolucao.js';

export const MKT_KEY = 'money.mkt.v1';
export const TOKEN_KEY = 'money.token.v1';
export const API = './api/atualizar';
// A quote that moves more than this from a price of the last 30 days is more likely a wrong listing than the market.
export const JUMP = 0.3;
// The monthly closes asked in one refresh: at most this many ETFs, the oldest month at most this many months back
// (EODHD's free plan goes about a year back). The Worker holds the same limits.
export const MAX_HIST = 10, HIST_MONTHS = 12;

const VENUE = { XETRA: 'Xetra', F: 'Frankfurt', AS: 'Euronext Amesterdão', PA: 'Euronext Paris', MI: 'Borsa Italiana', BE: 'Berlim', STU: 'Estugarda', DU: 'Düsseldorf', MU: 'Munique', HM: 'Hamburgo', HA: 'Hanôver', BR: 'Euronext Bruxelas' };
export const venue = (c) => VENUE[c] || String(c || '');
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const TICKER = /^[A-Z0-9][A-Z0-9-]{0,11}\.[A-Z]{1,6}$/;
const iso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
const pct = (v) => fmt(v, 2) + '%';

// ---------- What this browser keeps ----------
// fechos: { ISIN: { 'YYYY-MM': close of the month } }; pedidos: { ISIN: 'YYYY-MM' }, the month in which its closes
// last came, so that an ETF is asked at most once a month.
export const EMPTY = { v: 1, tickers: {}, fechos: {}, pedidos: {}, bce: null, ultima: null };

// The problems of a kept MKT_KEY part, in words; an empty list means it can be used (also for a restored backup).
export function checkMkt(o) {
  if (!o || typeof o !== 'object' || o.v !== 1) return ['Os dados de mercado não são válidos.'];
  const out = [];
  const t = o.tickers;
  if (t !== undefined && (!t || typeof t !== 'object' || !Object.entries(t).every(([k, v]) => ISIN.test(k) && typeof v === 'string' && TICKER.test(v)))) out.push('Dados de mercado: os tickers não são válidos.');
  const f = o.fechos;
  if (f !== undefined && (!f || typeof f !== 'object' || !Object.entries(f).every(([k, v]) => ISIN.test(k) && v && typeof v === 'object' && Object.entries(v).every(([m, c]) => YM.test(m) && typeof c === 'number' && isFinite(c) && c > 0)))) out.push('Dados de mercado: os fechos mensais não são válidos.');
  const pd = o.pedidos;
  if (pd !== undefined && (!pd || typeof pd !== 'object' || !Object.entries(pd).every(([k, v]) => ISIN.test(k) && typeof v === 'string' && YM.test(v)))) out.push('Dados de mercado: os meses pedidos não são válidos.');
  if (o.bce != null && !(typeof o.bce.taxa === 'number' && isFinite(o.bce.taxa) && iso(o.bce.data))) out.push('Dados de mercado: a taxa do BCE não é válida.');
  if (o.ultima != null && !(typeof o.ultima === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(o.ultima))) out.push('Dados de mercado: a hora da última atualização não é válida.');
  return out;
}
export function loadMkt(store) {
  try { const o = JSON.parse(store.getItem(MKT_KEY) || 'null'); return o && !checkMkt(o).length ? { ...EMPTY, ...o } : { ...EMPTY }; } catch { return { ...EMPTY }; }
}
export function saveMkt(o, store) {
  try { store.setItem(MKT_KEY, JSON.stringify({ ...o, v: 1 })); return true; } catch { return false; }
}

// The refresh code, as the owner set it in the Worker's secret FOLIO_TOKEN (tools/refresh-token.mjs makes one).
export const tokenOk = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(t);
export function loadToken(store) {
  try { const t = store.getItem(TOKEN_KEY); return tokenOk(t) ? t : ''; } catch { return ''; }
}
export function saveToken(t, store) {
  try { store.setItem(TOKEN_KEY, t); return true; } catch { return false; }
}
export function clearToken(store) {
  try { store.removeItem(TOKEN_KEY); } catch { /* nothing kept */ }
}

// ---------- Times ----------
// Lisbon's date (YYYY-MM-DD) and time (HH:MM) of a Unix time in seconds.
export function lisbon(ts) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` };
}
// "hoje às 14:32", "ontem às 18:05", "a 12/12/2026 às 09:10".
export function whenTxt(d, h, today) {
  const n = days(d, today);
  return (n === 0 ? 'hoje' : n === 1 ? 'ontem' : 'a ' + dt(d)) + ' às ' + h;
}
// The state of the refresh, in the name and tip of the button beside the total.
export function whenLab({ demo, token, mkt, now }) {
  if (demo) return 'Na demonstração os preços são inventados e não se atualizam.';
  if (!token) return 'Falta o código de atualização, em Definições.';
  if (!mkt.ultima) return 'Ainda não atualizado neste navegador.';
  const n = lisbon(now / 1000), u = lisbon(Date.parse(mkt.ultima) / 1000);
  return 'Última atualização: ' + whenTxt(u.d, u.h, n.d);
}

// ---------- The request ----------
// The monthly closes Evolução still needs: for each ETF held at the end of a whole month of the last HIST_MONTHS
// without its close, the oldest such month. An ETF whose closes already came this month is not asked again (a month
// EODHD has no close for would otherwise be asked on every click). { ISIN: 'YYYY-MM' }, at most MAX_HIST.
export function histAsk(txs, mkt, today) {
  const cur = today.slice(0, 7), out = {};
  const f = mkt.fechos || {}, pd = mkt.pedidos || {};
  for (let k = HIST_MONTHS; k >= 1; k--) {
    const ym = addM(cur + '-01', -k).slice(0, 7);
    for (const [isin, u] of Object.entries(unitsAt(txs, lastDay(ym)))) {
      if (u <= 1e-9 || !ISIN.test(isin) || out[isin] || pd[isin] === cur || (f[isin] && f[isin][ym] > 0)) continue;
      if (Object.keys(out).length < MAX_HIST) out[isin] = ym;
    }
  }
  return out;
}

// The ETF base of Recomendações, when Folio built it (tools/etf-base.mjs): { ISIN: Alpha Vantage symbol } of its
// ETFs, for the Worker's scheduled task, which computes their returns and risk after the end of each month. Public
// identifiers of the base, not of the portfolio. A justETF base sends nothing.
export const MAX_ETFS = 60;
export function etfAsk(raw) {
  const out = {};
  if (!raw || raw.metodo !== 'folio' || !Array.isArray(raw.etfs)) return out;
  for (const e of raw.etfs) {
    if (Object.keys(out).length >= MAX_ETFS) break;
    if (e && ISIN.test(e.isin) && typeof e.simbolo === 'string' && TICKER.test(e.simbolo)) out[e.isin] = e.simbolo;
  }
  return out;
}

// What is sent: the ISINs held, the tickers already known, per ETF the oldest month of close missing, and the ETFs of
// the base with their symbols. Nothing else.
export function askBody(isins, mkt, hist = {}, etfs = {}) {
  const list = [...new Set(isins)].filter((x) => ISIN.test(x));
  const h = {};
  Object.entries(hist).forEach(([i, m]) => { if (ISIN.test(i) && YM.test(m)) h[i] = m; });
  const tickers = {};
  [...list, ...Object.keys(h)].forEach((i) => { if (mkt.tickers && mkt.tickers[i]) tickers[i] = mkt.tickers[i]; });
  const e = {};
  Object.entries(etfs).forEach(([i, s]) => { if (ISIN.test(i) && typeof s === 'string' && TICKER.test(s) && Object.keys(e).length < MAX_ETFS) e[i] = s; });
  return { isins: list, tickers, ...(Object.keys(h).length ? { hist: h } : {}), ...(Object.keys(e).length ? { etfs: e } : {}) };
}

// { ok: true, ans } or { ok: false, status (0 without a connection), erro }.
export async function ask(body, token, fetchFn = fetch) {
  let r;
  try {
    r = await fetchFn(API, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  } catch { return { ok: false, status: 0 }; }
  let o = null;
  try { o = await r.json(); } catch { /* not the Worker */ }
  if (r.ok && o && o.ok) return { ok: true, ans: o };
  return { ok: false, status: r.status, erro: o && o.erro };
}

// ---------- The answer ----------
// The quotes applied to the portfolio. A quote replaces the price in use unless it is older than it, or unless it
// jumps more than JUMP from a price of the last 30 days. Returns the new portfolio and, per ISIN, what happened.
export function applyQuotes(M, ans, isins) {
  const precos = { ...(M.precos || {}) }, res = {};
  for (const isin of isins) {
    const q = (ans.precos || {})[isin];
    if (!q) { res[isin] = { why: (ans.falhas || {})[isin] || 'sem cotação' }; continue; }
    const { d, h } = lisbon(q.ts), old = precos[isin];
    if (old && iso(old.d) && old.d > d) { res[isin] = { why: 'mais antiga' }; continue; }
    if (old && old.p > 0 && iso(old.d) && days(old.d, d) <= 30 && Math.abs(q.p / old.p - 1) > JUMP) {
      res[isin] = { why: 'salto', pct: Math.round(Math.abs(q.p / old.p - 1) * 100) };
      continue;
    }
    precos[isin] = { p: q.p, d, h, src: 'EODHD, ' + venue(q.bolsa) };
    res[isin] = { ok: true, d, h, bolsa: q.bolsa };
  }
  return { M: { ...M, precos }, res };
}

// What is kept after an answer: the tickers found, the monthly closes merged with those kept (a close that came wins)
// and the month they came in, the rate (or the one before), the time.
export function nextMkt(mkt, ans, nowIso, today = nowIso.slice(0, 10)) {
  const fechos = { ...(mkt.fechos || {}) }, pedidos = { ...(mkt.pedidos || {}) };
  for (const [isin, ms] of Object.entries(ans.fechos || {})) {
    if (!ISIN.test(isin) || !ms || typeof ms !== 'object') continue;
    const ok = Object.entries(ms).filter(([m, c]) => YM.test(m) && typeof c === 'number' && isFinite(c) && c > 0);
    fechos[isin] = { ...(fechos[isin] || {}), ...Object.fromEntries(ok) };
    pedidos[isin] = today.slice(0, 7);
  }
  return { ...mkt, v: 1, tickers: { ...(mkt.tickers || {}), ...(ans.tickers || {}) }, fechos, pedidos, bce: ans.bce || mkt.bce || null, ultima: nowIso };
}

// The base with the figures of the last whole month the Worker computed, or null when it brings nothing newer than
// the base's. An ETF the month did not bring (no symbol, an error, closes that stop earlier) keeps its figures, with
// their own date in its tip. { base, n (ETFs renewed), total, ref, fora: [{ tk, why }] }.
const CAMPOS = ['ret_1a', 'ret_3a', 'ret_5a', 'ret_2022', 'vol_1a', 'vol_3a', 'vol_5a', 'mdd_3a', 'mdd_5a', 'mdd_max'];
const ETF_WHY = { 'símbolo desconhecido': 'a Alpha Vantage não conhece o símbolo', 'resposta sem fechos': 'a Alpha Vantage não deu fechos', 'sem fechos do mês': 'os fechos param antes do fim do mês' };
export function mergeEtf(raw, etf) {
  if (!raw || raw.metodo !== 'folio' || !Array.isArray(raw.etfs) || !etf || !etf.completo || !iso(etf.ref)) return null;
  if (iso(raw.data_ref) && etf.ref <= raw.data_ref) return null;
  const m = etf.m || {}, falhas = etf.falhas || {}, fora = [];
  const etfs = raw.etfs.map((e) => {
    const x = e && m[e.isin];
    if (!x || x.data_ref !== etf.ref) {
      const why = !e || !e.simbolo ? 'sem símbolo' : x && iso(x.data_ref) ? 'os fechos param a ' + dt(x.data_ref) : ETF_WHY[falhas[e.isin]] || String(falhas[e.isin] || 'sem números').slice(0, 80);
      fora.push({ tk: String((e && (e.ticker || e.isin)) || '?'), why });
      return e;
    }
    const o = { ...e };
    for (const k of CAMPOS) o[k] = typeof x[k] === 'number' && isFinite(x[k]) ? x[k] : null;
    if (iso(x.desde)) o.desde = x.desde;
    o.fontes = { ...(e.fontes && typeof e.fontes === 'object' ? e.fontes : {}), risco: 'Folio, fechos semanais da Alpha Vantage até ' + dt(etf.ref) };
    return o;
  });
  const n = raw.etfs.length - fora.length;
  if (!n) return null;
  const base = { ...raw, data: iso(etf.calc) ? etf.calc : raw.data, data_ref: etf.ref, etfs };
  delete base.hora;
  return { base, n, total: raw.etfs.length, ref: etf.ref, fora };
}

// The row of Recomendações in the report. e: { reco (date of the base, or null), folio (built by Folio), sent (its
// list went with the request), ans (the Worker's part), mg (mergeEtf), kept (the new base was kept), dataRef }.
function recoRow(e) {
  const k = 'Recomendações', a = e.ans, dados = '<a href="#dados">Dados</a>';
  const was = iso(e.reco) ? `Base de ETF de ${esc(dt(e.reco))}. ` : '';
  if (!iso(e.reco)) return { k, st: 'sem base', tone: 'none', html: `Sem base de ETF neste navegador: chega no ficheiro de dados de referência, que se importa em ${dados}.` };
  if (!e.folio) return { k, st: 'manual', tone: 'none', html: was + `Esta base não se renova com este botão. A base do Folio, que chega no ficheiro de dados de referência (em ${dados}), renova sozinha os retornos e o risco depois do fecho de cada mês.` };
  if (!e.sent) return { k, st: 'manual', tone: 'none', html: was + 'Esta base não tem os símbolos dos ETF e não se renova sozinha: refá-la com a ferramenta da base (<code>tools/etf-base.mjs</code>).' };
  if (!a) return { k, st: 'sem resposta', tone: 'warn', html: was + 'O servidor ainda não renova a base: falta colar o Worker novo (<code>worker/site.js</code>) no Cloudflare.' };
  if (a.config) return { k, st: 'por configurar', tone: 'warn', html: was + 'O servidor ainda não renova a base: faltam-lhe a chave da Alpha Vantage, o armazenamento ou a tarefa agendada (no Worker: o segredo com a chave da Alpha Vantage, a ligação FOLIO_KV e o Cron Trigger; ver o README).' };
  if (a.erro) return { k, st: 'sem resposta', tone: 'warn', html: was + 'O armazenamento do servidor não respondeu: fica a base que tens. Tenta mais tarde.' };
  if (e.mg) {
    const g = e.mg;
    let h = `<b>Retornos e risco até ${esc(dt(g.ref))}</b>, o fecho do mês, calculados pelo Folio com os fechos semanais da Alpha Vantage: ${g.n} de ${g.total} ETF.`;
    g.fora.forEach((f) => { h += ` <b>${esc(f.tk)}</b>: ${esc(f.why)}; ficam os números anteriores.`; });
    if (!e.kept) h += ' Não ficou guardada neste navegador: vale só para esta visita.';
    return { k, st: 'renovada', tone: g.fora.length || !e.kept ? 'warn' : 'ok', html: h + ` Custos e fichas mudam pouco e chegam no ficheiro de dados de referência (em ${dados}).` };
  }
  if (!a.completo) return { k, st: a.feitos + ' de ' + a.total, tone: 'none', html: was + `Os números do último fecho de mês calculam-se no servidor, um ETF por hora: ${esc(a.feitos)} de ${esc(a.total)} prontos. Entram aqui quando estiverem todos.` };
  return { k, st: 'em dia', tone: 'ok', html: (iso(e.dataRef) ? `Retornos e risco até ${esc(dt(e.dataRef))}, o último fecho de mês. ` : was) + 'Renovam-se sozinhos depois do fecho de cada mês.' };
}

function whyTxt(r) {
  const w = r.why || '';
  if (w === 'salto') return 'a cotação está ' + r.pct + '% longe do preço anterior e não foi aplicada: confirma o preço em Dados';
  if (w === 'mais antiga') return 'a cotação é mais antiga do que o preço em uso';
  if (w === 'sem cotação em euros') return 'sem cotação em euros numa bolsa conhecida';
  if (w === 'sem cotação') return 'sem cotação hoje';
  if (w === 'sem fechos') return 'o EODHD não tem fechos mensais desses meses';
  const st = /EODHD respondeu (\d+)/.exec(w);
  if (st && st[1] === '401') return 'o EODHD recusou a chave do servidor';
  if (st && (st[1] === '402' || st[1] === '429')) return 'o EODHD recusou: o limite diário do plano gratuito pode ter acabado';
  return w || 'sem cotação';
}

// The report after a refresh. ctx: { isins, res, ans, tk(isin), old(isin) -> { p, d } | undefined, conta (gross %, or
// undefined), ref (last movement), reco (date of the ETF base, or null), etf (see recoRow), today, h (time of the
// refresh) }.
export function reportVM(ctx) {
  const { isins, res, ans, tk, old, conta, ref, reco, etf = {}, today, h, hist = {} } = ctx;
  const rows = [];
  const ok = isins.filter((i) => res[i] && res[i].ok), bad = isins.filter((i) => !(res[i] && res[i].ok));
  let pt = '';
  if (ok.length) {
    const vs = [...new Set(ok.map((i) => venue(res[i].bolsa)))];
    const first = ok.map((i) => res[i]).sort((a, b) => (a.d + a.h < b.d + b.h ? -1 : 1))[0];
    pt += `<b>${esc(joinE(vs))} ${esc(whenTxt(first.d, first.h, today).replace(/^hoje /, ''))}</b>, com 15 a 20 min de atraso, pelo EODHD.`;
  }
  bad.forEach((i) => {
    const o = old(i);
    pt += ` <b>${esc(tk(i))}</b>: ${esc(whyTxt(res[i] || {}))}${o && iso(o.d) ? '; fica o preço de ' + esc(dt(o.d)) : ''}.`;
  });
  if (ok.length) pt += ' A app da Trade Republic usa a LS Exchange: pode haver diferenças de cêntimos.';
  rows.push({ k: 'Preços', st: ok.length + ' de ' + isins.length, tone: !bad.length ? 'ok' : ok.length ? 'warn' : 'bad', html: pt.trim() });

  // The monthly closes, when some were asked.
  const hk = Object.keys(hist);
  if (hk.length && !ans.fechos) {
    // A Worker from before the monthly closes answers without them.
    rows.push({ k: 'Fechos mensais', st: 'sem fechos', tone: 'bad', html: 'O servidor ainda não traz fechos mensais: falta colar o Worker novo (<code>worker/site.js</code>) no Cloudflare. A <a href="#evolucao">Evolução</a> fica ao custo até lá.' });
  } else if (hk.length) {
    const got = hk.filter((i) => ans.fechos && ans.fechos[i] && Object.keys(ans.fechos[i]).length);
    const n = got.reduce((a, i) => a + Object.keys(ans.fechos[i]).length, 0);
    let ht = got.length ? `<b>${n} ${n === 1 ? 'fecho' : 'fechos'}</b> de ${esc(joinE(got.map(tk)))}, pelo EODHD: a <a href="#evolucao">Evolução</a> mostra esses meses a valor de mercado.` : '';
    hk.filter((i) => !got.includes(i)).forEach((i) => { ht += ` <b>${esc(tk(i))}</b>: ${esc(whyTxt({ why: (ans.fechosFalhas || {})[i] || 'sem fechos' }))}.`; });
    rows.push({ k: 'Fechos mensais', st: got.length + ' de ' + hk.length, tone: got.length === hk.length ? 'ok' : got.length ? 'warn' : 'bad', html: ht.trim() });
  }

  const b = ans.bce;
  if (b) {
    const has = typeof conta === 'number' && isFinite(conta), same = has && Math.abs(conta - b.taxa) < 0.005;
    rows.push({ k: 'Taxa do BCE', st: !has ? 'sem taxa tua' : same ? 'igual à tua' : 'diferente', tone: !has ? 'none' : same ? 'ok' : 'warn',
      html: `<b>${esc(pct(b.taxa))}</b> a ${esc(dt(b.data))} (taxa de depósito do BCE). ${has ? 'A taxa da tua conta em Dados é ' + esc(pct(conta)) + '.' : 'Ainda não tens a taxa da tua conta em Dados.'}${same ? '' : ' <a href="#dados">Ver em Dados</a>'}` });
  } else rows.push({ k: 'Taxa do BCE', st: 'sem resposta', tone: 'bad', html: esc('O BCE não respondeu (' + (ans.bceErro || 'sem detalhe') + '). Tenta mais tarde.') });

  const n = iso(ref) ? days(ref, today) : null;
  rows.push({ k: 'Movimentos', st: 'manual', tone: 'none', html: (iso(ref) ? `CSV até ${esc(dt(ref))} (${n === 0 ? 'de hoje' : 'há ' + n + (n === 1 ? ' dia' : ' dias')}). ` : '') + 'Os movimentos só entram importando o CSV em <a href="#dados">Dados</a>: a Trade Republic não tem uma API para isto.' });
  rows.push(recoRow({ ...etf, reco }));

  const avisos = rows.filter((r) => r.tone === 'warn' || r.tone === 'bad').length;
  return {
    title: 'Atualizado hoje às ' + h,
    tone: !ok.length ? 'bad' : avisos ? 'warn' : 'ok',
    chip: !ok.length ? 'nenhum preço novo' : avisos ? avisos + (avisos === 1 ? ' aviso' : ' avisos') : 'tudo o que dá para atualizar',
    rows,
    foot: 'Um novo clique nos próximos 15 minutos não gasta pedidos ao EODHD (o plano gratuito dá 20 por dia). Os fechos mensais pedem-se uma vez por mês e por ETF.',
  };
}

// The report when nothing could be asked or the server refused. Nothing changed.
export function failVM(r, h) {
  const s = r.status;
  const html = r.noToken ? 'Falta o código de atualização: escreve-o em <a href="#definicoes">Definições</a>.'
    : s === 0 ? 'Sem ligação ao servidor da página. Tenta outra vez daqui a pouco.'
    : s === 401 ? 'O código de atualização não confere com o do servidor. Vê-o em <a href="#definicoes">Definições</a>.'
    : s === 404 ? 'Esta morada não tem o servidor de atualização (por exemplo, uma cópia local ou o endereço do GitHub Pages). Abre a página em antoniotorres.eu/folio.'
    : s === 503 ? 'O servidor ainda não tem a chave do EODHD ou o código de atualização (os segredos EODHD_KEY e FOLIO_TOKEN do Worker).'
    : 'O servidor respondeu ' + esc(s) + '.';
  return { title: 'A atualização não correu' + (h ? ' (' + h + ')' : ''), tone: 'bad', chip: 'nada mudou', rows: [{ k: 'Motivo', st: r.noToken ? 'sem código' : s ? 'erro ' + s : 'sem ligação', tone: 'bad', html }], foot: '' };
}

export function renderReport(vm) {
  return `<div class="sh"><h2 tabindex="-1">${esc(vm.title)}</h2><span class="state ${vm.tone}">${esc(vm.chip)}</span><button class="textbtn" type="button" data-act="repClose">Fechar</button></div>
    <dl>${vm.rows.map((r) => `<dt>${esc(r.k)}<span class="state ${r.tone}">${esc(r.st)}</span></dt><dd>${r.html}</dd>`).join('')}</dl>
    ${vm.foot ? `<p class="foot">${esc(vm.foot)}</p>` : ''}`;
}
