// Which tax facts of site/js/factos.js and site/js/residencia.js are due: node tools/factos.mjs [YYYY-MM-DD]
// Exits with 1 when one is. It is not part of npm test, so a law that is late never stops a fix from being published.
import { pathToFileURL } from 'node:url';
import { ESCALOES, IMPRESSO, porPublicar } from '../site/js/factos.js';
import { RESIDENCIAS } from '../site/js/residencia.js';

const FACTOS = { escaloes: ESCALOES, impresso: IMPRESSO, porPublicar, residencias: Object.values(RESIDENCIAS) };

// The budget is voted by the end of November and published by the end of December; the regions' tables and the forms
// come by the end of March, before the returns open in April.
export function atrasos(hoje, F = FACTOS) {
  const y = +hoje.slice(0, 4), md = hoje.slice(5), out = [];
  for (const a of md > '12-15' ? [y, y + 1] : [y]) if (!F.escaloes[a]) out.push(`The brackets of ${a} are missing: add them to ESCALOES and ORIGEM (site/js/factos.js).`);
  if (F.escaloes[y] && F.porPublicar(y) && md > '01-15') out.push(`The brackets of ${y} are still marked as not published: check them against the law and give it in ORIGEM (site/js/factos.js).`);
  if (md > '03-31') {
    for (const r of F.residencias) if (r.porConfirmar.includes(y)) out.push(`The brackets of ${y} for ${r.nome} are still to confirm: porConfirmar (site/js/residencia.js) and its note in site/js/calculos.js.`);
    if (F.impresso < y) out.push(`The IRS forms followed are those of ${F.impresso}: check the fields of Anexo G and J and update IMPRESSO (site/js/factos.js).`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hoje = process.argv[2] || new Date().toISOString().slice(0, 10), L = atrasos(hoje);
  console.log(L.length ? L.join('\n') : `No tax fact is due on ${hoje}.`);
  process.exitCode = L.length ? 1 : 0;
}
