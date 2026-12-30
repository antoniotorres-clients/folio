// Reading the Trade Republic Transaction export (CSV), ported from the "Carteira TR" tool with the same rules, so the
// same file gives the same portfolio. Pure functions: the file never leaves the browser, and only dates, ISIN, units,
// amounts, prices and product names are kept; IBAN, descriptions and references are dropped while reading.
import { fmt, dt, r2, addY, isoToday, calc, semExcl } from './engine.js';
import { EQUITY, DEFENSIVE } from './instruments.js';

// The largest file read: the export of years of card payments stays well below it.
export const MAX_CSV = 20000000;
export const TOO_BIG = 'Ficheiro com mais de 20 MB: grande demais para o extrato de transações. Se for mesmo o extrato, exporta-o da app em períodos mais curtos e importa-os por ordem, do mais antigo ao mais recente.';

// The bytes of the file as text. The app writes UTF-8; a file saved again by a spreadsheet can come in UTF-16 (with or
// without its mark) or in Windows-1252, and is read in it, so that names keep their accents. enc says which.
export function decodeCsv(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dec = (enc) => new TextDecoder(enc).decode(b);
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { text: dec('utf-8'), enc: 'utf-8' };
  if (b[0] === 0xff && b[1] === 0xfe) return { text: dec('utf-16le'), enc: 'utf-16' };
  if (b[0] === 0xfe && b[1] === 0xff) return { text: dec('utf-16be'), enc: 'utf-16' };
  // UTF-16 without its mark: a zero in every other byte of the start.
  const n = Math.min(b.length, 400);
  let odd = 0, even = 0;
  for (let i = 0; i < n; i++) if (!b[i]) { if (i % 2) odd++; else even++; }
  if (n >= 4 && odd > n / 4) return { text: dec('utf-16le'), enc: 'utf-16' };
  if (n >= 4 && even > n / 4) return { text: dec('utf-16be'), enc: 'utf-16' };
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), enc: 'utf-8' }; } catch { return { text: dec('windows-1252'), enc: 'windows-1252' }; }
}

// Rows of the file. The separator is the one a first line "sep=;" names (Excel writes it), or else the one the header
// uses most, outside quotes: comma, semicolon or tab. The header is the first of the first lines that names the amount
// column, or the first line. nums: the line of the file where each row starts, as an editor counts them (the "sep="
// line and blank lines included). aberto: the line where a quote opens and never closes (0 when every quote closes).
export function csvRows(text) {
  let s = String(text || '').replace(/^\uFEFF/, '');
  let delim = null, line = 1;
  const sep = /^sep=(.)[ \t]*\r?\n/i.exec(s);
  if (sep) { delim = sep[1]; s = s.slice(sep[0].length); line = 2; }
  if (!delim) {
    const lines = s.split(/\r?\n/, 20), head = lines.find((l) => /amount/i.test(l)) ?? lines[0] ?? '';
    const n = { ',': 0, ';': 0, '\t': 0 };
    let q = false;
    for (const ch of head) { if (ch === '"') q = !q; else if (!q && ch in n) n[ch]++; }
    delim = n['\t'] > n[','] && n['\t'] > n[';'] ? '\t' : n[';'] > n[','] ? ';' : ',';
  }
  const rows = [], nums = [];
  let row = [], f = '', inq = false, from = 0, start = line;
  const end = () => { row.push(f); f = ''; if (row.length > 1 || row[0].trim() !== '') { rows.push(row); nums.push(start); } row = []; };
  for (let j = 0; j < s.length; j++) {
    const c = s.charAt(j), nl = c === '\n' || c === '\r';
    if (nl && c === '\r' && s.charAt(j + 1) === '\n') j++;
    if (inq) { if (c === '"') { if (s.charAt(j + 1) === '"') { f += '"'; j++; } else inq = false; } else f += nl ? '\n' : c; }
    else if (c === '"') { inq = true; from = line; }
    else if (c === delim) { row.push(f); f = ''; }
    else if (nl) end();
    else f += c;
    if (nl) { line++; if (!inq && !row.length && f === '') start = line; }
  }
  if (f !== '' || row.length) end();
  return { delim, rows, nums, aberto: inq ? from : 0 };
}

// Decimal convention: with a comma and a dot in the same number, the rightmost one decides; a repeated sign groups
// thousands; one sign followed by 1, 2 or 4 or more digits is decimal. Only the ambiguous case (one sign followed by
// 3 digits) follows dec, the file's convention: ';' reads a decimal comma, anything else a decimal dot (csvParse passes
// what the file's other numbers show, else its separator). A spreadsheet's (4,50) and −4,50 are negative. Not a
// number: null.
export function csvNum(v, dec0) {
  let s = String(v == null ? '' : v).replace(/[\s€ ]/g, '').replace(/−/g, '-');
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s);
  if (neg) s = s.slice(1, -1);
  const ic = s.lastIndexOf(','), id = s.lastIndexOf('.');
  let dec = null;
  if (ic >= 0 && id >= 0) dec = ic > id ? ',' : '.';
  else if (ic >= 0 || id >= 0) {
    const sep = ic >= 0 ? ',' : '.', nSep = s.split(sep).length - 1, after = s.length - Math.max(ic, id) - 1;
    if (nSep === 1) dec = after !== 3 ? sep : ((dec0 === ';') === (sep === ',') ? sep : null);
  }
  s = dec === ',' ? s.replace(/\./g, '').replace(',', '.') : dec === '.' ? s.replace(/,/g, '') : s.replace(/[.,]/g, '');
  if (!/^[-+]?\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s);
  return isFinite(n) ? (neg ? -Math.abs(n) : n) : null;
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

// A date as the export writes it (2026-01-05, with or without the time) or as a spreadsheet saves it again: 2026/01/05,
// 05/01/2026, 05.01.26. ordem 'md' reads month/day/year, the American order. A date that does not exist (2026-13-45,
// 31/02/2026) is no date.
export function isoDate(v, ordem = 'dm') {
  const s = String(v || '').trim();
  const ok = (y, mo, d) => { const t = new Date(Date.UTC(+y, +mo - 1, +d)); return t.getUTCFullYear() === +y && t.getUTCMonth() === +mo - 1 && t.getUTCDate() === +d; };
  const iso = (y, mo, d) => (ok(y, mo, d) ? y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2) : null);
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s);
  if (m) return iso(m[1], m[2], m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(s);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return ordem === 'md' ? iso(y, m[1], m[2]) : iso(y, m[2], m[1]); }
  return null;
}

// The columns of the Transaction export (2025-2026) and the types this page knows. A column the calculations use that
// is missing refuses the file; a type not in the list is read by its name and sign and shown to confirm.
const COLUMNS = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency',
  'original_amount', 'original_currency', 'fx_rate', 'description', 'transaction_id', 'counterparty_name', 'counterparty_iban', 'payment_reference', 'mcc_code'];
const NEEDED = ['category', 'symbol', 'shares', 'price', 'fee', 'tax'];
const KNOWN_TYPES = new Set(['BUY', 'SELL', 'DIVIDEND', 'INTEREST_PAYMENT', 'CUSTOMER_INBOUND', 'CUSTOMER_INPAYMENT', 'TRANSFER_INBOUND', 'TRANSFER_OUTBOUND',
  'TRANSFER_INSTANT_INBOUND', 'TRANSFER_INSTANT_OUTBOUND', 'TRANSFER_DIRECT_DEBIT_INBOUND', 'VIBAN_TRANSFER_INBOUND', 'VIBAN_TRANSFER_OUTBOUND', 'CARD_TRANSACTION']);
