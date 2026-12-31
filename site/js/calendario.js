// The Calendário tab: what was done since the plan started (from the CSV), the dates the lots change tax band, the
// user's reviews with the decisions pending, the estimates of the base scenario, the IRS deadline, the user's own
// reminders, a few pieces of advice and what is left to confirm. The calculations are those of the "Carteira TR"
// tool; its owner's one-off notes are not here: each user writes their own as reminders in Dados.
import { fmt, pct, dt, mLab, addM, addY, saldoAte, planExec } from './engine.js';
import { baseScenario } from './resumo.js';
import { ptDesde, naAlema, anosAlema, anexosTxt } from './fiscalidade.js';
import { fundoNaTR } from './fora.js';
import { essencial, mais } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
export const ANOS_ICS = 2; // the years ahead in the calendar file (ics.js)
export const FREQ = { 1: 'mensal', 3: 'trimestral', 6: 'semestral', 12: 'anual' };

// The same day `m` months later, or the month's last day when it is shorter (engine.addM stops at the 28th).
const addMDay = (iso, m) => { const p = iso.split('-'), last = new Date(Date.UTC(+p[0], +p[1] + m, 0)).getUTCDate(); return new Date(Date.UTC(+p[0], +p[1] - 1 + m, Math.min(+p[2], last))).toISOString().slice(0, 10); };

// The next two review dates on or after `av`, every `freq` months from `desde`.
export function nextReviews(desde, freq, av, n = 2) {
  const a = desde.split('-'), b = av.split('-');
  let k = Math.floor(((+b[0] - +a[0]) * 12 + (+b[1] - +a[1])) / freq) - 1;
  const out = [];
  while (out.length < n) { const d = addMDay(desde, k * freq); if (d >= av) out.push(d); k++; }
  return out;
}

