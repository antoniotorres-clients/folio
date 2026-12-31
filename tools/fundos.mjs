// The holdings for the page Radar de Fundos: what some known managers declare to the SEC each quarter (form 13F), the last
// quarter beside the one before. Public figures only, nothing about the user, and not kept in the repository: whoever
// serves the page makes the file again, after the one of the accounts (tools/empresas.mjs), which says which companies the
// page Empresas has and which of them split their shares.
//   node tools/fundos.mjs [--contas site/empresas.json] [--saida site/fundos.json] [--senao URL]
// --senao and SEC_AGENT: as in tools/empresas.mjs. The SEC asks every program for a name and an address, and refuses some without.
// The symbols come from OpenFIGI, free and without a key: it is only given the codes of the shares. Those codes (CUSIP) have an
// owner and stay out of the file.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nomeCurto, pedir } from './empresas.mjs';

const LISTA = 'https://data.sec.gov/submissions/CIK', ARQUIVO = 'https://www.sec.gov/Archives/edgar/data/', FIGI = 'https://api.openfigi.com/v3/mapping';
// [id, name in the page, number at the SEC]. An id is kept in the browsers of those who follow the fund: it never changes.
// Pershing Square declares by another company, with another number, since June 2026: this is the new one.
export const FUNDOS = [
  ['berkshire', 'Berkshire Hathaway', 1067983], ['himalaya', 'Himalaya Capital', 1709323], ['pershing', 'Pershing Square', 2026053], ['tci', 'TCI Fund Management', 1647251],
  ['akre', 'Akre Capital', 1112520], ['fundsmith', 'Fundsmith', 1569205], ['ruane', 'Ruane, Cunniff & Goldfarb', 1720792], ['dalal', 'Dalal Street', 1549575], ['gates', 'Gates Foundation Trust', 1166559],
  ['baupost', 'Baupost', 1061768], ['appaloosa', 'Appaloosa', 1656456], ['thirdpoint', 'Third Point', 1040273], ['dme', 'DME Capital (Greenlight)', 1489933], ['valueact', 'ValueAct', 1418814], ['icahn', 'Icahn', 921669],
  ['tiger', 'Tiger Global', 1167483], ['coatue', 'Coatue', 1135730], ['viking', 'Viking Global', 1103804], ['lonepine', 'Lone Pine', 1061165], ['altimeter', 'Altimeter', 1541617], ['egerton', 'Egerton', 1581811],
  ['duquesne', 'Duquesne Family Office', 1536411], ['soros', 'Soros Fund Management', 1029160],
];
// Two classes of shares of one company, with the same part in it and nearly the same price: one line in the page.
const CLASSE = { GOOG: 'GOOGL', FOX: 'FOXA' };
const NOMES = { GOOGL: 'Alphabet (Google)', 'BRK-A': 'Berkshire Hathaway (ações A)', SPY: 'State Street S&P 500 ETF', TSM: 'TSMC', SPCX: 'SpaceX', CNI: 'Canadian National Railway', CP: 'Canadian Pacific Kansas City' };
// The reports cut the names short: what is certain is written whole.
const CURTAS = { CMNTYS: 'Communities', ENTMT: 'Entertainment', FDS: 'Funds', FINL: 'Financial', INDS: 'Industries', INS: 'Insurance', INTL: 'International', MATLS: 'Materials', MFG: 'Manufacturing', NATL: 'National', PAC: 'Pacific', SVCS: 'Services', SYS: 'Systems', TR: 'Trust' };
export const nomeDe = (s) => nomeCurto(s.replace(/ (DEL|NEW|NE|MD|N Y)$/i, '').replace(/ HLDN?GS?\b/gi, ' HOLDINGS').replace(/\b(HOLDINGS)( INC| LTD| CORP| PLC)?$/i, '')).split(' ').map((w) => CURTAS[w.toUpperCase()] || w).join(' ');
const MIN = 0.9, SOMA = 0.001; // of the funds; and how far the lines may be from the declared total

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (L) => { const s = [...L].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const texto = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').trim();
const campo = (x, k) => { const m = x.match(new RegExp(`<(?:\\w+:)?${k}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${k}>`)); return m ? texto(m[1]) : ''; };
const numero = (s) => { const n = Number(s.replace(/,/g, '')); if (s === '' || !(n >= 0)) throw new Error('a number that cannot be read: ' + s); return n; };

// One report as it was filed: what its first page declares, and its lines.
export function ler(t) {
  const linhas = [...t.matchAll(/<(?:\w+:)?infoTable(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?infoTable>/g)].map(([, x]) => ({
    nome: campo(x, 'nameOfIssuer'), cusip: campo(x, 'cusip').toUpperCase(), v: numero(campo(x, 'value')), n: numero(campo(x, 'sshPrnamt')), divida: campo(x, 'sshPrnamtType') === 'PRN', opcao: campo(x, 'putCall').toUpperCase(),
  }));
  return { total: numero(campo(t, 'tableValueTotal')), entradas: numero(campo(t, 'tableEntryTotal')), correcao: campo(t, 'amendmentType').toUpperCase(), omite: /^(true|1|y)/i.test(campo(t, 'isConfidentialOmitted')), linhas };
}
// Whether every line came and they add up to what was declared. The managers round each line, so a few units are let go.
export const inteiro = (r) => r.linhas.length > 0 && r.linhas.length === r.entradas && Math.abs(r.linhas.reduce((s, l) => s + l.v, 0) - r.total) <= Math.max(r.linhas.length, r.total * SOMA);

// The reports of one quarter, oldest first, as one: a correction takes the place of what came before or adds lines to it.
// Null when there is one that is not whole or does not say which of the two it is.
export function junta(R) {
  let L = [];
  for (const r of R) {
    if (!inteiro(r)) return null;
    if (r.form === '13F-HR' || r.correcao === 'RESTATEMENT') L = [r];
    else if (r.correcao === 'NEW HOLDINGS' && L.length) L.push(r);
    else return null;
  }
  return L.length ? { partes: L, fim: R[0].fim, entregue: L[L.length - 1].dia, omite: L.some((r) => r.omite) } : null;
}

// The rule asks for dollars, and some still file in thousands: the sum is right and the value a thousand times too small. The
// price of a share gives it away, beside that of the other funds on the same day. Gives each report its k, 1 or 1000, or null
// when its prices are not possible and no other fund can tell.
export function unidades(Q) {
  const P = new Map(), preco = (l) => (l.divida || l.opcao || !(l.n > 0) || !(l.v > 0) ? null : l.v / l.n);
  for (const q of Q) for (const r of q.partes) for (const l of r.linhas) { const p = preco(l), k = l.cusip + q.fim; if (p) (P.get(k) || P.set(k, []).get(k)).push([q.id, p]); }
  for (const q of Q) for (const r of q.partes) {
    const seus = [], face = [];
    for (const l of r.linhas) { const p = preco(l); if (!p) continue; seus.push(p); const o = P.get(l.cusip + q.fim).filter((x) => x[0] !== q.id); if (o.length) face.push(p / med(o.map((x) => x[1]))); }
    r.k = face.length >= 3 && med(face) < 0.01 ? 1000 : !seus.length || med(seus) >= 1 ? 1 : q.partes[0].k === 1000 ? 1000 : null;
  }
}

// The shares of one quarter by company, in dollars; what is not shares goes apart. simbolo(line): { t, nome, emp }.
export function posicoes(q, simbolo) {
  const M = new Map(), fora = new Map();
  for (const r of q.partes) for (const l of r.linhas) {
    const s = simbolo(l), v = l.v * r.k, tipo = l.divida ? 'divida' : l.opcao === 'PUT' ? 'venda' : l.opcao ? 'compra' : '', D = tipo ? fora : M, k = (s.t || 'n:' + s.nome) + tipo;
    const x = D.get(k) || { ...s, tipo, v: 0, n: 0 };
    x.v += v; x.n += l.n; D.set(k, x);
  }
  return { M, fora: [...fora.values()].sort((a, b) => b.v - a.v) };
}

// Between two quarters: by how much the shares of a company were divided, told by the fall of the price, since the accounts only
// know the day of the report that shows it. trocas: those of the company, or null when it is not known whether there were any.
// { k: how many new shares for an old one, duvida: whether the number of shares may have changed without anyone buying }.
// certeza: 1 when that may change the answer, 2 when the fund bought, or sold, in either case and only the amount is in doubt.
export function troca(p0, p1, trocas, de, ate) {
  const longe = (k) => Math.abs(Math.log(p1 * k / p0)), sem = longe(1);
  if (!trocas) return { k: 1, duvida: sem > Math.log(1.65) };
  const L = trocas.filter((x) => x.de > de && Date.parse(x.de) - Date.parse(ate) < 150 * 864e5), k = L.reduce((n, x) => n * x.k, 1);
  if (!L.length || longe(k) >= sem) return { k: 1, duvida: false };
  return longe(k) < 0.35 * sem ? { k, duvida: false } : { k: 1, duvida: true };
}

export function certeza(n0, n1, p0, p1) {
  const a = n1 / n0, b = a * p1 / p0; // as it is, and if the price fell only by a split
  return (a > 1.01 && b > 1.01) || (a < 0.99 && b < 0.99) ? 2 : 1;
}

// One fund, as the page reads it. L: [symbol, name, 1 when Empresas has it, value, shares, value before, shares before (in shares of
// today), 1 or 2 when in doubt (certeza)], the values in thousands of dollars, the largest first; those that are gone at the end.
export function fundo(id, nome, a, b, simbolo, trocasDe) {
  const A = posicoes(a, simbolo), B = b && posicoes(b, simbolo), mil = (v) => Math.round(v / 1000), L = [];
  for (const [k, x] of A.M) {
    const y = B && B.M.get(k), s = y && x.n && y.n && x.v && y.v ? troca(y.v / y.n, x.v / x.n, trocasDe(x), b.fim, a.fim) : { k: 1, duvida: false }, n0 = y ? y.n * s.k : 0;
    L.push([x.t, x.nome, x.emp ? 1 : 0, mil(x.v), x.n, y ? mil(y.v) : 0, n0, s.duvida && Math.abs(x.n / n0 - 1) > 0.01 ? certeza(y.n, x.n, y.v / y.n, x.v / x.n) : 0]);
  }
  L.sort((x, y) => y[3] - x[3]);
  if (B) L.push(...[...B.M].filter(([k]) => !A.M.has(k)).map(([, y]) => [y.t, y.nome, y.emp ? 1 : 0, 0, 0, mil(y.v), y.n, 0]).sort((x, y) => y[5] - x[5]));
  return { id, nome, fim: a.fim, entregue: a.entregue, antes: b ? b.fim : null, ...(a.omite ? { omite: true } : {}), L, ...(A.fora.length ? { fora: A.fora.map((x) => [x.t, x.nome, x.tipo, mil(x.v)]) } : {}) };
}

const plano = (s) => nomeDe(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
// The symbol of each code. A code with none takes the one of the same name in the reports or, failing that, in the accounts, when only one has it.
export function simbolos(figi, linhas, empresas) {
  const E = new Map(empresas.map((c) => [c.t, c])), T = new Map(), porNome = new Map(), unico = (S) => (S && S.size === 1 ? [...S][0] : ''), junto = (nome, t) => { const p = plano(nome); (porNome.get(p) || porNome.set(p, new Set()).get(p)).add(t); };
  for (const l of linhas) { const f = figi.get(l.cusip), t = f ? f.replace('/', '-') : ''; T.set(l.cusip, CLASSE[t] || t); }
  for (const l of linhas) if (T.get(l.cusip)) junto(l.nome, T.get(l.cusip));
  const nosRelatorios = new Set(porNome.keys());
  for (const c of empresas) if (!nosRelatorios.has(plano(c.oficial || c.nome))) junto(c.oficial || c.nome, c.t);
  return (l) => { const t = T.get(l.cusip) || unico(porNome.get(plano(l.nome))), c = E.get(t); return { t, nome: c ? c.nome : NOMES[t] || nomeDe(l.nome), emp: !!c }; };
}
// OpenFIGI takes 25 requests a minute without a key, of 10 codes each. A code that starts with a letter is of a company from outside the US.
export async function pedeFigi(cusips, { pede = (...a) => fetch(...a), espera = 2500, dorme = sleep } = {}) {
  const M = new Map();
  for (let i = 0; i < cusips.length; i += 10) {
    const L = cusips.slice(i, i + 10); let r = null;
    for (let v = 0; v < 3 && !(r && r.ok); v++) {
      if (i || v) await dorme(v ? 61000 : espera);
      r = await pede(FIGI, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(L.map((c) => ({ idType: /^[A-Z]/.test(c) ? 'ID_CINS' : 'ID_CUSIP', idValue: c, exchCode: 'US' }))), signal: AbortSignal.timeout(30000) }).catch(() => null);
    }
    if (!r || !r.ok) throw new Error('OpenFIGI does not answer: ' + (r ? r.status : 'no connection'));
    const J = await r.json();
    if (!Array.isArray(J) || J.length !== L.length) throw new Error('OpenFIGI changed shape');
    J.forEach((x, k) => M.set(L[k], (x.data && x.data[0] && x.data[0].ticker) || null));
  }
  return M;
}

// The last two quarters that came whole, from the list of what the manager filed. sem: why it has none.
async function lerFundo([id, , cik], get) {
  const s = await get(`${LISTA}${String(cik).padStart(10, '0')}.json`);
  if (s === null) throw new Error('not at the SEC');
  const f = JSON.parse(s).filings.recent, L = f.form.map((form, i) => ({ form, dia: f.filingDate[i], fim: f.reportDate[i], acc: f.accessionNumber[i] })).filter((x) => /^13F-HR/.test(x.form));
  const Q = [], fins = [...new Set(L.filter((x) => x.form === '13F-HR').map((x) => x.fim))].sort().reverse().slice(0, 3);
  for (const fim of fins) {
    const R = [];
    for (const x of L.filter((y) => y.fim === fim).sort((a, b) => (a.dia + a.form < b.dia + b.form ? -1 : 1))) {
      const t = await get(`${ARQUIVO}${cik}/${x.acc.replace(/-/g, '')}/${x.acc}.txt`);
      if (t === null) throw new Error('no file for ' + x.acc);
      R.push({ ...x, ...ler(t) });
    }
    const q = junta(R);
    if (q) Q.push({ ...q, id });
    if (Q.length === 2) break;
  }
  if (!Q.length) throw new Error('no whole report');
  // Only the quarter just before is compared: with one missing in between, the changes would be of two.
  return [Q[0], Q[1] && Date.parse(Q[0].fim) - Date.parse(Q[1].fim) < 100 * 864e5 ? Q[1] : null];
}

// get(url): the text, or null when there is nothing there. empresas: those of the file of the accounts. antigos(): the funds
// already published, for the ones that cannot be read now.
export async function base({ get, figi, hoje, empresas = [], fundos = FUNDOS, antigos = async () => [], log = () => {} }) {
  const lidos = new Map(), falhas = []; let at = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (at < fundos.length) { const f = fundos[at++]; try { lidos.set(f[0], await lerFundo(f, get)); } catch (e) { falhas.push(f[1] + ': ' + e.message); } } }));
  if (lidos.size < fundos.length * MIN) throw new Error(`only ${lidos.size} of ${fundos.length} funds: ${falhas.slice(0, 3).join('; ')}`);
  unidades([...lidos.values()].flat().filter(Boolean));
  for (const [id, [a, b]] of lidos) {
    if (a.partes.some((r) => r.k === null)) { lidos.delete(id); falhas.push(id + ': in dollars or in thousands?'); } else if (b && b.partes.some((r) => r.k === null)) lidos.set(id, [a, null]);
  }
  const linhas = [...lidos.values()].flat().filter(Boolean).flatMap((q) => q.partes.flatMap((r) => r.linhas)), codigos = [...new Set(linhas.map((l) => l.cusip))];
  log(`${lidos.size} fundos, ${codigos.length} códigos de ações para o OpenFIGI`);
  const simbolo = simbolos(await figi(codigos), linhas, empresas), E = new Map(empresas.map((c) => [c.t, c]));
  const velhos = falhas.length ? await antigos().catch(() => []) : [];
  const out = fundos.map(([id, nome]) => {
    const q = lidos.get(id);
    // The accounts know the splits up to the last report: one from before the end of the quarter says nothing of it.
    return q ? fundo(id, nome, q[0], q[1], simbolo, (x) => { const c = E.get(x.t); return c && c.entregue > q[0].fim ? c.trocas || [] : null; }) : velhos.find((f) => f.id === id) || null;
  }).filter(Boolean);
  log('Falhas: ' + (falhas.join('; ') || 'nenhuma'));
  return { v: 1, feito: hoje, fundos: out };
}

