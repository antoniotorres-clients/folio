// The Fiscalidade tab: Portuguese tax on the portfolio (public law: the residence's autonomous rate, exclusion by holding
// period, FIFO), the timeline of the open lots, a total sale today and in years 2 to 10, the sales of the CSV with
// the annex of each, and the yearly obligations. The calculations are those of the "Carteira TR" tool. Personal parts come from
// the settings (the plan's amount, the account's rate) or from the CSV (the years with interest or with the account);
// what the tool said about its owner's income is left out.
import { fmt, pct, sg, dt, mLab, addY, days, excl, r2 } from './engine.js';
import { contaLiq } from './settings.js';
import { CONTINENTE, taxaConta, taxaTxt, retidoTxt } from './residencia.js';
import { taxSim } from './projecao.js';
import { TOPO, limiteDe, anoEscaloes, opcaoVM } from './englobamento.js';
import { ORIGEM, porPublicar } from './factos.js';
import { essencial, mais } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tip = (title, lines, note) => ({ title, lines: lines.map((q) => q.filter((v) => v !== null && v !== undefined)), note: note || '' });
const sgp = (v, base) => (v >= 0 ? '+' : '') + fmt(base ? v / base * 100 : 0, 1) + '%';
const tone = (v) => (v >= 0 ? 'ok' : 'bad');

// The top bracket of the IRS (taxable income a year) in the two newest years, for the rule on lots held under 365 days.
const ESCALAO = Object.keys(TOPO).slice(-2).map((a) => fmt(TOPO[a]) + ' € em ' + a + (porPublicar(a) ? ', no OE aprovado a ' + dt(ORIGEM[a].votado) + ' e ainda por publicar' : '')).join('; ');
const num = (v) => typeof v === 'number' && isFinite(v);
const TOL = 0.05; // a figure of the tax report matches the CSV within 5 cents
// Trade Republic paid interest from its German entity (IBAN DE, declared in Anexo J); its Portuguese branch (IBAN PT)
// withholds the tax. When an account moved is the user's own fact: the setting in Dados, else the day of the MIGRATION
// rows of the CSV. null: not known; { alema: true }: it has not moved.
export function ptDesde(M, S) {
  if (S && S.sucursal === 'alema') return { d: null, alema: true, src: 'Dados' };
  if (S && S.sucursal) return { d: S.sucursal, alema: false, src: 'Dados' };
  const mig = (M.mig || []).map((m) => m.d).sort()[0];
  return mig ? { d: mig, alema: false, src: 'CSV' } : null;
}
// Paid by the German entity on that day: true, false, or null when the date of the move is not known.
export const naAlema = (P, d) => (!P ? null : P.alema || d < P.d);
// The annex of a sale (CIRS, art. 18.º, n.º 1, i)): a gain on a fund of a foreign issuer counts as obtained in
// Portugal when it is paid through a permanent establishment there, so a sale through the Portuguese branch goes in
// Anexo G and one through the German entity, abroad, in Anexo J (its instructions: income obtained outside
// Portugal). 'J', 'G', or null when the date of the move is not known.
export const ANEXOS = { J: 'Anexo J, quadro 9.2A (código G20)', G: 'Anexo G, quadro 9 (código G22)' };
export const anexoDe = (P, d) => { const a = naAlema(P, d); return a === null ? null : a ? 'J' : 'G'; };
// The annexes of the sales of a year, in words to follow "no": one annex, both with the day of the move, or either
// while the move is not known.
export function anexosTxt(P, ds) {
  const a = new Set(ds.map((d) => anexoDe(P, d)));
  if (a.has(null)) return 'Anexo J, quadro 9.2A, se foram feitas pela entidade alemã, ou no Anexo G, quadro 9, se pela sucursal portuguesa';
  if (a.size > 1) return 'Anexo J, quadro 9.2A, até ' + dt(addY(P.d, 0, -1)) + ', e no Anexo G, quadro 9, desde ' + dt(P.d);
  return a.has('G') ? 'Anexo G, quadro 9' : 'Anexo J, quadro 9.2A';
}
// The years of the German account: every year from its first movement to the year it was left (to ate while it is
// still there or the move is not known), with or without movements; it is declared in each of them.
export function anosAlema(M, P, ate) {
  const ds = M.mov.map((m) => m.d).concat(M.tx.map((t) => t.d)).filter((d) => naAlema(P, d) !== false).sort();
  if (!ds.length) return [];
  const y1 = !P || P.alema ? +ate.slice(0, 4) : +addY(P.d, 0, -1).slice(0, 4), out = [];
  for (let y = +ds[0].slice(0, 4); y <= y1; y++) out.push(String(y));
  return out;
}
const BANDS = ['Até 2 anos', 'Mais de 2 anos', '5 a 8 anos', '8 anos ou mais'];

export const UI = { tax: 4 };