// Types read by what they mean, since the export does not say yet how it writes them: units that come as a reward
// (saveback, an offer), units that end (an expiry, a redemption), units that move without a trade (a transfer of
// securities, a split, a merger) and an advance tax on funds (Vorabpauschale), whose amount is the base, not money.
const BENEFIT = /SAVEBACK|REFERRAL|BONUS|GIFT|REWARD|PRESENT|FREE_SHARE|PERK/;
const ENDING = /EXPIR|KNOCK|REDEMPTION|MATURITY|REPAYMENT|LIQUIDAT|TERMINAT|DELIST/;
const UNITS_ONLY = /TRANSFER_IN_SECURITIES|TRANSFER_OUT_SECURITIES|SECURITIES_TRANSFER|DELIVERY|SPLIT|MERGE|SPIN|EXCHANGE|CONVERSION/;
const CHANGE = /SPLIT|MERGE|SPIN|EXCHANGE|CONVERSION/;
const PAYOUT = /DIVIDEND|COUPON|DISTRIBUTION/;
// A dividend paid in units of the security (a scrip or stock dividend).
const IN_KIND = /STOCK_DIV|SCRIP|IN_KIND/;
const UNDO = /CANCEL|STORNO|REVERS/;
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
// Asset classes read as the others without a word: funds, shares and exchange traded products.
const PLAIN_CLASSES = new Set(['', 'FUND', 'ETF', 'STOCK', 'ETC', 'ETN', 'ETP']);
const HOW = 'Na app Trade Republic: perfil › Extratos › Extratos de transações › Todas as transações › Criar.';
const SEP_NAME = { ',': 'vírgula', ';': 'ponto e vírgula', '\t': 'tabulação' };
const sepName = (d) => SEP_NAME[d] || '"' + d + '"';

const refuse = (t) => ({ ok: false, msgs: [{ t, tone: 'bad' }] });
// Column names of exports of other banks and of tools in other languages.
const FOREIGN = new Set(['datum', 'typ', 'betrag', 'buchung', 'buchungstag', 'buchungsdatum', 'valuta', 'wertstellung', 'umsatz', 'fecha', 'importe', 'tipo',
  'valor', 'montante', 'montant', 'data', 'importo', 'quantidade', 'preço', 'preco', 'descrição', 'descricao', 'beschreibung', 'movimento']);
// The first lines hold no header with date, type and amount: says what the file seems to be. rows: the first rows.
function notTheExport(rows) {
  // The row most like the export's header: with three of its columns or more, the format changed or was edited.
  let h0 = rows[0], best = 0;
  rows.forEach((r) => { const n = r.filter((x) => COLUMNS.includes(x)).length; if (n > best) { best = n; h0 = r; } });
  const has = (...n) => n.every((x) => h0.includes(x));
  if (has('value', 'note') || has('wert', 'notiz')) return 'Este ficheiro parece vir do pytr ou de outra ferramenta, não da app: o Folio lê o extrato de transações que a própria app cria. ' + HOW;
  if (best >= 3) {
    const miss = [['date', 'datetime'], ['type'], ['amount']].filter((alt) => !alt.some((c) => h0.includes(c))).map((alt) => alt[0]);
    return 'Parece o extrato de transações da Trade Republic, mas falta' + (miss.length > 1 ? 'm as colunas ' : ' a coluna ') + miss.join(', ') + ': o formato mudou ou o ficheiro foi alterado. Exporta-o de novo da app. ' + HOW;
  }
  if (h0.some((x) => FOREIGN.has(x))) return 'Os nomes das colunas não estão em inglês: parece um ficheiro de outro banco, ou traduzido. O extrato de transações da app traz as colunas date, type e amount. ' + HOW;
  const seen = h0.filter(Boolean).slice(0, 6);
  return 'Não parece o extrato de transações da Trade Republic: faltam as colunas date, type ou amount' + (seen.length ? ' (a primeira linha tem ' + seen.join(', ') + (h0.length > 6 ? ', …' : '') + ')' : '') + '. ' + HOW;
}

