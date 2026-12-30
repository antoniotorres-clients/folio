// The sales of a year as the lines of the IRS return (Modelo 3), in Fiscalidade: Anexo G, quadro 9, for those through
// the Portuguese branch, and Anexo J, quadro 9.2A, for those through the German entity, with the fields in the order of
// the forms (Portaria n.º 104/2026/1). One line per lot sold, since the exclusion depends on the day it was bought. The
// copy and the file are made in the browser and go nowhere else. The year chosen is kept for the visit only.
import { fmt, dt, addY } from './engine.js';
import { ptDesde, anexoDe } from './fiscalidade.js';
import { EQUITY, DEFENSIVE } from './instruments.js';
import { IMPRESSO } from './factos.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
const FUNDOS = new Set(EQUITY.concat(DEFENSIVE).map((e) => e.isin));
const FUNDO = /\betf\b|ucits|\bfundo?\b|\bacc\b|accumulating|\bdist\b|distributing/i;
// The country of the issuer, by the first letters of the ISIN, as the forms number it (tabela X of Anexo J).
const PAIS = { IE: '372', LU: '442', DE: '276', FR: '250', NL: '528', GB: '826', CH: '756', US: '840' };
const TITULO = { G: 'Anexo G, quadro 9', J: 'Anexo J, quadro 9.2A' };
const CONFIRMAR = 'a confirmar';

export const UI = { ano: null, msg: null };

// Rounded to the cent, line by line, with the odd cent on the largest one, so that they add up to the sale's total.
function cents(v) {
  const c = v.map((x) => Math.round(x * 100)), dif = Math.round(v.reduce((a, x) => a + x, 0) * 100) - c.reduce((a, x) => a + x, 0);
  if (dif) c[v.indexOf(Math.max(...v))] += dif;
  return c.map((x) => x / 100);
}

// Every sale of the CSV by lots: { ano, anexo ('G', 'J' or null, the day of the move not known), ... }.
export function linhasIrs(C, M, S, inst) {
  const P = ptDesde(M, S), por = new Map(), nomes = M.nomes || {};
  C.realized.forEach((r) => { if (!por.has(r.venda)) por.set(r.venda, []); por.get(r.venda).push(r); });
  return [...por.values()].flatMap((g) => {
    // The form has the costs of buying and selling in a column of their own: they leave the purchase, not the gain.
    const rea = cents(g.map((r) => r.rea)), aq = cents(g.map((r) => r.aq - r.cAq)), desp = cents(g.map((r) => r.cAq + r.fee));
    return g.map((r, i) => {
      const anexo = anexoDe(P, r.d), I = inst(r.isin, nomes[r.isin]), acao = !!I.acao, fundo = !acao && (FUNDOS.has(r.isin) || FUNDO.test(nomes[r.isin] || ''));
      return {
        ano: r.ano, anexo, isin: r.isin, tk: I.tk, fundo, acao, codigo: acao ? 'G01' : !fundo ? CONFIRMAR : anexo === 'G' ? 'G22' : 'G20',
        fonte: PAIS[r.isin.slice(0, 2)] || CONFIRMAR, d: r.d, rea: rea[i], dAq: r.dAq, aq: aq[i], desp: desp[i],
        contra: anexo === 'G' ? '620' : '276', aberto: fundo || acao ? 'Sim' : CONFIRMAR, curto: addY(r.dAq, 0, 365) > r.d,
      };
    });
  });
}

