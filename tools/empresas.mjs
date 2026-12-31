// The accounts for the page Empresas: the largest companies listed in the US, and some European ones that file there too.
// Official figures only (SEC, no key), read by tools/contas.mjs. The file holds nothing about the user and is not kept in
// the repository: whoever serves the page makes it again.
//   node tools/empresas.mjs [--n 500] [--saida site/empresas.json] [--senao URL]
// --senao: the address of the file already published, for when the SEC does not answer: a publication goes on with those
// accounts, and stops only if they are there and cannot be read. SEC_AGENT: how the SEC asks a program to say who it is, a name and an address.
// One request a company for the accounts and one for its name and symbol, 8 a second at most (the SEC allows 10).
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { contas } from './contas.mjs';
import { setor } from './setores.mjs';

const SEC = 'https://data.sec.gov/', BCE = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
// SAP, ASML, Novo Nordisk, Shell, TotalEnergies, AstraZeneca, Novartis, Unilever, Santander, BBVA, ING, Sanofi, BP, HSBC,
// Ferrari, Stellantis, GSK, AB InBev: annual accounts only.
export const EUROPA = [1000184, 937966, 353278, 1306965, 879764, 901832, 1114448, 217410, 891478, 842180, 1039765, 1121404, 313807, 1089113, 1648416, 1605484, 1131399, 1668717];
// The names people use, where the official one is another or does not come out right by rule.
const NOMES = {
  AIG: 'AIG', AMZN: 'Amazon', ASML: 'ASML', BBVA: 'BBVA', BP: 'BP', BUD: 'AB InBev', CASY: 'Casey’s', DHI: 'D.R. Horton', DPZ: 'Domino’s Pizza', EL: 'Estée Lauder', F: 'Ford', GE: 'GE Aerospace',
  GOOG: 'Alphabet (Google)', GOOGL: 'Alphabet (Google)', GSK: 'GSK', HSBC: 'HSBC', IBM: 'IBM', ING: 'ING', JPM: 'JPMorgan Chase', KO: 'Coca-Cola', LOW: 'Lowe’s', MCD: 'McDonald’s', MCO: 'Moody’s',
  META: 'Meta (Facebook)', MRSH: 'Marsh McLennan', NVO: 'Novo Nordisk', ORLY: 'O’Reilly Automotive', SAN: 'Santander', SAP: 'SAP', SCHW: 'Charles Schwab', T: 'AT&T', TROW: 'T. Rowe Price', TTE: 'TotalEnergies', USB: 'US Bancorp', WRB: 'W.R. Berkley',
};
// Initials with a vowel in them; those without any (CVS, KKR, 3M) are told by that.
const SIGLAS = new Set(['CBRE', 'CME', 'DTE', 'EOG', 'EQT', 'KLA', 'MSCI', 'QXO', 'SBA', 'TKO', 'US', 'USA', 'WEC', 'XPO']);
// What trades in the US is a certificate of several shares, and the accounts are per share: BeOne (13; its half-year profit per
// certificate is 13 times the one the SEC keeps). The figures go per certificate, to be read beside the price.
const CERTIFICADO = { ONC: 13 };
export function porCertificado(c, t) {
  const n = CERTIFICADO[t], x = (v, k) => (v === null ? null : Number((v * k).toPrecision(7)));
  return n ? { ...c, lpa: x(c.lpa, n), lpa0: x(c.lpa0, n), dps: x(c.dps, n), acoes: x(c.acoes, 1 / n), certificado: n } : c;
}
const MIN = 0.9; // of the companies asked for: with fewer, the file that exists is better than a new one

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (cik) => String(cik).padStart(10, '0');

// "MCDONALDS CORP" is "Mcdonalds", "Apple Inc." is "Apple", "DEERE & CO" is "Deere": without the legal form, the state
// after a bar and the capitals.
export function nomeCurto(nome, t = '') {
  if (NOMES[t]) return NOMES[t];
  let s = String(nome).replace(/\s*[\\/].*$/, '').replace(/\s+/g, ' ').trim(), antes;
  do { antes = s; s = s.replace(/^the /i, '').replace(/[\s,]+(?:&\s*)?(?:inc|incorporated|corp|corporation|co|company|companies|plc|ltd|limited|llc|l\.?p|n\.?v|s\.?a|a\/?s|ag|se|holdings?|group|the|\(the\)|new)\.?$/i, '').trim(); } while (s !== antes);
  if (!s) return String(nome).trim();
  if (/[a-z]/.test(s)) return s;
  return s.replace(/[A-Z0-9]+/g, (w) => (SIGLAS.has(w) || (!/[AEIOUY]/.test(w) && !/^(DR|JR|ST|MT)$/.test(w)) ? w : w[0] + w.slice(1).toLowerCase()));
}

