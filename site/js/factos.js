// The tax facts that change every year, in one place. Public law; no imports, so any file may read it.
// tools/factos.mjs says which ones are due, and .github/workflows/facts.yml runs it twice a month.

// The brackets of CIRS art. 68, no. 1: [upper limit, rate in %], by year of the income.
export const ESCALOES = {
  2026: [[8342, 12.2], [12587, 15.2], [17838, 20.7], [23089, 23.6], [29397, 30.6], [43090, 34.6], [46566, 43.1], [86634, 44.6], [Infinity, 48]],
  2027: [[8666, 12.2], [13075, 15.2], [18530, 20.7], [23985, 23.6], [30538, 30.6], [44762, 34.6], [48373, 43.1], [89995, 44.6], [Infinity, 48]],
};
// Where the brackets of each year come from: { lei } once published; { votado, visto } before that, the day of the vote
// and the last day the law was looked for and not found. When it comes out, check ESCALOES against it, put { lei } here
// and update the bibliography (bibliografia.js); the pages change their words by themselves.
export const ORIGEM = {
  2026: { lei: 'Decreto-Lei n.º 212/2026' },
  2027: { votado: '2026-11-24', visto: '2026-12-21' },
};
export const porPublicar = (ano) => !(ORIGEM[ano] && ORIGEM[ano].lei);
// The year whose forms of the IRS return (Modelo 3) the lines of Fiscalidade follow: Portaria n.º 104/2026/1.
export const IMPRESSO = 2026;
// The newest year of the table, and the year to show for a date: its own, or the newest known before it.
export const ULTIMO = Math.max(...Object.keys(ESCALOES).map(Number));
