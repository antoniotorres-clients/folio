// The backup (Definições): everything this browser keeps for the page, in one JSON file the user saves where they
// want, to move to another computer or to come back after clearing the browser. Never the login: another computer asks
// for it anyway. A restore checks every part with the page's own checks, shows what the file has, and then replaces
// what this browser keeps; if the browser refuses halfway, what it had is put back. With a passphrase the same file is
// encrypted (cifra.js).
import { check as checkSettings } from './settings.js';
import { readRef } from './refdata.js';
import { APP_KEY, DEFAULT, checkApp } from './app-settings.js';
import { dt } from './engine.js';
import { checkData } from './store.js';
import { MKT_KEY, TOKEN_KEY, checkMkt } from './refresh.js';
import { EMP_KEY, checkEmp } from './empresas-precos.js';
import { COT_KEY, checkCot } from './cotacoes.js';
import { DESC_KEY, checkDesc } from './descobrir-escolhas.js';
import { RAD_KEY, checkRad } from './radar-escolhas.js';
import { APR_KEY, checkApr } from './aprender-escolhas.js';

export const TIPO = 'folio-copia';
export const MAX_FILE = 10000000;
// [part, browser key, what it is in words]. The keys keep the page's first name (money.*): renaming them would lose
// what browsers already keep.
export const PARTS = [
  ['carteira', 'money.data.v1', 'a carteira importada'],
  ['preferencias', 'money.settings.v1', 'as preferências de Dados'],
  ['referencia', 'money.ref.v1', 'os dados de referência'],
  ['colados', 'money.reco.v1', 'os dados colados em Recomendações'],
  ['definicoes', APP_KEY, 'estas definições'],
  ['mercado', MKT_KEY, 'os dados da última atualização'],
  ['empresas', EMP_KEY, 'os preços e as notas que escreveste em Empresas'],
  ['cotacoes', COT_KEY, 'os preços de fecho das empresas'],
  ['descobrir', DESC_KEY, 'os pesos e os filtros de Descobrir'],
  ['radar', RAD_KEY, 'os fundos que segues no Radar de Fundos'],
  ['aprender', APR_KEY, 'as empresas que estudas em Aprender'],
];
// Everything "Apagar tudo" removes: the parts, the login with its key to the server and its last use, the refresh code
// of before 2026-12-17 (never in a backup) and the mark that the setup was seen (setup.js), so that it opens again on
// the next login.
export const ALL_KEYS = PARTS.map((p) => p[1]).concat(['money.login', 'money.acesso', 'money.seen', TOKEN_KEY, 'money.setup.v1']);

const parse = (raw) => { try { return JSON.parse(raw); } catch { return undefined; } };

// What this browser keeps, by part, in words: for "Neste navegador".
export function kept(get) {
  return PARTS.filter(([, key]) => get(key) !== null).map(([, , words]) => words);
}

// The backup of what get(key) gives (the raw text of each browser key, or null). now: an ISO date and time. A portfolio
// the page cannot use stays out: with it, a restore would refuse the whole file, the preferences included.
export function makeBackup(get, now) {
  const partes = {};
  for (const [part, key] of PARTS) {
    const raw = get(key);
    if (raw === null || raw === undefined) continue;
    if (part === 'colados') { partes[part] = raw; continue; } // kept as the text that was pasted
    const o = parse(raw);
    if (o !== undefined && !(part === 'carteira' && checkData(o).length)) partes[part] = o;
  }
  return { v: 1, tipo: TIPO, criado: now, partes };
}
// What this browser keeps and the backup b left out, in words.
export function leftOut(get, b) {
  return PARTS.filter(([part, key]) => get(key) !== null && !(part in b.partes)).map(([, , words]) => words);
}

const bad = (t) => ({ ok: false, msgs: [{ t, tone: 'bad' }] });