export function fiscVM(C, M, S, ui) {
  const f = fmt, AV = C.av, REF = C.ref, X = C.taxas, tx = taxaTxt(X.mais), ret = taxaTxt(X.retido);
  // The effective rate of each band, and the tax on 1.000 € of gain in it.
  const rates = BANDS.map((_, i) => taxaTxt(X.mais * (10 - i) / 10)), por1k = BANDS.map((_, i) => r2(100 * X.mais * (10 - i)));
  const eur1k = (v) => f(v, Number.isInteger(v) ? 0 : 2);
  // Lots outside the exclusion (a derivative, a certificate): no band and no date of their own, but said.
  const exL = C.openLots.filter((l) => !l.sx), sxL = C.openLots.filter((l) => l.sx);
  const lots2 = exL.map((l) => addY(l.d, 2, 1)).filter((d) => d > AV).sort();
  const n2 = exL.filter((l) => excl(l.d, AV) > 0).length;

  // The four bands of the exclusion, with today's lots in each (a lot without it is in none: the bands are of age).
  const brk = [0, 0.1, 0.2, 0.3].map((ex) => { const o = { n: 0, g: 0 }; exL.forEach((l) => { if (excl(l.d, AV) === ex) { o.n++; o.g += l.valor - l.custo; } }); return o; });
  const bands = BANDS.map((nome, i) => ({ nome, tx: rates[i], irs1k: por1k[i], por1k: eur1k(por1k[i]), h: 100 - 10 * i,
    tip: tip(nome, [['Parte excluída', (i * 10) + '%'], ['Taxa efetiva', rates[i]], ['IRS por 1.000 € de ganho', eur1k(por1k[i]) + ' €'], ['Poupança face a ' + tx, eur1k(r2(por1k[0] - por1k[i])) + ' €', i ? 'ok' : null], ['Lotes nesta faixa hoje', String(brk[i].n)], ['Mais-valia latente desses lotes', brk[i].n ? sg(brk[i].g) + ' €' : 'n/d', brk[i].n ? tone(brk[i].g) : null]], 'À data de avaliação (' + dt(AV) + ').') }));

  // Timeline: from January of the first lot's year to after the 8-year mark of the newest (10 years at least, in steps of 5).
  const y0 = exL.length ? +exL.map((l) => l.d).sort()[0].slice(0, 4) : +REF.slice(0, 4);
  let lastD8 = (y0 + 9) + '-12-31';
  exL.forEach((l) => { const d8 = addY(l.d, 8); if (d8 > lastD8) lastD8 = d8; });
  const spanY = Math.max(10, Math.ceil((+lastD8.slice(0, 4) + 1 - y0) / 5) * 5);
  const L0 = Date.UTC(y0, 0, 1), L1 = Date.UTC(y0 + spanY, 0, 1);
  const fx = [0, 1, 2, 3, 4, 5].map((i) => String(y0 + spanY * i / 5));
  const lp = (iso) => { const p = iso.split('-'); return (Date.UTC(+p[0], +p[1] - 1, +p[2]) - L0) / (L1 - L0) * 100; };
  const lotes = exL.map((l) => {
    const tk = C.posBy[l.isin].tk, d2 = addY(l.d, 2, 1), d5 = addY(l.d, 5), d8 = addY(l.d, 8);
    const g = l.valor - l.custo, ex = excl(l.d, AV), dd = days(l.d, AV);
    const nx = ex === 0 ? [d2, rates[1]] : ex === 0.1 ? [d5, rates[2]] : ex === 0.2 ? [d8, rates[3]] : null;
    const lin = [['Compra', dt(l.d)], ['Unidades', f(l.un, 6)], ['Custo com custos', f(l.custo, 2) + ' €'], ['Valor (preços em uso)', f(l.valor, 2) + ' €'], ['Mais-valia latente', sg(g) + ' € (' + sgp(g, l.custo) + ')', tone(g)],
      ['Antiguidade', dd < 365 ? dd + (dd === 1 ? ' dia' : ' dias') : f(dd / 365.25, 1) + ' anos'], ['Taxa se vendesse hoje', rates[Math.round(ex * 10)]], ['IRS se vendesse hoje', f(Math.max(0, X.mais * g * (1 - ex)), 2) + ' €']];
    if (nx) lin.push(['Próxima taxa', nx[1] + ' a ' + dt(nx[0]), 'ok']);
    return { n: l.n, data: dt(l.d), tk, un: f(l.un, 6), custo: f(l.custo, 2), d2: dt(d2), d5: dt(d5), d8: dt(d8),
      x0: lp(l.d), x1: lp(d2), x2: lp(d5), x3: lp(d8),
      tip: tip('Lote ' + l.n + ' · ' + tk, lin, (dd < 365 ? 'Menos de 365 dias: só entraria no englobamento obrigatório com rendimento coletável no último escalão. ' : '') + 'À data de avaliação (' + dt(AV) + ').') };
  });
  const words = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis'];
  let lotBox;
  if (!exL.length && sxL.length) lotBox = 'Nenhum lote tem a exclusão pela antiguidade.';
  else if (n2 === 0 && lots2.length) {
    const kk = lots2.filter((d) => d === lots2[0]).length;
    lotBox = 'Nenhum lote tem ainda mais de 2 anos. ' + (kk === 1 ? 'O primeiro passa a ' : 'Os primeiros ' + (words[kk] || kk) + ' passam a ') + dt(lots2[0]) + '.';
  } else lotBox = n2 + (n2 === 1 ? ' lote já tem' : ' lotes já têm') + ' mais de 2 anos (exclusão de 10% ou mais).' + (lots2.length ? ' Próximo a passar os 2 anos: ' + dt(lots2[0]) + '.' : '');
  if (sxL.length) {
    const um = sxL.length === 1, tks = [...new Set(sxL.map((l) => C.posBy[l.isin].tk + ' (' + C.posBy[l.isin].ac + ')'))];
    lotBox += ' ' + sxL.length + (um ? ' lote' : ' lotes') + ' de ' + tks.join(', ') + ' não ' + (um ? 'tem' : 'têm') + ' exclusão: a lei só a dá a ações, obrigações e fundos abertos, e ' + (um ? 'paga ' : 'pagam ') + tx + ' sobre todo o ganho, seja qual for a antiguidade.';
  }

  // The year of a sale: lots held under 365 days, the annex of a sale today and, in Anexo J, the country of each fund.
  const g365 = {};
  C.openLots.forEach((l) => { const e = addY(l.d, 0, 365); if (e > AV) (g365[e] = g365[e] || []).push(l.n); });
  const l365 = Object.keys(g365).sort().map((e) => { const a = g365[e]; return (a.length > 1 ? 'os lotes ' + a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : 'o lote ' + a[0]) + ' até ' + dt(e); });
  const paisTk = {};
  C.pos.forEach((p) => { const pc = { IE: '372', LU: '442' }[p.isin.slice(0, 2)]; if (pc && !p.acao) (paisTk[pc] = paisTk[pc] || []).push(p.tk); });
  const paisTxt = Object.keys(paisTk).sort().map((pc) => pc + ' para ' + paisTk[pc].join(', ')).join('; ');
  const plano = S.plano ? ', e cada compra do plano durante um ano' : '';
  const P = ptDesde(M, S), aHoje = anexoDe(P, AV), jTxt = 'Anexo J, quadro 9.2A (código G20' + (paisTxt ? '; país da fonte ' + paisTxt : '') + ')';
  const antes = P && !P.alema && C.realized.some((r) => r.d < P.d);
  const anexoTxt = (aHoje === 'G' ? 'Desde ' + dt(P.d) + ' as vendas são feitas pela sucursal portuguesa: as mais-valias declaram-se no ' + ANEXOS.G + ', e a sucursal comunica-as à AT' + (antes ? '; as feitas antes, pela entidade alemã, no ' + jTxt : '') + '. '
    : aHoje === 'J' ? (P.alema ? 'A conta ainda está na entidade alemã: as' : 'Até ' + dt(addY(P.d, 0, -1)) + ', pela entidade alemã, as') + ' mais-valias declaram-se no ' + jTxt + '. '
    : 'As mais-valias declaram-se no ' + jTxt + ' se a venda for feita pela entidade alemã, ou no ' + ANEXOS.G + ' se for feita pela sucursal portuguesa: indica em Dados, em Conta, desde quando a conta está na sucursal. ')
    + (C.temAcoes ? 'Estes códigos são os dos fundos: a venda de ações de uma empresa leva o código G01, nos mesmos quadros. ' : '');
  const fisc365 = anexoTxt + 'O englobamento só é obrigatório se se juntarem duas condições: venda no ano de lotes com menos de 365 dias e rendimento coletável do ano, com o saldo dessas vendas, igual ou acima do último escalão (' + ESCALAO + '). ' +
    (l365.length ? 'Têm menos de 365 dias: ' + l365.join('; ') + plano + '.' : 'Nenhum lote tem menos de 365 dias' + (S.plano ? '; cada compra do plano fica assim durante um ano.' : '.'));

  // A total sale: today and, with the plan and the base scenario, in years 2, 5, 8 and 10.
  const canSim = !!(S.plano && S.perfil && S.cenario);
  const mensal = canSim ? S.plano.mensal : 0;
  const raw = canSim ? taxSim(C, S) : [{ n: 0, valor: C.T, irs: C.irs }];
  // A sale today adds to what the year's sales already made: its tax is the year's tax with it less the year's tax
  // without it (a loss realised earlier in the year lowers it).
  const anoHoje = AV.slice(0, 4), trAno = C.realized.filter((r) => r.ano === anoHoje).reduce((a, r) => a + (r.rea - r.fee - r.aq) * (1 - r.excl), 0);
  const irsHoje = Math.max(0, Math.max(0, X.mais * (trAno + C.taxable)) - Math.max(0, X.mais * trAno));
  const taxData = raw.map((t) => ({ lab: t.n ? 'Ano ' + t.n : 'Hoje', n: t.n, valor: t.n ? Math.round(t.valor) : t.valor, irs: t.n ? Math.round(t.irs / 10) * 10 : irsHoje }));
  const sel = Math.max(0, Math.min(taxData.length - 1, ui.tax == null ? taxData.length - 1 : ui.tax));
  const pills = taxData.map((t, i) => ({ i, lab: t.lab + (t.n ? ' (' + mLab(REF, 12 * t.n) + ')' : ''), sel: i === sel }));
  const td = taxData[sel], bolso = C.depLiq + 12 * mensal * td.n, ficas = td.valor - td.irs, lucro = ficas - bolso, real = ficas / Math.pow(1.02, td.n);
  const share = (v) => (td.valor > 0 ? Math.max(0, v) / td.valor * 100 : 0);
  const simTxt = canSim ? 'Cenário base, ' + f(mensal) + ' € por mês; estimativa.' : '';
  const sim = { valor: f(td.valor), bolso: f(bolso), irs: f(td.irs), ficas: f(ficas), lucro: f(lucro), lucroSg: lucro >= 0 ? '+' : '', real: f(real), bB: share(lucro < 0 ? ficas : bolso), bL: share(lucro), bI: share(td.irs), perda: lucro < 0,
    tip: tip('Venda total: ' + pills[sel].lab, [['Valor bruto', f(td.valor) + ' €'], ['Capital investido', f(bolso) + ' € (' + pct(td.valor ? bolso / td.valor * 100 : 0) + ')'], ['Ganho líquido', (lucro >= 0 ? '+' : '') + f(lucro) + ' € (' + pct(td.valor ? lucro / td.valor * 100 : 0) + ')', tone(lucro)], ['IRS', '-' + f(td.irs) + ' € (' + pct(td.valor ? td.irs / td.valor * 100 : 0) + ')', 'bad'], ['Valor líquido após IRS', f(ficas) + ' €']], 'Percentagens sobre o valor bruto.' + (simTxt ? ' ' + simTxt : '')) };
  const chip = canSim ? 'estimativa · cenário base · ' + f(mensal) + ' €/mês' : 'só hoje: define o plano, o perfil e o cenário base em Dados para ver os anos 2 a 10';
  const fiscNota = 'Hoje: mais-valia latente dos títulos de ' + f(C.gain, 2) + ' € à data de avaliação (' + dt(AV) + ')' +
    (Math.abs(trAno) >= 0.005 ? ', somada ao saldo tributável das vendas já feitas em ' + anoHoje + ' (' + sg(trAno) + ' €).' : '.') +
    (canSim ? ' Anos 2 a 10: a partir dos valores de ' + dt(REF) + '; não muda com os controlos da Projeção.' : '');

  // Sales in the CSV, by year, with the annex of each (the year's balance is one, whatever the annex).
  const vAno = {};
  C.realized.forEach((r) => { const a = vAno[r.ano] = vAno[r.ano] || { rea: 0, aq: 0, g: 0, tr: 0, ds: [], por: {} }; const g = r.rea - r.fee - r.aq, k = anexoDe(P, r.d) || '?', q = a.por[k] = a.por[k] || { rea: 0, aq: 0 }; a.rea += r.rea; a.aq += r.aq + r.fee; a.g += g; a.tr += g * (1 - r.excl); a.ds.push(r.d); q.rea += r.rea; q.aq += r.aq + r.fee; });
  const vendas = Object.keys(vAno).sort().map((a) => {
    const o = vAno[a], ir = Math.max(0, X.mais * o.tr);
    const por = Object.keys(o.por).length > 1 ? ['J', 'G'].map((k) => ['Anexo ' + k + ': realização · aquisição', f(o.por[k].rea, 2) + ' € · ' + f(o.por[k].aq, 2) + ' €']) : [];
    return { ano: a, anexo: anexosTxt(P, o.ds), rea: f(o.rea, 2), aq: f(o.aq, 2), g: sg(o.g), tr: f(o.tr, 2), irs: f(ir, 2),
      tip: tip('Vendas de ' + a, [...por, ['Mais-valia', sg(o.g) + ' €', tone(o.g)], ['Parte excluída pela antiguidade', o.g > 0 ? pct((o.g - o.tr) / o.g * 100) : 'n/d'], ['IRS estimado', f(ir, 2) + ' €'], ['Taxa efetiva sobre a mais-valia', o.g > 0 ? pct(ir / o.g * 100) : 'n/d']], o.g < 0 ? 'Menos-valia: só reporta com opção pelo englobamento no ano da perda.' : 'Confirmar com o Relatório Fiscal da Trade Republic.') };
  });

  // Yearly obligations: the years come from the CSV, the account's rate from the settings.
  const jurDe = {};
  M.mov.forEach((m) => { if (m.t === 'JUR' && naAlema(P, m.d)) jurDe[m.d.slice(0, 4)] = (jurDe[m.d.slice(0, 4)] || 0) + m.v; });
  const anosConta = P ? anosAlema(M, P, REF) : [];
  const lst = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
  const jy = Object.keys(jurDe).sort();
  let obrig;
  if (!P) obrig = 'Juros da Trade Republic: os pagos pela entidade alemã (IBAN DE) declaram-se no Anexo J, quadro 8A, código E21, país 276, e a conta nessa entidade no quadro 11; os da sucursal portuguesa (IBAN PT) têm retenção de ' + ret + ' e não se declaram. Indica em Dados, em Conta, desde quando a tua conta está na sucursal portuguesa, para separar os anos.';
  else {
    obrig = 'Juros pagos pela entidade alemã da Trade Republic' + (P.alema ? '' : ' (até ' + dt(addY(P.d, 0, -1)) + ')') + ': Anexo J, quadro 8A, código E21, país 276' + (jy.length ? '; no CSV: ' + jy.map((y) => y + ', ' + f(jurDe[y], 2) + ' €').join('; ') : '; o CSV não tem juros desse período') + '. ' +
      (P.alema ? 'A conta ainda está na entidade alemã (indicado em Dados). ' : 'Desde ' + dt(P.d) + ' (' + (P.src === 'CSV' ? 'migração registada no CSV' : 'indicado em Dados') + ') a sucursal portuguesa retém ' + ret + ' e esses juros não se declaram. ') +
      'Conta na entidade alemã: Anexo J, quadro 11, em cada ano em que existiu' + (anosConta.length ? ' (pelo CSV: ' + lst(anosConta) + ')' : '') +
      (P.alema ? '.' : (S.confirmados || {}).contaDE ? '; depois da mudança, confirmado por ti a ' + dt(S.confirmados.contaDE) + '.' : '; depois da mudança, a confirmar com a Trade Republic (ver Calendário).');
  }
  const divAno = {};
  M.mov.forEach((m) => { if (m.t === 'DIV') divAno[m.d.slice(0, 4)] = (divAno[m.d.slice(0, 4)] || 0) + m.v; });
  const dvy = Object.keys(divAno).sort();
  if (dvy.length) obrig += ' Dividendos no CSV, líquidos de imposto: ' + dvy.map((y) => y + ', ' + f(divAno[y], 2) + ' €').join('; ') + '. Os pagos pela entidade alemã declaram-se no Anexo J, quadro 8A (código E11), no ano em que são recebidos; confirma os valores e o código no Relatório Fiscal da Trade Republic, que prevalece' +
    (P && !P.alema ? '. Nos recebidos desde ' + dt(P.d) + ', vê nesse relatório se a sucursal portuguesa já reteve o imposto.' : '.');
  if (S.conta) { const b = S.conta.bruta; obrig += ' Remuneração da conta: ' + f(b, 1) + '% bruto, ' + f(contaLiq(S), 1) + '% líquido de ' + taxaTxt(taxaConta(S)) + (S.conta.bce ? ', a taxa do BCE' : S.conta.desde ? ', desde ' + dt(S.conta.desde) : '') + '.'; }
  // In the islands the lower rate is only withheld from who the bank knows to live there (AT, ruling 25858).
  if (X.retido !== CONTINENTE.retido && !(P && P.alema)) obrig += ' A retenção de ' + ret + ' depende de o banco saber que resides ' + X.em + '. Se reteve ' + taxaTxt(CONTINENTE.retido) + ', podes reclamar à Autoridade Tributária no prazo de dois anos.';
  // The next deadline still ahead, as in Calendário: until 30/06 it is last year's return.
  const yIrs = +REF.slice(0, 4) - (REF <= REF.slice(0, 4) + '-06-30' ? 1 : 0), fimIrs = '30/06/' + (yIrs + 1);

  // The Trade Republic tax report, as typed in Dados, against the CSV: interest of the German entity, and the sales.
  let rel = null;
  const REL = Array.isArray(S.relatorio) ? [...S.relatorio].sort((a, b) => a.ano - b.ano) : [];
  if (REL.length) {
    const rows = [], cents = (v) => Math.round(v * 100) / 100;
    const add = (ano, o, kind, v, csv) => {
      if (!num(v)) return;
      const d = csv === null ? null : cents(v - csv), same = d !== null && Math.abs(d) <= TOL + 1e-9;
      rows.push({ ano: String(ano), o, kind, rel: f(v, 2) + ' €', csv: csv === null ? 'n/d' : f(csv, 2) + ' €',
        dif: d === null ? '' : (d > 0 ? '+' : d < 0 ? '-' : '') + f(Math.abs(d), 2) + ' €',
        st: d === null ? 'sem data da mudança' : same ? 'confere' : 'difere', tone: d === null ? 'none' : same ? 'ok' : 'warn' });
    };
    REL.forEach((r) => {
      add(r.ano, 'Juros da entidade alemã (E21)', 'juros', r.juros, P ? cents(jurDe[r.ano] || 0) : null);
      const va = vAno[r.ano] || { rea: 0, aq: 0 };
      add(r.ano, 'Vendas: realização', 'vendas', r.rea, cents(va.rea));
      add(r.ano, 'Vendas: aquisição e despesas', 'vendas', r.aq, cents(va.aq));
    });
    if (rows.length) {
      const bad = rows.filter((x) => x.st === 'difere');
      const semVendas = REL.filter((r) => vAno[r.ano] && !num(r.rea)).map((r) => r.ano);
      let nota = '';
      if (bad.length) nota += ' Quando difere, prevalece o Relatório Fiscal.';
      if (bad.some((x) => x.kind === 'juros')) nota += ' Nos juros, vê se a data da mudança para a sucursal portuguesa, em Dados, está certa e se o CSV tem todos os meses.';
      if (bad.some((x) => x.kind === 'vendas')) nota += ' Nas vendas, vê se o CSV tem todas as vendas do ano e o custo de cada uma.';
      if (!P && rows.some((x) => x.kind === 'juros')) nota += ' Sem a data da mudança para a sucursal portuguesa, não sei que juros são da entidade alemã: indica-a em Dados, em Conta.';
      if (semVendas.length) nota += ' O CSV tem vendas em ' + lst(semVendas.map(String)) + ': escreve em Dados a realização e a aquisição do Relatório Fiscal para as comparar.';
      else if (!rows.some((x) => x.kind === 'vendas') && !REL.some((r) => vAno[r.ano])) nota += ' Sem vendas nesses anos, não há mais-valias a comparar.';
      rel = { rows, nota: nota.trim(), chip: bad.length ? bad.length + (bad.length === 1 ? ' valor difere' : ' valores diferem') : 'tudo confere', tone: bad.length ? 'warn' : 'ok' };
    }
  }

  // The mandatory aggregation rule (CIRS art. 72, no. 14), decided with the year's taxable income the user gave: what
  // counts is the year's balance of the lots held under 365 days, the sales already made plus a sale today of the rest.
  let engl = null;
  const RD = S.rendimento, anoAV = +AV.slice(0, 4);
  if (RD && num(RD.v)) {
    const curtos = C.openLots.filter((l) => addY(l.d, 0, 365) > AV), g = curtos.reduce((a, l) => a + l.valor - l.custo, 0), top = TOPO[anoAV];
    const feitas = C.realized.filter((r) => r.ano === String(anoAV) && addY(r.dAq, 0, 365) > r.d), b = r2(feitas.reduce((a, r) => a + r.rea - r.fee - r.aq, 0)), s = b + g;
    const quem = 'Com o rendimento coletável de ' + anoAV + ' que indicaste (' + f(RD.v) + ' €), ';
    const lotesHoje = 'vender hoje os lotes com menos de 365 dias (' + (g < 0 ? 'menos-valia' : 'mais-valia') + ' de ' + f(Math.abs(g), 2) + ' €)';
    const vFeitas = 'as vendas já feitas em ' + anoAV + ' de lotes com menos de 365 dias (saldo de ' + sg(b) + ' €)', comFeitas = 'com as vendas já feitas em ' + anoAV + ' (saldo de ' + sg(b) + ' €), ';
    const abaixo = (v) => f(top - RD.v - v) + ' € abaixo do último escalão', ult = 'último escalão (' + f(top || 0) + ' €)';
    const nao = (txt) => ({ chip: 'sem englobamento obrigatório', tone: 'ok', txt }), sim = (txt) => ({ chip: 'englobamento obrigatório', tone: 'bad', txt });
    if (RD.ano !== anoAV) engl = { chip: 'rendimento de outro ano', tone: 'none', txt: 'O rendimento coletável que indicaste é de ' + RD.ano + '. Para decidir uma venda em ' + anoAV + ', indica em Dados o de ' + anoAV + '.' };
    else if (!curtos.length && !feitas.length) engl = nao('Nenhum lote tem menos de 365 dias: uma venda hoje não obriga ao englobamento, qualquer que seja o rendimento.');
    else if (!feitas.length && g <= 0) engl = nao('Os lotes com menos de 365 dias não têm mais-valia hoje (' + sg(g) + ' €): uma venda hoje não obriga ao englobamento.');
    else if (b <= 0 && s <= 0) engl = nao('Nos lotes com menos de 365 dias, o saldo de ' + anoAV + ' (' + sg(b) + ' € nas vendas já feitas' + (curtos.length ? ', ' + sg(s) + ' € com uma venda hoje dos que tens' : '') + ') não é uma mais-valia: não obriga ao englobamento.');
    else if (!top) engl = { chip: 'escalão por confirmar', tone: 'none', txt: 'A página não tem o último escalão de ' + anoAV + ': confirma-o no Orçamento do Estado desse ano.' };
    else if (b > 0 && RD.v + b >= top) engl = sim(quem + vFeitas + ' já obrigam ao englobamento: com elas chegas ao ' + ult + '.' + (!curtos.length ? '' : ' ' + lotesHoje.charAt(0).toUpperCase() + lotesHoje.slice(1) +
      (s <= 0 ? ' tira a mais-valia do saldo, e o englobamento deixa de ser obrigatório.' : RD.v + s >= top ? ' não muda isso.' : ' baixa o saldo e deixa-te ' + abaixo(s) + '.')));
    else if (!curtos.length) engl = nao(quem + vFeitas + ' não obrigam ao englobamento: ficas ' + abaixo(b) + ' (' + f(top) + ' €). Nenhum lote em carteira tem menos de 365 dias, por isso uma venda hoje não muda isso.');
    else if (s > 0 && RD.v + s >= top) engl = sim(quem + lotesHoje + ' obriga ao englobamento: ' + (feitas.length ? comFeitas : 'com a mais-valia, ') + 'chegas ao ' + ult + '. Esperar que esses lotes passem os 365 dias evita-o.');
    else engl = nao(quem + lotesHoje + ' não obriga ao englobamento: ' + (feitas.length ? comFeitas : '') + (s > 0 ? 'ficas ' + abaixo(s) + ' (' + f(top) + ' €).' : 'o saldo do ano deixa de ser uma mais-valia.'));
  }

  // The conclusion: the tax of the sales still to pay for (this year's, and last year's until it is due), then of selling
  // the rest today. While nothing was sold, that nothing is due.
  const porPagar = Object.keys(vAno).sort().filter((y) => y === anoHoje || (+y === +anoHoje - 1 && AV <= anoHoje + '-08-31'));
  const vendido = porPagar.map((y) => { const v = r2(Math.max(0, X.mais * vAno[y].tr)); return 'As vendas de ' + y + (v > 0 ? ' dão ' + f(v, 2) + ' € de IRS, a pagar em ' + (+y + 1) + '.' : ' não dão IRS.'); });
  const paga = irsHoje >= 0.005, temLotes = C.openLots.length > 0;
  const frase = { tone: '', t: vendido.concat(
    !temLotes ? 'Não tens títulos em carteira.'
      : vendido.length ? (paga ? 'Vender hoje o resto custava mais ' + f(irsHoje, 2) + ' €.' : 'Vender hoje o resto não aumentava o IRS.')
        : 'Enquanto não venderes, não pagas IRS pelos ganhos. ' + (paga ? 'Vender tudo hoje custava ' + f(irsHoje, 2) + ' €.' : 'Vender tudo hoje também não pagava: não há ganho tributável.'),
    C.div > 0 ? 'Os dividendos pagam no ano em que chegam.' : []).join(' ') };
  // The next day a lot changes rate, with the lots that change on it.
  const passos = exL.flatMap((l) => [addY(l.d, 2, 1), addY(l.d, 5), addY(l.d, 8)].map((d, i) => ({ d, tx: rates[i + 1], l }))).filter((p) => p.d > AV).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const nesse = passos.filter((p) => p.d === passos[0].d && p.tx === passos[0].tx).map((p) => p.l.n + ' (' + C.posBy[p.l.isin].tk + ')');
  const tiles = [
    temLotes && { fig: f(C.T - irsHoje, 2) + ' €', b: 'ficavas, vendendo tudo hoje', p: 'Com o dinheiro da conta, depois de ' + f(irsHoje, 2) + ' € de IRS. Estimativa, aos preços em uso.' },
    passos.length && { fig: dt(passos[0].d), b: 'a próxima taxa a baixar', p: (nesse.length > 1 ? 'Os lotes ' + lst(nesse) + ' passam' : 'O lote ' + nesse[0] + ' passa') + ' a pagar ' + passos[0].tx + ' sobre o ganho.' },
    { fig: fimIrs, b: 'fim do prazo do IRS de ' + yIrs, link: ['declarar', 'O que tens de declarar'] },
  ].filter(Boolean);

  const resid = { nota: 'Taxas de quem reside ' + X.em + (retidoTxt(X) ? ': ' + tx + ' nas mais-valias, ' + retidoTxt(X) + ' nos juros e nos dividendos' : '') + '.', escolhida: !!S.residencia };
  return { frase, tiles, porPagar: porPagar.length > 0, taxas: rates[0] + ' a ' + rates[3], fimIrs, resid, taxa: tx, div: tx + (retidoTxt(X) ? ' (' + retidoTxt(X) + ')' : ''), limite: limiteDe(anoEscaloes(AV, X), X), limiteAno: anoEscaloes(AV, X), rel, engl, opcao: opcaoVM(C, S, AV), bands, fx, hx: lp(AV), lotes, lotBox, hojeLab: 'Linha vertical: data de avaliação (' + dt(AV) + ')', fisc365, pills, sim, chip, fiscNota, vendas, obrig, dividendos: C.div > 0, prazo: 'Prazo do IRS de ' + yIrs + ': ' + fimIrs };
}

