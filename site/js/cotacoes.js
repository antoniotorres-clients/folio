// The closing prices of the American companies of Empresas (only in dev), through dev's own server (worker/dev.js), which
// holds the key and answers only to a login allowed on it: the source allows personal use only. The whole market comes in one
// answer a day, so no request says which company is being studied; the browser keeps the companies of the list and throws the
// rest away. Prices are kept as they were on their day, and the splits apart: a new split never makes a kept price wrong.
import { dt, fmt } from './engine.js';
import { keyOk } from './login.js';

export const COT_KEY = 'money.cotacoes.v1';
export const COT_API = './api/mercado';
export const MESES = 12; // whole months, for the chart
export const PAUSA = 61000; // ms: the free plan takes 5 requests a minute
const RECUOS = 4; // days: how far back to look for an open day when the one asked was a holiday
const SALTO = 1.8; // times, from one month to the next: beyond it, a split that the source does not list is likely

const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const DIA = /^\d{4}-\d{2}-\d{2}$/, YM = /^\d{4}-(0[1-9]|1[0-2])$/, TICKER = /^[A-Z0-9][A-Z0-9.-]{0,9}$/;
const dia = (d) => typeof d === 'string' && DIA.test(d) && !isNaN(Date.parse(d));
const positivo = (x) => typeof x === 'number' && isFinite(x) && x > 0;

// ---------- What this browser keeps ----------
// dia: the last close, { d, p: { ticker: dollars }, falta: [the ones it did not have] }; meses: { 'YYYY-MM': the same, of the
// last open day of that month }; antes: the same, of the open day before the last close; desd: the splits, [[ticker, day, new
// shares for each old one]], read with the last close.
export const VAZIAS = { v: 1, dia: null, antes: null, desd: [], meses: {} };
const fecho = (f) => obj(f) && dia(f.d) && obj(f.p) && Object.entries(f.p).every(([t, p]) => TICKER.test(t) && positivo(p)) && Array.isArray(f.falta) && f.falta.every((t) => typeof t === 'string' && TICKER.test(t));
// What is wrong with what was kept, in words; [] when it is good.
export function checkCot(o) {
  const bem = obj(o) && o.v === 1 && (o.dia === null || fecho(o.dia)) && (!o.antes || (fecho(o.antes) && !!o.dia && o.antes.d < o.dia.d)) && obj(o.meses) && Object.entries(o.meses).every(([m, f]) => YM.test(m) && fecho(f) && f.d.startsWith(m)) && Array.isArray(o.desd) && o.desd.every((x) => Array.isArray(x) && TICKER.test(x[0]) && dia(x[1]) && positivo(x[2]));
  return bem ? [] : ['os preços de fecho das empresas não são válidos'];
}
export function loadCot(store) {
  try { const o = JSON.parse(store.getItem(COT_KEY)); if (o && !checkCot(o).length) return o; } catch { /* nothing kept, or not readable */ }
  return { ...VAZIAS };
}
// False when this browser would not keep it.
export function saveCot(o, store) {
  try { store.setItem(COT_KEY, JSON.stringify(o)); return true; } catch { return false; }
}

// ---------- The days ----------
const mais = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const util = (d) => { while (new Date(d).getUTCDay() % 6 === 0) d = mais(d, -1); return d; };
// The day in New York: the close of a day comes after midnight there.
export const hojeNY = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
export const ultimo = (hoje) => util(mais(hoje, -1)); // the last weekday that is over
const fimDe = (ym) => { const [y, m] = ym.split('-').map(Number); return util(new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)); };
// The months before this one, the newest first: the chart grows from today back.
export const mesesAntes = (hoje) => Array.from({ length: MESES }, (_, i) => new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 2 - i, 1)).toISOString().slice(0, 7));

// Whether a close was read when every company of the list was already in it.
const inteiro = (f, tickers) => !!f && tickers.every((t) => f.p[t] !== undefined || f.falta.includes(t));
// antes came later: what was kept before it has none.
export const falta = (C, hoje, tickers) => ({ dia: !inteiro(C.dia, tickers) || C.dia.d < ultimo(hoje), antes: !inteiro(C.antes, tickers), meses: mesesAntes(hoje).filter((m) => !inteiro(C.meses[m], tickers)) });

