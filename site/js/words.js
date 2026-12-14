// An amount in words, in pt-PT, as written on a cheque: 39867 → "trinta e nove mil oitocentos e sessenta e sete euros".
// The page shows the total this way under the figure. Up to 999 999 999,99 €; beyond that (or not a number) it says
// nothing.
const U = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze',
  'catorze', 'quinze', 'dezasseis', 'dezassete', 'dezoito', 'dezanove'];
const T = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const H = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

// 1 to 999: "cem", "cento e um", "trezentos e quarenta e cinco".
function upTo999(n) {
  if (n === 100) return 'cem';
  const h = Math.floor(n / 100), r = n % 100, out = [];
  if (h) out.push(H[h]);
  if (r) out.push(r < 20 ? U[r] : T[Math.floor(r / 10)] + (r % 10 ? ' e ' + U[r % 10] : ''));
  return out.join(' e ');
}

// A whole number of euros, 1 to 999 999 999. The last group takes "e" when it is under a hundred or a round hundred:
// "mil e quinhentos", "um milhão e duzentos mil", but "mil duzentos e trinta".
function whole(n) {
  const groups = [
    [Math.floor(n / 1e6), (v) => (v === 1 ? 'um milhão' : upTo999(v) + ' milhões')],
    [Math.floor(n / 1e3) % 1000, (v) => (v === 1 ? 'mil' : upTo999(v) + ' mil')],
    [n % 1000, upTo999],
  ].filter(([v]) => v);
  return groups.map(([v, say], i) => (i && i === groups.length - 1 && (v < 100 || v % 100 === 0) ? 'e ' : '') + say(v)).join(' ');
}

export function inWords(v) {
  if (!Number.isFinite(v) || Math.abs(v) >= 1e9) return '';
  const cents = Math.round(Math.abs(v) * 100), e = Math.floor(cents / 100), c = cents % 100;
  const eur = e ? whole(e) + (e % 1e6 === 0 ? ' de' : '') + (e === 1 ? ' euro' : ' euros') : '';
  const cen = c ? upTo999(c) + (c === 1 ? ' cêntimo' : ' cêntimos') : '';
  const said = eur && cen ? eur + ' e ' + cen : eur || cen || 'zero euros';
  return (v < 0 && cents ? 'menos ' : '') + said;
}
