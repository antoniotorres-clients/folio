// Builds the ETF base of Recomendações on the owner's machine, from lawful, free sources (see tools/etf-dados.mjs).
// Every input and output lives in site/data/etf/, which git ignores: third-party data never enters the repository.
//
//   node tools/etf-base.mjs fichas       starts fichas.json from the base kept in site/data/reco.js (once)
//   node tools/etf-base.mjs fechos       brings the weekly closes of each ETF from Alpha Vantage into fechos.json
//   node tools/etf-base.mjs base         computes the figures and writes reco.js and folio-dados.json in a new folder
//   node tools/etf-base.mjs candidatos   lists ETFs of the Xetra list that no ficha has yet
//   node tools/etf-base.mjs procurar <ISIN, ticker or name>   asks Alpha Vantage for the symbols that match (1 call)
//   node tools/etf-base.mjs publicar     sends the base of the newest run and the series of Histórico to the page's
//                                        server, which gives them to who has a login and renews them every month
//
// Options: --dir <folder> (default site/data/etf), --max <n> calls (fechos, default 25: the free key gives 25 a day),
// --ref <YYYY-MM-DD> (base: the day the figures run to, instead of the last close of the last whole month; to compare
// with another base on its own day), --instalar (base: also replaces site/data/reco.js, the base the local page loads,
// keeping the old one in the run folder), --ter <max %> and --indice <text> (candidatos), --ficheiro <folio-dados.json>
// (publicar: instead of the newest run's), --so etf|hist (publicar: one part only), --url <address> (publicar: another
// server than antoniotorres.eu/folio).
//
// The Xetra list: download "List of tradable ETFs & ETPs" from Deutsche Börse's cash market site into the folder (the
// newest .xls or .xlsx there is used). The Alpha Vantage key (free, at alphavantage.co/support): from the
// ALPHAVANTAGE_KEY environment variable, else typed when asked (not shown, never written). Each call brings an ETF's
// whole weekly history (TIME_SERIES_WEEKLY_ADJUSTED, symbol <Xetra symbol>.DEX). This is the only program of the
// repository that calls outside, apart from the Worker. "publicar" talks only to the page's own server, with the admin
// code (the Worker's secret FOLIO_TOKEN): from the FOLIO_TOKEN environment variable, else typed (not shown, never
// written). The series go once; after that the server renews them by itself (Curvo Backtest, Eurostat), and the base
// goes again only when the Xetra list or the fichas change.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rows } from './xlsx.mjs';
import { xetra, avLer, tapar, simboloDe, construir, fichasDe, comparar, filaFechos, CAMPOS } from './etf-dados.mjs';

const AV = 'https://www.alphavantage.co/query';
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