// opts.conta: the account_type to read when the file has several (by default, all of them, said in a warning).
export function csvParse(text, opts = {}) {
  const raw = String(text || '');
  if (/^\s*$/.test(raw)) return refuse('O ficheiro está vazio.');
  if (/^PK\u0003\u0004/.test(raw)) return refuse('É um ficheiro do Excel (.xlsx), não um CSV. Usa o CSV que a app cria; se o abriste no Excel, grava-o como "CSV UTF-8". ' + HOW);
  if (/^%PDF/.test(raw)) return refuse('É um PDF. O Folio lê o extrato de transações em CSV. ' + HOW);
  if (/\u0000/.test(raw.slice(0, 2000))) return refuse('O texto tem caracteres nulos: o ficheiro está noutra codificação (UTF-16?). Escolhe o ficheiro em vez de colar o texto, ou grava-o como "CSV UTF-8".');
  const P = csvRows(raw);
  if (P.aberto) return refuse('Há umas aspas que abrem na linha ' + P.aberto + ' e nunca fecham: o ficheiro está cortado ou foi alterado, e as linhas a seguir não se podem ler. Exporta-o de novo da app.');
  // The header: the first of the first 20 rows with date (or datetime), type and amount. Lines before it are a title.
  const low = (r) => r.map((h) => String(h).trim().toLowerCase());
  let h = -1;
  for (let k = 0; k < Math.min(P.rows.length, 20) && h < 0; k++) { const L = low(P.rows[k]); if (L.includes('type') && L.includes('amount') && (L.includes('date') || L.includes('datetime'))) h = k; }
  if (h < 0) return P.rows.length ? refuse(notTheExport(P.rows.slice(0, 20).map(low))) : refuse('O ficheiro não tem linhas de dados.');
  if (P.rows.length - h < 2) return refuse('O ficheiro só tem o cabeçalho, sem transações: na app, escolhe Todas as transações ou um período com movimentos.');
  const H = low(P.rows[h]);
  const ix = (nm) => H.indexOf(nm);
  const iD = ix('date'), iDT = ix('datetime'), iT = ix('type'), iA = ix('amount');
  // The columns the calculations use: without one of them a number would be read as zero, so the file is refused.
  const miss = NEEDED.filter((c) => ix(c) < 0);
  if (miss.length) return refuse('O formato do export mudou: faltam as colunas ' + miss.join(', ') + ', que as contas usam. Confirma o ficheiro antes de o usar.');
  const extraCols = H.filter((x) => x && !COLUMNS.includes(x));
  const iCat = ix('category'), iAC = ix('asset_class'), iN = ix('name'), iS = ix('symbol'), iSh = ix('shares'), iP = ix('price'), iF = ix('fee'), iTx = ix('tax'), iCur = ix('currency'), iId = ix('transaction_id'), iAcc = ix('account_type');
  const g = (r, i) => (i < 0 || r[i] == null ? '' : String(r[i]).trim());
  // Several exports pasted one after the other repeat the header: those rows are left out, and the repeated movements
  // count once by their transaction_id.
  const sameAsHeader = (r) => low(r).join('\u0001') === H.join('\u0001');
  const rawData = P.rows.slice(h + 1), data = rawData.filter((r) => !sameAsHeader(r));
  const cabecalhos = rawData.length - data.length;
  // The line of the file, as an editor shows it.
  const lineOf = (k) => 'Linha ' + P.nums[h + 1 + k];
  // The decimal sign: the one the file's unambiguous numbers use (0,5 or 1.234,56 against 0.5 or 1,234.56), or with
  // none, the one its separator suggests (comma: a dot; semicolon or tab: a comma, as a spreadsheet in Portugal saves).
  let virgulas = 0, pontos = 0;
  data.forEach((r) => [iSh, iP, iA, iF, iTx].forEach((i) => {
    const v = i < 0 ? '' : String(r[i] ?? '').replace(/[\s€ ()+\-−]/g, ''), ic = v.lastIndexOf(','), id = v.lastIndexOf('.');
    if (!/^[\d.,]+$/.test(v)) return;
    if (ic >= 0 && id >= 0) { if (ic > id) virgulas++; else pontos++; return; }
    const sp = ic >= 0 ? ',' : id >= 0 ? '.' : '';
    if (sp && v.split(sp).length === 2 && v.length - v.indexOf(sp) - 1 !== 3) { if (sp === ',') virgulas++; else pontos++; }
  }));
  const dec = virgulas > pontos ? ';' : pontos > virgulas ? ',' : P.delim === ',' ? ',' : ';';
  const N = (r, i) => (i < 0 ? null : csvNum(r[i], dec));

  // The whole file first: its accounts, the order of its dates, its currencies and whether units carry a sign.
  const contas = {}, moedas = {}, pct = {};
  let dm = false, md = false, barras = false, assinadas = false;
  data.forEach((r) => {
    const a = g(r, iAcc); if (a) contas[a] = (contas[a] || 0) + 1;
    const c = g(r, iCur).toUpperCase(); if (c) moedas[c] = (moedas[c] || 0) + 1;
    // The order of a date such as 03/07/2026: a part above 12 is the day; with the export's datetime beside it, the
    // two must name the same day.
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/.exec(g(r, iD) || g(r, iDT)), t = /^(\d{4})-(\d{2})-(\d{2})/.exec(g(r, iDT));
    if (m) {
      barras = true;
      if (+m[1] > 12) dm = true;
      if (+m[2] > 12) md = true;
      if (t && m[1] !== m[2]) { if (+m[1] === +t[3] && +m[2] === +t[2]) dm = true; else if (+m[1] === +t[2] && +m[2] === +t[3]) md = true; }
    }
    if ((N(r, iSh) || 0) < 0) assinadas = true;
    // Bonds are quoted in % of the nominal: units × price / 100 gives the amount, plus the interest accrued since the
    // last coupon, which the buyer pays (up to 10% more for a bond, 2% for anything else).
    const sh = N(r, iSh), px = N(r, iP), amt = Math.abs(N(r, iA) || 0), isin = g(r, iS).toUpperCase();
    if (sh && px && amt && ISIN.test(isin)) {
      const v1 = Math.abs(sh) * px, near = (v, tol) => Math.abs(amt - v) <= Math.max(0.5, tol * amt);
      if (!near(v1, 0.02) && near(v1 / 100, g(r, iAC).toUpperCase() === 'BOND' ? 0.1 : 0.02)) pct[isin] = true;
    }
  });
  const listaContas = Object.keys(contas).sort().map((id) => ({ id, n: contas[id] }));
  const conta = listaContas.length > 1 && opts.conta && contas[opts.conta] ? opts.conta : '';
  const outras = Object.keys(moedas).filter((c) => c !== 'EUR');
  if (outras.length && outras.reduce((s, c) => s + moedas[c], 0) === data.length) return refuse('O ficheiro é de uma conta em ' + outras.join(', ') + ': o Folio só lê contas em euros.');
  const ordem = md && !dm ? 'md' : 'dm';
  // A row longer than the header has a field with the separator and no quotes, which pushes the columns after it to
  // the right, unless every row ends in the same empty fields (a separator at the end of each line).
  const longas = data.filter((r) => r.length > H.length);
  const rabo = longas.length === data.length && longas.every((r) => r.length === longas[0].length && r.slice(H.length).every((x) => !String(x).trim()));

  const tx = [], mov = [], mig = [], names = {}, classes = {}, lastPx = {}, bad = [], warn = [], avisos = [], ids = {}, ign = {}, cnt = { B: 0, S: 0, DEP: 0, LEV: 0, JUR: 0, DIV: 0, OUT: 0, dup: 0 };
  const addIgn = (k) => { ign[k] = (ign[k] || 0) + 1; };
  // Things said once for the whole file, with their count and total: key -> { n, total, its: [...] }.
  const grupos = {};
  const soma = (k, v, it) => { const o = grupos[k] = grupos[k] || { n: 0, total: 0, its: [] }; o.n++; o.total += v || 0; if (it && !o.its.includes(it)) o.its.push(it); };
  if (iId < 0) avisos.push('O ficheiro não tem a coluna transaction_id: linhas repetidas não são detetadas.');
  if (cabecalhos) avisos.push('O cabeçalho repete-se ' + cabecalhos + ' vez(es): parecem vários ficheiros juntos. As linhas com o mesmo transaction_id contam uma vez' + (iId < 0 ? ', mas este ficheiro não tem essa coluna: confirma que nenhum período se repete.' : '.'));
  // A spreadsheet turns long numeric ids into 1,23E+17: different movements would look the same, so such ids are not used.
  const idsEstragados = iId >= 0 && data.some((r) => /^\d+([.,]\d+)?E\+?\d+$/i.test(g(r, iId)));
  if (idsEstragados) avisos.push('A coluna transaction_id tem números em notação científica (por exemplo 1,23E+17), como uma folha de cálculo os grava: linhas repetidas não são detetadas. Usa o ficheiro tal como a app o cria.');
  if (h > 0) avisos.push('Há ' + h + ' linha(s) antes do cabeçalho, que ficam de fora: o export da app começa pelo cabeçalho. Confirma que o ficheiro não foi alterado.');
  if (listaContas.length > 1) {
    avisos.push('O ficheiro tem linhas de ' + listaContas.length + ' contas (' + listaContas.map((c) => c.id + ': ' + c.n + (c.n === 1 ? ' linha' : ' linhas')).join('; ') + '). ' +
      (conta ? 'Só a conta ' + conta + ' é lida; as outras ficam de fora.' : 'Estão juntas numa só carteira. Se forem contas diferentes (por exemplo, a de um filho ou uma conta poupança-reforma), escolhe qual importar.'));
  }
  if (ordem === 'md') avisos.push('As datas estão no formato mês/dia/ano (americano), e foram lidas assim. Confirma as datas na pré-visualização.');
  else if (barras && !dm) avisos.push('Nenhuma data do ficheiro tem o dia acima de 12, e por isso não se sabe se estão como dia/mês ou mês/dia: foram lidas como dia/mês/ano. Se o ficheiro veio de um programa em inglês (americano), as datas ficam trocadas: confirma-as na pré-visualização.');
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
  const un = (v) => fmt(Math.abs(v), 6).replace(/,?0+$/, '');
  let de = null, ate = null, negativos = 0, comprasPos = 0, semConta = 0;
  // Rewards paid in cash (a saveback, a referral bonus): each pays at most one reward bought in units or in crypto.
  const creditos = [];
  const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  const credito = (d, v) => {
    let c = null;
    creditos.forEach((x) => { if (!x.usado && Math.abs(x.v - v) <= 0.01 && dias(x.d, d) <= 35 && (!c || dias(x.d, d) < dias(c.d, d))) c = x; });
    if (c) c.usado = true;
    return !!c;
  };
  const periodo = (d) => { if (de === null || d < de) de = d; if (ate === null || d > ate) ate = d; };
  const titulos = [], criptoPremios = []; // decided once the whole file is read
  for (let k = 0; k < rawData.length; k++) {
    const r = rawData[k], L = lineOf(k);
    if (sameAsHeader(r)) continue;
    // A field with the separator and no quotes pushes the columns to the right: every number after it is wrong.
    if (r.length > H.length && !rabo) { bad.push(L + ': tem ' + r.length + ' campos e o cabeçalho ' + H.length + '. Um campo com ' + sepName(P.delim) + ' e sem aspas desalinha as colunas: exporta de novo da app, sem gravar o ficheiro noutro programa.'); continue; }
    const acc = g(r, iAcc);
    if (conta && acc && acc !== conta) { addIgn('outra conta (' + acc + ')'); continue; }
    if (conta && !acc) semConta++;
    const d = isoDate(g(r, iD), ordem) || isoDate(g(r, iDT), ordem);
    if (!d) { bad.push(L + ': data inválida (' + (g(r, iD) || g(r, iDT) || 'vazia') + ').'); continue; }
    const type = g(r, iT).toUpperCase(), cat = g(r, iCat).toUpperCase(), ac = g(r, iAC).toUpperCase();
    const isin = g(r, iS).toUpperCase(), cur = g(r, iCur).toUpperCase(), id = g(r, iId);
    const amount = N(r, iA), feeS = N(r, iF) || 0, taxS = N(r, iTx) || 0, fee = Math.abs(feeS), tax = Math.abs(taxS), sh = N(r, iSh), px = N(r, iP);
    if (id && !idsEstragados) { if (ids[id]) { cnt.dup++; continue; } ids[id] = 1; }
    if (cur && cur !== 'EUR') { addIgn('moeda ' + cur); soma('moeda ' + cur, amount); continue; }
    if (amount !== null && Math.abs(amount) > 1000000) { bad.push(L + ': valor de ' + fmt(amount, 2) + ' € implausível. Convenção decimal inesperada ou ficheiro alterado.'); continue; }
    if (amount !== null && amount < 0) negativos++;
    // Every row moves the account by amount + fee + tax, with the signs of the file.
    const net = r2((amount || 0) + feeS + taxS);
    // Crypto stays out of the positions, but the euros a crypto trade takes or brings move the account all the same.
    if (/CRYPTO/.test(type) || /CRYPTO/.test(ac) || /^XF/.test(isin)) {
      addIgn('cripto (fora das posições; o dinheiro conta no saldo)');
      // A reward bought in crypto (saveback) is paid by Trade Republic: its debit counts only once the credit is seen.
      if (net && BENEFIT.test(type) && net < 0) criptoPremios.push({ d, net, amount });
      else if (net) { periodo(d); mov.push({ d, t: 'OUT', v: net, orig: 'CRYPTO' }); soma('cripto', net); }
      continue;
    }
    if (type.indexOf('MIGRATION') >= 0) { if (isin) mig.push({ d, isin, px: px ? Math.abs(px) : null }); addIgn('MIGRATION (lotes originais mantidos)'); continue; }
    const validIsin = ISIN.test(isin), payout = PAYOUT.test(type) || /INTEREST/.test(type);
    // A dividend paid in units: a stock dividend, or a dividend with units and no amount.
    const inKind = sh > 0 && (IN_KIND.test(type) || (PAYOUT.test(type) && !amount));
    const semTroca = !/BUY|SELL/.test(type) && !UNDO.test(type) && (BENEFIT.test(type) || UNITS_ONLY.test(type) || cat === 'DELIVERY' || cat === 'CORPORATE_ACTION');
    // Units that stay and money that comes in (a return of capital): the units are the holding, and the row is money.
    const recebe = sh > 0 && amount > 0 && !inKind && !BENEFIT.test(type) && !payout && (semTroca || (cat === 'CASH' && !/BUY|SELL/.test(type) && !UNDO.test(type)));
    // Units without a trade: decided after the whole file (see below).
    if (sh && validIsin && !/BUY|SELL/.test(type) && !recebe && (inKind || (!payout && !(sh < 0 && ENDING.test(type)) && semTroca))) {
      if (ac) classes[isin] = ac;
      titulos.push({ L, d, type, isin, sh: sh * (pct[isin] ? 0.01 : 1), px, amount, feeS, taxS, nome: g(r, iN), beneficio: BENEFIT.test(type) && !inKind, inKind });
      continue;
    }
    periodo(d);
    const ending = !!sh && sh < 0 && validIsin && ENDING.test(type);
    const trade = /BUY|SELL/.test(type) || (validIsin && !!sh && !payout && !recebe);
    if (trade) {
      // A security that ends (an expiry, a knock-out) without an amount pays nothing: a sale at 0 €.
      const amt = amount === null && ending ? 0 : amount;
      if (!validIsin || !sh || amt === null) { bad.push(L + ': operação ' + (type || 'sem tipo') + ' sem ISIN, unidades ou valor.'); continue; }
      // The side: BUY or SELL by name, unless the row undoes one (a cancellation); otherwise by the sign of the amount
      // (money in: units out), which is what moves the account, or of the units when the row has no amount. Units
      // signed against the amount are said.
      const undo = UNDO.test(type);
      const byName = undo ? null : /SELL/.test(type) ? true : /BUY/.test(type) ? false : null;
      const sell = byName !== null ? byName : ending || (amt ? amt > 0 : sh < 0);
      const contra = byName === null && !!amt && assinadas && (sh < 0) !== (amt > 0);
      if (byName === null) warn.push(L + ': tipo ' + type + ' tratado como ' + (sell ? 'venda' : 'compra') + (amount === null ? ' a 0 € (as unidades deixam de existir e a linha não tem valor)' : contra ? ': as unidades (' + fmt(sh, 6).replace(/,?0+$/, '') + ') têm o sinal contrário ao do valor (' + fmt(amt, 2) + ' €), e conta o valor, que é o que mexe na conta. Confirma na app' : undo ? ' (anula uma operação: lida pelo sinal do valor)' : ' (tem unidades e valor)') + '.');
      if (byName === false && amt > 0) comprasPos++;
      if (g(r, iN)) names[isin] = g(r, iN);
      if (ac) classes[isin] = ac;
      if (ac && !PLAIN_CLASSES.has(ac) && ac !== 'BOND') soma('classe ' + ac, 0, isin);
      novo(type, amt);
      // A bond quoted in % of the nominal counts its units in blocks of 100 € of nominal, so that its price is the quote
      // the app shows and the refresh brings (1.000 € of nominal at 99,50 are 10 units at 99,50 €).
      const u = Math.abs(sh) * (pct[isin] ? 0.01 : 1), bond = ac === 'BOND' || !!pct[isin], tol = bond ? 0.1 : 0.02;
      if (bond) soma('obrigacao', 0, isin);
      if (sell) {
        // amt: the gross proceeds; fee: every cost of the sale (fee and tax), so the account gets amt - fee. tax: the part
        // of fee that is tax, so that Posições can tell the commissions; data imported before it was kept lacks it.
        tx.push({ d, t: 'S', isin, un: u, amt: r2(Math.abs(amt)), fee: r2(fee + tax), tax });
        if (!bond && amt) grossCheck(L, 'venda', amt, u, px);
        cnt.S++;
      } else {
        const tot = r2(Math.abs(amt) + fee + tax), off = px ? Math.abs(Math.abs(amt) - u * px) > Math.max(0.5, tol * Math.abs(amt)) : false;
        if (px && !off && !bond) grossCheck(L, 'compra', amt, u, px);
        if (off) bad.push(L + ': unidades × preço (' + fmt(u * px, 2) + ') não bate com o valor (' + fmt(Math.abs(amt), 2) + '). Convenção decimal inesperada ou ficheiro alterado.');
        tx.push({ d, t: 'B', isin, un: u, amt: tot, fee, tax });
        const p = px || Math.abs(amt) / u;
        if (p > 0 && (!lastPx[isin] || d >= lastPx[isin].d)) lastPx[isin] = { p: r2(p * 1e4) / 1e4, d, src: 'compra' };
        cnt.B++;
      }
    } else if (amount === null && !feeS && !taxS) addIgn('sem valor: ' + (type || 'sem tipo'));
    else {
      // An advance tax on funds (PRE_DETERMINED_TAX_BASE): the amount is the base of the tax, and only the tax is paid.
      const base = /TAX_BASE/.test(type), v = base ? r2(feeS + taxS) : net;
      if (base && amount && !v) warn.push(L + ': ' + type + ' de ' + fmt(amount, 2) + ' € sem imposto: o valor é a base do imposto sobre fundos, não dinheiro, e não mexe no saldo. Se a app mostrar esse valor a sair da conta, o saldo fica diferente.');
      const other = (why) => { mov.push({ d, t: 'OUT', v, orig: type }); cnt.OUT++; if (why) warn.push(L + ': ' + why); };
      // Interest that a security pays (a bond's coupon) is income of the security, as a dividend, not interest of the account.
      const coupon = /INTEREST/.test(type) && validIsin && !PAYOUT.test(type);
      if (PAYOUT.test(type) || coupon) { novo(type, amount); mov.push({ d, t: 'DIV', v, tax, ...(validIsin ? { isin } : {}) }); cnt.DIV++; if (coupon) soma('cupao', v, isin); }
      else if (/INTEREST/.test(type)) { novo(type, amount); mov.push({ d, t: 'JUR', v, tax }); cnt.JUR++; }
      else if (amount !== null && /INBOUND|DEPOSIT|INPAYMENT/.test(type)) {
        novo(type, amount);
        if (amount > 0) { mov.push({ d, t: 'DEP', v }); cnt.DEP++; }
        else other(type + ' de ' + fmt(amount, 2) + ' €: um valor negativo sai da conta; contado como outro movimento, não como depósito.');
      } else if (amount !== null && /OUTBOUND|WITHDRAW/.test(type)) {
        novo(type, amount);
        if (amount < 0) { mov.push({ d, t: 'LEV', v }); cnt.LEV++; }
        else other(type + ' de ' + fmt(amount, 2) + ' €: um valor positivo entra na conta; contado como outro movimento, não como levantamento.');
      } else if (v) {
        // Any other row that moves money, whatever its category: a card payment, a fee, a tax, a reward paid in cash.
        novo(type, v);
        if (BENEFIT.test(type) && v > 0) creditos.push({ d, v });
        other(recebe ? type + ' com ' + un(sh) + ' unidades de ' + isin + ' e ' + fmt(amount, 2) + ' € que entram: as unidades são as que já tens, e o valor conta como outro movimento da conta. Se for uma devolução de capital, o custo desses títulos devia baixar: as mais-valias ficam sobrestimadas.' : '');
      } else addIgn(base ? type + ' (base do imposto, sem imposto)' : BENEFIT.test(type) || UNITS_ONLY.test(type) ? type + ' (neutra)' : 'outro: ' + (type || 'sem tipo'));
    }
  }

  // Units that came or went without a trade. A reward, a dividend in units, or units that come in on a day when none
  // leave (a transfer from another bank), become a lot, at the amount of the row, or else units × price, or else 0 €.
  // A reward with a negative amount was paid by the account when the file has its credit in cash (the same value,
  // within 35 days); otherwise its value comes from outside and does not move the account. A dividend in units counts
  // its value as a dividend. Units that leave for money on a day when none come in (a takeover paid in cash) are a sale.
  // Other units that leave, or that come and leave the same day (a split, a merger, a change of ISIN), do not enter the
  // positions: how the export writes them is not known yet. Every case is said.
  criptoPremios.forEach((c) => {
    if (credito(c.d, Math.abs(c.amount || c.net))) { periodo(c.d); mov.push({ d: c.d, t: 'OUT', v: c.net, orig: 'CRYPTO' }); soma('cripto', c.net); } else soma('criptoPremio', c.net);
  });
  const saem = {}, chegam = {};
  titulos.forEach((t) => { if (t.sh < 0) saem[t.d] = true; else chegam[t.d] = true; });
  const entram = [], naoEntram = [];
  titulos.forEach((t) => {
    const custos = Math.abs(t.feeS) + Math.abs(t.taxS);
    if (t.sh > 0 && (t.beneficio || t.inKind || (!saem[t.d] && !CHANGE.test(t.type)))) {
      const pago = t.amount !== null && t.amount < 0 && !t.inKind && (!t.beneficio || credito(t.d, Math.abs(t.amount)));
      const custo = r2(t.amount ? Math.abs(t.amount) : t.px ? Math.abs(t.sh) * t.px : 0);
      periodo(t.d);
      // ent: units that came without a buy of the user's, which the plan and the monthly contribution leave out.
      tx.push({ d: t.d, t: 'B', isin: t.isin, un: Math.abs(t.sh), amt: r2(custo + custos), fee: Math.abs(t.feeS), tax: Math.abs(t.taxS), ent: t.type });
      cnt.B++;
      if (!pago && custo) { if (t.inKind) { mov.push({ d: t.d, t: 'DIV', v: custo, tax: 0, isin: t.isin }); cnt.DIV++; } else { mov.push({ d: t.d, t: 'OUT', v: custo, orig: t.type }); cnt.OUT++; } }
      if (t.nome) names[t.isin] = t.nome;
      const p = t.px || (custo ? custo / Math.abs(t.sh) : 0);
      if (p > 0 && (!lastPx[t.isin] || t.d >= lastPx[t.isin].d)) lastPx[t.isin] = { p: r2(p * 1e4) / 1e4, d: t.d, src: 'entrada' };
      novo(t.type, custo);
      entram.push({ ...t, custo, pago });
    } else if (t.sh < 0 && t.amount > 0 && !chegam[t.d]) {
      periodo(t.d);
      tx.push({ d: t.d, t: 'S', isin: t.isin, un: Math.abs(t.sh), amt: r2(t.amount), fee: r2(custos), tax: Math.abs(t.taxS) });
      cnt.S++;
      if (t.nome) names[t.isin] = t.nome;
      novo(t.type, t.amount);
      warn.push(t.L + ': ' + t.type + ' com ' + un(t.sh) + ' unidades de ' + t.isin + ' que saem e ' + fmt(t.amount, 2) + ' € que entram: lida como venda (uma oferta pública ou uma fusão paga em dinheiro). Confirma na app.');
    } else {
      // The units stay out; what the row charged (a transfer fee) still leaves the account.
      if (custos) { periodo(t.d); mov.push({ d: t.d, t: 'OUT', v: r2(t.feeS + t.taxS), orig: t.type }); cnt.OUT++; }
      addIgn(t.type + ' (unidades fora das posições)');
      naoEntram.push({ d: t.d, isin: t.isin, un: t.sh, tipo: t.type });
      warn.push(t.L + ': ' + t.type + ' com ' + un(t.sh) + ' unidades de ' + t.isin + ' não entra nas posições. Se mudou as unidades que tens (desdobramento, troca de títulos, transferência para outro banco), as posições e o custo ficam errados: confirma na app da Trade Republic.' +
        (t.amount ? ' O valor da linha (' + fmt(t.amount, 2) + ' €) não conta no saldo.' : ''));
    }
  });
  const few = (list, f) => list.slice(0, 3).map(f).join('; ') + (list.length > 3 ? '; e mais ' + (list.length - 3) : '');
  if (entram.length) {
    const sem = entram.filter((t) => !t.custo);
    avisos.push('Entradas de títulos sem compra (' + few(entram, (t) => t.type + ' de ' + un(t.sh) + ' un. de ' + t.isin + ' a ' + dt(t.d) + ', ' + fmt(t.custo, 2) + ' €') + ') contam como lotes, com o valor da linha (ou unidades × preço) como custo' +
      (entram.some((t) => !t.pago && !t.inKind) ? '; o valor que vem de fora da conta conta como dinheiro posto, não como ganho' : '') + (entram.some((t) => t.inKind) ? '; o de um dividendo em títulos conta como dividendo' : '') + '. Confirma o custo de aquisição: se for outro, as mais-valias e o IRS ficam errados.' +
      (sem.length ? ' ' + sem.length + ' sem valor nem preço ficam a custo 0 € e valem 0 € até haver preço (escreve-o em Dados ou atualiza): o ganho e o IRS dessas unidades ficam sobrestimados.' : ''));
  }
  const G = (k) => grupos[k];
  if (semConta) avisos.push(semConta + ' linha(s) sem conta (account_type vazio) foram lidas com a conta ' + conta + '. Se forem de outra conta, o saldo fica diferente.');
  if (G('criptoPremio')) avisos.push(G('criptoPremio').n + ' prémio(s) em cripto (' + fmt(-G('criptoPremio').total, 2) + ' €) não mexem no saldo: sem o crédito do prémio no ficheiro, foi a Trade Republic a pagar.');
  if (G('cripto')) avisos.push(G('cripto').n + ' linha(s) de cripto ficam fora das posições, mas o dinheiro que moveram (' + fmt(G('cripto').total, 2) + ' €) conta no saldo da conta, como saída ou entrada. O património não inclui a cripto.');
  Object.keys(grupos).filter((k) => /^moeda /.test(k)).forEach((k) => avisos.push(G(k).n + ' linha(s) em ' + k.slice(6) + ' (' + fmt(G(k).total, 2) + ' ' + k.slice(6) + ') ficam de fora: o Folio só conta euros. Se mexeram na conta em euros, o saldo fica diferente do da app.'));
  if (G('obrigacao')) avisos.push(G('obrigacao').its.join(', ') + ': obrigações. ' + (G('obrigacao').its.some((i) => pct[i]) ? 'Cotadas em percentagem do valor nominal, contam em unidades de 100 € de nominal (1.000 € são 10 unidades), para o preço ser o da cotação. ' : '') + 'O custo é o valor de cada linha, com os juros corridos. Confirma a classe (Defensivo) em Instrumentos e o valor na app.');
  if (G('cupao')) avisos.push(G('cupao').n + ' linha(s) de juros de um título (' + G('cupao').its.join(', ') + ', ' + fmt(G('cupao').total, 2) + ' €) contam como rendimento do título, com os dividendos, e não como juros da conta.');
  Object.keys(grupos).filter((k) => /^classe /.test(k)).forEach((k) => avisos.push('Classe de ativo ' + k.slice(7) + ' (' + G(k).its.join(', ') + '): lida como compras e vendas, com a classe dada pelo nome. Confirma a classe em Instrumentos: o risco destes produtos é outro.'));
  const semEx = Object.keys(classes).filter((i) => semExcl(classes[i]) && tx.some((t) => t.isin === i));
  if (semEx.length) avisos.push(semEx.map((i) => i + ' (' + classes[i] + ')').join(', ') + ': sem a exclusão de 10%, 20% ou 30% pela antiguidade, que a lei só dá a valores mobiliários admitidos à negociação e a fundos abertos (Código do IRS, artigo 43.º, n.º 5). Um derivado, um warrant ou um certificado (ETC incluído) paga IRS sobre todo o ganho.');
  if (cnt.B && !negativos) avisos.push('O ficheiro não tem nenhum valor negativo: os sinais parecem ter sido tirados (por exemplo, ao gravá-lo noutro programa). As compras contam como saída na mesma, mas os outros movimentos não se distinguem. Exporta de novo da app.');
  else if (comprasPos) avisos.push(comprasPos + ' compra(s) com valor positivo: contam como saída da conta. Confirma o ficheiro.');
  if (!tx.length && !mov.length) {
    const why = Object.keys(ign).map((k) => ign[k] + ' ' + k).join('; ');
    return { ok: false, msgs: [{ t: 'Nenhuma transação reconhecida no ficheiro' + (why ? ' (ignoradas: ' + why + ')' : '') + '.', tone: 'bad' }].concat(bad.slice(0, 5).map((b) => ({ t: b, tone: 'bad' }))) };
  }
  const novos = Object.keys(tipos).sort().map((k) => ({ tipo: k, n: tipos[k].n, total: r2(tipos[k].total) }));
  return { ok: true, delim: P.delim, decimal: dec === ';' ? ',' : '.', linhas: data.length, tx, mov, mig, names, classes, lastPx, bad, warn: avisos.concat(warn), ign, cnt, de, ate, novos, extraCols, contas: listaContas, conta, ordem, titulos: naoEntram };
}