const bom = (b) => !!b && b.v === 1 && /^\d{4}-\d{2}-\d{2}$/.test(b.feito) && Array.isArray(b.fundos) && b.fundos.length > 0;
// The new file; if it cannot be made, the one at the address senao. Null when nothing was ever published there; one that
// does not come, or is not whole, is an error: what is published stays (as in tools/empresas.mjs).
export async function comRecurso({ senao, get, log = () => {}, ...o }) {
  const publicado = async () => { const t = await get(senao); if (t === null) return null; let b; try { b = JSON.parse(t); } catch { /* said below */ } if (!bom(b)) throw new Error('the published funds are not whole either: ' + senao); return b; };
  try { return await base({ get, log, antigos: async () => (senao && (await publicado()) || { fundos: [] }).fundos, ...o }); } catch (e) {
    if (!senao) throw e;
    log('Os fundos novos falharam: ' + e.message);
    const b = await publicado();
    log(b ? 'Ficam os que estavam publicados, de ' + b.feito + '.' : 'Não há outros publicados: a página Radar de Fundos sai sem dados.');
    return b;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, t0 = Date.now(), saida = arg('saida', 'site/fundos.json');
  let empresas = []; try { empresas = JSON.parse(readFileSync(arg('contas', 'site/empresas.json'), 'utf8')).empresas; } catch { console.log('Sem o ficheiro das contas: os fundos ficam sem ligação às empresas.'); }
  const b = await comRecurso({ get: pedir(), figi: pedeFigi, hoje: new Date().toISOString().slice(0, 10), empresas, senao: arg('senao', ''), log: console.log });
  if (b) { const txt = JSON.stringify(b); writeFileSync(saida, txt); console.log(`${saida}: ${b.fundos.length} fundos, ${Math.round(txt.length / 1024)} KB, ${Math.round((Date.now() - t0) / 1000)} segundos`); }
}
