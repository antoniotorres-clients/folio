// The refresh button (the icon beside the total, "Atualizar agora" in Dados): today's price of each position, the
// monthly closes Evolução still needs (about a year back) and the ECB deposit rate, through the page's own Worker
// (worker/site.js), which holds the EODHD key and answers only to the refresh code. The browser talks to its own
// address only, and sends ISINs and tickers, never units or amounts. What comes back stays in this browser: the
// prices in the portfolio (store.js); the tickers, the monthly closes, the ECB rate and the time of the last refresh
// in MKT_KEY (in the backup, so the history of closes grows past the free plan's year); the refresh code apart, in TOKEN_KEY (never in the backup, like the login). The movements (CSV) and the ETF
// base of Recomendações are not refreshed: Trade Republic has no API for the movements, and the ETF base is built
// apart, once a month, by tools/etf-base.mjs. Pure functions, the request, and the drawing of the report.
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

// What is sent: the ISINs held, the tickers already known and, per ETF, the oldest month of close missing. Nothing
// else.
export function askBody(isins, mkt, hist = {}) {
  const list = [...new Set(isins)].filter((x) => ISIN.test(x));
  const h = {};
  Object.entries(hist).forEach(([i, m]) => { if (ISIN.test(i) && YM.test(m)) h[i] = m; });
  const tickers = {};
  [...list, ...Object.keys(h)].forEach((i) => { if (mkt.tickers && mkt.tickers[i]) tickers[i] = mkt.tickers[i]; });
  return Object.keys(h).length ? { isins: list, tickers, hist: h } : { isins: list, tickers };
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
// undefined), ref (last movement), reco (date of the ETF base, or null), today, h (time of the refresh) }.
export function reportVM(ctx) {
  const { isins, res, ans, tk, old, conta, ref, reco, today, h, hist = {} } = ctx;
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
  rows.push({ k: 'Recomendações', st: 'manual', tone: 'none', html: (iso(reco) ? `Base de ETF de ${esc(dt(reco))}. ` : 'Sem base de ETF neste navegador. ') + 'Não se renova com este botão: refaz-se uma vez por mês, depois do fecho do mês, e chega no ficheiro de dados de referência, que se importa em <a href="#dados">Dados</a>.' });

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
