// The return and risk figures of the ETF base of Recomendações, computed from closes (adjusted for distributions, so
// that every ETF is measured with its income reinvested) instead of copied from justETF. Pure functions on a series
// [[YYYY-MM-DD, close], ...] in date order, daily or weekly, up to a reference day (the last close of the last whole
// month). Every figure is in percent with two decimals, or null when the series does not cover the whole period: a
// figure over a shorter period would not compare with the others.
//
// - ret_1a, ret_3a, ret_5a: cumulative return from the close on or before the same day 1, 3 or 5 years earlier.
// - ret_2022: from the last close of 2021 to the last close of 2022.
// - vol_1a, vol_3a, vol_5a: standard deviation (n - 1) of the simple returns from one close to the next in the
//   period, times the square root of the closes in a year (252 for daily closes, 52 for weekly ones).
// - mdd_3a, mdd_5a, mdd_max: the deepest fall from a previous high in the period (negative), the last one since the
//   first close.

const FOLGA = 7; // a period may start up to a week before the first close (weekends, holidays, a listing on a Monday)

const r2 = (x) => Math.round(x * 100) / 100;
const dia = (s) => Date.parse(s + 'T00:00:00Z') / 864e5;

// The same day `anos` years before (29 February falls back to 28).
export function anosAntes(d, anos) {
  const y = Number(d.slice(0, 4)) - anos, md = d.slice(5);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return y + '-' + (md === '02-29' && !leap ? '02-28' : md);
}

// The index of the last close on or before d, or -1.
export function ate(serie, d) {
  let lo = 0, hi = serie.length - 1, out = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (serie[m][0] <= d) { out = m; lo = m + 1; } else hi = m - 1; }
  return out;
}

// The index of the close that opens a period starting on d: the last one on or before d, or the first one when the
// series starts at most FOLGA days after d; -1 when the series starts later.
function inicio(serie, d) {
  const i = ate(serie, d);
  if (i >= 0) return i;
  return serie.length && dia(serie[0][0]) - dia(d) <= FOLGA ? 0 : -1;
}

export function retorno(serie, de, para) {
  const a = inicio(serie, de), b = ate(serie, para);
  if (a < 0 || b <= a) return null;
  return r2((serie[b][1] / serie[a][1] - 1) * 100);
}

// The closes in a year, from the usual gap between two: 252 (daily), 52 (weekly) or 12 (monthly).
export function porAno(serie) {
  const g = [];
  for (let i = 1; i < serie.length; i++) g.push(dia(serie[i][0]) - dia(serie[i - 1][0]));
  if (!g.length) return null;
  const m = g.sort((x, y) => x - y)[g.length >> 1];
  return m <= 3 ? 252 : m <= 10 ? 52 : 12;
}

export function volatilidade(serie, de, para) {
  const a = inicio(serie, de), b = ate(serie, para);
  if (a < 0 || b - a < 10) return null;
  const r = [];
  for (let i = a + 1; i <= b; i++) r.push(serie[i][1] / serie[i - 1][1] - 1);
  const m = r.reduce((s, x) => s + x, 0) / r.length;
  const v = r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1);
  return r2(Math.sqrt(v * porAno(serie)) * 100);
}

export function quedaMax(serie, de, para) {
  const a = de === null ? (serie.length ? 0 : -1) : inicio(serie, de), b = ate(serie, para);
  if (a < 0 || b <= a) return null;
  let topo = serie[a][1], pior = 0;
  for (let i = a; i <= b; i++) { const c = serie[i][1]; if (c > topo) topo = c; else pior = Math.min(pior, c / topo - 1); }
  return r2(pior * 100);
}

// The last trading day of the month before `hoje` that the series has: the reference day of the figures.
export function referencia(serie, hoje) {
  const i = ate(serie, hoje.slice(0, 8) + '00'); // the day before the 1st of this month
  return i < 0 ? null : serie[i][0];
}

export function metricas(serie, ref) {
  const y = (n) => anosAntes(ref, n), last2021 = ate(serie, '2021-12-31');
  const ano2022 = ref >= '2022-12-31' && last2021 >= 0 && dia('2021-12-31') - dia(serie[last2021][0]) <= FOLGA
    ? retorno(serie, serie[last2021][0], '2022-12-31') : null;
  return {
    ret_1a: retorno(serie, y(1), ref), ret_3a: retorno(serie, y(3), ref), ret_5a: retorno(serie, y(5), ref), ret_2022: ano2022,
    vol_1a: volatilidade(serie, y(1), ref), vol_3a: volatilidade(serie, y(3), ref), vol_5a: volatilidade(serie, y(5), ref),
    mdd_3a: quedaMax(serie, y(3), ref), mdd_5a: quedaMax(serie, y(5), ref), mdd_max: quedaMax(serie, null, ref),
  };
}
