// Builds the ETF base of Recomendações on the owner's machine, from lawful sources (see tools/etf-dados.mjs). Every
// input and output lives in site/data/etf/, which git ignores: third-party data never enters the repository.
//
//   node tools/etf-base.mjs fichas       starts fichas.json from the base kept in site/data/reco.js (once)
//   node tools/etf-base.mjs fechos       brings the daily closes of each ETF from EODHD into fechos.json
//   node tools/etf-base.mjs base         computes the figures and writes reco.js and folio-dados.json in a new folder
//   node tools/etf-base.mjs candidatos   lists ETFs of the Xetra list that no ficha has yet
//
// Options: --dir <folder> (default site/data/etf), --max <n> calls (fechos, default 15: the free plan gives 20 a day,
// shared with the refresh button), --desde <YYYY-MM-DD> (fechos, first day asked for an ETF without closes),
// --ref <YYYY-MM-DD> (base: the day the figures run to, instead of the last trading day of the last whole month; to
// compare with another base on its own day), --instalar (base: also replaces site/data/reco.js, the base the local
// page loads, keeping the old one in the run folder), --ter <max %> and --indice <text> (candidatos).
//
// The Xetra list: download "List of tradable ETFs & ETPs" from Deutsche Börse's cash market site into the folder (the
// newest .xls or .xlsx there is used). The EODHD key: from the EODHD_KEY environment variable, else typed when asked
// (not shown, never written). This is the only program of the repository that calls outside, apart from the Worker.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rows } from './xlsx.mjs';
import { xetra, eodSerie, juntar, construir, fichasDe, comparar, CAMPOS } from './etf-dados.mjs';

const EODHD = 'https://eodhd.com/api/eod/';
const args = process.argv.slice(2), modo = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const flag = (k) => args.includes('--' + k);
const DIR = opt('dir', join('site', 'data', 'etf'));
const P = { fichas: join(DIR, 'fichas.json'), fechos: join(DIR, 'fechos.json'), reco: join('site', 'data', 'reco.js'), hist: join('site', 'data', 'historico.js') };
const hoje = new Date().toISOString().slice(0, 10);
const lerJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
const gravar = (p, o) => writeFileSync(p, JSON.stringify(o, null, 1) + '\n');
const sair = (t) => { console.error(t); process.exit(1); };

function lista() {
  const f = existsSync(DIR) ? readdirSync(DIR).filter((n) => /\.xlsx?$/i.test(n)).map((n) => join(DIR, n)) : [];
  if (!f.length) sair(`Falta a lista da Xetra em ${DIR}: descarrega "List of tradable ETFs & ETPs" (Deutsche Börse) para essa pasta.`);
  const p = f.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  const X = xetra(rows(readFileSync(p)));
  console.log(`Lista da Xetra: ${p} (${X.data || 'sem data'}, ${Object.keys(X.etfs).length} produtos)`);
  return X;
}
const fichas = () => { const F = lerJson(P.fichas, null); if (!F) sair(`Falta ${P.fichas}: corre primeiro "node tools/etf-base.mjs fichas".`); return F; };
const baseDe = async (p) => (existsSync(p) ? (await import(pathToFileURL(p).href + '?t=' + Date.now())).base : null);

async function chave() {
  if (process.env.EODHD_KEY) return process.env.EODHD_KEY.trim();
  if (!process.stdin.isTTY) sair('Falta a chave da EODHD: põe-na na variável EODHD_KEY.');
  process.stdout.write('Chave da EODHD (não aparece no ecrã): ');
  return new Promise((ok) => {
    let s = '';
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
    process.stdin.on('data', (ch) => {
      if (ch === '\u0003') process.exit(1);
      if (ch === '\r' || ch === '\n') { process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); ok(s.trim()); return; }
      s = ch === '\u007f' || ch === '\b' ? s.slice(0, -1) : s + ch;
    });
  });
}