// The reading of the file in use: 4 since 2026-12-22 (the asset class of each ISIN, for the exclusion by holding period), 3 since 2026-12-20 (any account and any export file), 2 since 2026-12-15 (fees and tax
// apart from the gross amount). Data read by an earlier one stays as it was until a full file replaces it.
export const READING = 4;
// Data imported before the reading of 2026-12-15 that it would change: sales, interest or dividends with tax, card
// top-ups and inbound rows counted by their sign. Data of the reading of 2026-12-15, which left out the money of crypto
// trades and read rewards in units, bonds, coupons and units without a trade otherwise: the stored data does not
// keep what it left out, so all of it is flagged. A full file reads them again.
export const OLD_READING = 'Os dados foram lidos por uma versão anterior do import, que lia mal a comissão e o imposto das vendas, dos juros, dos dividendos e dos carregamentos com cartão. Carrega de novo o CSV com o histórico completo para os corrigir.';
export const OLD_READING_2 = 'Os dados foram lidos por uma versão anterior do import, que deixava de fora o dinheiro das compras e vendas de cripto e lia de outra forma o saveback, as obrigações, os cupões e os títulos que entram ou saem sem compra. Se o teu ficheiro tiver algum destes, o saldo ou as posições podem estar diferentes da app: carrega de novo o CSV com o histórico completo.';
// Data of the reading of 2026-12-20 lacks the asset classes: it matters only with a product outside the list of known
// ETFs, which may be a derivative or a certificate without the exclusion by holding period.
export const OLD_READING_3 = 'Os dados foram lidos antes de o Folio guardar a classe de cada produto. Há produtos fora da lista de ETF conhecidos: se algum for um derivado, um warrant ou um certificado (ETC incluído), não tem a exclusão pela antiguidade, e o IRS que a página mostra fica baixo demais. Carrega de novo o CSV com o histórico completo.';
// Data of the first reading lacks the classes too: it is flagged for either reason, with the message of the first.
const CONHECIDOS = new Set(EQUITY.concat(DEFENSIVE).map((i) => i.isin));
const semClasse = (M) => M.tx.some((t) => !CONHECIDOS.has(t.isin) && !(M.classes || {})[t.isin]);
const primeira = (M) => M.imp !== 2 && M.imp !== 3 && (M.tx.some((t) => t.t === 'S') || M.mov.some((m) => m.tax > 0 || /INPAYMENT|INBOUND|DEPOSIT/.test(m.orig || '')));
export function oldReading(M) {
  if (!M || !M.csv || M.imp >= READING) return false;
  return M.imp === 2 || primeira(M) || semClasse(M);
}
export const oldReadingMsg = (M) => (M && M.imp === 2 ? OLD_READING_2 : M && primeira(M) ? OLD_READING : OLD_READING_3);

