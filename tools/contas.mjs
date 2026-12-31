// The accounts of one company, from the SEC's file with every figure it ever filed (companyfacts), as pure functions
// (tools/empresas.mjs does the calls and the file). Amounts come out in millions of the currency of the accounts.
// - A figure that is not in the file is null, never zero.
// - The last figure filed for a period is the one that counts: companies correct and restate.
// - Only the documents that hold the accounts are read, and what is per share is put per share of today.
// - "Twelve months" is the last financial year plus this year so far, less the same months of the year before.
const day = (s) => Date.parse(s) / 864e5, near = (a, b, d) => Math.abs(a - b) <= d;
const YEAR = 364, M = 1e6;

// The names of each figure, by preference: a company picks its own, and changes along the years.
const US = {
  rev: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenuesNetOfInterestExpense', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'RegulatedAndUnregulatedOperatingRevenue'],
  ni: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'IncomeLossFromContinuingOperationsPerDilutedShare', 'EarningsPerShareBasic', 'NetIncomeLossPerOutstandingLimitedPartnershipUnitBasicNetOfTax'],
  cfo: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  cap: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsToAcquireOtherPropertyPlantAndEquipment'],
  op: ['OperatingIncomeLoss'],
  dps: ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'],
  dvt: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'],
  eq: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  later: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'], all: ['LongTermDebt', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities', 'DebtLongtermAndShorttermCombinedAmount'],
  now: ['DebtCurrent'], part: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'], short: ['ShortTermBorrowings', 'CommercialPaper'],
};
const IFRS = {
  rev: ['Revenue', 'RevenueFromContractsWithCustomers', 'RevenueFromSaleOfGoods'],
  ni: ['ProfitLossAttributableToOwnersOfParent', 'ProfitLoss'],
  eps: ['DilutedEarningsLossPerShare', 'BasicAndDilutedEarningsLossPerShare', 'DilutedEarningsLossPerShareFromContinuingOperations', 'BasicEarningsLossPerShare'],
  cfo: ['CashFlowsFromUsedInOperatingActivities', 'CashFlowsFromUsedInOperatingActivitiesContinuingOperations'],
  cap: ['PurchaseOfPropertyPlantAndEquipmentIntangibleAssetsOtherThanGoodwillInvestmentPropertyAndOtherNoncurrentAssets', 'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities'],
  op: ['ProfitLossFromOperatingActivities'],
  dps: ['DividendsPaidOrdinarySharesPerShare', 'DividendsRecognisedAsDistributionsToOwnersPerShare'],
  dvt: ['DividendsPaidToEquityHoldersOfParentClassifiedAsFinancingActivities', 'DividendsPaidClassifiedAsFinancingActivities'],
  eq: ['EquityAttributableToOwnersOfParent', 'Equity'],
  later: ['LongtermBorrowings', 'NoncurrentPortionOfNoncurrentBorrowings'], all: ['Borrowings'], now: ['CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings'], part: ['CurrentPortionOfLongtermBorrowings'], short: ['ShorttermBorrowings'],
};
const ANNUAL = /^(10-K|20-F|40-F)/;
// The documents with the accounts. The notice of the annual meeting (DEF 14A) repeats the profit of the year, in some
// companies in another unit, and comes after the report: it would count as a correction of it.
const CONTAS = /^(10-K|10-Q|20-F|40-F|8-K|6-K)/;

// The facts of one name, one per period, oldest first.
export function factos(g, tag) {
  if (!g[tag]) return [];
  const { units } = g[tag], u = Object.keys(units).sort((a, b) => units[b].length - units[a].length)[0], m = new Map();
  for (const f of units[u] || []) { if (!CONTAS.test(f.form)) continue; const k = (f.start || '') + '|' + f.end, o = m.get(k); if (!o || f.filed >= o.filed) m.set(k, { ...f, u, tag }); }
  return [...m.values()].sort((a, b) => a.end.localeCompare(b.end));
}
// The facts of several names together; for the same period, the first name in the list. largest: the largest figure
// instead, for the sales: in a bank or an insurer the first names hold only a part of them.
function joined(g, tags, largest) {
  const m = new Map();
  for (const t of tags) for (const f of factos(g, t)) { const k = (f.start || '') + '|' + f.end, o = m.get(k); if (!o || (largest && f.val > o.val)) m.set(k, f); }
  return [...m.values()].sort((a, b) => a.end.localeCompare(b.end));
}
const isYear = (f) => !!f.start && near(day(f.end) - day(f.start), YEAR, 10);
// The financial years. month: the one in which the company's year ends, because some also file the twelve months up to
// each quarter; a year of 52 or 53 weeks may end in the month next to it.
const sameMonth = (a, b) => { const d = Math.abs(a - b) % 12; return d <= 1 || d === 11; };
function years(F, month) {
  const m = new Map();
  for (const f of F) if (isYear(f) && (!month || sameMonth(+f.end.slice(5, 7), month))) m.set(f.end.slice(0, 7), f);
  return [...m.values()];
}
// back: how many years before the last one.
function twelve(F, month, back = 0) {
  const Y = years(F, month), y = Y[Y.length - 1 - back], last = Y[Y.length - 1];
  if (!y) return null;
  const now = F.filter((f) => f.start && f.end > last.end && near(day(f.start), day(last.end) + 1, 6)).pop();
  if (!now) return { v: y.val, ate: y.end, f: y };
  const at = (n) => F.find((f) => f.start && near(day(f.start), day(now.start) - 365.25 * n, 8) && near(day(f.end), day(now.end) - 365.25 * n, 8));
  const a = at(back), b = at(back + 1);
  return a && b ? { v: y.val + a.val - b.val, ate: a.end, f: a } : null;
}

