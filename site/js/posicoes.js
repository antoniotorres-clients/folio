// The Posições tab: one row per ETF, the account and the total, with a tip on each; the distribution of the total;
// the concentration and the exposure to the US. posVM is pure (numbers and sentences as in the "Carteira TR" tool);
// renderPos draws a short table (value, gain, weight) and, in the topics, the whole one (9 columns, cards on a phone). The tool's "correção prevista" was a rule
// of its owner (which ETFs not to reinforce, a ceiling for one of them): it is left out; only the user's own plan is
// named.
import { fmt, pct, sg, dt, excl } from './engine.js';
import { contaLiq } from './settings.js';
import { fundoFora, fundoNaTR } from './fora.js';
import { essencial, mais } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const EQ_COLORS = ['var(--c-acoes)', 'var(--c-acoes-2)', 'var(--c-acoes-3)', 'var(--c-acoes-4)', 'var(--c-acoes-5)', 'var(--c-acoes-6)'];
const DEF_COLORS = ['var(--c-def)', 'var(--c-def-2)', 'var(--c-def-3)'];
const CASH_COLOR = 'var(--c-cash)';

// Units without trailing zeros: 21,505025 stays, 20,000000 becomes 20.
const units = (u) => { const s = fmt(u, 6); return s.indexOf(',') < 0 ? s : s.replace(/0+$/, '').replace(/,$/, ''); };
// The name without the fund-wrapper tail: "iShares Core S&P 500 UCITS ETF USD (Acc)" becomes "iShares Core S&P 500".
const short = (n) => String(n).replace(/\s+UCITS ETF.*$/i, '') || n;

// What the portfolio costs: the TER of each ETF on its value today, in euros a year, and the commissions of every order,
// ETFs sold since included. An ETF with no known TER stays out of the average and is named: counted as zero it would
// make the average look lower.
export function custosDe(C, M, inst) {
  let valor = 0, ano = 0, com = 0, nCom = 0, vol = 0, duv = 0, nDuv = 0, vendas = false;
  const sem = [], por = {};
  C.pos.forEach((p) => {
    const t = inst(p.isin, (M.nomes || {})[p.isin]).terN;
    if (typeof t !== 'number') { if (!p.acao) sem.push(p.tk); return; } // a share has no TER to miss
    por[p.isin] = p.valor * t / 100; valor += p.valor; ano += por[p.isin];
  });
  // Units that came without a buy (ent) are an order only when they were charged.
  const ordens = C.tx.filter((t) => !t.ent || t.fee > 0);
  ordens.forEach((t) => {
    const venda = t.t === 'S', c = venda ? (t.fee || 0) - (t.tax || 0) : t.fee || 0;
    if (venda) vendas = true;
    vol += venda ? t.amt : t.amt - (t.fee || 0) - (t.tax || 0);
    if (c > 0.005) { com += c; nCom++; }
    if (venda && t.tax === undefined && t.fee > 0) { duv += t.fee; nDuv++; } // imported before the tax was kept apart
  });
  return { ter: valor ? ano / valor * 100 : null, ano, por, sem, com, nCom, n: ordens.length, vol, vendas, duv, nDuv };
}

function custosTxt(K, temPos) {
  const f = fmt, out = [], e = (l) => l.join(', ').replace(/, ([^,]*)$/, ' e $1');
  if (K.ter !== null) out.push('A carteira custa cerca de ' + f(K.ano, 2) + ' € por ano (TER média de ' + f(K.ter, 2) + '%), já descontados no preço dos ETF.');
  if (temPos && K.sem.length) out.push((K.ter !== null ? 'Não conta com ' : 'Falta a TER de ') + e(K.sem) + (K.ter !== null ? ', sem TER conhecida: escreve-a em Dados.' : ': escreve-a em Dados.'));
  if (K.n) {
    out.push(!K.nCom ? 'As tuas ordens não tiveram comissão.'
      : 'Em comissões de ordens pagaste ' + f(K.com, 2) + ' €, ' + (K.nCom === K.n ? 'em ' + K.n + (K.n === 1 ? ' ordem' : ' ordens') : 'em ' + K.nCom + ' das ' + K.n + ' ordens') + (K.vol > 0 ? ': ' + f(K.com / K.vol * 100, 2) + '% do que ' + (K.vendas ? 'compraste e vendeste' : 'compraste') : '') + '.');
    if (K.nDuv) out.push('Inclui ' + f(K.duv, 2) + ' € de ' + K.nDuv + (K.nDuv === 1 ? ' venda, que pode' : ' vendas, que podem') + ' ter imposto retido: importa o CSV completo outra vez para o separar.');
  }
  return out.join(' ');
}