// The account a file was read for: the one chosen, or the only one it has.
const contaDe = (P) => P.conta || (P.contas && P.contas.length === 1 ? P.contas[0].id : '');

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
  const nomes = { ...(b.nomes || {}), ...P.names }, classes = { ...(b.classes || {}), ...(P.classes || {}) };
  return {
    v: 1, fonte: 'csv', ref: full ? P.ate : (P.ate > b.ref ? P.ate : b.ref),
    tx: b.tx.filter(keep).concat(P.tx), mov: b.mov.filter(keep).concat(P.mov), mig: (b.mig || []).filter(keep).concat(P.mig || []), precos, nomes, classes,
    // imp: the reading (READING); data kept from an earlier one keeps its mark until a full file replaces it.
    imp: full ? READING : b.imp || 1,
    csv: { nome: nome || 'texto colado', em: today, de: P.de, ate: P.ate, linhas: P.linhas, full, ...(contaDe(P) ? { conta: contaDe(P) } : {}) },
  };
}

const LAB = { B: 'Compra', S: 'Venda', DEP: 'Depósito', LEV: 'Levantamento', JUR: 'Juros', DIV: 'Dividendos', OUT: 'Outro' };
const RANK = { Depósito: 0, Juros: 1, Dividendos: 1, Outro: 1, Compra: 2, Venda: 3, Levantamento: 4 };

