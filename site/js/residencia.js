// Whose IRS rates the pages use: the residence for tax the user chose in Dados (settings residencia); without a choice,
// mainland Portugal. No imports: the engine reads this first. Public law, read on 2026-12-21:
//   - Mainland: CIRS art. 71, no. 1 and art. 72, no. 1 (28%); art. 68 (the brackets, in englobamento.js).
//   - Azores: DLR 2/99/A, art. 4, as changed by DLR 15-A/2021/A: every national rate less 30%, the special ones
//     (gains) and the withheld ones (interest, dividends) included; also in the AT's leaflet of the rates of 2026.
//   - Madeira: DLR 3/2001/M: a table of brackets of its own (art. 2; 2026: DLR 17/2026/M, the national one less 30%);
//     art. 4, as changed by DLR 6/2024/M: the rates withheld in Portugal (CIRS art. 71: interest, dividends) less 30%
//     since 2025, and the other rates of the Code as they are, so gains pay 28%. The accountants' table of 2026 has the
//     same split; some banks' guides say 19,6% for gains too, which the law does not.
// The additional solidarity rate is the national one in the three (AT's settlement rules, note 36-A).
//   mais: the rate on gains, and on interest and dividends paid from abroad (declared in Anexo J);
//   retido: the rate withheld in Portugal on interest and dividends; escaloes: the part of each national bracket's
//   rate that is paid; porConfirmar: the years whose brackets the region has not set yet.
export const RESIDENCIAS = {
  continente: { k: 'continente', nome: 'Portugal continental', em: 'em Portugal continental', mais: 0.28, retido: 0.28, escaloes: 1, porConfirmar: [] },
  acores: { k: 'acores', nome: 'Açores', em: 'nos Açores', mais: 0.196, retido: 0.196, escaloes: 0.7, porConfirmar: [] },
  madeira: { k: 'madeira', nome: 'Madeira', em: 'na Madeira', mais: 0.28, retido: 0.196, escaloes: 0.7, porConfirmar: [2027] },
};
export const CONTINENTE = RESIDENCIAS.continente;
export const taxasDe = (S) => (S && Object.hasOwn(RESIDENCIAS, S.residencia) ? RESIDENCIAS[S.residencia] : CONTINENTE);

// The rate on the interest of the account: withheld by the Portuguese branch, or declared when the account is still in
// the German entity (settings sucursal).
export const taxaConta = (S) => { const t = taxasDe(S); return S && S.sucursal === 'alema' ? t.mais : t.retido; };

// A rate in words: 0.28 is "28%", 0.1764 is "17,64%".
export const taxaTxt = (x) => String(Math.round(x * 1e4) / 100).replace('.', ',') + '%';
// Where what is withheld in Portugal pays another rate than the rest (Madeira), the words for it; '' elsewhere.
export const retidoTxt = (t) => (t.retido === t.mais ? '' : taxaTxt(t.retido) + ' com retenção em Portugal');