// The splits of the shares: [{ de, k }], oldest first, k new shares for each old one. A report after a split writes the
// average number of shares of an earlier period again, k times what it was: de is the day of the first one that does, so
// what was last filed before it is per old share. Two filings of a period with a known split between them show that same one.
const ACOES = ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted', 'WeightedAverageNumberOfSharesOutstandingBasic'];
const inteiro = (r) => (r < 1 ? 1 / inteiro(1 / r) : r < 1.75 ? 1.5 : Math.round(r)); // 3 for 2, or a whole number
export function desdobramentos(g) {
  const pares = [], E = [];
  for (const tag of ACOES) for (const u of Object.values((g[tag] || { units: {} }).units)) {
    const m = new Map();
    for (const f of u.filter((x) => CONTAS.test(x.form) && x.val > 0).sort((a, b) => a.filed.localeCompare(b.filed))) {
      const p = f.start + '|' + f.end, o = m.get(p), r = o ? f.val / o.val : 1, k = inteiro(r);
      if (o && k <= 50 && k >= 1 / 50 && Math.abs(r / k - 1) < 0.01) pares.push({ antes: o.filed, de: f.filed, k });
      m.set(p, f);
    }
  }
  for (const { antes, de, k } of pares.sort((a, b) => a.de.localeCompare(b.de))) if (!E.some((e) => antes < e.de && e.de <= de)) E.push({ de, k });
  return E;
}

// How many shares there are, in units, per share of today: the ones the last report declares on its cover; where the company
// declares them by class, which this file leaves out, the average of the last period with all the promised ones, unless it is far
// from the profit over the profit per share (one written in thousands), which is what is left. Null without any of them.
const RECENTE = 200; // days
export function acoesDe(j, g, S, ate, implicitas) {
  const ult = (L) => L.filter((f) => CONTAS.test(f.form) && f.val > 0 && Math.abs(day(f.end) - day(ate)) < RECENTE).sort((a, b) => a.end.localeCompare(b.end) || a.filed.localeCompare(b.filed) || (a.start || '').localeCompare(b.start || '')).pop();
  const hoje = (f) => (f ? S.reduce((v, s) => (f.filed < s.de ? v * s.k : v), f.val) : null), de = (x) => ((x || { units: {} }).units.shares || []);
  const capa = hoje(ult(de((j.facts.dei || {}).EntityCommonStockSharesOutstanding))), media = hoje(ult(de(g[ACOES[0]])) || ult(de(g[ACOES[1]]))), i = implicitas > 0 ? implicitas : null;
  return capa || (media && !(i && (media / i > 3 || media / i < 1 / 3)) ? media : i);
}

// What the company owes to lenders: what is due later plus what is due within a year. Some put the long-term debt due this
// year inside the short-term borrowings and some apart: a short-term figure at least as large already has it.
function debt(at) {
  const v = (x) => (x ? x.val : 0), later = at('later'), all = at('all'), now = at('now'), part = at('part'), short = at('short');
  if (later) return { v: v(later) + (now ? v(now) : v(short) >= v(part) ? v(short) : v(short) + v(part)), of: [later, now, now ? null : part, now ? null : short] };
  if (!all) return null;
  // "LongTermDebt" is all of it by its definition, but some companies use it for what is due later. With no way to tell,
  // the larger sum, and the page says that it is to be confirmed.
  const unsure = all.tag === 'LongTermDebt' && !!now;
  return { v: v(all) + (unsure ? v(now) : 0), of: [all, unsure ? now : null], unsure };
}