async function modoFichas() {
  if (existsSync(P.fichas)) sair(`${P.fichas} já existe: edita-o à mão; não o reescrevo.`);
  const B = await baseDe(P.reco);
  if (!B) sair(`Falta ${P.reco}, a base de onde partir.`);
  const F = fichasDe(B, lista());
  mkdirSync(DIR, { recursive: true });
  gravar(P.fichas, F);
  console.log(`${P.fichas}: ${Object.keys(F).length} fichas, fonte "${B.fonte}" de ${B.data}. Substitui cada uma pela ficha do emitente, com "fonte" e "data".`);
}

async function modoFechos() {
  const X = lista(), F = fichas(), K = lerJson(P.fechos, {}), max = Number(opt('max', 15)), desde = opt('desde', '2000-01-01');
  // Oldest first: an ETF without closes, then the one whose last close is oldest; one asked after the end of the last
  // whole month already has its close and is left alone.
  const fimMes = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
  const fila = Object.keys(F).map((isin) => {
    const s = K[isin] && K[isin].serie, ultimo = s && s.length ? s[s.length - 1][0] : '';
    const sim = F[isin].simbolo || (X.etfs[isin] && X.etfs[isin].simbolo ? X.etfs[isin].simbolo + '.XETRA' : null);
    return { isin, ultimo, sim: sim && !sim.includes('.') ? sim + '.XETRA' : sim };
  }).filter((x) => !(K[x.isin] && K[x.isin].pedido > fimMes)).sort((a, b) => (a.ultimo < b.ultimo ? -1 : a.ultimo > b.ultimo ? 1 : 0));
  if (!fila.length) { console.log(`Todos os ETF já têm o fecho de ${fimMes}.`); return; }
  const key = await chave();
  let feitas = 0;
  for (const x of fila) {
    if (!x.sim) { console.log(`${x.isin}: sem símbolo (nem na Xetra nem na ficha, campo "simbolo").`); continue; }
    if (feitas >= max) { console.log(`Parei em ${max} pedidos; faltam ${fila.length - fila.indexOf(x)} ETF. Corre de novo amanhã ou com --max.`); break; }
    const from = x.ultimo ? new Date(Date.parse(x.ultimo) - 14 * 864e5).toISOString().slice(0, 10) : desde;
    feitas++;
    let r;
    try { r = await fetch(`${EODHD}${encodeURIComponent(x.sim)}?from=${from}&to=${hoje}&period=d&fmt=json&api_token=${encodeURIComponent(key)}`); } catch (e) { sair(`EODHD sem resposta (${e.message}).`); }
    if (r.status === 401 || r.status === 403) sair(`EODHD recusou a chave (${r.status}).`);
    if (r.status === 402 || r.status === 429) { console.log(`EODHD: limite de pedidos atingido (${r.status}). Corre de novo amanhã.`); break; }
    if (!r.ok) { console.log(`${x.sim}: EODHD respondeu ${r.status}.`); continue; }
    const nova = eodSerie(await r.json().catch(() => null));
    if (!nova || !nova.length) { console.log(`${x.sim}: sem fechos.`); continue; }
    const j = juntar(K[x.isin] && K[x.isin].serie, nova);
    K[x.isin] = { simbolo: x.sim, pedido: hoje, serie: j.serie };
    gravar(P.fechos, K);
    console.log(`${x.sim}: ${j.serie.length} fechos, de ${j.serie[0][0]} a ${j.serie[j.serie.length - 1][0]}${j.junta ? ' (sem dia em comum com os guardados: confirmar)' : ''}.`);
  }
}

