// Reading the Trade Republic Transaction export (CSV), ported from the "Carteira TR" tool with the same rules, so the
// same file gives the same portfolio. Pure functions: the file never leaves the browser, and only dates, ISIN, units,
// amounts, prices and product names are kept; IBAN, descriptions and references are dropped while reading.
import { fmt, dt, r2, addY, isoToday, calc } from './engine.js';

// Rows of the file. The separator is decided by the header alone, outside quotes.
export function csvRows(text) {
  const s = String(text || '').replace(/^﻿/, '');
  const nl = s.search(/\r?\n/), head = nl < 0 ? s : s.slice(0, nl);
  let cc = 0, sc = 0, q = false;
  for (const ch of head) { if (ch === '"') q = !q; else if (!q) { if (ch === ',') cc++; else if (ch === ';') sc++; } }
  const delim = sc > cc ? ';' : ',';
  const rows = [];
  let row = [], f = '', inq = false;
  for (let j = 0; j < s.length; j++) {
    const c = s.charAt(j);
    if (inq) { if (c === '"') { if (s.charAt(j + 1) === '"') { f += '"'; j++; } else inq = false; } else f += c; }
    else if (c === '"') inq = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s.charAt(j + 1) === '\n') j++; row.push(f); f = ''; if (row.length > 1 || row[0].trim() !== '') rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); if (row.length > 1 || row[0].trim() !== '') rows.push(row); }
  return { delim, rows };
}