const round = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toPrecision(7)));
// { moeda, ate, base, entregue, vendas, vendas0, ... } or null when the file has no accounts to read. The figures that end
// in 0 are those of the twelve months before.
export function contas(j) {
  // Of the two sets of names, the one with the latest profit: a company that moved to the other leaves old figures behind.
  const [g, names] = [[j.facts['us-gaap'] || {}, US], [j.facts['ifrs-full'] || {}, IFRS]].sort((a, b) => lastEnd(...b).localeCompare(lastEnd(...a)))[0];
  const X = Object.fromEntries(['rev', 'ni', 'eps', 'cfo', 'cap', 'op', 'dps', 'dvt'].map((k) => [k, joined(g, names[k], k === 'rev')])), S = desdobramentos(g);
  if (S.length) for (const k of ['eps', 'dps']) X[k] = X[k].map((f) => ({ ...f, val: S.reduce((v, s) => (f.filed < s.de ? v / s.k : v), f.val) }));
  const fy = X.rev.concat(X.ni).filter((f) => isYear(f) && ANNUAL.test(f.form) && (f.fp === 'FY' || !f.fp)).sort((a, b) => a.end.localeCompare(b.end)).pop(), month = fy ? +fy.end.slice(5, 7) : 0;
  const t = (k, back) => twelve(X[k], month, back), ni = t('ni'), rev = t('rev'), head = ni || rev;
  if (!head) return null;
  const ate = head.ate;
  // Only figures of the same twelve months go side by side.
  const now = (k) => { const x = t(k); return x && near(day(x.ate), day(ate), 10) ? x : null; };
  const before = (k) => { const x = t(k, 1); return x && near(day(x.ate), day(ate) - 365.25, 12) ? x.v : null; };
  const at = (k) => { for (const tag of names[k]) { const f = factos(g, tag).filter((x) => !x.start && near(day(x.end), day(ate), 4)).pop(); if (f) return f; } return null; };
  const N = Object.fromEntries(Object.keys(X).map((k) => [k, now(k)])), D = debt(at), eq = at('eq'), v = (x) => (x ? x.v : null), mi = (x) => (x === null || x === undefined ? null : round(x / M));
  // The dividend per share. With no payment and no dividend declared in two years, the company pays none: that is a zero.
  const old = (+ate.slice(0, 4) - 2) + ate.slice(4), none = !!N.cfo && ![...X.dvt, ...X.dps].some((f) => f.val > 0 && f.end > old);
  const shares = N.ni && N.eps && Math.abs(N.eps.v) > 0.05 ? N.ni.v / N.eps.v : null, dps = N.dps ? N.dps.v : N.dvt && shares > 0 ? N.dvt.v / shares : none ? 0 : null;

  const Y = years(X.rev, month).slice(-10), by = (k) => new Map(years(X[k], month).map((f) => [f.end.slice(0, 7), f.val])), L = by('ni'), O = by('cfo'), K = by('cap');
  // A business sold or split off: the last reports restate the sales of the years next to it, and the older ones stay as they
  // were. quebra: the first year restated by more than 5%; the years before it count what the company no longer has.
  const first = new Map();
  for (const tag of names.rev) for (const u of Object.values((g[tag] || { units: {} }).units)) for (const f of u) { if (!isYear(f) || !CONTAS.test(f.form)) continue; const k = tag + f.end.slice(0, 7), o = first.get(k); if (!o || f.filed < o.filed) first.set(k, f); }
  const restated = Y.find((f) => { const o = first.get(f.tag + f.end.slice(0, 7)); return o && o.filed < f.filed && Math.abs(f.val / o.val - 1) > 0.05; });
  const src = (x) => (x ? { form: x.form, ate: x.end, entregue: x.filed, accn: x.accn, tag: x.tag } : undefined);
  const fontes = { vendas: src(N.rev && N.rev.f), lucro: src(N.ni && N.ni.f), lpa: src(N.eps && N.eps.f), cfo: src(N.cfo && N.cfo.f), invest: src(N.cap && N.cap.f), dps: src(N.dps && N.dps.f), divida: D ? { ...src(D.of[0]), tag: D.of.filter(Boolean).map((x) => x.tag).join(' + ') } : undefined };
  const trocas = S.filter((s) => day(ate) - day(s.de) < 730); // for the chart of the price: its source does not list them all
  return {
    moeda: (X.rev[X.rev.length - 1] || X.ni[X.ni.length - 1]).u, ate, base: isYear(head.f) ? 'ano' : '12 meses', entregue: head.f.filed,
    vendas: mi(v(N.rev)), vendas0: mi(before('rev')), lucro: mi(v(N.ni)), lucro0: mi(before('ni')), lpa: round(v(N.eps)), lpa0: round(before('eps')),
    cfo: mi(v(N.cfo)), cfo0: mi(before('cfo')), invest: mi(v(N.cap)), invest0: mi(before('cap')), op: mi(v(N.op)),
    divida: D ? mi(D.v) : null, dividaIncerta: !!(D && D.unsure), capital: eq ? mi(eq.val) : null, dps: round(dps), acoes: mi(acoesDe(j, g, S, ate, shares)),
    quebra: restated && restated !== Y[0] ? restated.end : null,
    anos: Y.map((f) => { const k = f.end.slice(0, 7); return { fim: f.end, vendas: mi(f.val), lucro: mi(L.get(k)), livre: O.has(k) && K.has(k) ? mi(O.get(k) - K.get(k)) : null }; }),
    ...(trocas.length ? { trocas } : {}),
    fontes: Object.fromEntries(Object.entries(fontes).filter(([, x]) => x)),
  };
}
const lastEnd = (g, names) => { const F = joined(g, names.ni); return F.length ? F[F.length - 1].end : ''; };