// ---------- The answers ----------
const naFonte = (t) => t.replace('-', '.'); // BRK-B in the accounts is BRK.B in the prices
// The close of a day for the companies of the list; null when the market did not open; an error when it is cut short.
export function leDia(j, d, tickers) {
  if (!j || !Array.isArray(j.results) || !j.results.length) { if (j && j.resultsCount === 0) return null; throw new Error('resposta'); }
  const R = new Map(j.results.map((x) => [x.T, x.c])), p = {}, falta = [];
  for (const t of tickers) { const c = R.get(naFonte(t)); if (positivo(c)) p[t] = c; else falta.push(t); }
  if (falta.length > tickers.length / 2) throw new Error('resposta');
  return { d, p, falta };
}
export function leDesd(j, tickers) {
  if (!j || !Array.isArray(j.results) || j.next_url) throw new Error('resposta'); // half a list would leave a split out
  const de = new Map(tickers.map((t) => [naFonte(t), t]));
  return j.results.filter((x) => de.has(x.ticker) && dia(x.execution_date) && positivo(x.split_to / x.split_from)).map((x) => [de.get(x.ticker), x.execution_date, x.split_to / x.split_from]);
}

// ---------- The requests ----------
// Asks for what is missing, one request at a time, and gives each part to guarda(C) as it comes: what is already kept is never
// asked again, so a visit that ends early goes on in the next one. avisa({ feitos, dia }), the months that are there, after the last close (dia: true) and
// after each month. The end: { ok: true } or { ok: false, erro }, with erro 'codigo' (this login has no access), 'config' (the server has no
// key), 'limite', 'rede' or 'fonte'.
export async function pedeCot({ C, key, tickers, hoje, guarda, avisa = () => {}, fetchFn = (...a) => fetch(...a), espera = (ms) => new Promise((ok) => setTimeout(ok, ms)) }) {
  const pede = async (body) => {
    for (let vez = 0; ; vez++) {
      let r, j;
      try {
        r = await fetchFn(COT_API, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
        j = await r.json();
      } catch { throw new Error(r && r.ok ? 'fonte' : 'rede'); }
      if (r.ok) return j;
      if (r.status === 429 && vez === 0) { await espera(PAUSA); continue; }
      throw new Error(['codigo', 'config', 'limite', 'dia'].includes(j && j.erro) ? j.erro : 'fonte');
    }
  };
  // The close of d or, when the market did not open or the source does not have it yet, of the open day before it.
  const fechoDe = async (d, desde = '') => {
    for (let n = 0; n <= RECUOS && d > desde; n++, d = util(mais(d, -1))) {
      let j;
      try { j = await pede({ dia: d }); } catch (e) { if (e.message === 'dia') continue; throw e; }
      const f = leDia(j, d, tickers);
      if (f) return f;
    }
    return null;
  };
  try {
    const f = falta(C, hoje, tickers), ja = inteiro(C.dia, tickers) ? C.dia : null; // the last close of the visit before
    if (f.dia) {
      // Up to the day that is already kept: after a holiday there may be nothing newer.
      const novo = await fechoDe(ultimo(hoje), inteiro(C.dia, tickers) ? C.dia.d : '');
      // The price and the splits are kept together: a price of after a split without that split would be compared wrong.
      if (novo) { const desd = leDesd(await pede({ desdobramentos: true }), tickers); C = { ...C, dia: novo, antes: null, desd }; guarda(C); } else if (!C.dia) throw new Error('fonte');
    }
    avisa({ feitos: MESES - f.meses.length, dia: true });
    // The open day before the last close: the one of the visit before, unless the market opened in between.
    if (!inteiro(C.antes, tickers)) {
      const vespera = util(mais(C.dia.d, -1)), velho = ja && ja.d < C.dia.d ? ja : null;
      const x = velho && velho.d >= vespera ? velho : await fechoDe(vespera, velho ? velho.d : '') || velho;
      if (x) { C = { ...C, antes: x }; guarda(C); avisa({ feitos: MESES - f.meses.length }); }
    }
    for (const [i, m] of f.meses.entries()) {
      const x = await fechoDe(fimDe(m));
      if (!x || !x.d.startsWith(m)) throw new Error('fonte');
      C = { ...C, meses: Object.fromEntries(Object.entries({ ...C.meses, [m]: x }).filter(([k]) => mesesAntes(hoje).includes(k))) };
      guarda(C);
      avisa({ feitos: MESES - f.meses.length + i + 1 });
    }
    return { ok: true };
  } catch (e) { return { ok: false, erro: ['codigo', 'config', 'limite', 'rede'].includes(e.message) ? e.message : 'fonte' }; }
}
// Whether there is something to ask with.
export const temChave = keyOk;

// ---------- In the page ----------
// The last close of a company, in euros at the ECB rate of the accounts: { p, usd, d, auto }. Null for a European one: what trades
// in the US is a certificate, which may be worth more or less than one share.
export function precoAuto(C, c, cambio) {
  const usd = C && C.dia && !c.europa ? C.dia.p[c.t] : undefined;
  return usd && cambio.USD > 0 ? { p: usd / cambio.USD, usd, d: C.dia.d, auto: true } : null;
}
// The ones that change the number of shares: 3 for 2, a whole number, or one for several. The list also has price corrections for
// businesses that were split off (1226 for 1000), which leave the profit per share as it is.
const troca = (r) => { const k = r < 1 ? 1 / Math.round(1 / r) : r < 1.75 ? 1.5 : Math.round(r); return k !== 1 && Math.abs(r / k - 1) < 0.01 ? k : null; };
const dela = (C, t, de, ate) => C.desd.filter(([x, d]) => x === t && d > de && d <= ate).sort((a, b) => a[1].localeCompare(b[1]));
// The accounts per share of today: a split after the last report is not in them yet. The others are given back as they were.
export function comTrocas(B, C) {
  if (!C || !C.dia || !C.desd.length) return B;
  const lista = B.lista.map((c) => {
    const L = c.europa ? [] : dela(C, c.t, c.entregue, C.dia.d).filter((x) => troca(x[2])), k = L.reduce((n, x) => n * troca(x[2]), 1), por = (v) => (v === null || v === undefined ? v : v / k);
    return L.length ? { ...c, lpa: por(c.lpa), lpa0: por(c.lpa0), dps: por(c.dps), acoes: c.acoes ? c.acoes * k : c.acoes, troca: { k, d: L[L.length - 1][1] } } : c;
  });
  return { ...B, lista, E: new Map(lista.map((c) => [c.t, c])) };
}
// How much the price of a company changed since the close f, in %, per share of today; null without one of the two prices, or
// when the accounts show a split in between that the source does not list.
export function variacao(C, c, f) {
  const hoje = C.dia.p[c.t], antes = f && f.p[c.t];
  if (!hoje || !antes || semLista(C, c).some((s) => s.de > f.d && s.de <= C.dia.d)) return null;
  return (hoje / dela(C, c.t, f.d, C.dia.d).reduce((v, x) => v / x[2], antes) - 1) * 100;
}
const semLista = (C, c) => (c.trocas || []).filter((s) => !C.desd.some(([t, d, k]) => t === c.t && d <= s.de && Date.parse(s.de) - Date.parse(d) < 200 * 864e5 && Math.abs(k / s.k - 1) < 0.02));
// The closes of a company, oldest first, all per share of today: { L: [{ d, v }], corte, salto }. corte: the day of the report that
// shows a split the source does not list; the prices before it cannot be compared and are left out. salto: the two days around
// a change too large to be taken for granted.
export function serieDe(C, c) {
  const vazia = { L: [], corte: '', salto: null };
  if (!C || !C.dia || c.europa || !C.dia.p[c.t]) return vazia;
  const fim = C.dia.d, M = Object.values(C.meses).filter((f) => f.p[c.t] && f.d < fim).concat(C.dia).sort((a, b) => a.d.localeCompare(b.d));
  const corte = semLista(C, c).map((s) => s.de).filter((d) => d > M[0].d && d <= fim).sort().pop() || '';
  const L = M.filter((f) => f.d >= corte).map((f) => ({ d: f.d, v: dela(C, c.t, f.d, fim).reduce((v, x) => v / x[2], f.p[c.t]) }));
  const i = L.findIndex((x, n) => n && (x.v / L[n - 1].v > SALTO || L[n - 1].v / x.v > SALTO));
  return { L, corte, salto: i > 0 ? [L[i - 1].d, L[i].d] : null };
}

// What the page says about the prices. e: { fase } or { feitos } while they come, { erro } when they did not (dia:
// the last close did), {} when there is nothing to say; cheio: this browser would not keep them.
export function estadoCot(e, C) {
  const tem = C && C.dia ? dt(C.dia.d) : '';
  if (e.fase === 'demo') return 'Na demonstração não há preços automáticos: a fonte só permite uso pessoal.';
  if (e.fase === 'chave') return 'Para receberes os preços de fecho, sai e entra outra vez.';
  if (e.fase === 'pede') return 'A pedir os últimos preços de fecho.';
  if (e.feitos < MESES) return 'A juntar os preços dos meses anteriores: ' + fmt(e.feitos, 0) + ' de ' + MESES + '. Demora uns minutos e podes continuar a usar a página.';
  if (e.erro === 'codigo') return 'Esta entrada não recebe preços automáticos: a fonte só permite uso pessoal.';
  if (e.erro === 'config') return '';
  if (e.erro) return tem ? (e.dia ? 'Faltam preços de meses anteriores: a página volta a pedi-los quando a abrires.' : 'Os preços novos não chegaram: ficam os de ' + tem + '.') : 'Os preços de fecho não chegaram. Escreve um, ou volta a abrir a página mais tarde.';
  return e.cheio ? 'Este navegador não deixou guardar os preços: valem só para esta visita.' : '';
}