// What applying the file would do, before anything changes: counts, warnings, the movements after the data the
// page already has, and whether applying is blocked (lines with errors, sells without lots, or a full file that
// ends before the data already known) or must be confirmed (rever: types not known yet, or sells short only by units
// that came without a trade). opts: { conta (the account to read, else the one read last time), enc (decodeCsv) }.
export function preview(text, nome, base, inst, today = isoToday(), opts = {}) {
  const P = csvParse(text, { conta: opts.conta !== undefined ? opts.conta : (base && base.csv && base.csv.conta) || '' });
  if (!P.ok) return { ok: false, msgs: P.msgs };
  const M = merge(base, P, nome, today);
  inst = inst.com(M.classes); // the file brings the classes of its own products
  const C = calc(M, inst), ref0 = base ? base.ref : null;
  const log = [];
  if (P.bad.length) log.push({ t: P.bad.length + ' linha(s) com erro: a importação fica bloqueada até o ficheiro estar certo.', tone: 'bad' });
  P.bad.slice(0, 8).forEach((b) => log.push({ t: b, tone: 'bad' }));
  // A sale short of lots is a file that misses buys, unless units of that ISIN came or went before it without a trade
  // (a split, a transfer): then no export fixes it, and the file can be applied once confirmed. A short the page
  // already had, kept from the data applied before, was confirmed then.
  const tk = (isin) => inst(isin, M.nomes[isin]).tk;
  const sem = (s) => P.titulos.filter((t) => t.isin === s.isin && t.d <= s.d);
  const antes = new Set(base && !M.csv.full ? calc(base, inst).short.map((s) => s.isin + '|' + s.d) : []);
  const curtos = C.short.filter((s) => !antes.has(s.isin + '|' + s.d));
  const curtoExplicado = curtos.length > 0 && curtos.every((s) => sem(s).length);
  if (curtos.length && !curtoExplicado) log.push({ t: 'Há vendas sem lotes suficientes (' + curtos.map((s) => tk(s.isin) + ' a ' + dt(s.d)).join(', ') + '): falta histórico de compras. Exporta o período completo.', tone: 'bad' });
  if (curtoExplicado) log.push({ t: 'Há vendas sem lotes suficientes (' + curtos.map((s) => tk(s.isin) + ' a ' + dt(s.d) + ', depois de ' + sem(s).map((t) => t.tipo + ' a ' + dt(t.d)).join(', ')).join('; ') + '): as unidades dessas linhas não entram nas posições, e por isso faltam lotes. As mais-valias dessas vendas e as posições desses produtos ficam erradas. Confirma na app antes de aplicar.', tone: 'warn' });
  // A file of another account than the portfolio's: applying it replaces, or mixes in, that account's movements.
  const contaAntes = base && base.csv && base.csv.conta, outraConta = !!(contaAntes && contaDe(P) && contaDe(P) !== contaAntes);
  if (outraConta) log.push({ t: 'A carteira foi importada da conta ' + contaAntes + ' e este ficheiro é da conta ' + contaDe(P) + ': ' + (M.csv.full ? 'aplicá-lo substitui tudo pelos movimentos dessa conta.' : 'aplicá-lo junta as duas contas, e o período do ficheiro fica só com essa.') + ' Confirma que é o ficheiro certo.', tone: 'warn' });
  const older = !!(ref0 && M.csv.full && P.ate < ref0);
  if (older) log.push({ t: 'O ficheiro termina a ' + dt(P.ate) + ', antes dos dados que a página já tem (até ' + dt(ref0) + '): aplicá-lo apagava os movimentos entre essas datas. Exporta da app o histórico até hoje.', tone: 'bad' });
  if (ref0 && !M.csv.full && P.de > addY(ref0, 0, 1)) log.push({ t: 'O primeiro movimento do ficheiro é de ' + dt(P.de) + ' e a página tinha dados até ' + dt(ref0) + '. Se o export começou em ' + dt(ref0) + ' ou antes, está completo; se começou depois, exporta a partir de ' + dt(ref0) + '.', tone: 'warn' });
  // A partial file keeps the data read before it: if an earlier reading read it, it stays so.
  if (!M.csv.full && oldReading(M)) log.push({ t: oldReadingMsg(M), tone: 'warn' });
  if (P.ate > today) log.push({ t: 'O ficheiro tem movimentos depois de hoje (até ' + dt(P.ate) + '): as datas foram mal lidas ou o ficheiro foi alterado. Confirma o formato das datas.', tone: 'warn' });
  if (opts.enc && opts.enc !== 'utf-8') log.push({ t: 'O ficheiro não está em UTF-8, como a app o cria, e foi lido em ' + opts.enc.toUpperCase() + ': foi gravado de novo noutro programa. Confirma os nomes e os valores.', tone: 'warn' });
  if (P.novos.length) log.push({ t: 'Tipos de linha que esta página ainda não conhece: ' + P.novos.map((x) => x.tipo + ' (' + x.n + (x.n === 1 ? ' linha' : ' linhas') + ', ' + fmt(x.total, 2) + ' €)').join('; ') + '. Foram lidos pelo nome e pelo sinal. Confirma antes de aplicar.', tone: 'warn' });
  P.warn.slice(0, 8).forEach((w) => log.push({ t: w, tone: 'warn' }));
  if (P.warn.length > 8) log.push({ t: 'Mais ' + (P.warn.length - 8) + ' aviso(s).', tone: 'warn' });
  C.pos.forEach((p) => { if (p.auto) log.push({ t: p.tk + ': produto novo, ' + p.auto + ' (' + p.classe + '). Confirma a classe e o peso dos EUA nas preferências, em Instrumentos.', tone: 'warn', produto: true }); });
  let novos = [];
  const after = (d) => !ref0 || d > ref0;
  M.tx.forEach((t) => { if (after(t.d)) novos.push({ d: t.d, tipo: LAB[t.t], tk: tk(t.isin), un: fmt(t.un, 6), val: fmt(t.t === 'B' ? -t.amt : t.amt - (t.fee || 0), 2) + ' €' }); });
  M.mov.forEach((m) => { if (after(m.d)) novos.push({ d: m.d, tipo: LAB[m.t], tk: m.orig === 'CRYPTO' ? 'cripto' : '', un: '', val: (m.v > 0 ? '+' : '') + fmt(m.v, 2) + ' €' }); });
  novos.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : RANK[a.tipo] - RANK[b.tipo]));
  novos = novos.map((x) => ({ ...x, data: dt(x.d) }));
  const ignTxt = Object.keys(P.ign).map((k) => P.ign[k] + ' ' + k).join('; ');
  const c = P.cnt;
  const stats = [
    ['Linhas lidas', String(P.linhas) + ' (separador ' + sepName(P.delim) + (P.decimal === ',' ? ', vírgula decimal' : '') + ')'],
    ['Período do ficheiro', dt(P.de) + ' a ' + dt(P.ate)],
    ['Modo', M.csv.full ? 'histórico completo: substitui tudo' : 'parcial: substitui ' + dt(P.de) + ' a ' + dt(P.ate)],
    ['Compras / vendas', c.B + ' / ' + c.S],
    ['Depósitos / levantamentos', c.DEP + ' / ' + c.LEV],
    ['Juros / dividendos / outros', c.JUR + ' / ' + c.DIV + ' / ' + c.OUT],
    ['Ignoradas', ignTxt || 'nenhuma'],
    ['Depois de aplicar', fmt(C.T, 2) + ' € · ' + C.openLots.length + ' lotes · conta ' + fmt(C.CASH, 2) + ' €'],
  ];
  if (P.contas.length > 1) stats.splice(1, 0, ['Conta', P.conta ? P.conta + ' (de ' + P.contas.length + ' no ficheiro)' : 'todas as ' + P.contas.length + ' do ficheiro, juntas']);
  if (opts.enc && opts.enc !== 'utf-8') stats.push(['Codificação', opts.enc.toUpperCase()]);
  if (P.extraCols.length) stats.push(['Colunas novas no ficheiro', P.extraCols.join(', ') + ' (não usadas)']);
  if (c.dup) stats.push(['Repetidas (mesmo transaction_id)', String(c.dup)]);
  const block = P.bad.length > 0 || (curtos.length > 0 && !curtoExplicado) || older;
  const rever = !block && (P.novos.length > 0 || curtoExplicado || outraConta);
  // aviso: something to read before applying, beyond the notes on new products.
  const aviso = log.some((l) => l.tone !== 'ok' && !l.produto);
  return {
    ok: true, M, nome: nome || 'texto colado', stats, log, novos, block, rever, aviso, ref0, tipos: P.novos, contas: P.contas, conta: P.conta,
    msgs: [{ t: block ? 'Ficheiro lido com erros: vê a pré-visualização.' : aviso ? 'Ficheiro lido, com avisos. Confere a pré-visualização antes de aplicar.' : 'Ficheiro lido. Confere a pré-visualização e carrega em Aplicar.', tone: block ? 'bad' : aviso ? 'warn' : 'ok' }],
  };
}