async function modoBase() {
  const X = lista(), F = fichas(), K = lerJson(P.fechos, {});
  const agora = new Date(), hora = agora.toTimeString().slice(0, 5);
  const ref = opt('ref', null);
  if (ref !== null && !/^\d{4}-\d{2}-\d{2}$/.test(ref)) sair('--ref pede um dia, AAAA-MM-DD.');
  const { base, avisos } = construir({ X, F, K, hoje, hora, ref });
  const stamp = agora.toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-');
  const run = join(DIR, 'run-' + stamp);
  mkdirSync(run, { recursive: true });
  const nota = `// ETF base of Recomendações, built by tools/etf-base.mjs on ${hoje}: Xetra list of ${base.fontes.xetra}, figures computed by Folio from EODHD closes, fichas by hand. Not in git: third-party data.\n`;
  const recoJs = nota + 'export const base = ' + JSON.stringify(base) + ';\nexport const fonte = ' + JSON.stringify('Base de ETF do Folio: custos da lista da Xetra (Deutsche Börse), retornos e risco calculados pelo Folio com fechos da EODHD, fichas dos emitentes.') + ';\n';
  writeFileSync(join(run, 'reco.js'), recoJs);
  const H = existsSync(P.hist) ? await import(pathToFileURL(P.hist).href) : null;
  const dados = { v: 1, tipo: 'money-viewer-referencia', reco: { base, fonte: 'Base de ETF do Folio, ' + hoje } };
  if (H) dados.historico = { m0: H.m0, recolha: H.recolha, hicpAte: H.hicpAte, r: H.r, h: H.h, longo: H.longo };
  writeFileSync(join(run, 'folio-dados.json'), JSON.stringify(dados));
  // The comparison with the base the page has now (the justETF one, the first time).
  const antes = await baseDe(P.reco);
  if (antes) {
    const c = comparar(antes, base), linhas = [['ETF', ...CAMPOS].join('\t')];
    for (const r of c) linhas.push([r.tk, ...CAMPOS.map((k) => r[k].map((v) => (v === null ? '-' : v)).join(' / '))].join('\t'));
    writeFileSync(join(run, 'comparacao.tsv'), linhas.join('\n') + '\n');
    const med = (k) => { const d = c.map((r) => r[k][2]).filter((v) => v !== null).map(Math.abs).sort((a, b) => a - b); return d.length ? d[d.length >> 1] + ' (' + d.length + ' ETF)' : 'n/d'; };
    console.log(`Diferença mediana face à base de ${antes.fonte} de ${antes.data}, em pontos: ` + ['ter', 'ret_1a', 'vol_1a', 'ret_3a', 'vol_3a', 'mdd_3a', 'ret_5a', 'vol_5a', 'mdd_5a'].map((k) => k + ' ' + med(k)).join(' · '));
  }
  if (flag('instalar')) {
    if (existsSync(P.reco)) copyFileSync(P.reco, join(run, 'reco-anterior.js'));
    copyFileSync(join(run, 'reco.js'), P.reco);
    console.log(`Instalada em ${P.reco} (a anterior ficou em ${join(run, 'reco-anterior.js')}).`);
  }
  avisos.forEach((a) => console.log('Aviso: ' + a));
  console.log(`${base.etfs.length} ETF, fecho de ${base.data_ref || 'n/d'}. Ficheiros em ${run}: reco.js, folio-dados.json${antes ? ', comparacao.tsv' : ''}.`);
}

function modoCandidatos() {
  const X = lista(), F = lerJson(P.fichas, {}), ter = Number(opt('ter', 0.5)), ind = opt('indice', '');
  const re = ind ? new RegExp(ind, 'i') : null;
  const c = Object.entries(X.etfs).filter(([isin, x]) => x.tipo === 'ETF' && !F[isin] && /^(IE|LU)/.test(isin) && x.politica === 'acumulacao'
    && x.ter !== null && x.ter <= ter && x.moeda === 'EUR' && (!re || re.test(x.indice) || re.test(x.nome)));
  c.sort((a, b) => a[1].indice.localeCompare(b[1].indice) || a[1].ter - b[1].ter);
  for (const [isin, x] of c) console.log([isin, x.simbolo, x.ter.toFixed(2) + '%', x.replicacao || '-', x.indice || '-', x.nome].join('\t'));
  console.log(`${c.length} ETF de acumulação, IE ou LU, TER até ${ter}%${re ? ', índice com "' + ind + '"' : ''}, sem ficha. Para juntar um, escreve a ficha dele em ${P.fichas}.`);
}

const MODOS = { fichas: modoFichas, fechos: modoFechos, base: modoBase, candidatos: modoCandidatos };
if (!MODOS[modo]) sair('Uso: node tools/etf-base.mjs fichas | fechos | base | candidatos [opções]; ver o início do ficheiro.');
await MODOS[modo]();