async function chave(env = 'ALPHAVANTAGE_KEY', nome = 'a chave do Alpha Vantage') {
  if (process.env[env]) return process.env[env].trim();
  if (!process.stdin.isTTY) sair(`Falta ${nome}: põe-na na variável ${env}.`);
  process.stdout.write(nome[0].toUpperCase() + nome.slice(1) + ' (não aparece no ecrã): ');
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

// One call to Alpha Vantage: its text with the key taken out of it, or stops the run when the network is down.
async function pedirTexto(params, key) {
  let r;
  try { r = await fetch(AV + '?' + new URLSearchParams({ ...params, apikey: key })); } catch (e) { sair(`Alpha Vantage sem resposta (${tapar(e.message, key)}).`); }
  if (!r.ok) return JSON.stringify({ 'Error Message': 'HTTP ' + r.status });
  return tapar(await r.text(), key);
}
async function pedir(params, key) {
  try { return JSON.parse(await pedirTexto(params, key)); } catch { return null; }
}
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function modoFechos() {
  const X = lista(), F = fichas(), K = lerJson(P.fechos, {}), max = Number(opt('max', 25));
  // An ETF without closes first, then the one asked longest ago; one asked after the end of the last whole month
  // already has its close and is left alone. Each call brings the whole history, so nothing is joined.
  const fimMes = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
  for (const isin of Object.keys(F)) {
    const x = X.etfs[isin];
    if (x && x.moeda && x.moeda !== 'EUR' && !F[isin].simbolo) console.log(`${isin}: a lista da Xetra dá ${x.moeda} como moeda de negociação; confirmar.`);
  }
  const fila = filaFechos(X, F, K, fimMes);
  if (!fila.length) { console.log(`Todos os ETF já foram pedidos depois de ${fimMes}.`); return; }
  const key = await chave();
  let feitas = 0;
  for (const x of fila) {
    if (!x.sim) { console.log(`${x.isin}: sem símbolo (nem na Xetra nem na ficha, campo "simbolo"); "procurar ${x.isin}" ajuda a encontrá-lo.`); continue; }
    if (feitas >= max) { console.log(`Parei em ${max} pedidos; faltam ${fila.length - fila.indexOf(x)} ETF. Corre de novo amanhã.`); break; }
    if (feitas) await pausa(1500);
    feitas++;
    const a = avLer(await pedirTexto({ function: 'TIME_SERIES_WEEKLY_ADJUSTED', symbol: x.sim, datatype: 'csv' }, key));
    if (a.limite) { console.log(`Alpha Vantage: pedidos do dia esgotados. Corre de novo amanhã. (${a.limite})`); break; }
    if (a.erro) { console.log(`${x.sim}: ${a.erro}.${a.erro === 'símbolo desconhecido' ? ` "procurar ${x.isin}" mostra os símbolos que o Alpha Vantage conhece; o certo vai para o campo "simbolo" da ficha.` : ''}`); continue; }
    K[x.isin] = { simbolo: x.sim, fonte: 'Alpha Vantage', pedido: hoje, serie: a.serie };
    gravar(P.fechos, K);
    console.log(`${x.sim}: ${a.serie.length} fechos semanais, de ${a.serie[0][0]} a ${a.serie[a.serie.length - 1][0]}.`);
  }
}

async function modoProcurar() {
  const q = args.slice(1).filter((a) => !a.startsWith('--')).join(' ').trim();
  if (!q) sair('Uso: node tools/etf-base.mjs procurar <ISIN, ticker ou nome>');
  const j = await pedir({ function: 'SYMBOL_SEARCH', keywords: q }, await chave());
  const m = (j && j.bestMatches) || [];
  const nota = j && (j.Information || j.Note || j['Error Message']);
  if (!m.length) { console.log(nota ? 'Alpha Vantage: ' + nota : j ? 'Nada encontrado.' : 'Alpha Vantage: resposta que não é JSON.'); return; }
  for (const r of m) console.log([r['1. symbol'], r['3. type'], r['4. region'], r['8. currency'], r['2. name']].join('\t'));
  console.log('Para usar um, escreve-o no campo "simbolo" da ficha do ETF (de preferência .DEX, a Xetra, em EUR).');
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
  const nota = `// ETF base of Recomendações, built by tools/etf-base.mjs on ${hoje}: Xetra list of ${base.fontes.xetra}, figures computed by Folio from Alpha Vantage weekly closes, fichas by hand. Not in git: third-party data.\n`;
  const recoJs = nota + 'export const base = ' + JSON.stringify(base) + ';\nexport const fonte = ' + JSON.stringify('Base de ETF do Folio: custos da lista da Xetra (Deutsche Börse), retornos e risco calculados pelo Folio com fechos semanais da Alpha Vantage, fichas dos emitentes.') + ';\n';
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

// The base of the newest run (or --ficheiro) and the series of Histórico, to the page's server. The series carry the
// fund behind each one (historico.js SERIES) and, per row of the long history, the ETF it describes, so that the
// server can renew them; a row of an ETF the page does not know keeps its figures.
async function modoPublicar() {
  const so = opt('so', null), url = opt('url', 'https://antoniotorres.eu/folio/api/referencia');
  if (so && so !== 'etf' && so !== 'hist') sair('--so pede etf ou hist.');
  let f = opt('ficheiro', null);
  if (!f) {
    const runs = existsSync(DIR) ? readdirSync(DIR).filter((n) => n.startsWith('run-') && existsSync(join(DIR, n, 'folio-dados.json'))).sort() : [];
    if (!runs.length && so !== 'hist') sair(`Nenhuma corrida com folio-dados.json em ${DIR}: corre primeiro "node tools/etf-base.mjs base".`);
    if (runs.length) f = join(DIR, runs[runs.length - 1], 'folio-dados.json');
  }
  const dados = f ? lerJson(f, null) : null;
  const corpo = {};
  if (so !== 'hist') {
    if (!dados || !dados.reco || !dados.reco.base) sair(`${f} não tem a base de ETF.`);
    corpo.etf = { base: dados.reco.base, fonte: dados.reco.fonte || '' };
  }
  if (so !== 'etf') {
    const H = existsSync(P.hist) ? await import(pathToFileURL(P.hist).href) : dados && dados.historico;
    if (!H) sair(`Falta ${P.hist}, as séries do Histórico.`);
    const { SERIES } = await import(pathToFileURL(join('site', 'js', 'historico.js')).href);
    const { EQUITY, DEFENSIVE } = await import(pathToFileURL(join('site', 'js', 'instruments.js')).href);
    const isin = Object.fromEntries([...EQUITY, ...DEFENSIVE].map((x) => [x.tk, x.isin]));
    const fontes = Object.fromEntries(Object.keys(H.r).map((k) => [k, SERIES[k]]));
    if (Object.values(fontes).some((x) => !x)) sair('Há uma série do Histórico sem fundo em SERIES (site/js/historico.js).');
    corpo.hist = { m0: H.m0, recolha: H.recolha, hicpAte: H.hicpAte, r: H.r, h: H.h, longo: H.longo, fontes, longoIds: H.longo.map((x) => isin[x[0]] || null) };
    const sem = H.longo.filter((x) => !isin[x[0]]).map((x) => x[0]);
    if (sem.length) console.log(`Histórico longo sem fundo conhecido (fica como está): ${sem.join(', ')}.`);
  }
  const code = await chave('FOLIO_TOKEN', 'o código de administração do servidor');
  let r;
  try { r = await fetch(url, { method: 'PUT', headers: { Authorization: 'Bearer ' + code, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); } catch (e) { sair(`O servidor não respondeu (${e.message}).`); }
  const o = await r.json().catch(() => null);
  if (!r.ok || !o || !o.ok) sair(`O servidor recusou (${r.status}${o && o.erro ? ', ' + o.erro : ''}). 401: o código não é o FOLIO_TOKEN; 503: falta o FOLIO_KV ou o FOLIO_TOKEN no Worker.`);
  if (o.etf) console.log(`Base publicada: ${o.etf.etfs} ETF, ${o.etf.simbolos} com símbolo para o servidor renovar${f ? ' (' + f + ')' : ''}.`);
  if (o.hist) console.log(`Séries publicadas: até ${o.hist.ate}, inflação até ${o.hist.hicpAte}. O servidor junta cada mês novo sozinho.`);
}

const MODOS = { fichas: modoFichas, fechos: modoFechos, base: modoBase, candidatos: modoCandidatos, procurar: modoProcurar, publicar: modoPublicar };
if (!MODOS[modo]) sair('Uso: node tools/etf-base.mjs fichas | fechos | base | candidatos | procurar | publicar [opções]; ver o início do ficheiro.');
await MODOS[modo]();