// Decimal convention: with a comma and a dot in the same number, the rightmost one decides; a repeated sign groups
// thousands; one sign followed by 1, 2 or 4 or more digits is decimal. Only the ambiguous case (one sign followed by
// 3 digits) follows the file's separator: semicolon reads a decimal comma, comma reads a decimal dot. Not a number: null.
export function csvNum(v, delim) {
  let s = String(v == null ? '' : v).replace(/[\s€ ]/g, '');
  if (!s) return null;
  const ic = s.lastIndexOf(','), id = s.lastIndexOf('.');
  let dec = null;
  if (ic >= 0 && id >= 0) dec = ic > id ? ',' : '.';
  else if (ic >= 0 || id >= 0) {
    const sep = ic >= 0 ? ',' : '.', nSep = s.split(sep).length - 1, after = s.length - Math.max(ic, id) - 1;
    if (nSep === 1) dec = after !== 3 ? sep : ((delim === ';') === (sep === ',') ? sep : null);
  }
  s = dec === ',' ? s.replace(/\./g, '').replace(',', '.') : dec === '.' ? s.replace(/,/g, '') : s.replace(/[.,]/g, '');
  if (!/^[-+]?\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

// A number typed by hand in a field: 1.234,56, 1,234.56, 1234,5, 12 € or 7%. As in Portugal, dots that each come
// before three digits group thousands (1.200 is 1200), unless the number starts with 0 (0.125).
export function typedNum(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[%\s€]/g, '');
  const ic = s.lastIndexOf(','), id = s.lastIndexOf('.');
  if (ic >= 0 && id >= 0) s = ic > id ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (ic >= 0) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

export function isoDate(v) {
  const s = String(v || '').trim();
  // A date that does not exist (2026-13-45, 31/02/2026) is no date.
  const ok = (y, mo, d) => { const t = new Date(Date.UTC(+y, +mo - 1, +d)); return t.getUTCFullYear() === +y && t.getUTCMonth() === +mo - 1 && t.getUTCDate() === +d; };
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return ok(m[1], m[2], m[3]) ? m[1] + '-' + m[2] + '-' + m[3] : null;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (m) return ok(m[3], m[2], m[1]) ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : null;
  return null;
}

// The columns of the Transaction export (2025-2026) and the types this page knows. A column the calculations use that
// is missing refuses the file; a type not in the list is read by its name and sign and shown to confirm.
const COLUMNS = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency',
  'original_amount', 'original_currency', 'fx_rate', 'description', 'transaction_id', 'counterparty_name', 'counterparty_iban', 'payment_reference', 'mcc_code'];
const NEEDED = ['category', 'symbol', 'shares', 'price', 'fee', 'tax'];
const KNOWN_TYPES = new Set(['BUY', 'SELL', 'DIVIDEND', 'INTEREST_PAYMENT', 'CUSTOMER_INBOUND', 'CUSTOMER_INPAYMENT', 'TRANSFER_INBOUND', 'TRANSFER_OUTBOUND',
  'TRANSFER_INSTANT_INBOUND', 'TRANSFER_INSTANT_OUTBOUND', 'TRANSFER_DIRECT_DEBIT_INBOUND', 'VIBAN_TRANSFER_INBOUND', 'VIBAN_TRANSFER_OUTBOUND', 'CARD_TRANSACTION']);

export function csvParse(text) {
  const P = csvRows(text);
  if (P.rows.length < 2) return { ok: false, msgs: [{ t: 'O ficheiro não tem linhas de dados.', tone: 'bad' }] };
  const H = P.rows[0].map((h) => String(h).trim().toLowerCase());
  const ix = (nm) => H.indexOf(nm);
  const iD = ix('date'), iDT = ix('datetime'), iT = ix('type'), iA = ix('amount');
  if ((iD < 0 && iDT < 0) || iT < 0 || iA < 0) return { ok: false, msgs: [{ t: 'Não parece o extrato de transações da Trade Republic: faltam as colunas date, type ou amount.', tone: 'bad' }] };
  // The columns the calculations use: without one of them a number would be read as zero, so the file is refused.
  const miss = NEEDED.filter((c) => ix(c) < 0);
  if (miss.length) return { ok: false, msgs: [{ t: 'O formato do export mudou: faltam as colunas ' + miss.join(', ') + ', que as contas usam. Confirma o ficheiro antes de o usar.', tone: 'bad' }] };
  const extraCols = H.filter((h) => h && !COLUMNS.includes(h));
  const iCat = ix('category'), iAC = ix('asset_class'), iN = ix('name'), iS = ix('symbol'), iSh = ix('shares'), iP = ix('price'), iF = ix('fee'), iTx = ix('tax'), iCur = ix('currency'), iId = ix('transaction_id');
  const g = (r, i) => (i < 0 || r[i] == null ? '' : String(r[i]).trim());
  const N = (r, i) => (i < 0 ? null : csvNum(r[i], P.delim));
  const tx = [], mov = [], mig = [], names = {}, lastPx = {}, bad = [], warn = [], ids = {}, ign = {}, cnt = { B: 0, S: 0, DEP: 0, LEV: 0, JUR: 0, DIV: 0, OUT: 0, dup: 0 };
  const addIgn = (k) => { ign[k] = (ign[k] || 0) + 1; };
  if (iId < 0) warn.push('O ficheiro não tem a coluna transaction_id: linhas repetidas não são detetadas.');
  // Types this page does not know yet: read by their name and sign, and listed for the user to confirm.
  const tipos = {};
  const novo = (type, amount) => { if (KNOWN_TYPES.has(type)) return; const o = tipos[type || 'sem tipo'] = tipos[type || 'sem tipo'] || { n: 0, total: 0 }; o.n++; o.total += amount || 0; };
  // The export gives the gross amount, and the fee and the tax apart (both negative): what the account moves is
  // amount + fee + tax. Units × price must match the gross amount to the cent.
  const grossCheck = (L, what, amount, sh, px) => {
    if (!px || !sh) return;
    const dif = Math.abs(Math.abs(amount) - Math.abs(sh) * px);
    if (dif > 0.02 + 0.0001 * Math.abs(amount)) warn.push(L + ': ' + what + ' de ' + fmt(Math.abs(amount), 2) + ' € difere de unidades × preço (' + fmt(Math.abs(sh) * px, 2) + ' €) em ' + fmt(dif, 2) + ' €. Confirma se o valor já inclui custos: o export costuma trazê-los à parte.');
  };
  let de = null, ate = null;
  for (let k = 1; k < P.rows.length; k++) {
    const r = P.rows[k], L = 'Linha ' + (k + 1);
    const d = isoDate(g(r, iD)) || isoDate(g(r, iDT));
    if (!d) { bad.push(L + ': data inválida (' + (g(r, iD) || g(r, iDT) || 'vazia') + ').'); continue; }
    const type = g(r, iT).toUpperCase(), cat = g(r, iCat).toUpperCase(), ac = g(r, iAC).toUpperCase();
    const isin = g(r, iS).toUpperCase(), cur = g(r, iCur).toUpperCase(), id = g(r, iId);
    const amount = N(r, iA), fee = Math.abs(N(r, iF) || 0), tax = Math.abs(N(r, iTx) || 0), sh = N(r, iSh), px = N(r, iP);
    if (id) { if (ids[id]) { cnt.dup++; continue; } ids[id] = 1; }
    if (/CRYPTO/.test(type) || /CRYPTO/.test(ac) || /^XF/.test(isin)) { addIgn('cripto (fora do âmbito)'); continue; }
    if (cur && cur !== 'EUR') { addIgn('moeda ' + cur); continue; }
    if (/MIGRATION|TRANSFER_IN_SECURITIES|DELIVERY|SAVEBACK|REFERRAL|SPLIT|MERGE/.test(type)) {
      if (type.indexOf('MIGRATION') >= 0 && isin) mig.push({ d, isin, px: px ? Math.abs(px) : null });
      // Units that come or go here do not enter the positions: how the export writes these rows is not known yet.
      else if (sh) warn.push(L + ': ' + type + ' com ' + fmt(Math.abs(sh), 6).replace(/,?0+$/, '') + ' unidades' + (isin ? ' de ' + isin : '') + ' não entra nas posições. Se mudou as unidades que tens (desdobramento, transferência, saveback), as posições e o custo ficam errados: confirma na app da Trade Republic.');
      addIgn(type.indexOf('MIGRATION') >= 0 ? 'MIGRATION (lotes originais mantidos)' : type + ' (neutra)'); continue; }
    if (amount !== null && Math.abs(amount) > 1000000) { bad.push(L + ': valor de ' + fmt(amount, 2) + ' € implausível. Convenção decimal inesperada ou ficheiro alterado.'); continue; }
    if (de === null || d < de) de = d;
    if (ate === null || d > ate) ate = d;
    const validIsin = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin);
    const trade = /BUY|SELL/.test(type) || (validIsin && !!sh && !/DIVIDEND|COUPON|DISTRIBUTION|INTEREST/.test(type));
    if (trade) {
      if (!validIsin || !sh || amount === null) { bad.push(L + ': operação ' + (type || 'sem tipo') + ' sem ISIN, unidades ou valor.'); continue; }
      const sell = /SELL/.test(type) || (!/BUY/.test(type) && amount > 0);
      if (!/BUY|SELL/.test(type)) warn.push(L + ': tipo ' + type + ' tratado como ' + (sell ? 'venda' : 'compra') + ' (tem unidades e valor).');
      if (g(r, iN)) names[isin] = g(r, iN);
      novo(type, amount);
      if (sell) {
        // amt: the gross proceeds; fee: every cost of the sale (fee and tax), so the account gets amt - fee.
        tx.push({ d, t: 'S', isin, un: Math.abs(sh), amt: r2(Math.abs(amount)), fee: r2(fee + tax) });
        grossCheck(L, 'venda', amount, sh, px);
        cnt.S++;
      } else {
        const tot = r2(Math.abs(amount) + fee + tax);
        if (px && Math.abs(Math.abs(amount) - Math.abs(sh) * px) <= Math.max(0.5, 0.02 * Math.abs(amount))) grossCheck(L, 'compra', amount, sh, px);
        if (px && Math.abs(Math.abs(amount) - Math.abs(sh) * px) > Math.max(0.5, 0.02 * Math.abs(amount))) bad.push(L + ': unidades × preço (' + fmt(Math.abs(sh) * px, 2) + ') não bate com o valor (' + fmt(Math.abs(amount), 2) + '). Convenção decimal inesperada ou ficheiro alterado.');
        tx.push({ d, t: 'B', isin, un: Math.abs(sh), amt: tot, fee, tax });
        const pu = px || Math.abs(amount) / Math.abs(sh);
        if (!lastPx[isin] || d >= lastPx[isin].d) lastPx[isin] = { p: r2(pu * 1e4) / 1e4, d, src: 'compra' };
        cnt.B++;
      }
    } else if (amount === null) addIgn('sem valor: ' + (type || 'sem tipo'));
    else {
      // Every cash row moves the account by amount + fee + tax, with the signs of the file: a cost is negative, a tax
      // refunded (a dividend reversed) is positive.
      const net = r2(amount + (N(r, iF) || 0) + (N(r, iTx) || 0));
      const other = (why) => { mov.push({ d, t: 'OUT', v: net, orig: type }); cnt.OUT++; if (why) warn.push(L + ': ' + why); };
      if (/DIVIDEND|COUPON|DISTRIBUTION/.test(type)) { novo(type, amount); mov.push({ d, t: 'DIV', v: net, tax }); cnt.DIV++; }
      else if (/INTEREST/.test(type)) { novo(type, amount); mov.push({ d, t: 'JUR', v: net, tax }); cnt.JUR++; }
      else if (/INBOUND|DEPOSIT|INPAYMENT/.test(type)) {
        novo(type, amount);
        if (amount > 0) { mov.push({ d, t: 'DEP', v: net }); cnt.DEP++; }
        else other(type + ' de ' + fmt(amount, 2) + ' €: um valor negativo sai da conta; contado como outro movimento, não como depósito.');
      } else if (/OUTBOUND|WITHDRAW/.test(type)) {
        novo(type, amount);
        if (amount < 0) { mov.push({ d, t: 'LEV', v: net }); cnt.LEV++; }
        else other(type + ' de ' + fmt(amount, 2) + ' €: um valor positivo entra na conta; contado como outro movimento, não como levantamento.');
      } else if (cat === 'CASH' && amount) { novo(type, amount); other(''); }
      else addIgn('outro: ' + (type || 'sem tipo'));
    }
  }
  if (!tx.length && !mov.length) return { ok: false, msgs: [{ t: 'Nenhuma transação reconhecida no ficheiro.', tone: 'bad' }].concat(bad.slice(0, 5).map((b) => ({ t: b, tone: 'bad' }))) };
  const novos = Object.keys(tipos).sort().map((k) => ({ tipo: k, n: tipos[k].n, total: r2(tipos[k].total) }));
  return { ok: true, delim: P.delim, linhas: P.rows.length - 1, tx, mov, mig, names, lastPx, bad, warn, ign, cnt, de, ate, novos, extraCols };
}