// { ok, msgs, criado, write: { key: raw text }, resumo: [[label, value]] } from the text of a file. Any part that the
// page could not use refuses the whole file, so a restore never leaves half of it.
export function readBackup(text) {
  if (String(text || '').length > MAX_FILE) return bad('O ficheiro é grande demais para uma cópia do Folio.');
  const o = parse(String(text || ''));
  if (o === undefined) return bad('O ficheiro não é JSON válido.');
  if (!o || o.tipo !== TIPO || o.v !== 1 || !o.partes || typeof o.partes !== 'object') return bad('Não é uma cópia de segurança do Folio.');
  const p = o.partes, write = {}, resumo = [];
  if (p.carteira !== undefined) {
    const m = p.carteira;
    const problems = checkData(m);
    if (problems.length) return bad('Cópia: a carteira não é válida (' + problems[0] + ').');
    write['money.data.v1'] = JSON.stringify(m);
    resumo.push(['Carteira', m.tx.length + ' compras e vendas · ' + m.mov.length + ' movimentos de caixa' + (m.csv && m.csv.nome ? ' · CSV "' + m.csv.nome + '"' : '')]);
  }
  if (p.preferencias !== undefined) {
    const s = p.preferencias;
    const problems = s && s.v === 1 ? checkSettings(s) : ['As preferências não são válidas.'];
    if (problems.length) return bad('Cópia: ' + problems[0]);
    write['money.settings.v1'] = JSON.stringify(s);
    resumo.push(['Preferências', 'perfil, plano e o resto de Dados']);
  }
  if (p.referencia !== undefined) {
    const r = readRef(JSON.stringify(p.referencia));
    if (!r.ok) return bad('Cópia: ' + r.msgs[0].t);
    write['money.ref.v1'] = JSON.stringify(p.referencia);
    resumo.push(['Dados de referência', [r.data.historico && 'Histórico', r.data.reco && 'Recomendações'].filter(Boolean).join(' e ')]);
  }
  if (p.colados !== undefined) {
    if (typeof p.colados !== 'string' || parse(p.colados) === undefined) return bad('Cópia: os dados colados em Recomendações não são válidos.');
    write['money.reco.v1'] = p.colados;
    resumo.push(['Recomendações', 'os dados colados']);
  }
  if (p.definicoes !== undefined) {
    const a = p.definicoes, m = a && a.v === 1 ? { ...DEFAULT, ...a } : null;
    if (m) delete m.v;
    if (!m || checkApp(m).length) return bad('Cópia: as definições não são válidas.');
    write[APP_KEY] = JSON.stringify({ v: 1, ...m });
    resumo.push(['Definições', 'tema, valores escondidos e login']);
  }
  if (p.mercado !== undefined) {
    const problems = checkMkt(p.mercado);
    if (problems.length) return bad('Cópia: ' + problems[0]);
    write[MKT_KEY] = JSON.stringify(p.mercado);
    resumo.push(['Última atualização', 'tickers e taxa do BCE']);
  }
  if (p.empresas !== undefined) {
    const problems = checkEmp(p.empresas);
    if (problems.length) return bad('Cópia: ' + problems[0] + '.');
    write[EMP_KEY] = JSON.stringify(p.empresas);
    const n = Object.keys(p.empresas.precos).length, m = Object.keys(p.empresas.notas || {}).length;
    resumo.push(['Empresas', n + (n === 1 ? ' preço escrito' : ' preços escritos') + (m ? ' e ' + m + (m === 1 ? ' nota' : ' notas') : '')]);
  }
  if (p.cotacoes !== undefined) {
    const problems = checkCot(p.cotacoes);
    if (problems.length) return bad('Cópia: ' + problems[0] + '.');
    write[COT_KEY] = JSON.stringify(p.cotacoes);
    if (p.cotacoes.dia) resumo.push(['Preços de fecho', 'das empresas, até ' + dt(p.cotacoes.dia.d)]);
  }
  if (p.descobrir !== undefined) {
    const problems = checkDesc(p.descobrir);
    if (problems.length) return bad('Cópia: ' + problems[0] + '.');
    write[DESC_KEY] = JSON.stringify(p.descobrir);
    resumo.push(['Descobrir', 'pesos e filtros']);
  }
  if (p.radar !== undefined) {
    const problems = checkRad(p.radar), n = problems.length ? 0 : p.radar.segue.length;
    if (problems.length) return bad('Cópia: ' + problems[0] + '.');
    write[RAD_KEY] = JSON.stringify(p.radar);
    resumo.push(['Radar de Fundos', n === 1 ? '1 fundo seguido' : n + ' fundos seguidos']);
  }
  if (p.aprender !== undefined) {
    const problems = checkApr(p.aprender), n = problems.length ? 0 : Object.keys(p.aprender.feitos).length;
    if (problems.length) return bad('Cópia: ' + problems[0] + '.');
    write[APR_KEY] = JSON.stringify(p.aprender);
    resumo.push(['Aprender', n === 1 ? '1 empresa' : n + ' empresas']);
  }
  if (!resumo.length) return bad('A cópia não tem nada para restaurar.');
  const criado = typeof o.criado === 'string' && /^\d{4}-\d{2}-\d{2}/.test(o.criado) ? o.criado.slice(0, 10) : null;
  return { ok: true, msgs: [], criado: criado ? dt(criado) : null, write, resumo };
}

// Replaces what store keeps for the page with what the backup has: a part missing in the file is removed, the login is
// left as it is. True when done; false when the browser refused, and then what it had is back.
export function applyBackup(r, store) {
  const keys = PARTS.map((p) => p[1]);
  const before = Object.fromEntries(keys.map((k) => [k, store.getItem(k)]));
  try {
    for (const k of keys) { if (k in r.write) store.setItem(k, r.write[k]); else store.removeItem(k); }
    return true;
  } catch {
    for (const k of keys) { try { if (before[k] === null) store.removeItem(k); else store.setItem(k, before[k]); } catch { /* as it can */ } }
    return false;
  }
}