// The lines of an annex as rows of text, the heading first: for the copy (tabs) and the file (semicolons).
const HEAD = {
  G: ['Título', 'ISIN', 'NIF da entidade emitente', 'Código', 'Realização: ano', 'Mês', 'Dia', 'Realização: valor', 'Aquisição: ano', 'Mês', 'Dia', 'Aquisição: valor', 'Despesas e encargos', 'País da contraparte', 'Admitido à negociação ou OIC aberto?'],
  J: ['Título', 'ISIN', 'País da fonte', 'Código', 'Realização: ano', 'Mês', 'Dia', 'Realização: valor', 'Aquisição: ano', 'Mês', 'Dia', 'Aquisição: valor', 'Despesas e encargos', 'Imposto pago no estrangeiro', 'País da contraparte', 'Admitido à negociação ou OIC aberto?'],
};
const n2 = (v) => v.toFixed(2).replace('.', ',');
export function tabela(L, anexo) {
  return [HEAD[anexo]].concat(L.map((l) => [l.tk, l.isin, anexo === 'G' ? '' : l.fonte, l.codigo, ...l.d.split('-'), n2(l.rea), ...l.dAq.split('-'), n2(l.aq), n2(l.desp), ...(anexo === 'J' ? [''] : []), l.contra, l.aberto]));
}
// A cell never starts a formula in the spreadsheet that opens it.
const cell = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v).replace(/[\t\r\n]+/g, ' ');
export const paraCopiar = (L, anexo) => tabela(L, anexo).map((r) => r.map(cell).join('\t')).join('\n');
export const paraCsv = (L, anexo) => '\ufeff' + tabela(L, anexo).map((r) => r.map((v) => { const c = cell(v); return /[;"]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';')).join('\r\n') + '\r\n';

// null with no sale in the CSV.
export function vendasIrsVM(C, M, S, inst, ui) {
  const L = linhasIrs(C, M, S, inst);
  if (!L.length) return null;
  const anos = [...new Set(L.map((l) => l.ano))].sort().reverse(), ano = anos.includes(ui.ano) ? ui.ano : anos[0], Y = L.filter((l) => l.ano === ano);
  const vm = { anos, ano, msg: ui.msg, semData: Y.some((l) => l.anexo === null), anexos: [], notas: [] };
  for (const a of ['J', 'G']) {
    const x = Y.filter((l) => l.anexo === a), soma = (k) => Math.round(x.reduce((s, l) => s + l[k], 0) * 100) / 100;
    if (x.length) vm.anexos.push({ a, titulo: TITULO[a], linhas: x, rea: soma('rea'), aq: soma('aq'), desp: soma('desp') });
  }
  if (!vm.anexos.length) return vm;
  const tem = (a) => vm.anexos.some((x) => x.a === a), semFundo = [...new Set(Y.filter((l) => !l.fundo && !l.acao).map((l) => l.tk))], falta = C.short.filter((s) => s.d.slice(0, 4) === ano);
  if (falta.length) vm.notas.push(['warn', 'O CSV não tem a compra de todas as unidades vendidas em ' + ano + ': faltam linhas. Importa o extrato desde o início da conta.']);
  if (semFundo.length) vm.notas.push(['warn', 'A página não reconhece ' + joinE(semFundo) + ' como fundo: confirma o código da operação (as ações têm outro, G01) e a última coluna.']);
  if (tem('G')) vm.notas.push(['', 'Anexo G: o NIF da entidade emitente não está no CSV. Usa o que vier no Relatório Fiscal da Trade Republic ou na declaração já preenchida pela AT. Se a sucursal não tiver comunicado a venda à AT, declara-a no Anexo J.']);
  if (tem('J')) vm.notas.push(['', 'Anexo J: a coluna «Imposto pago no estrangeiro» fica vazia. Se uma venda teve imposto retido, a página soma-o às despesas: passa-o para essa coluna.']);
  if (Y.some((l) => l.curto)) vm.notas.push(['', 'Menos de 365 dias: estas linhas contam para o englobamento obrigatório (ver «Lotes com menos de 365 dias e englobamento», na informação complementar).']);
  return vm;
}

export function renderVendasIrs(vm) {
  if (!vm) return '';
  const eur = (v) => fmt(v, 2) + ' €', pills = vm.anos.length > 1 ? `<div class="segs" role="group" aria-label="Ano das vendas">${vm.anos.map((a) => `<button type="button" class="seg" data-irsano="${a}" aria-pressed="${a === vm.ano}">${a}</button>`).join('')}</div>` : '';
  const tb = vm.anexos.map((x) => `<h3 class="rph">${x.titulo}</h3>
<div class="htbl"><table class="n"><thead><tr><th>Título</th>${x.a === 'J' ? '<th>País da fonte</th>' : ''}<th>Código</th><th>Realização</th><th class="r">Valor</th><th>Aquisição</th><th class="r">Valor</th><th class="r">Despesas e encargos</th><th>País da contraparte</th><th>Admitido ou OIC aberto?</th></tr></thead><tbody>
${x.linhas.map((l) => `<tr><td>${esc(l.tk)}</td>${x.a === 'J' ? `<td>${l.fonte}</td>` : ''}<td>${l.codigo}</td><td>${dt(l.d)}</td><td class="r">${eur(l.rea)}</td><td>${dt(l.dAq)}${l.curto ? '<br><span class="ind">menos de 365 dias</span>' : ''}</td><td class="r">${eur(l.aq)}</td><td class="r">${eur(l.desp)}</td><td>${l.contra}</td><td>${l.aberto}</td></tr>`).join('')}
<tr><td><b>Soma</b></td>${x.a === 'J' ? '<td></td>' : ''}<td></td><td></td><td class="r"><b>${eur(x.rea)}</b></td><td></td><td class="r"><b>${eur(x.aq)}</b></td><td class="r"><b>${eur(x.desp)}</b></td><td></td><td></td></tr></tbody></table></div>
<div class="row"><button type="button" class="btn ghost" data-irscopy="${x.a}" aria-label="Copiar as linhas do Anexo ${x.a}">Copiar</button><button type="button" class="btn ghost" data-irscsv="${x.a}" aria-label="Descarregar as linhas do Anexo ${x.a} em CSV">Descarregar CSV</button></div>`).join('');
  return `<section class="hcard" id="fIrs"><div class="hh"><h2>Linhas para a declaração de IRS</h2><span class="state none">vendas de ${vm.ano}</span></div>
<p class="hint">Cada lote vendido é uma linha, com os campos pela ordem do impresso.</p>${pills}
${vm.semData ? '<p class="hmsg warn">Indica em Dados, em Conta, desde quando a tua conta está na sucursal portuguesa: é essa data que decide entre o Anexo G e o Anexo J.</p>' : ''}
${tb}<div role="status">${vm.msg ? `<p class="hmsg ${vm.msg.tone}">${esc(vm.msg.t)}</p>` : ''}</div>
${vm.notas.map(([t, n]) => `<p class="${t ? 'hmsg ' + t : 'fine'}">${esc(n)}</p>`).join('')}
${vm.anexos.length ? '<p class="fine">Campos do impresso em vigor em ' + IMPRESSO + '; o do ano seguinte pode mudar. O Relatório Fiscal da Trade Republic prevalece.</p>' : ''}</section>`;
}