export function posVM(C, M, S, inst) {
  const f = fmt, T = C.T, AC = C.AC, DV = C.DV, CASH = C.CASH, AV = C.av;
  const tone = (v) => (v >= 0 ? 'ok' : 'bad');
  const sgp = (v, base) => (v >= 0 ? '+' : '') + f(base ? v / base * 100 : 0, 1) + '%';
  const tip = (title, lines, note) => ({ title, lines, note });

  const K = custosDe(C, M, inst);
  let ie = 0, id = 0;
  const color = (p) => (p.classe === 'Ações' ? EQ_COLORS[ie++ % EQ_COLORS.length] : DEF_COLORS[id++ % DEF_COLORS.length]);
  const rows = C.pos.map((p) => {
    const g = p.valor - p.custo, gp = p.custo ? g / p.custo * 100 : 0, cl = p.classe === 'Ações' ? AC : DV;
    let txb = 0;
    p.lots.forEach((l) => { txb += (l.valor - l.custo) * (1 - excl(l.d, AV, l.sx)); });
    const lines = [
      ['Preço médio de compra', f(p.un ? p.custo / p.un : 0, 2) + ' €'],
      ['Preço em uso', f(p.preco, 2) + ' € (' + dt(p.pd) + ')'],
      ['Lotes abertos', p.lots.length + ', desde ' + dt(p.lots[0].d)],
      ['Ganho latente', sg(g) + ' € (' + sgp(g, p.custo) + ')', tone(g)],
      [p.classe === 'Ações' ? 'Peso nas ações' : 'Peso no defensivo', pct(cl ? p.valor / cl * 100 : 0)],
      ['Peso no património', pct(T ? p.valor / T * 100 : 0)],
    ];
    if (p.eua !== null) lines.push(['Exposição aos EUA', f(p.valor * p.eua / 100) + ' € (estimativa)']);
    if (K.por[p.isin] !== undefined) lines.push(['Custo por ano (TER de ' + p.ter + ')', f(K.por[p.isin], 2) + ' €']);
    lines.push(['IRS se vendesse hoje', f(Math.max(0, C.taxas.mais * txb), 2) + ' €']);
    return {
      isin: p.isin, tk: p.tk, nome: p.nome, curto: p.acao ? p.tk : short(p.nome), acao: p.acao, classe: p.acao ? 'Ação de uma empresa' : p.classe, color: color(p),
      unidades: units(p.un), preco: f(p.preco, 2), valor: f(p.valor, 2), custo: f(p.custo, 2),
      ganho: sg(g), ganhoPct: (g >= 0 ? '+' : '') + f(Math.abs(gp) < 0.05 ? 0 : gp, 1) + '%', up: g >= 0,
      peso: pct(T ? p.valor / T * 100 : 0), pesoN: T ? p.valor / T * 100 : 0, ter: p.ter,
      eua: p.eua === null ? 'n/d' : p.eua % 1 === 0 ? p.eua + '%' : pct(p.eua),
      tip: tip(p.tk + ' · ' + p.nome, lines, 'IRS à data de avaliação (' + dt(AV) + '); estimativa.' + (p.auto ? ' Classificação: ' + p.auto + '.' : '')),
    };
  });

  // The account: the emergency fund and the rate come from the user's settings, when set.
  const wC = T ? CASH / T * 100 : 0;
  const cl = [['Saldo', f(CASH, 2) + ' €'], ['Peso no património', pct(wC)]];
  if (S.fundo) {
    // An account outside Trade Republic marked as the fund takes it, or part of it, off this account (fora.js).
    const fe = fundoNaTR(S), ff = fundoFora(S);
    if (ff && fe === 0) cl.push(['Fundo de emergência', 'fora da Trade Republic (' + ff.nomes + ')', 'ok']);
    else cl.push(CASH >= fe ? ['Fundo de emergência', 'coberto (' + f(fe) + ' €' + (ff ? ' aqui, o resto fora' : '') + ')', 'ok'] : ['Falta para o fundo de emergência', f(fe - CASH, 2) + ' €' + (ff ? ', além do que está fora' : ''), 'warn']);
    if (S.fundo.despesas) cl.push(['Meses de despesas cobertos', f(CASH / S.fundo.despesas, 1)]);
  }
  cl.push(['Juros líquidos recebidos', f(C.jur, 2) + ' €']);
  const conta = {
    valor: f(CASH, 2), peso: pct(wC), pesoN: wC,
    tip: tip('Conta Trade Republic', cl, S.conta ? 'Remuneração: ' + f(S.conta.bruta, 1) + '% bruto, ' + f(contaLiq(S), 1) + '% líquido.' : 'Taxa da conta por definir em Dados.'),
  };

  const custo = C.eqCost + C.dvCost, usT = T ? C.usac / T * 100 : 0, usA = AC ? C.usac / AC * 100 : 0;
  const total = {
    valor: f(T, 2), custo: f(custo, 2), ganho: sg(C.gain), up: C.gain >= 0,
    ganhoPct: (C.gain >= 0 ? '+' : '') + pct(custo ? C.gain / custo * 100 : 0), eua: pct(usT), ter: K.ter === null ? '' : f(K.ter, 2) + '%',
    tip: tip('Total da carteira', [
      ['Património', f(T, 2) + ' €'],
      ['Depósitos líquidos', f(C.depLiq, 2) + ' €'],
      ['Retorno sobre depósitos', sg(T - C.depLiq) + ' € (' + sgp(T - C.depLiq, C.depLiq) + ')', tone(T - C.depLiq)],
      ['Mais-valia latente dos títulos', sg(C.gain) + ' €', tone(C.gain)],
      ['IRS latente', f(C.irs, 2) + ' €'],
    ], 'IRS latente à data de avaliação (' + dt(AV) + ').'),
  };

  // Prices in use, grouped by date and source; buys with values in the tax column.
  const grp = {};
  C.pos.forEach((p) => { const k = p.pd + '|' + p.psrc; (grp[k] = grp[k] || []).push(p.tk); });
  const precosTxt = Object.keys(grp).sort().map((k) => { const [d, src] = k.split('|'); return grp[k].join(', ') + ' a preços de ' + dt(d) + ' (' + (/^EODHD/.test(src) ? 'última atualização' : src) + ')'; }).join('; ');
  let nTax = 0, taxTot = 0;
  C.tx.forEach((t) => { if (t.t === 'B' && t.tax > 0) { nTax++; taxTot += t.tax; } });
  // Only what is about this portfolio; how each column is made and its sources are in the Ficha Técnica.
  const semEua = C.usEst ? C.pos.filter((p) => p.classe === 'Ações' && p.eua === null).map((p) => p.tk) : [];
  const nota = [
    precosTxt && 'Preços: ' + precosTxt + '.',
    DV > 0 && 'Do ganho total, ' + sg(C.dvGain) + ' € são do defensivo.',
    nTax && 'O custo inclui ' + f(taxTot, 2) + ' € da coluna do imposto em ' + nTax + (nTax === 1 ? ' compra' : ' compras') + ', de natureza por confirmar.',
    semEua.length && 'Sem o peso dos EUA de ' + semEua.join(', ') + ', a página assume 60%: indica-o em Dados.',
  ].filter(Boolean).join(' ');

  const dist = rows.map((r) => ({ lab: r.tk, w: r.pesoN, color: r.color, tip: r.tip })).concat([{ lab: 'Conta', w: wC, color: CASH_COLOR, tip: conta.tip }]).filter((s) => s.w > 0);
  const eqs = C.pos.filter((p) => p.classe === 'Ações');
  const big = eqs.slice().sort((a, b) => b.valor - a.valor)[0] || null;
  const stats = [
    [pct(big && AC ? big.valor / AC * 100 : 0), big ? 'das ações estão ' + (big.acao ? 'em ' : 'no ') + big.tk + ', a maior posição' : 'sem posições em ações'],
    [pct(big && T ? big.valor / T * 100 : 0), 'do património ' + (big && big.acao ? 'em ' : 'no ') + (big ? big.tk : 'n/d')],
    [pct(usT), 'do património exposto aos EUA (' + pct(usA) + ' das ações)', 'estimativa'],
  ];
  const acoesIsin = S.plano && S.plano.acoesIsin;
  const plano = acoesIsin ? 'Pelo teu plano, os reforços de ações vão para ' + inst(acoesIsin).tk + '.' : '';
  // The conclusion: the gain of the funds, and the ones losing. With a share among them (misto), of the positions.
  const misto = C.pos.some((p) => p.acao);
  const perde = rows.filter((r) => !r.up).map((r) => r.tk), um = rows.length === 1, ig = Math.abs(C.gain) < 0.005;
  const frase = { tone: '', t: !rows.length ? 'Não tens fundos em carteira: só o dinheiro da conta.'
    : (misto ? (um ? 'A tua posição vale ' : 'As tuas posições valem ') : um ? 'O teu fundo vale ' : 'Os teus fundos valem ') + (ig ? 'o mesmo que pagaste.' : f(Math.abs(C.gain), 2) + ' € ' + (C.gain > 0 ? 'mais' : 'menos') + ' do que pagaste (' + total.ganhoPct + ').')
      + (um ? '' : !perde.length ? (misto ? ' Nenhuma' : ' Nenhum') + ' está a perder.' : perde.length === rows.length ? (misto ? ' Todas' : ' Todos') + ' estão a perder.' : ' A perder: ' + perde.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.') };
  return { misto, frase, semTer: K.sem, semEua, ano: K.ter === null ? '' : f(K.ano, 2) + ' € por ano', usT: pct(usT), rows, conta, total, custos: custosTxt(K, C.pos.length > 0), nota, dist, stats, plano, distAria: dist.map((s) => s.lab + ' ' + pct(s.w)).join(', ') };
}

// ---------- drawing ----------

// A share has no ticker in the export: its square stands alone, and the name of the company goes in the wider column.
function cellName(tk, color, nome, full, sub, t) {
  return `<td${full ? ` title="${esc(full)}"` : ''}><div class="pz"${tipAttr(t)}${t ? ` aria-label="${esc(tk || nome)}: detalhe"` : ''}><span class="tk" style="--k:${color}">${esc(tk)}</span><span class="tx"><span class="nm">${esc(nome)}</span><small>${esc(sub)}</small></span></div></td>`;
}

// The line under the title is written in the page, for funds: kept here to come back when there is no share.
let intro0 = null;

// dentro: the chart of what is inside the ETFs, already drawn (dentro.js), only in dev.
export function renderPos(el, vm, dentro = '') {
  const intro = el.parentElement && el.parentElement.querySelector('.intro');
  if (intro) { if (intro0 === null) intro0 = intro.textContent; intro.textContent = vm.misto ? 'Cada posição que tens, quanto vale hoje e quanto ganhou desde que a compraste.' : intro0; }
  const r = vm.rows.map((p) => `<tr>${cellName(p.acao ? '' : p.tk, p.color, p.curto, p.nome, p.isin + ' · ' + (p.acao ? 'Ação' : p.classe), p.tip)}
    <td class="r" data-l="Unidades" data-mask="•••">${p.unidades}</td><td class="r" data-l="Preço">${p.preco} €</td><td class="r" data-l="Valor"><b>${p.valor} €</b></td>
    <td class="r" data-l="Custo">${p.custo} €</td><td class="r g2 ${p.up ? 'up' : 'down'}" data-l="Ganho">${p.ganho} €<small>${p.ganhoPct}</small></td>
    <td class="r" data-l="Peso">${p.peso}</td><td class="r" data-l="TER">${esc(p.ter)}</td><td class="r" data-l="EUA">${esc(p.eua)}</td></tr>`).join('');
  const c = vm.conta, t = vm.total;
  const conta = `<tr>${cellName('Conta', CASH_COLOR, 'Dinheiro na conta', '', 'Liquidez', c.tip)}<td></td><td></td><td class="r" data-l="Valor"><b>${c.valor} €</b></td><td></td><td></td><td class="r" data-l="Peso">${c.peso}</td><td></td><td class="r" data-l="EUA">0%</td></tr>`;
  const tot = `<tr class="total"><td colspan="3"><span class="tt"${tipAttr(t.tip)}>Total</span></td><td class="r" data-l="Valor">${t.valor} €</td><td class="r" data-l="Custo">${t.custo} €</td><td class="r g2 ${t.up ? 'up' : 'down'}" data-l="Ganho">${t.ganho} €<small>${t.ganhoPct}</small></td><td class="r" data-l="Peso">100%</td>${t.ter ? `<td class="r" data-l="TER média">${t.ter}</td>` : '<td></td>'}<td class="r" data-l="EUA">${t.eua}</td></tr>`;
  const bar = vm.dist.map((s) => `<div style="flex:${s.w.toFixed(3)};background:${s.color}"${tipAttr(s.tip)}><span>${esc(s.lab)}<i> ${esc(pct(s.w))}</i></span></div>`).join('');
  const stats = vm.stats.map(([fig, txt, tag]) => `<div class="stat"><div class="fig d n">${fig}</div><div class="t">${esc(txt)}${tag ? ` <span class="tag">${tag}</span>` : ''}</div></div>`).join('');
  const curta = vm.rows.map((p) => `<tr>${cellName(p.acao ? '' : p.tk, p.color, p.curto, p.nome, p.classe, p.tip)}<td class="r" data-l="Valor"><b>${p.valor} €</b></td><td class="r g2 ${p.up ? 'up' : 'down'}" data-l="Ganho">${p.ganho} €<small>${p.ganhoPct}</small></td><td class="r" data-l="Peso">${p.peso}</td></tr>`).join('')
    + `<tr>${cellName('Conta', CASH_COLOR, 'Dinheiro na conta', '', 'Liquidez', c.tip)}<td class="r" data-l="Valor"><b>${c.valor} €</b></td><td></td><td class="r" data-l="Peso">${c.peso}</td></tr>`
    + `<tr class="total"><td><span class="tt"${tipAttr(t.tip)}>Total</span></td><td class="r" data-l="Valor">${t.valor} €</td><td class="r g2 ${t.up ? 'up' : 'down'}" data-l="Ganho">${t.ganho} €<small>${t.ganhoPct}</small></td><td class="r" data-l="Peso">100%</td></tr>`;
  const falta = (l, o) => (l.length ? { tone: 'warn', chip: 'falta ' + o + ' de ' + l.join(', ') } : {});
  const X = mais('posicoes', [
    { id: 'tabela', t: 'Tabela completa: unidades, preço, custo, TER e EUA', v: vm.rows.length + (vm.misto ? (vm.rows.length === 1 ? ' posição' : ' posições') : vm.rows.length === 1 ? ' fundo' : ' fundos'), ...falta(vm.semEua, 'o peso dos EUA'), html: `<div class="ptbl"><table class="n">
  <thead><tr><th>Posição</th><th class="r">Unidades</th><th class="r">Preço</th><th class="r">Valor</th><th class="r">Custo</th><th class="r">Ganho</th><th class="r">Peso</th><th class="r">TER</th><th class="r">EUA</th></tr></thead>
  <tbody>${r}${conta}${tot}</tbody>
</table></div>
<p class="fine">${esc(vm.nota)}</p>` },
    vm.custos && { id: 'custos', t: vm.misto ? 'Quanto custa a carteira' : 'Quanto custam os fundos', v: vm.ano, ...falta(vm.semTer, 'a TER'), html: `<p class="hint" id="pCustos">${esc(vm.custos)}</p>` },
    { id: 'distribuicao', t: 'Distribuição, concentração e exposição aos EUA', v: vm.usT + ' nos EUA', html: `<div class="dist"><div class="distbar" role="img" aria-label="${esc(vm.distAria)}">${bar}</div>
  <div class="stats">${stats}</div></div>` },
  ]);
  el.innerHTML = `${essencial(vm.frase)}
<div class="ptbl"><table class="n"><thead><tr><th>Posição</th><th class="r">Valor</th><th class="r">Ganho</th><th class="r">Peso</th></tr></thead><tbody>${curta}</tbody></table></div>
${vm.plano ? `<p class="fine">${esc(vm.plano)}</p>` : ''}${dentro && '\n' + dentro}
${X.ver}
${X.area}`;
}

export function renderPosEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