// Data imported before the reading of 2026-12-15 (fees and tax apart from the gross amount) that it would change: sales,
// interest or dividends with tax, card top-ups and inbound rows counted by their sign. A full file reads them again.
export const OLD_READING = 'Os dados foram lidos por uma versão anterior do import, que lia mal a comissão e o imposto das vendas, dos juros, dos dividendos e dos carregamentos com cartão. Carrega de novo o CSV com o histórico completo para os corrigir.';
export function oldReading(M) {
  return !!(M && M.csv && M.imp !== 2 && (M.tx.some((t) => t.t === 'S') || M.mov.some((m) => m.tax > 0 || /INPAYMENT|INBOUND|DEPOSIT/.test(m.orig || ''))));
}

export function inicio(M) { let m = null; M.tx.concat(M.mov).forEach((e) => { if (m === null || e.d < m) m = e.d; }); return m; }

// The file rules the period it covers: it replaces what the page had between its first and its last date. With no
// data before, or a file that starts at or before the first movement known, it replaces everything.
export function merge(base, P, nome, today = isoToday()) {
  const b = base || { tx: [], mov: [], precos: {}, nomes: {}, ref: null };
  const first = inicio(b);
  const full = first === null || P.de <= first;
  const keep = (e) => !full && (e.d < P.de || e.d > P.ate);
  const precos = { ...(b.precos || {}) };
  for (const k in P.lastPx) if (!precos[k] || P.lastPx[k].d > precos[k].d) precos[k] = P.lastPx[k];
  const nomes = { ...(b.nomes || {}), ...P.names };
  return {
    v: 1, fonte: 'csv', ref: full ? P.ate : (P.ate > b.ref ? P.ate : b.ref),
    tx: b.tx.filter(keep).concat(P.tx), mov: b.mov.filter(keep).concat(P.mov), mig: (b.mig || []).filter(keep).concat(P.mig || []), precos, nomes,
    // imp 2: read with fees and tax apart from the gross amount (calc audit of 2026-12-15). Data kept from an earlier
    // reading stays as it was until a full file replaces it.
    imp: full || b.imp === 2 ? 2 : 1,
    csv: { nome: nome || 'texto colado', em: today, de: P.de, ate: P.ate, linhas: P.linhas, full },
  };
}