export function calVM(C, M, S, inst) {
  const f = fmt, AV = C.av, REF = C.ref, T = C.T, CASH = C.CASH;
  const pf = S.perfil || null, pl = S.plano || null;
  const FE = fundoNaTR(S); // the part of the fund the Trade Republic account holds (an account outside may hold the rest)
  const tkOf = (isin) => inst(isin, (M.nomes || {})[isin]).tk;
  const items = [];

  // What was done since the plan started, day by day.
  if (pl && pl.inicio) {
    const dayOps = {}, rk = { DEP: 0, B: 1, S: 2, LEV: 3 };
    C.tx.forEach((t) => { if (t.d >= pl.inicio) (dayOps[t.d] = dayOps[t.d] || []).push(t); });
    M.mov.forEach((m) => { if (m.d >= pl.inicio && (m.t === 'DEP' || m.t === 'LEV')) (dayOps[m.d] = dayOps[m.d] || []).push(m); });
    Object.keys(dayOps).sort().forEach((d) => {
      const ops = dayOps[d].slice().sort((a, b) => rk[a.t] - rk[b.t]);
      const parts = ops.map((o) => {
        if (o.t === 'DEP') return 'Depósito de ' + f(o.v, 2) + ' €';
        if (o.t === 'LEV') return 'Levantamento de ' + f(-o.v, 2) + ' €';
        const I = inst(o.isin, (M.nomes || {})[o.isin]);
        if (o.t === 'S') return 'Venda de ' + f(o.un, 6) + ' ' + I.tk + ' (' + f(o.amt - (o.fee || 0), 2) + ' € líquidos)';
        return 'Compra de ' + f(o.un, 6) + ' ' + I.tk + ' por ' + f(o.amt, 2) + ' € com custos' + (o.fee ? '' : ', sem custo de ordem') + (I.classe === 'Ações' && o.isin !== pl.acoesIsin ? ' (ações fora do ETF de reforço do plano)' : '');
      }).map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t));
      const sd = saldoAte(M, d);
      items.push([d, dt(d), 'feito', parts.join('; ') + '. A conta fica em ' + f(sd, 2) + ' €' + (FE !== null && sd < FE ? ', abaixo do fundo de emergência.' : '.')]);
    });
    // The savings plan: its first buy shows whether it runs (a buy by the plan has no order cost).
    const isin = pl.fase1 ? pl.defIsin : pl.acoesIsin, tk = tkOf(isin);
    const first = C.tx.find((t) => t.t === 'B' && !t.ent && t.isin === isin && t.d >= pl.inicio);
    if (first && !first.fee) items.push([pl.inicio, dt(pl.inicio), 'feito', 'Plano de poupança em ' + tk + ': o CSV mostra a compra de ' + dt(first.d) + ' sem custo de ordem. Confirmar na app que fica mensal.']);
    else if (first) items.push([pl.inicio, dt(pl.inicio), 'seguinte', 'A compra de ' + tk + ' de ' + dt(first.d) + ' teve ' + f(first.fee, 2) + ' € de custo de ordem: parece manual, não do plano. Confirmar na app se o plano de poupança existe (sem custo).']);
    else items.push([pl.inicio, dt(pl.inicio), 'seguinte', 'Confirmar na app que o plano de poupança de ' + f(pl.mensal) + ' € por mês em ' + tk + ' foi criado e executou, sem custo de ordem: o CSV não mostra nenhuma compra de ' + tk + ' desde ' + dt(pl.inicio) + '. Se o ' + tk + ' não aceitar plano de poupança, cada reforço manual custa 1 €.']);
  }

  // The lots: 365 days and more than 2 years, grouped by quarter and listed by date; 5 and 8 years, the first only.
  const grp = {}, gOrd = [];
  C.openLots.forEach((l) => {
    const tk = C.posBy[l.isin].tk;
    [['365', addY(l.d, 0, 365)], ['2a', addY(l.d, 2, 1)]].forEach((k) => {
      if (k[1] < AV || (l.sx && k[0] === '2a')) return;
      const q = k[0] + '|' + k[1].slice(0, 4) + 'T' + Math.floor((+k[1].slice(5, 7) - 1) / 3);
      if (!grp[q]) { grp[q] = { kind: k[0], dates: {} }; gOrd.push(q); }
      (grp[q].dates[k[1]] = grp[q].dates[k[1]] || []).push({ n: l.n, tk });
    });
  });
  gOrd.forEach((q) => {
    const g = grp[q], ds = Object.keys(g.dates).sort(), y = ds[ds.length - 1].slice(0, 4);
    let lots = 0;
    const seg = ds.map((d, i) => {
      const L = g.dates[d], tks = [];
      lots += L.length;
      L.forEach((x) => { if (tks.indexOf(x.tk) < 0) tks.push(x.tk); });
      return (L.length > 1 ? 'lotes ' : 'lote ') + joinE(L.map((x) => String(x.n))) + ' (' + tks.join(', ') + ') a ' + (i === ds.length - 1 || d.slice(0, 4) !== y ? dt(d) : dt(d).slice(0, 5));
    });
    const lab = ds.length === 1 ? dt(ds[0]) : dt(ds[0]).slice(0, 5) + (ds[0].slice(0, 4) !== y ? '/' + ds[0].slice(0, 4) : '') + ' a ' + dt(ds[ds.length - 1]);
    const head = g.kind === '365' ? (lots > 1 ? 'Passam 365 dias: ' : 'Passa 365 dias: ') : (lots > 1 ? 'Passam os 2 anos (exclusão de 10%): ' : 'Passa os 2 anos (exclusão de 10%): ');
    const tail = g.kind === '365' ? '. Deixam de contar para o englobamento obrigatório, que só se aplicaria com rendimento coletável no último escalão.' : '.';
    items.push([ds[0], lab, '', head + joinE(seg) + tail, g.kind]);
  });
  let first5 = null, first8 = null;
  C.openLots.filter((l) => !l.sx).forEach((l) => { const a = addY(l.d, 5), b = addY(l.d, 8); if (a >= AV && (!first5 || a < first5)) first5 = a; if (b >= AV && (!first8 || b < first8)) first8 = b; });
  if (first5) items.push([first5, dt(first5), '', 'Primeiros lotes com 5 anos: exclusão de 20%.']);
  if (first8) items.push([first8, dt(first8), '', 'Primeiros lotes com 8 anos: exclusão de 30%.']);

  // The base scenario, month by month, and the decisions pending.
  const mb = baseScenario(C, S);
  const wA = C.AC / T * 100;
  let tm = -1, mMax = -1, mMin = 0;
  if (mb) {
    for (let i = 0; i < mb.length; i++) {
      if (tm < 0 && mb[i].D / mb[i].T >= pf.defensivo.alvo / 100) tm = i;
      if (mMax < 0 && mb[i].A / mb[i].T <= pf.acoes.max / 100 + 1e-9) mMax = i;
      if (mb[i].A / mb[i].T < mb[mMin].A / mb[mMin].T) mMin = i;
    }
  }
  const PX = pl ? planExec(C, M, pl, inst, pf, S.pontuais) : null;
  const pend = [];
  if (FE !== null && CASH < FE) pend.push('como repor o fundo de emergência (a conta tem ' + f(CASH, 2) + ' €, faltam ' + f(FE - CASH, 2) + ' €)');
  if (mb && wA > pf.acoes.max + 1e-9 && mMax < 0) pend.push('se a divisão dos reforços muda (o cenário base já não leva as ações à banda)');
  if (PX && pl.fase1 && PX.ok === false) pend.push('o que fazer com a execução d' + (PX.fase1 ? 'a fase 1' : 'o plano') + ' (' + f(PX.def, 2) + ' € em ' + tkOf(pl.defIsin) + ' para ' + f(PX.prev, 2) + ' € previstos' + (PX.prevEq ? '; ' + f(PX.eqTot, 2) + ' € em ações para ' + f(PX.prevEq, 2) + ' €' : '') + ')');
  const pendTxt = pend.length ? joinE(pend) + '.' : '';
  const rv = S.revisao || null;
  if (rv) {
    nextReviews(rv.desde, rv.freq, AV).forEach((d, i) => items.push([d, dt(d), '', 'Revisão ' + FREQ[rv.freq] + (i === 0 && pendTxt ? ': decidir ' + pendTxt : '.')]));
  } else if (pendTxt) items.push([AV, 'Sem data', '', 'Decidir ' + pendTxt]);

  // The user's reminders with a date.
  (S.lembretes || []).forEach((r) => { if (r.d) items.push([r.d, dt(r.d), '', r.t]); });

  if (mb) {
    items.push([tm > 0 ? addM(REF, tm) : tm === 0 ? REF : '9999-12-28', tm > 0 ? mLab(REF, tm) : tm === 0 ? 'Já atingido' : 'Depois de 10 anos', 'estimativa', 'Defensivo chega a ' + pf.defensivo.alvo + '%' + (tm > 0 ? ' (mês ' + tm + ' do cenário base).' : '.')]);
    if (pl.fase1 && tm >= 0) {
      const m = pl.mensal, d = addM(REF, tm + 1).split('-');
      const parts = [[pf.acoes.alvo, tkOf(pl.acoesIsin)], [pf.defensivo.alvo, tkOf(pl.defIsin)], [pf.liquidez.alvo, 'na conta']].filter((p) => p[0] > 0).map((p) => f(m * p[0] / 100) + ' € ' + p[1]);
      items.push([d[0] + '-' + d[1] + '-01', '01/' + d[1] + '/' + d[0], 'estimativa', 'Mudar o plano: ' + parts.join(', ') + '.']);
    }
  }

  // The IRS deadline, with what the CSV says goes into Anexo J (and, for the sales through the branch, Anexo G) for that year.
  const irsY = REF <= REF.slice(0, 4) + '-06-30' ? +REF.slice(0, 4) : +REF.slice(0, 4) + 1, Y = String(irsY - 1);
  const datas = M.mov.map((m) => m.d).concat(M.tx.map((t) => t.d));
  // Interest and the account of the German entity, by the date of the move to the Portuguese branch (when known).
  const P = ptDesde(M, S), deY = (d) => d.slice(0, 4) === Y && naAlema(P, d) !== false;
  const jurY = M.mov.some((m) => m.t === 'JUR' && deY(m.d));
  const contaY = anosAlema(M, P, REF).includes(Y);
  const vendY = C.realized.some((r) => String(r.ano) === Y);
  const divY = M.mov.some((m) => m.t === 'DIV' && deY(m.d));
  const irsP = [];
  if (jurY) irsP.push(!P ? 'juros da entidade alemã no Anexo J, quadro 8A (indica em Dados desde quando a conta está na sucursal portuguesa)' : (!P.alema && P.d.slice(0, 4) === Y ? 'juros até ' + dt(addY(P.d, 0, -1)) : 'juros') + ' no Anexo J, quadro 8A');
  if (divY) irsP.push(jurY ? 'dividendos no mesmo quadro' : 'dividendos no Anexo J, quadro 8A');
  if (contaY) irsP.push(P ? 'conta no quadro 11' : 'conta na entidade alemã no quadro 11');
  if (vendY) irsP.push('vendas no ' + anexosTxt(P, C.realized.filter((r) => String(r.ano) === Y).map((r) => r.d)));
  items.push([irsY + '-06-30', '30/06/' + irsY, '', 'Fim do prazo do IRS ' + Y + ' (abr. a jun.)' + (irsP.length ? ': ' + irsP.join('; ') + '.' : '.')]);

  // Concentration: when the largest equity ETF other than the plan's falls to the user's limit (no more buys in it).
  const cx = S.concentracao ? S.concentracao.max : null;
  if (cx && mb) {
    const big = C.pos.filter((p) => p.classe === 'Ações' && (!pl || p.isin !== pl.acoesIsin)).sort((a, b) => b.valor - a.valor)[0];
    if (big) {
      const maM = Math.pow(1 + S.cenario.acoes / 100, 1 / 12) - 1;
      let s = -1;
      for (let i = 0; i < mb.length; i++) if (mb[i].A > 0 && big.valor * Math.pow(1 + maM, i) / mb[i].A <= cx / 100 + 1e-9) { s = i; break; }
      if (s !== 0) items.push([s > 0 ? addM(REF, s) : '9999-12-30', s > 0 ? mLab(REF, s) : 'Depois de 10 anos', 'estimativa', big.tk + ' desce para cerca de ' + f(cx) + '% das ações' + (s > 0 ? ' (cenário base, sem reforços em ' + big.tk + ').' : '.')]);
    }
  }
  (S.lembretes || []).forEach((r) => { if (!r.d) items.push(['9999-12-31', 'Sem data fixa', 'nota', r.t]); });

  items.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  if (!items.some((c) => c[2] === 'seguinte')) {
    const c = items.find((x) => x[2] === '' && x[0] >= AV && x[4] !== '365'); // 365 days ask for nothing
    if (c) c[2] = 'seguinte';
  }
  const ver = ([, data, st, texto]) => ({ data, st, texto, estado: { feito: 'feito', seguinte: 'próximo passo', estimativa: 'estimativa' }[st] || '' }), cal = items.map(ver);

  // The essential part: the next three months, the next step whatever its date, and the first date still ahead.
  const ate = addM(AV, 3), marcada = (x) => x[2] !== 'feito' && x[0] >= AV && x[0] < '9999' && x[1] !== 'Sem data' && x[4] !== '365';
  const primeira = items.find(marcada), perto = items.filter((x) => (marcada(x) && x[0] <= ate) || x === primeira || x[1] === 'Sem data' || x[2] === 'seguinte');

  // Advice.
  const cons = [];
  if (pf) {
    const tkA = pl ? tkOf(pl.acoesIsin) : '', bA = pf.acoes;
    if (wA > bA.max + 1e-9) {
      if (mb) cons.push(mMax > 0 ? 'Automatizar e não mexer: no cenário base, os reforços do plano levam as ações à banda (máx. ' + bA.max + '%) por volta de ' + mLab(REF, mMax) + ', sem vendas.' : 'O plano mensal, sozinho, não leva as ações à banda (máx. ' + bA.max + '%) em 10 anos no cenário base (mínimo de ' + pct(mb[mMin].A / mb[mMin].T * 100) + ' em ' + mLab(REF, mMin) + '): decidir a divisão dos reforços' + (rv ? ' na próxima revisão' : '') + '. Sem vendas.');
    } else if (wA < bA.min - 1e-9) cons.push('As ações estão abaixo da banda (mín. ' + bA.min + '%)' + (tkA ? ': os reforços de ações vão para ' + tkA : '') + '. Sem vendas.');
    else cons.push('Automatizar e não mexer: as ações estão dentro da banda (' + bA.min + ' a ' + bA.max + '%) e os reforços do plano mantêm a alocação, sem vendas.');
  }
  if (mb) {
    const up = baseScenario(C, { ...S, plano: { ...pl, mensal: pl.mensal + 100 } });
    cons.push('Subir o reforço quando o ordenado subir: mais 100 € por mês dão cerca de ' + f(Math.round((up[120].T - mb[120].T) / 100) * 100) + ' € em 10 anos (base).');
  }
  if (S.fundo) cons.push('Fundo de emergência = ' + f(S.fundo.meses) + ' vezes as despesas fixas (hoje ' + f(S.fundo.meses * S.fundo.despesas) + ' €).');

  // What is left to confirm: migrations and the tax column, both from the CSV, and the German account after the move.
  // Each point has a key; the user confirms it here, and the settings keep when (confirmados).
  const conf = [];
  const mig = {};
  (M.mig || []).forEach((m) => { (mig[m.d] = mig[m.d] || []).push(m); });
  Object.keys(mig).sort().forEach((d) => {
    const L = mig[d];
    conf.push(['mig:' + d, 'A ' + dt(d) + ' o export regista a migração (MIGRATION) de ' + joinE(L.map((m) => tkOf(m.isin))) + (L.every((m) => m.px) ? ' ao custo médio (' + L.map((m) => f(m.px, 4) + ' €').join(', ') + ')' : '') + '. Confirmar com a Trade Republic que as datas de compra originais se mantêm para a contagem dos 2, 5 e 8 anos.']);
  });
  const taxBy = {}, taxOrd = [], taxVals = {};
  C.tx.forEach((t) => { if (t.t === 'B' && t.tax > 0) { const tk = tkOf(t.isin); if (!taxBy[tk]) { taxBy[tk] = []; taxOrd.push(tk); } taxBy[tk].push(dt(t.d)); taxVals[f(t.tax, 2)] = 1; } });
  if (taxOrd.length) {
    const taxLab = Object.keys(taxVals).length === 1 ? Object.keys(taxVals)[0] + ' €' : 'valores';
    conf.push(['tax', 'As compras de ' + taxOrd.map((k) => k + ' (' + joinE(taxBy[k]) + ')').join(' e de ') + ' têm ' + taxLab + ' na coluna tax do CSV, além do custo de ordem. Natureza por confirmar no settlement; tratados como encargo de aquisição.']);
  }
  const PT = ptDesde(M, S);
  if (PT && !PT.alema && PT.d) conf.push(['contaDE', 'A conta na entidade alemã depois da mudança para a sucursal portuguesa (' + dt(PT.d) + '): confirmar com a Trade Republic se continua a declarar-se no Anexo J, quadro 11.']);
  const done = S.confirmados || {};
  const aberto = conf.filter(([k]) => !done[k]).map(([key, t]) => ({ key, t }));
  const feitos = conf.filter(([k]) => done[k]).map(([key, t]) => ({ key, t, d: dt(done[key]) }));

  // The conclusion: how many dates come in three months, the first of them, and what is left to settle.
  const n3 = perto.filter((x) => marcada(x) && x[0] <= ate).length, dia = (x) => (x[2] === 'estimativa' ? 'em ' + x[1] : 'a ' + dt(x[0]));
  const porConf = aberto.length, passo = items.some((x) => x[2] === 'seguinte' && x[0] < AV), decide = items.some((x) => x[1] === 'Sem data');
  const frase = { tone: porConf || passo || decide ? 'warn' : '', t: (!primeira ? 'Não tens datas marcadas.' : !n3 ? 'Não tens datas nos próximos 3 meses: a próxima é ' + dia(primeira) + '.' : n3 === 1 ? 'Tens uma data nos próximos 3 meses, ' + dia(primeira) + '.' : 'Tens ' + n3 + ' datas nos próximos 3 meses, a primeira ' + dia(primeira) + '.')
    + (passo ? ' Tens um passo por fazer.' : '') + (decide ? ' Tens uma decisão por tomar.' : '') + (porConf ? ' Há ' + (porConf === 1 ? 'um ponto' : porConf + ' pontos') + ' por confirmar.' : '') };

  const falta = [!pl && 'o plano', !pf && 'o perfil', !S.cenario && 'o cenário base', !rv && 'as revisões'].filter(Boolean);
  return { frase, temAcoes: C.temAcoes, perto: perto.map(ver), depois: items.filter((x) => x[2] !== 'feito' && !perto.includes(x)).map(ver), feito: cal.filter((c) => c.st === 'feito'), cal, cons, conf: aberto, feitos, irs: { ano: +Y, txt: irsP.join('; ') }, falta: falta.length ? 'Para completar o calendário, falta definir ' + joinE(falta) + '.' : '' };
}