// The essential part is the sale: what is due, what selling costs, and the partial sale; with sales whose tax is not yet
// paid, their lines for the return too. venda and irs: the cards of the partial sale (venda.js) and of the lines for
// the IRS (vendasirs.js), already drawn.
export function renderFisc(el, vm, venda = '', irs = '') {
  const cls = ['b28', 'b25', 'b22', 'b19'];
  const bars = vm.bands.map((b, i) => `<div class="xb"${tipAttr(b.tip)} aria-label="${esc(b.nome)}: ${b.por1k} € por 1.000 €"><b class="n">${b.por1k} €</b><i class="${cls[i]}" style="--h:${(b.h / 100).toFixed(2)}"></i></div>`).join('');
  const blab = vm.bands.map((b, i) => `<div><b>${esc(b.nome.toLowerCase())}</b><br>${i * 10}% excluído<br>taxa ${b.tx}</div>`).join('');
  const seg = (a, b, c) => `<div class="ls ${c}" style="left:${a.toFixed(2)}%;width:${Math.max(0, b - a).toFixed(2)}%"></div>`;
  const tl = vm.lotes.map((l) => `<div class="lrow"${tipAttr(l.tip)}><span class="n">L${l.n} ${esc(l.tk)}</span><div class="lt">${seg(l.x0, l.x1, 'b28')}${seg(l.x1, l.x2, 'b25')}${seg(l.x2, l.x3, 'b22')}${seg(l.x3, 100, 'b19')}<div class="lh" style="left:${vm.hx.toFixed(2)}%"></div></div></div>`).join('');
  const rows = vm.lotes.map((l) => `<tr${tipAttr(l.tip)}><td>${l.n}</td><td>${l.data}</td><td>${esc(l.tk)}</td><td class="r" data-mask="•••">${l.un}</td><td class="r">${l.custo} €</td><td>${l.d2}</td><td>${l.d5}</td><td>${l.d8}</td></tr>`).join('');
  const s = vm.sim;
  const vendas = vm.vendas.length ? `<div class="htbl"><table class="n"><thead><tr><th>Ano</th><th>Onde se declaram</th><th class="r">Realização</th><th class="r">Aquisição e despesas</th><th class="r">Mais-valia</th><th class="r">Tributável</th><th class="r">IRS a ${vm.taxa} (estimado)</th></tr></thead><tbody>${vm.vendas.map((v) => `<tr${tipAttr(v.tip)}><td>${v.ano}</td><td class="wrap">${esc(v.anexo)}</td><td class="r">${v.rea} €</td><td class="r">${v.aq} €</td><td class="r">${v.g} €</td><td class="r">${v.tr} €</td><td class="r">${v.irs} €</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Confirmar com o Relatório Fiscal da Trade Republic, que prevalece.</p>` : '';
  // Which topic about aggregation asks for something: a sale already made that can pay less, or the mandatory rule.
  const agir = vm.engl && vm.engl.tone === 'bad' ? vm.engl : vm.opcao && vm.opcao.linhas.find((l) => l.feita && (l.tone === 'ok' || l.tone === 'warn'));
  const M = mais('fiscalidade', [
    { id: 'declarar', t: 'O que declarar todos os anos', v: 'até ' + vm.fimIrs, html: `<p class="hint">${esc(vm.obrig)}</p><span class="state warn">${esc(vm.prazo)}</span>` },
    { id: 'englobamento', t: 'Lotes com menos de 365 dias e englobamento', v: vm.opcao ? vm.opcao.linhas.at(-1).chip : vm.engl ? vm.engl.chip : 'falta o teu rendimento', ...(agir ? { tone: agir.tone === 'bad' ? 'bad' : 'warn', chip: agir.chip } : {}), html: `<div class="pn"><p>${esc(vm.fisc365)}</p>${vm.engl ? `<p class="decide"><span class="state ${vm.engl.tone}">${esc(vm.engl.chip)}</span> ${esc(vm.engl.txt)}</p>` : '<p class="decide hint">Indica em Dados o rendimento coletável do ano para a página decidir se uma venda hoje obriga ao englobamento, e se escolhê-lo sai mais barato do que os ' + vm.taxa + ': só pode compensar com menos de ' + fmt(vm.limite) + ' € (em ' + vm.limiteAno + ').</p>'}${vm.opcao ? `<p class="decide"><b>Escolher o englobamento compensa?</b></p>${vm.opcao.linhas.map((l) => `<p class="decide"><span class="state ${l.tone}">${esc(l.chip)}</span> ${esc(l.txt)}</p>`).join('')}${vm.opcao.nota ? `<p class="decide hint">${esc(vm.opcao.nota)}</p>` : ''}` : ''}</div>` },
    { id: 'lotes', t: 'Os teus lotes e quando a taxa de cada um baixa', v: vm.lotes.length + (vm.lotes.length === 1 ? ' lote' : ' lotes'), html: `${vm.lotes.length ? `<div class="ltl"><div class="lax">${vm.fx.map((y, i) => `<span style="left:${i * 20}%">${y}</span>`).join('')}</div>${tl}</div>
<div class="legend"><span><i class="lk b28"></i>${vm.bands[0].tx} até 2 anos</span><span><i class="lk b25"></i>${vm.bands[1].tx} mais de 2 anos</span><span><i class="lk b22"></i>${vm.bands[2].tx} 5 a 8 anos</span><span><i class="lk b19"></i>${vm.bands[3].tx} 8 anos ou mais</span><span>${esc(vm.hojeLab)}</span></div>
<p class="hmsg warn">${esc(vm.lotBox)}</p>
<div class="htbl"><table class="n ltb"><thead><tr><th>Lote</th><th>Compra</th><th>Ticker</th><th class="r">Unidades</th><th class="r">Custo</th><th>Mais de 2 anos</th><th>5 anos</th><th>8 anos</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="hint">Sem lotes abertos.</p>'}` },
    { id: 'total', t: 'Simulação: vender tudo', v: vm.pills.length > 1 ? 'hoje ou até 10 anos' : 'hoje', html: `<span class="state none">${esc(vm.chip)}</span>
<div class="segs" role="group" aria-label="Momento da venda">${vm.pills.map((p) => `<button type="button" class="seg" data-tax="${p.i}" aria-pressed="${p.sel}">${esc(p.lab)}</button>`).join('')}</div>
<div class="htbl sim"><table class="n"><tbody>
<tr><td>Valor bruto da carteira</td><td class="r"><b>${s.valor} €</b></td></tr>
<tr><td>Capital investido (depósitos líquidos + reforços)</td><td class="r">${s.bolso} €</td></tr>
<tr><td>IRS estimado na venda</td><td class="r bad">-${s.irs} €</td></tr>
<tr class="hi"><td>Valor líquido após IRS</td><td class="r">${s.ficas} €</td></tr>
<tr><td>Ganho líquido (líquido menos capital investido)</td><td class="r ${s.lucroSg ? 'ok' : 'bad'}">${s.lucroSg}${s.lucro} €</td></tr>
<tr><td>Valor líquido em euros de hoje</td><td class="r">${s.real} €</td></tr>
</tbody></table></div>
<div class="pbar sbar"${tipAttr(s.tip)} aria-label="Capital investido, ganho líquido e IRS"><div class="pseg sb0" style="width:${s.bB.toFixed(2)}%"><span>${s.perda ? 'capital que volta' : 'capital investido'}</span></div><div class="pseg sb1" style="width:${s.bL.toFixed(2)}%"><span>ganho líquido</span></div><div class="pseg sb2" style="width:${s.bI.toFixed(2)}%"><span>IRS</span></div></div>
<p class="fine">${esc(vm.fiscNota)}</p>` },
    { id: 'imposto', t: 'Como funciona o imposto', v: vm.taxas, html: `<div class="ftiles">
${vm.dividendos ? '<div class="ft"><div class="fig d n">' + vm.taxa + '</div><b>Dividendos no ano em que chegam</b><p>O CSV tem dividendos: pagam IRS a ' + vm.div + ' no ano em que são recebidos e declaram-se no Anexo J (ver «O que declarar todos os anos»). Os ETF de acumulação não pagam nada até à venda.</p></div>' : '<div class="ft"><div class="fig d n ok">0 €</div><b>Sem imposto até à venda</b><p>ETF de acumulação: os dividendos são reinvestidos no fundo. Não há rendimento a declarar enquanto não houver venda.</p></div>'}
<div class="ft"><div class="fig d n">${vm.taxa}</div><b>Mais-valias na venda</b><p>Sobre o ganho. Desce com a antiguidade de cada lote.</p></div>
<div class="ft"><div class="fig d n vi">FIFO</div><b>Ordem de venda</b><p>Vendem-se primeiro as unidades mais antigas. Cada compra é um lote.</p></div>
</div>
<div data-nomask><h4>Exclusão de IRS por antiguidade (imposto por cada 1.000 € de ganho)</h4>
<div class="xbars">${bars}</div><div class="xlabs">${blab}</div></div>` },
    vendas && { id: 'vendas', t: 'Vendas registadas no CSV', v: vm.vendas.map((v) => v.ano).join(', '), html: vendas },
    irs && !vm.porPagar && { id: 'linhas', t: 'Linhas para a declaração de IRS', v: 'de anos anteriores', html: irs },
    vm.rel && { id: 'relatorio', t: 'Relatório Fiscal e CSV', v: vm.rel.chip, chip: vm.rel.chip, tone: vm.rel.tone, html: `<div class="htbl"><table class="n"><thead><tr><th>Ano</th><th>Valor</th><th class="r">Relatório Fiscal</th><th class="r">CSV</th><th class="r">Diferença</th><th>Estado</th></tr></thead><tbody>${vm.rel.rows.map((r) => `<tr><td>${esc(r.ano)}</td><td>${esc(r.o)}</td><td class="r">${esc(r.rel)}</td><td class="r">${esc(r.csv)}</td><td class="r">${esc(r.dif)}</td><td><span class="state ${r.tone}">${esc(r.st)}</span></td></tr>`).join('')}</tbody></table></div>${vm.rel.nota ? `\n<p class="fine">${esc(vm.rel.nota)}</p>` : ''}` },
  ]);
  el.innerHTML = `${essencial(vm.frase)}
<div class="ftiles">${vm.tiles.map((t) => `<div class="ft"><div class="fig d n">${esc(t.fig)}</div><b>${esc(t.b)}</b><p>${t.link ? `<a href="#fiscalidade/${t.link[0]}">${esc(t.link[1])}</a>` : esc(t.p)}</p></div>`).join('')}</div>
<p class="hint resid">${esc(vm.resid.nota)} ${vm.resid.escolhida ? '<a href="#dados/impostos">Alterar em Dados</a>' : 'Se resides nos Açores ou na Madeira, <a href="#dados/impostos">indica-o em Dados</a>: as taxas são outras.'}</p>
${M.ver}
${vm.porPagar ? irs : ''}
${venda}
${M.area}`;
}

export function renderFiscEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