const LAB = { B: 'Compra', S: 'Venda', DEP: 'Depósito', LEV: 'Levantamento', JUR: 'Juros', DIV: 'Dividendos', OUT: 'Outro' };
const RANK = { Depósito: 0, Juros: 1, Dividendos: 1, Outro: 1, Compra: 2, Venda: 3, Levantamento: 4 };

// What applying the file would do, before anything changes: counts, warnings, the movements after the data the
// page already has, and whether applying is blocked (lines with errors, sells without lots, or a full file that
// ends before the data already known).
export function preview(text, nome, base, inst, today = isoToday()) {
  const P = csvParse(text);
  if (!P.ok) return { ok: false, msgs: P.msgs };
  const M = merge(base, P, nome, today), C = calc(M, inst), ref0 = base ? base.ref : null;
  const log = [];
  if (P.bad.length) log.push({ t: P.bad.length + ' linha(s) com erro: a importação fica bloqueada até o ficheiro estar certo.', tone: 'bad' });
  P.bad.slice(0, 8).forEach((b) => log.push({ t: b, tone: 'bad' }));
  if (C.short.length) log.push({ t: 'Há vendas sem lotes suficientes (' + C.short.map((s) => inst(s.isin, M.nomes[s.isin]).tk + ' a ' + dt(s.d)).join(', ') + '): falta histórico de compras. Exporta o período completo.', tone: 'bad' });
  const older = !!(ref0 && M.csv.full && P.ate < ref0);
  if (older) log.push({ t: 'O ficheiro termina a ' + dt(P.ate) + ', antes dos dados que a página já tem (até ' + dt(ref0) + '): aplicá-lo apagava os movimentos entre essas datas. Exporta da app o histórico até hoje.', tone: 'bad' });
  if (ref0 && !M.csv.full && P.de > addY(ref0, 0, 1)) log.push({ t: 'O primeiro movimento do ficheiro é de ' + dt(P.de) + ' e a página tinha dados até ' + dt(ref0) + '. Se o export começou em ' + dt(ref0) + ' ou antes, está completo; se começou depois, exporta a partir de ' + dt(ref0) + '. O passo 3 (saldo da app) confirma.', tone: 'warn' });
  if (P.novos.length) log.push({ t: 'Tipos de linha que esta página ainda não conhece: ' + P.novos.map((x) => x.tipo + ' (' + x.n + (x.n === 1 ? ' linha' : ' linhas') + ', ' + fmt(x.total, 2) + ' €)').join('; ') + '. Foram lidos pelo nome e pelo sinal. Confirma antes de aplicar.', tone: 'warn' });
  P.warn.slice(0, 8).forEach((w) => log.push({ t: w, tone: 'warn' }));
  if (P.warn.length > 8) log.push({ t: 'Mais ' + (P.warn.length - 8) + ' aviso(s) do mesmo tipo.', tone: 'warn' });
  C.pos.forEach((p) => { if (p.auto) log.push({ t: p.tk + ': produto novo, ' + p.auto + ' (' + p.classe + '). Confirma a classe e o peso dos EUA nas preferências, em Instrumentos.', tone: 'warn' }); });
  let novos = [];
  const after = (d) => !ref0 || d > ref0;
  M.tx.forEach((t) => { if (after(t.d)) novos.push({ d: t.d, tipo: LAB[t.t], tk: inst(t.isin, M.nomes[t.isin]).tk, un: fmt(t.un, 6), val: fmt(t.t === 'B' ? -t.amt : t.amt - (t.fee || 0), 2) + ' €' }); });
  M.mov.forEach((m) => { if (after(m.d)) novos.push({ d: m.d, tipo: LAB[m.t], tk: '', un: '', val: (m.v > 0 ? '+' : '') + fmt(m.v, 2) + ' €' }); });
  novos.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : RANK[a.tipo] - RANK[b.tipo]));
  novos = novos.map((x) => ({ ...x, data: dt(x.d) }));
  const ignTxt = Object.keys(P.ign).map((k) => P.ign[k] + ' ' + k).join('; ');
  const c = P.cnt;
  const stats = [
    ['Linhas lidas', String(P.linhas) + ' (separador ' + (P.delim === ';' ? 'ponto e vírgula' : 'vírgula') + ')'],
    ['Período do ficheiro', dt(P.de) + ' a ' + dt(P.ate)],
    ['Modo', M.csv.full ? 'histórico completo: substitui tudo' : 'parcial: substitui ' + dt(P.de) + ' a ' + dt(P.ate)],
    ['Compras / vendas', c.B + ' / ' + c.S],
    ['Depósitos / levantamentos', c.DEP + ' / ' + c.LEV],
    ['Juros / dividendos / outros', c.JUR + ' / ' + c.DIV + ' / ' + c.OUT],
    ['Ignoradas', ignTxt || 'nenhuma'],
    ['Depois de aplicar', fmt(C.T, 2) + ' € · ' + C.openLots.length + ' lotes · conta ' + fmt(C.CASH, 2) + ' € (compara com o saldo da app no passo 3)'],
  ];
  if (P.extraCols.length) stats.push(['Colunas novas no ficheiro', P.extraCols.join(', ') + ' (não usadas)']);
  if (c.dup) stats.push(['Repetidas (mesmo transaction_id)', String(c.dup)]);
  const block = P.bad.length > 0 || C.short.length > 0 || older;
  return {
    ok: true, M, nome: nome || 'texto colado', stats, log, novos, block, ref0, tipos: P.novos,
    msgs: [{ t: block ? 'Ficheiro lido com erros: vê a pré-visualização.' : 'Ficheiro lido. Confere a pré-visualização e carrega em Aplicar.', tone: block ? 'bad' : 'ok' }],
  };
}