// A plain text summary of the data in use, to keep or paste elsewhere.
export function summary(C, M, demo = false) {
  const f = fmt, L = [];
  L.push('Carteira: dados de ' + dt(C.ref) + (M.csv ? ' (CSV "' + M.csv.nome + '" importado a ' + dt(M.csv.em) + ', ' + dt(M.csv.de) + ' a ' + dt(M.csv.ate) + ')' : demo ? ' (demonstração, dados fictícios)' : '') + '.');
  L.push('Património ' + f(C.T, 2) + ' €: ações ' + f(C.AC, 2) + ' € (' + f(C.T ? C.AC / C.T * 100 : 0, 1) + '%), defensivo ' + f(C.DV, 2) + ' € (' + f(C.T ? C.DV / C.T * 100 : 0, 1) + '%), conta ' + f(C.CASH, 2) + ' € (' + f(C.T ? C.CASH / C.T * 100 : 0, 1) + '%).');
  L.push('Depósitos ' + f(C.dep, 2) + ' €, levantamentos ' + f(C.lev, 2) + ' €, juros creditados ' + f(C.jur, 2) + ' €' + (C.div ? ', dividendos ' + f(C.div, 2) + ' €' : '') + (C.out ? ', outros ' + f(C.out, 2) + ' €' : '') + '. Ganho não realizado ' + f(C.gain, 2) + ' €; IRS latente ' + f(C.irs, 2) + ' € (avaliação a ' + dt(C.av) + ').');
  L.push('Posições:');
  C.pos.forEach((p) => L.push('- ' + p.tk + ' ' + p.isin + ': ' + f(p.un, 6) + ' un., custo ' + f(p.custo, 2) + ' €, preço ' + f(p.preco, 2) + ' € (' + dt(p.pd) + ', ' + p.psrc + '), valor ' + f(p.valor, 2) + ' €.'));
  L.push('Lotes abertos:');
  C.openLots.forEach((l) => L.push('- ' + l.n + ' ' + dt(l.d) + ' ' + C.posBy[l.isin].tk + ' ' + f(l.un, 6) + ' un., ' + f(l.custo, 2) + ' €.'));
  if (C.realized.length) L.push('Vendas registadas: ' + C.realized.length + ' alocações FIFO.');
  return L.join('\n');
}