// The quarters whose first page may have the value of the shares in public hands, from the newest.
export function trimestres(hoje, n = 7) {
  const d = new Date(hoje), L = []; let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3);
  for (; L.length < n; q--) { if (q < 1) { q = 4; y--; } L.push(`CY${y}Q${q}I`); }
  return L;
}

// The largest by the value of their shares in public hands, which each one declares once a year.
export function maiores(frames) {
  const m = new Map();
  for (const f of frames) for (const x of (f && f.data) || []) if (x.val > 0 && !m.has(x.cik)) m.set(x.cik, x.val);
  return [...m].sort((a, b) => b[1] - a[1]).map(([cik, val]) => ({ cik, val }));
}
// A trust that holds gold or bitcoin has no sales. A small company whose value was written a thousand times too large has
// one far beyond its sales (over 100 times; the highest true one is near 40).
export const cabe = (c, valor) => c !== null && c.vendas > 0 && !(valor / 1e6 > 100 * c.vendas);
// Banks, insurers and brokers: the money of their customers goes through the accounts, so free cash and debt do not read as
// in the others. By the SEC's activity codes, without health plans and insurance agents, which only sell a service.
export const financeira = (sic) => sic >= 6000 && sic < 6500 && ![6324, 6411].includes(sic);

// The days on which the company told its results, oldest first, from its list of filings: for each quarterly or annual
// report, the last notice of results (8-K, item 2.02) after the end of the period; an earlier one is often a warning and not
// the results. Without a notice, the day of the report. A notice whose report is still to come counts when it falls near the
// day of the year before. The European ones only mark the annual report (20-F). The page works out the next one from these.
export const MAIS_52 = 364; // days: the same weekday a year later
const dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
export function anuncios(f, europa = false, n = 6) {
  const L = ((f && f.form) || []).map((form, i) => ({ form, dia: f.filingDate[i], ate: f.reportDate[i], itens: f.items[i] || '' })), de = (...t) => L.filter((x) => t.includes(x.form)).sort((a, b) => (a.dia < b.dia ? -1 : 1));
  if (europa) return [...new Set(de('20-F').map((x) => x.dia))].slice(-n);
  const avisos = de('8-K').filter((x) => x.itens.split(',').includes('2.02')).map((x) => x.dia), rel = de('10-Q', '10-K');
  const D = [...new Set(rel.map((r) => avisos.filter((a) => a > r.ate && a <= r.dia).pop() || r.dia))], ultimo = rel.length ? rel[rel.length - 1].dia : '';
  const novo = avisos.filter((a) => a > ultimo && D.some((d) => Math.abs(dias(d, a) - MAIS_52) <= 14)).pop();
  return (novo && !D.includes(novo) ? [...D, novo] : D).slice(-n);
}

// Whether the company left the stock exchange: it ended its registration (form 15) and filed nothing since. One that ends it
// for a single class of its shares goes on filing.
export function saiu(f) {
  const L = ((f && f.form) || []).map((form, i) => ({ form, dia: f.filingDate[i] })), fim = L.filter((x) => /^15-12/.test(x.form)).map((x) => x.dia).sort().pop();
  return !!fim && !L.some((x) => /^(10-K|10-Q|20-F|8-K|6-K|4)(\/A)?$/.test(x.form) && x.dia > fim);
}

export function cambios(xml, moedas) {
  const d = (xml.match(/time='(\d{4}-\d{2}-\d{2})'/) || [])[1];
  if (!d) throw new Error('the ECB rates changed shape');
  return { d, ...Object.fromEntries(moedas.map((k) => { const r = k === 'EUR' ? 1 : Number((xml.match(new RegExp(`currency='${k}' rate='([\\d.]+)'`)) || [])[1]); if (!(r > 0)) throw new Error('no ECB rate for ' + k); return [k, r]; })) };
}