// A plain text summary of the data in use, to keep or paste elsewhere.
export function summary(C, M, demo = false) {
  const f = fmt, L = [];
  L.push('Carteira: dados de ' + dt(C.ref) + (M.csv ? ' (CSV "' + M.csv.nome + '" importado a ' + dt(M.csv.em) + ', ' + dt(M.csv.de) + ' a ' + dt(M.csv.ate) + ')' : demo ? ' (demonstração, dados inventados)' : '') + '.');
  L.push('Património ' + f(C.T, 2) + ' €: ações ' + f(C.AC, 2) + ' € (' + f(C.T ? C.AC / C.T * 100 : 0, 1) + '%), defensivo ' + f(C.DV, 2) + ' € (' + f(C.T ? C.DV / C.T * 100 : 0, 1) + '%), conta ' + f(C.CASH, 2) + ' € (' + f(C.T ? C.CASH / C.T * 100 : 0, 1) + '%).');
  L.push('Depósitos ' + f(C.dep, 2) + ' €, levantamentos ' + f(C.lev, 2) + ' €, juros creditados ' + f(C.jur, 2) + ' €' + (C.div ? ', dividendos ' + f(C.div, 2) + ' €' : '') + (C.out ? ', outros ' + f(C.out, 2) + ' €' : '') + '. Ganho não realizado ' + f(C.gain, 2) + ' €; IRS latente ' + f(C.irs, 2) + ' € (avaliação a ' + dt(C.av) + ').');
  L.push('Posições:');
  C.pos.forEach((p) => L.push('- ' + p.tk + ' ' + p.isin + ': ' + f(p.un, 6) + ' un., custo ' + f(p.custo, 2) + ' €, preço ' + f(p.preco, 2) + ' € (' + dt(p.pd) + ', ' + p.psrc + '), valor ' + f(p.valor, 2) + ' €.'));
  L.push('Lotes abertos:');
  C.openLots.forEach((l) => L.push('- ' + l.n + ' ' + dt(l.d) + ' ' + C.posBy[l.isin].tk + ' ' + f(l.un, 6) + ' un., ' + f(l.custo, 2) + ' €.'));
  if (C.realized.length) L.push('Vendas registadas: ' + C.realized.length + ' alocações FIFO.');
  return L.join('\n');
}
