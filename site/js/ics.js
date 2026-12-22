// The dates of Calendário as an iCalendar file (.ics, RFC 5545), to import into Google Calendar or any other. Made in the
// browser and downloaded by the user: nothing is sent. No amount and no units; it does hold the ETF and the purchase date
// of each lot, and the user's reminders as written. Left out: what was done, the estimates, the notes with no date and
// the decisions pending at a review (they have amounts).
import { addY, dt } from './engine.js';
import { nextReviews, FREQ, ANOS_ICS as ANOS } from './calendario.js';

// How far ahead (ANOS): a lot bought after the export changes rate more than two years later, so the file holds that long.
// The lots' dates that lower the tax, for the lots that have the exclusion (not a derivative or a certificate, sx). The
// 365 days only matter near the top bracket: they stay on the page.
const FAIXAS = [['2a', (d) => addY(d, 2, 1), 10], ['5a', (d) => addY(d, 5), 20], ['8a', (d) => addY(d, 8), 30]];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7).toString(36);

// The events from hoje on, by date: [{ uid, d, t (title), x (description) }]. The uid is the same in every export, for the
// programs that update an event by it. irs: the next return and what it declares, from calVM.
export function eventos(C, S, irs, hoje) {
  const fim = addY(hoje, ANOS), ev = new Map(), dentro = (d) => d >= hoje && d <= fim;
  const poe = (uid, d, t, x) => { if (dentro(d) && !ev.has(uid)) ev.set(uid, { uid, d, t, x }); };
  for (let a = +hoje.slice(0, 4); a <= +fim.slice(0, 4); a++) {
    const y = a - 1, x = irs && irs.ano === y && irs.txt ? 'A declarar: ' + irs.txt + '.' : 'Os anexos deste ano estão no Calendário do Folio.';
    poe('irs-inicio-' + y, a + '-04-01', 'IRS de ' + y + ': começa o prazo', x);
    poe('irs-fim-' + y, a + '-06-30', 'IRS de ' + y + ': último dia', x);
  }
  FAIXAS.forEach(([k, em, p]) => {
    const dias = {};
    C.openLots.forEach((l) => { const d = em(l.d); if (dentro(d) && !l.sx) (dias[d] = dias[d] || new Set()).add(C.posBy[l.isin].tk + ' de ' + dt(l.d)); });
    for (const d of Object.keys(dias)) poe('lote-' + k + '-' + d, d, (dias[d].size > 1 ? 'Lotes ' : 'Lote ') + [...dias[d]].join(', ') + ': ' + p + '% da mais-valia fica isenta', 'A partir deste dia, uma venda paga menos IRS. Vê a página Fiscalidade do Folio.');
  });
  if (S.revisao) nextReviews(S.revisao.desde, S.revisao.freq, hoje, Math.ceil(12 * ANOS / S.revisao.freq) + 1).forEach((d) => poe('revisao-' + d, d, 'Revisão ' + FREQ[S.revisao.freq] + ' da carteira', 'As decisões pendentes estão no Calendário do Folio.'));
  (S.lembretes || []).forEach((r) => { if (r.d) poe('lembrete-' + r.d + '-' + hash(r.t), r.d, r.t, 'Lembrete que escreveste no Folio.'); });
  return [...ev.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}

const texto = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r\n|\r|\n/g, '\\n');
// A line has at most 75 bytes: the rest goes on the next, after a space, without cutting a character in two.
function dobra(l) {
  const enc = new TextEncoder(), out = [];
  let a = '', n = 0;
  for (const c of l) { const b = enc.encode(c).length; if (n + b > 75) { out.push(a); a = ' '; n = 1; } a += c; n += b; }
  return out.concat(a).join('\r\n');
}
// The file: whole days that do not mark the user as busy, with an alarm the day before. agora: a Date, for the stamp.
export function paraIcs(ev, agora) {
  const dia = (d) => d.replace(/-/g, ''), selo = agora.toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Folio//Calendario//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Folio',
    ...ev.flatMap((e) => ['BEGIN:VEVENT', 'UID:' + e.uid + '@folio.antoniotorres.eu', 'DTSTAMP:' + selo, 'DTSTART;VALUE=DATE:' + dia(e.d), 'DTEND;VALUE=DATE:' + dia(addY(e.d, 0, 1)),
      'SUMMARY:' + texto(e.t), 'DESCRIPTION:' + texto(e.x), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', 'DESCRIPTION:' + texto(e.t), 'END:VALARM', 'END:VEVENT']),
    'END:VCALENDAR'].map(dobra).join('\r\n') + '\r\n';
}