// res: the results of the companies (resultados.js), only in dev: { sec, topico }, or null.
export function renderCal(el, vm, res = null) {
  const mark = { feito: '✓', seguinte: '!' };
  const lista = (L) => `<ol class="cal">${L.map((c) => `<li class="cv ${c.st || 'plain'}"><span class="dot" aria-hidden="true">${mark[c.st] || ''}</span><div><div class="cd n">${esc(c.data)}${c.estado ? `<span class="ce">${esc(c.estado)}</span>` : ''}</div><div class="ct">${esc(c.texto)}</div></div></li>`).join('')}</ol>`;
  const tones = ['c1', 'c2', 'c3'];
  const n = (L, um, mais1) => L.length + ' ' + (L.length === 1 ? um : mais1);
  const M = mais('calendario', [
    res && res.topico,
    vm.depois.length && { id: 'datas', t: 'As outras datas', v: n(vm.depois, 'data', 'datas'), html: lista(vm.depois) },
    { id: 'ficheiro', t: 'Levar as datas para o teu calendário', v: 'ficheiro .ics', html: `<div class="ics"><button type="button" class="btn ghost" data-ics>Descarregar para o calendário (.ics)</button>
<details><summary>Como pôr as datas no Google Calendar</summary><ol>
<li>No computador, abre o Google Calendar e cria um calendário novo, por exemplo «Folio». Assim as datas ficam separadas das tuas.</li>
<li>Nas definições, em Importar e exportar, escolhe o ficheiro e o calendário «Folio», e importa. A Google só deixa importar num computador; depois, as datas aparecem também no telemóvel com a mesma conta.</li>
<li>Para receberes avisos, liga nas definições desse calendário as notificações de eventos de dia inteiro. O ficheiro pede um aviso na véspera, mas a Google pode não o usar.</li></ol>
<p class="fine">O ficheiro tem os próximos ${ANOS_ICS} anos: prazos do IRS, lotes que passam 2, 5 ou 8 anos, revisões e lembretes com data. Não leva valores nem unidades, mas leva o nome ${vm.temAcoes ? 'do título' : 'do ETF'}, a data de compra de cada lote e os lembretes tal como os escreveste. Não se atualiza sozinho: se venderes ou mudares as revisões ou os lembretes, elimina o calendário «Folio», cria-o de novo e importa outro ficheiro. Sem mudanças, basta fazê-lo de ${ANOS_ICS} em ${ANOS_ICS} anos.</p></details>
<div role="status"></div></div>` },
    vm.cons.length && { id: 'conselhos', t: 'Conselhos', v: n(vm.cons, 'conselho', 'conselhos'), html: `<div class="ctiles">${vm.cons.map((t, i) => `<p class="ctile ${tones[i % 3]}">${esc(t)}</p>`).join('')}</div>` },
    vm.feito.length && { id: 'feito', t: 'O que já fizeste desde o início do plano', v: n(vm.feito, 'registo', 'registos'), html: lista(vm.feito) },
    vm.feitos.length && { id: 'confirmados', t: 'Pontos já confirmados', v: n(vm.feitos, 'ponto', 'pontos'), html: `<ul class="cfd">${vm.feitos.map((c) => `<li><span class="state ok">confirmado a ${esc(c.d)}</span> ${esc(c.t)} <button type="button" class="textbtn" data-unconf="${esc(c.key)}">Desfazer</button></li>`).join('')}</ul>` },
  ]);
  el.innerHTML = `${essencial(vm.frase)}
${vm.falta ? `<p class="hmsg">${esc(vm.falta)} <a href="#perfil" data-setup="falta">Completar o perfil</a></p>` : ''}
${lista(vm.perto)}
${vm.conf.length ? `<section class="hcard" id="cConf" tabindex="-1"><div class="hh"><h2>A confirmar</h2><span class="state warn">${vm.conf.length} por confirmar</span></div>
<div class="conf">${vm.conf.map((c) => `<div class="cfi"><p>${esc(c.t)}</p><button type="button" class="btn ghost" data-conf="${esc(c.key)}">Confirmado</button></div>`).join('')}</div>
<p class="fine">Confirmas depois de ver na app ou com a Trade Republic. Fica neste navegador, com as preferências.</p></section>` : ''}
${res ? res.sec + '\n' : ''}${M.ver}
${M.area}`;
}

export function renderCalEmpty(el, res = null) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>' + (res ? res.sec + mais('calendario', [res.topico]).area : '');
}