// get(url): the text of an answer, or null when there is nothing at that address.
export async function base({ get, hoje, n = 500, log = () => {} }) {
  const lista = maiores(await Promise.all(trimestres(hoje).map(async (q) => JSON.parse(await get(`${SEC}api/xbrl/frames/dei/EntityPublicFloat/USD/${q}.json`) || 'null'))));
  if (lista.length < n) throw new Error('the list of the largest companies came with ' + lista.length);
  // A tenth more than asked, for those that do not belong.
  const quer = lista.slice(0, Math.ceil(n * 1.1)).concat(EUROPA.map((cik) => ({ cik, val: 0, europa: true }))), feitas = new Array(quer.length).fill(null), falhas = [];
  let at = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (at < quer.length) {
      const i = at++, { cik, val, europa } = quer[i];
      try {
        const facts = await get(`${SEC}api/xbrl/companyfacts/CIK${pad(cik)}.json`), c = facts && contas(JSON.parse(facts));
        if (!c || !(europa || cabe(c, val))) continue; // a European bank may give no total of sales
        const s = JSON.parse(await get(`${SEC}submissions/CIK${pad(cik)}.json`) || '{}'), t = (s.tickers || [])[0];
        if (!t || saiu((s.filings || {}).recent)) continue; // no longer listed
        feitas[i] = { t, nome: nomeCurto(s.name, t), oficial: s.name, cik, ...(europa ? { europa: true } : { setor: setor(Number(s.sic), t) }), ...(financeira(Number(s.sic)) ? { financeira: true } : {}), anuncios: anuncios((s.filings || {}).recent, europa), ...porCertificado(c, t) };
      } catch (e) { falhas.push(cik + ': ' + e.message); }
    }
  }));
  const eua = feitas.filter((c) => c && !c.europa).slice(0, n), eu = feitas.filter((c) => c && c.europa);
  log(`${eua.length} dos EUA e ${eu.length} europeias; falhas: ${falhas.join('; ') || 'nenhuma'}`);
  if (eua.length < n * MIN) throw new Error(`only ${eua.length} of ${n} companies: the file stays as it was`);
  const empresas = eua.concat(eu), moedas = [...new Set(empresas.map((c) => c.moeda))].sort();
  return { v: 1, feito: hoje, cambio: cambios(await get(BCE), moedas), empresas };
}

// The new file; if it cannot be made, the one at the address senao. Null when nothing was ever published there; one that
// does not come, or is not whole, is an error: what is published stays, instead of losing its accounts.
export async function comRecurso({ senao, get, n = 500, log = () => {}, ...o }) {
  try { return await base({ get, n, log, ...o }); } catch (e) {
    if (!senao) throw e;
    log('As contas novas falharam: ' + e.message);
    const t = await get(senao);
    if (t === null) { log('Não há outras publicadas: a página Empresas sai sem contas.'); return null; }
    let b; try { b = JSON.parse(t); } catch { /* said below */ }
    if (!b || b.v !== 1 || !b.cambio || !(b.empresas?.length >= n * MIN) || !/^\d{4}-\d{2}-\d{2}$/.test(b.feito)) throw new Error('the published accounts are not whole either: ' + senao);
    log('Ficam as que estavam publicadas, de ' + b.feito + '.');
    return b;
  }
}

// At most 8 requests a second, and a second try for what fails.
export function pedir() {
  let next = 0;
  const once = async (url) => {
    const wait = Math.max(0, next - Date.now()); next = Math.max(next, Date.now()) + 125;
    await sleep(wait);
    const r = await fetch(url, { headers: { 'User-Agent': process.env.SEC_AGENT || 'company-accounts-reader/1.0' }, signal: AbortSignal.timeout(30000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(r.status + ' from ' + new URL(url).hostname);
    return r.text();
  };
  return async (url) => { try { return await once(url); } catch { await sleep(2000); return once(url); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, t0 = Date.now(), saida = arg('saida', 'site/empresas.json');
  const b = await comRecurso({ get: pedir(), hoje: new Date().toISOString().slice(0, 10), n: Number(arg('n', 500)), senao: arg('senao', ''), log: console.log }), txt = JSON.stringify(b);
  if (b) writeFileSync(saida, txt);
  if (b) console.log(`${saida}: ${b.empresas.length} empresas, ${Math.round(txt.length / 1024)} KB, ${Math.round((Date.now() - t0) / 1000)} segundos`);
}
