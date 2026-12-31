// Empresas (only in dev: worker/dev.js puts the page in, main.js opens it): one company, from the accounts it filed. What
// it sells and keeps, ten years of it, and what the price already asks of its profits. Every figure is an official one or
// comes from official ones by a division: no target price, no score, no opinion. A figure that is missing says so and
// never counts as zero. The accounts come in one file, the same for everyone (empresas.json, made by tools/empresas.mjs),
// so the choice of a company is never told to anyone. The price is the last close, for a login that may have it (cotacoes.js),
// or the one the user types.
import { fmt, pct, dt, isoToday } from './engine.js';
import { essencial, mais, abre, comFoco } from './mais.js';
import { typedNum } from './csv.js';
import { MESES, comTrocas, estadoCot, falta, hojeNY, loadCot, pedeCot, precoAuto, saveCot, serieDe, temChave } from './cotacoes.js';
import { RETORNOS, VAZIO, LADO, MAX_NOTA, loadEmp, saveEmp } from './empresas-precos.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => ` tabindex="0" data-tip="${esc(JSON.stringify(t))}"`;
const has = (x) => typeof x === 'number' && Number.isFinite(x);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const ANOS = 5, PERS = [15, 20, 25, 30];
const VELHAS = 200, PRECO_VELHO = 7, FEITO_VELHO = 14; // days: a quarter and the time to file it take under 140
const ESTRANHO = [3, 300]; // times the profit: beyond these, a price of another share or a comma out of place is likelier

// The figures that are compared with the other companies, each from the same twelve months. In a bank or an insurer the
// money of the customers goes through the accounts: free cash and debt mean something else there, and are left out.
// SEM: a debt with no free cash to pay it counts as the heaviest of all, or the comparison would leave out the worst.
const SEM = 9999;
const livreDe = (c) => (!c.financeira && has(c.cfo) && has(c.invest) ? c.cfo - c.invest : null);
export const MEDIDAS = {
  cresc: (c) => (has(c.vendas) && c.vendas0 > 0 ? (c.vendas / c.vendas0 - 1) * 100 : null),
  margem: (c) => (has(c.lucro) && c.vendas > 0 ? c.lucro / c.vendas * 100 : null),
  livre: (c) => (livreDe(c) !== null && c.vendas > 0 ? livreDe(c) / c.vendas * 100 : null),
  divida: (c) => (!has(c.divida) || livreDe(c) === null ? null : c.divida === 0 ? 0 : livreDe(c) > 0 ? c.divida / livreDe(c) : SEM),
};
// The part of the others that is below, from 1 to 99.
export function lugar(L, v) {
  if (!L || !L.length || !has(v)) return null;
  const abaixo = L.filter((x) => x < v).length, iguais = L.filter((x) => x === v).length;
  return Math.min(99, Math.max(1, Math.round(100 * (abaixo + iguais / 2) / L.length)));
}
// How much the profit per share has to grow each year for the price to give ret% a year, if in ANOS years the share is
// worth fim times its profit: P (1 + r)^n = L (1 + g)^n fim, so only today's price over profit counts.
export const pede = (per, ret, fim) => ((1 + ret / 100) * (per / fim) ** (1 / ANOS) - 1) * 100;

// The file, ready to use, or null when it is not one. The comparison is among the American ones, which are the largest by
// the same rule; the European ones are only measured against them.
export function prepara(j) {
  if (!j || j.v !== 1 || !Array.isArray(j.empresas) || !j.empresas.length || !j.cambio) return null;
  const eua = j.empresas.filter((c) => !c.europa);
  return { feito: j.feito, cambio: j.cambio, lista: j.empresas, E: new Map(j.empresas.map((c) => [c.t, c])), n: eua.length, U: Object.fromEntries(Object.entries(MEDIDAS).map(([k, f]) => [k, eua.map(f).filter(has)])) };
}

const plano = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f’'.]/g, '').toLowerCase();
// The companies whose symbol or name matches what was typed: first the symbol, then how the name starts, then a word.
export function procura(lista, q, max = 8) {
  const p = plano(q).trim();
  if (!p) return [];
  const nota = (c) => { const t = plano(c.t), n = plano(c.nome), o = plano(c.oficial || ''); return t === p ? 0 : n.startsWith(p) ? 1 : t.startsWith(p) ? 2 : (' ' + n).includes(' ' + p) ? 3 : (' ' + o).includes(' ' + p) ? 4 : n.includes(p) ? 5 : 9; };
  const L = lista.map((c) => [nota(c), c]).filter(([k]) => k < 9), inteiras = L.filter(([k]) => k < 5); // the middle of a word only when there is nothing better
  return (inteiras.length ? inteiras : L).sort((a, b) => a[0] - b[0]).slice(0, max).map(([, c]) => c);
}

const SIMB = { USD: '$', EUR: '€', GBP: '£' }, simbolo = (m) => SIMB[m] || m;
const milhoes = (s) => ' M' + (s.length > 1 ? ' ' : '') + s;
const emMilhoes = (s) => (v) => (!has(v) ? 'n/d' : Math.abs(v) >= 1000 ? fmt(v / 1000, 1) + ' mil' + milhoes(s) : fmt(v, 0) + milhoes(s));
// The price in use: the last close or the one the user typed, whichever is the most recent.
const precoDe = (B, ui, c) => { const a = precoAuto(ui.cot, c, B.cambio), meu = ui.precos[c.t] || null; return a && (!meu || a.d >= meu.d) ? a : meu; };
// The price over the profit of one share, in the currency of the accounts; null without one of them, or without a profit.
const perDe = (B, px, c) => (px && c.lpa > 0 && B.cambio[c.moeda] > 0 ? px.p * B.cambio[c.moeda] / c.lpa : null);
// How much the profit grew a year over the last ANOS closed ones, in %. Null when one end had no profit, or when the
// company split off a business in between: the two years are not of the same company.
export function lucroAnos(c) {
  const L = c.anos || [], b = L[L.length - 1], a = L[L.length - 1 - ANOS];
  if (!a || !(a.lucro > 0) || !(b.lucro > 0) || Math.abs(days(a.fim, b.fim) - 365.25 * ANOS) >= 20 || (c.quebra && a.fim < c.quebra)) return null;
  return ((b.lucro / a.lucro) ** (1 / ANOS) - 1) * 100;
}
// When the next accounts should come: the day of the ones of a year ago, 52 weeks later, for the first that has not come
// yet. An estimate, never a date the company gave. passou: that day is gone and the file has nothing newer.
const MAIS_52 = 364, PERTO = 45; // days; two announcements are some 90 apart
export function proxima(c, hoje) {
  const D = c.anuncios || [], d = D.map((x) => new Date(Date.parse(x) + MAIS_52 * 864e5).toISOString().slice(0, 10)).filter((x) => !D.some((y) => Math.abs(days(x, y)) <= PERTO)).sort()[0];
  return d ? { d, passou: d < hoje } : null;
}
// The words of the page, with the one that English reports use, and what each is in the company on the page.
export function palavras(c, x) {
  const na = (t) => (t ? 'Na ' + c.nome + ': ' + t + '.' : '');
  return [
    ['Vendas', 'revenue, net sales', 'Tudo o que a empresa faturou, antes de tirar qualquer custo.', na(has(c.vendas) && x.mm(c.vendas))],
    ['Lucro', 'net income', 'O que sobra das vendas depois de todos os custos, juros e impostos.', na(has(c.lucro) && x.mm(c.lucro))],
    ['Margem líquida', 'net margin', 'O que fica em lucro de cada 100 vendidos.', na(x.margem !== null && pct(x.margem))],
    ['Lucro por ação', 'diluted EPS', 'O lucro a dividir por todas as ações, já com as que a empresa prometeu entregar, por exemplo a empregados.', na(has(c.lpa) && x.num(c.lpa))],
    ['Caixa livre', 'free cash flow', 'O dinheiro que o negócio gerou menos o que gastou em instalações e equipamento. É dele que saem os dividendos e o pagamento das dívidas.', na(x.livre !== null && x.mm(x.livre))],
    ['Dívida', 'debt', 'Os empréstimos e as obrigações por pagar.', na(!c.financeira && has(c.divida) && x.mm(c.divida))],
    ['Capital próprio', 'equity', 'O que a empresa tem menos o que deve.', na(has(c.capital) && x.mm(c.capital))],
    ['Dividendo', 'dividend', 'A parte do lucro que a empresa paga em dinheiro a quem tem ações. Pode cortá-lo quando quiser.', na(c.dps > 0 && x.num(c.dps) + ' por ação em 12 meses')],
    ['Vezes o lucro', 'P/E', 'O preço de uma ação a dividir pelo lucro por ação. A 20 vezes, pagas 20 € por cada euro de lucro num ano.', na(x.per !== null && fmt(x.per, 1) + ' vezes, ao ' + (x.auto ? 'último fecho' : 'preço que escreveste'))],
    ['Compra de ações próprias', 'buyback', 'A empresa compra ações suas. O mesmo lucro passa a dividir-se por menos ações, e o lucro por ação sobe sem o negócio crescer.', ''],
    ['Resultados', 'earnings', 'O anúncio das contas de um trimestre, quase sempre antes do relatório completo.', na(x.prox && !x.prox.passou && 'os próximos devem sair por volta de ' + dt(x.prox.d))],
    ['Previsões da empresa', 'guidance', 'O que a direção conta vender e ganhar a seguir. Saem com os resultados e não fazem parte das contas, por isso não estão aqui.', ''],
  ];
}
// ui: { t, ret, precos, lado, notas, cot (the closing prices, or null), and of this visit: cotE (what is said of them), txt (what is in the price field), erro, demo }.
export function empVM(B, ui, hoje) {
  const c = B.E.get(ui.t) || B.lista[0], s = simbolo(c.moeda), M = Object.fromEntries(Object.entries(MEDIDAS).map(([k, f]) => [k, f(c)]));
  const mm = emMilhoes(s), num = (v) => (has(v) ? fmt(v, 2) + ' ' + s : 'n/d'), per100 = (v) => (has(v) ? pct(v) : 'n/d');
  const antes = { ...c, vendas: c.vendas0, vendas0: null, lucro: c.lucro0, cfo: c.cfo0, invest: c.invest0 }, livre = livreDe(c), perda = has(c.lucro) && c.lucro <= 0, NA = 'não se aplica';
  const lug = (k, acima, abaixo) => { const p = lugar(B.U[k], M[k]); return p === null ? '' : p >= 50 ? acima + ' ' + p + '% delas' : abaixo + ' ' + (100 - p) + '% delas'; };
  const linhas = [
    ['Vendas', has(c.vendas) ? 'O que faturou. 1 mil' + milhoes(s) + ' são mil milhões.' : 'As contas não dão um total.', mm(c.vendas), mm(c.vendas0), lug('cresc', 'cresce mais do que', 'cresce menos do que')],
    ['Margem líquida', 'De cada 100 ' + s + ' vendidos, quanto fica em lucro.', per100(M.margem), per100(MEDIDAS.margem(antes)), lug('margem', 'maior do que', 'menor do que')],
    ['Lucro por ação', 'O lucro a dividir por todas as ações.', num(c.lpa), num(c.lpa0), ''],
    c.financeira ? ['Caixa livre', 'Num banco ou numa seguradora, o dinheiro dos clientes passa por estas contas.', NA, '', '']
      : ['Caixa livre', 'O dinheiro que sobra depois de investir no negócio.', mm(livre), mm(livreDe(antes)), lug('livre', 'face às vendas, mais do que', 'face às vendas, menos do que')],
    c.financeira ? ['Dívida', 'Pedir emprestado faz parte do negócio de um banco.', NA, '', '']
      : ['Dívida', !has(c.divida) ? 'Não está nas contas com um nome que a página conheça.' : M.divida === null ? 'Empréstimos e obrigações.' : M.divida === SEM ? 'Neste ano não houve caixa livre para a pagar.' : 'Anos de caixa livre para a pagar: ' + fmt(M.divida, 1) + '.', mm(c.divida), '', (() => { const p = lugar(B.U.divida, M.divida); return p === null ? '' : p <= 50 ? 'mais leve do que ' + (100 - p) + '% delas' : 'mais pesada do que ' + p + '% delas'; })()],
    ['Dividendo por ação', c.dps === 0 ? 'As contas não mostram nenhum.' : has(c.dps) && c.lpa > 0 ? 'É ' + pct(c.dps / c.lpa * 100, 0) + ' do lucro.' : '', c.dps === 0 ? 'nenhum' : num(c.dps), '', ''],
  ];
  // What to know before trusting the figures above. The last item: whether it is something to act on.
  // The profit per share is already per share of today (comTrocas): said, because the report has the old one.
  // An announcement after these accounts: the newer ones exist, even if the SEC's data do not have them yet.
  const idade = days(c.ate, hoje), depois = (c.anuncios || []).filter((d) => d > c.entregue).pop(), prox = proxima(c, hoje);
  const n = c.troca && (c.troca.k < 1 ? 1 / c.troca.k : c.troca.k), avisos = [
    c.troca && ['Desdobramento depois das contas', 'A ' + dt(c.troca.d) + (c.troca.k < 1 ? ', cada ' + fmt(n, 0) + ' ações passaram a uma. O lucro e o dividendo por ação já estão multiplicados por ' + fmt(n, 0) : n === 1.5 ? ', cada 2 ações passaram a 3. O lucro e o dividendo por ação já estão divididos por 1,5' : ', cada ação passou a ' + fmt(n, 0) + '. O lucro e o dividendo por ação já estão divididos por ' + fmt(n, 0)) + '.', false],
    c.europa && ['Só contas anuais', 'As empresas europeias entregam à SEC as contas do ano. As do semestre ou do trimestre estão no site da empresa.', false],
    !c.europa && idade > VELHAS && ['Contas atrasadas', 'Os dados da SEC só chegam a ' + dt(c.ate) + ', há ' + Math.round(idade / 30.4) + ' meses. ' + (depois ? 'A empresa já anunciou outros resultados a ' + dt(depois) : 'Já deve haver contas mais recentes') + ': procura-os no site dela.', true],
    !c.europa && idade <= VELHAS && depois && ['Há resultados mais recentes', 'A empresa anunciou-os a ' + dt(depois) + ' e ainda não estão nos dados da SEC. Procura-os no site dela.', true],
    has(c.op) && c.op > 0 && c.lucro > 1.1 * c.op && ['O lucro tem ganhos de fora do negócio', 'O negócio rendeu ' + mm(c.op) + ' antes de impostos e o lucro final foi maior, de ' + mm(c.lucro) + '. A diferença pode não se repetir, e faz a ação parecer mais barata do que é.', true],
    livre !== null && livre < 0 && ['Gastou mais do que gerou', 'O negócio gerou ' + mm(c.cfo) + ' e o investimento levou ' + mm(c.invest) + '.', true],
    has(c.capital) && c.capital < 0 && ['Capital próprio negativo', 'Deve mais do que o balanço diz que tem (' + mm(c.capital) + '). Pode vir de comprar as próprias ações, e não só de prejuízos.', true],
    !c.financeira && c.dividaIncerta && ['Dívida por confirmar', 'As contas dão a dívida em duas parcelas que se podem sobrepor. Está aqui a soma, que é o valor mais prudente.', true],
  ].filter(Boolean);

  // The price: in euros, over the profit of the same twelve months in the currency of the accounts.
  const px = precoDe(B, ui, c), auto = !!(px && px.auto), taxa = B.cambio[c.moeda], per = perDe(B, px, c), L = c.anos || [], c5 = lucroAnos(c);
  const cota = {
    sem: !has(c.lpa) ? 'As contas desta empresa não trazem o lucro por ação num só número, quase sempre por ter mais do que um tipo de ação. Sem ele, esta conta não se faz.' : c.lpa <= 0 ? 'A empresa não teve lucro nestes 12 meses, por isso esta conta não se faz.' : '',
    txt: ui.txt !== undefined ? ui.txt : px && !auto ? fmt(px.p, 2) : '', erro: ui.erro || '', tem: !!px, auto, estado: c.europa && !ui.demo ? '' : estadoCot(ui.cotE || {}, ui.cot), ref: auto ? 'Fecho de ' + dt(px.d) + ' na bolsa dos EUA: ' + fmt(px.usd, 2) + ' $, que são ' + fmt(px.p, 2) + ' € ao câmbio do BCE de ' + dt(B.cambio.d) + '. Fonte: Massive.' : px ? 'Preço que escreveste a ' + dt(px.d) + '.' : '', per: per === null ? '' : fmt(per, 1),
    por100: per === null ? '' : fmt(100 / per, 2) + ' €', div100: per === null || !has(c.dps) ? 'n/d' : c.dps === 0 ? 'nenhum' : fmt(c.dps / (px.p * taxa) * 100, 2) + ' €',
    cambio: c.moeda === 'EUR' || (auto && c.moeda === 'USD') ? '' : 'Câmbio do BCE de ' + dt(B.cambio.d) + ': 1 € = ' + fmt(taxa, 4) + ' ' + s + '.',
    velho: px && days(px.d, hoje) > PRECO_VELHO ? 'O preço tem ' + days(px.d, hoje) + ' dias. ' + (auto ? 'Não chegou nenhum mais recente: podes escrever o de hoje.' : 'Escreve o de hoje.') : '',
    estranho: per !== null && (per < ESTRANHO[0] || per > ESTRANHO[1]) ? auto ? 'O preço dá ' + fmt(per, 1) + ' vezes o lucro. O lucro do ano pode ter sido fora do normal, ou a empresa trocou as ações há pouco: confirma no site dela.' : 'Confirma o preço: dá ' + fmt(per, 1) + ' vezes o lucro. Vê se é desta empresa, desta ação e se a vírgula está no sítio.' : '',
    pede: per === null ? null : PERS.map((fim) => ({ fim, g: pct(pede(per, ui.ret, fim)) })), c5: c5 === null ? '' : (c5 >= 0 ? 'cresceu ' : 'caiu ') + pct(Math.abs(c5)),
  };
  const cr = M.cresc, ganho = !has(c.lucro) ? '' : perda ? 'um prejuízo de ' + mm(Math.abs(c.lucro)) : 'um lucro de ' + mm(c.lucro);
  const frase = { tone: '', t: 'Em 12 meses, a ' + c.nome + (has(c.vendas)
    ? ' vendeu ' + mm(c.vendas) + (cr === null ? '' : ', ' + pct(Math.abs(cr)) + (cr >= 0 ? ' mais' : ' menos') + ' do que nos 12 anteriores') + (ganho ? ', e teve ' + ganho : '')
    : ' teve ' + ganho) + '.' + (per === null ? '' : (auto ? ' Ao último fecho' : ' Ao preço que escreveste') + ', uma ação custa ' + fmt(per, 0) + ' vezes o lucro do ano.') };
  const S = serieDe(ui.cot, c), nota = (ui.notas || {})[c.t], segue = B.lista.filter((x) => ui.precos[x.t] || (ui.notas || {})[x.t]).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const F = c.fontes || {}, NOME = { vendas: 'Vendas', lucro: 'Lucro', lpa: 'Lucro por ação', cfo: 'Caixa do negócio', invest: 'Investimento', divida: 'Dívida', dps: 'Dividendo por ação' };
  return {
    t: c.t, nome: c.nome, oficial: c.oficial, demo: !!ui.demo, europa: !!c.europa, financeira: !!c.financeira, n: B.n, ret: ui.ret, mm, frase, linhas, avisos, cota, quebra: c.quebra ? +c.quebra.slice(0, 4) : 0,
    anos: L.map((a) => ({ ...a, livre: c.financeira ? null : a.livre, ano: a.fim.slice(0, 4), velho: !!c.quebra && a.fim < c.quebra })),
    vistas: segue.map((x) => ({ t: x.t, nome: x.nome, sel: x.t === c.t })),
    prox: !prox ? '' : prox.passou ? 'As contas seguintes deviam sair por volta de ' + dt(prox.d) + ' e ainda não estão aqui.' : (c.europa ? 'Próximas contas anuais' : 'Próximos resultados') + ': por volta de ' + dt(prox.d) + '.',
    datas: segue.map((x) => ({ t: x.t, nome: x.nome, p: proxima(x, hoje) })).filter((x) => x.p).sort((a, b) => (a.p.d < b.p.d ? -1 : 1)).map((x) => ({ t: x.t, nome: x.nome, d: dt(x.p.d), passou: x.p.passou })),
    parado: days(B.feito, hoje) > FEITO_VELHO ? 'As contas desta página foram lidas há ' + days(B.feito, hoje) + ' dias e deviam renovar-se todas as semanas. Pode já haver outras no site de cada empresa.' : '',
    nota: nota ? nota.x : '', notaD: nota ? dt(nota.d) : '', palavras: palavras(c, { mm, num, margem: M.margem, livre, per, auto, prox }), serie: S.L.length > 1 ? S : null,
    ate: dt(c.ate), periodo: 'Contas até ' + dt(c.ate) + ', entregues a ' + dt(c.entregue) + '. Lidas nos dados da SEC a ' + dt(B.feito) + '.' + (ui.demo ? ' São as verdadeiras, também na demonstração.' : ''),
    fontes: Object.keys(NOME).filter((k) => F[k]).map((k) => ({ n: NOME[k], form: F[k].form, ate: dt(F[k].ate), entregue: dt(F[k].entregue), tag: F[k].tag, url: 'https://www.sec.gov/Archives/edgar/data/' + c.cik + '/' + F[k].accn.replace(/-/g, '') + '/' })),
  };
}

// Side by side: the company on the page and up to LADO others that the user picked, each figure the one of its own page.
// Nobody wins: a bar shows the place among the largest American ones, the fuller the better, and a figure that is missing
// or does not apply has neither bar nor place. What to know about each company goes with the table.
export const aoLado = (B, ui, t) => [...new Set([t, ...(ui.lado || []).filter((x) => B.E.has(x))])].slice(0, LADO + 1);
export function ladoVM(B, ui, hoje) {
  const T = aoLado(B, ui, (B.E.get(ui.t) || B.lista[0]).t), C = T.map((t) => B.E.get(t)), px = C.map((c) => precoDe(B, ui, c)), per = C.map((c, i) => perDe(B, px[i], c));
  const euros = new Set(C.map((c) => c.moeda)).size > 1, mm = emMilhoes(euros ? '€' : simbolo(C[0].moeda)), sinal = (v) => (v >= 0 ? '+' : '') + pct(v);
  const nd = { nil: 'n/d' }, na = { nil: 'não se aplica' };
  const medida = (k, txt) => (c) => { const v = MEDIDAS[k](c), p = lugar(B.U[k], v); return v === null ? (c.financeira && (k === 'livre' || k === 'divida') ? na : nd) : { ...txt(v), p: k === 'divida' ? 100 - p : p }; };
  const linhas = [
    ['Vendas', euros ? 'em 12 meses, em euros' : 'em 12 meses', (c) => { const v = !has(c.vendas) ? null : euros ? c.vendas / B.cambio[c.moeda] : c.vendas; return has(v) ? { v: mm(v) } : nd; }],
    ['Crescimento', 'das vendas, face aos 12 meses anteriores', medida('cresc', (v) => ({ v: sinal(v) }))],
    ['Margem líquida', 'lucro em cada 100 de vendas', medida('margem', (v) => ({ v: pct(v) }))],
    ['Caixa livre', 'em cada 100 de vendas', medida('livre', (v) => ({ v: pct(v) }))],
    ['Dívida', 'anos de caixa livre para a pagar', medida('divida', (v) => (v === SEM ? { nil: 'sem caixa livre' } : v === 0 ? { v: 'nenhuma' } : { v: fmt(v, 1) }))],
    ['Lucro em ' + ANOS + ' anos', 'crescimento por ano', (c) => { const v = lucroAnos(c); return v === null ? nd : { v: sinal(v) }; }],
    ['Dividendo', 'parte do lucro', (c) => (c.dps === 0 ? { nil: 'nenhum' } : !has(c.dps) || !has(c.lpa) ? nd : c.lpa > 0 ? { v: pct(c.dps / c.lpa * 100, 0) } : { nil: 'sem lucro' })],
    ['Preço', 'vezes o lucro de 12 meses', (c, i) => (!has(c.lpa) ? nd : c.lpa <= 0 ? { nil: 'sem lucro' } : per[i] === null ? { nil: 'sem preço', escreve: c.t, nome: c.nome } : { v: fmt(per[i], 1) })],
    px.some(Boolean) && ['Dividendo por 100 €', 'num ano, antes de impostos', (c, i) => (c.dps === 0 ? { nil: 'nenhum' } : !has(c.dps) ? nd : !px[i] ? { nil: 'sem preço' } : { v: fmt(c.dps / (px[i].p * B.cambio[c.moeda]) * 100, 2) + ' €' })],
    ['Contas até', 'mês e ano', (c) => ({ v: dt(c.ate).slice(3) })],
  ].filter(Boolean).map(([nome, sub, f]) => ({ nome, sub, cel: C.map(f) }));
  const saber = C.map((c) => { const v = empVM(B, { ...ui, t: c.t }, hoje); return { nome: c.nome, t: [...v.avisos.map((a) => a[0]), v.cota.velho && (v.cota.auto ? 'Preço com mais de ' : 'Preço escrito há mais de ') + PRECO_VELHO + ' dias', v.cota.estranho && 'Preço por confirmar'].filter(Boolean).map((x) => x[0].toLowerCase() + x.slice(1)).join('; ') }; }).filter((x) => x.t);
  return { cols: C.map((c) => ({ t: c.t, nome: c.nome })), linhas, saber, n: B.n, cheio: C.length > LADO, sugere: B.lista.filter((c) => ui.precos[c.t] && !T.includes(c.t)).slice(0, 6).map((c) => ({ t: c.t, nome: c.nome })) };
}
export function ladoSec(L) {
  const cel = (x) => (x.nil ? `<span class="nil">${x.nil}</span>` : `<b>${esc(x.v)}</b>`) + (x.p ? `<span class="lbar" aria-hidden="true"><i style="width:${x.p}%"></i></span><small><span class="lx">à frente de </span>${x.p}%</small>` : '') + (x.escreve ? `<small class="soecra"><button type="button" class="textbtn" data-preco="${esc(x.escreve)}" aria-label="Escrever o preço da ${esc(x.nome)}">Escrever</button></small>` : '');
  const tabela = L.cols.length < 2 ? '' : `<div class="rcmp curta cen lado${L.cheio ? ' cheio' : ''}"><table class="n"><thead><tr><th scope="col"><span class="vh">Número</span></th>${L.cols.map((c, i) => `<th scope="col"><span class="t d"><span class="lx">${esc(c.nome)}</span>${L.cheio ? `<span class="simb" aria-hidden="true">${esc(c.t)}</span>` : ''}</span>${i ? `<span class="nm soecra"><button type="button" class="textbtn" data-emp="${esc(c.t)}" aria-label="Abrir a ${esc(c.nome)}">Abrir</button> <button type="button" class="textbtn" data-tira="${esc(c.t)}" aria-label="Tirar a ${esc(c.nome)}">Tirar</button></span>` : ''}</th>`).join('')}</tr></thead><tbody>${L.linhas.map((l) => `<tr class="ci"><th scope="row">${esc(l.nome)}${l.sub ? `<small>${esc(l.sub)}</small>` : ''}</th>${l.cel.map((x) => `<td>${cel(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p class="fine">A barra é o lugar entre ${L.n} das maiores dos EUA: quanto mais cheia, mais a empresa cresce, mais ganha ou menos deve do que as outras. A margem, a caixa livre e a dívida só se comparam bem entre empresas do mesmo ramo.</p>
${L.saber.length ? `<div class="notes"><div class="note warn"><b>Antes de comparares</b>${L.saber.map((x) => `<span class="lsab">${esc(x.nome)}: ${esc(x.t)}.</span>`).join('')}</div></div>` : ''}`;
  const juntar = L.cheio ? '<p class="hint soecra">São quatro, o máximo. Tira uma para juntares outra.</p>' : `<form class="epq soecra" id="epJF" role="search"><label class="fld"><span>Juntar uma empresa</span><input class="in" id="epJ" type="search" autocomplete="off" spellcheck="false" placeholder="Nome ou símbolo"></label><div id="epJR" role="status"></div></form>
${L.sugere.length ? `<div class="segs soecra" role="group" aria-label="Juntar uma das que têm preço escrito por ti"><span>Com preço teu</span>${L.sugere.map((c) => `<button type="button" class="seg" data-junta="${esc(c.t)}">${esc(c.nome)}</button>`).join('')}</div>` : ''}`;
  return `<section class="hcard${tabela ? '' : ' soecra'}" id="empresas-lado"><div class="hh"><h2 id="epLado" tabindex="-1">Lado a lado</h2></div>
${tabela || `<p class="hint soecra">Compara a ${esc(L.cols[0].nome)} com até três empresas, número a número.</p>`}
${juntar}</section>`;
}

// The user's notes: kept as they are typed (mountEmpresas), so that nothing on the page can lose them.
export const notaEstado = (vm) => (!vm.nota ? '' : vm.demo ? 'Na demonstração, vale só para esta visita.' : 'Guardada só neste navegador, a ' + vm.notaD + '. Vai na cópia de segurança.');
const notaSec = (vm) => `<section class="hcard epn${vm.nota ? '' : ' soecra'}" id="empresas-nota"><div class="hh"><h2>As tuas notas</h2></div>
<label class="fld wide"><span>Sobre a ${esc(vm.nome)}</span><textarea class="in" id="epNota" rows="5" maxlength="${MAX_NOTA}" placeholder="Porque te interessa, o que pode correr mal, a que preço voltas a olhar.">${esc(vm.nota)}</textarea></label>
<p class="fine soecra" id="epNotaE" role="status">${esc(notaEstado(vm))}</p></section>`;

// One measure, year by year: bars from the zero line, one colour; the years before a split-off are paler. The last value
// is written; the others are in the tip and in the table.
function barras(vm, k, titulo) {
  const L = vm.anos.filter((a) => has(a[k]));
  if (L.length < 2) return '';
  const W = 300, H = 132, top = 18, hi = Math.max(0, ...L.map((a) => a[k])), lo = Math.min(0, ...L.map((a) => a[k])), y = (v) => top + (hi - v) / (hi - lo || 1) * (H - top - 4), w = W / L.length, z = y(0), u = L[L.length - 1];
  const bar = L.map((a, i) => { const v = y(a[k]); return `<rect class="${a[k] < 0 ? 'neg' : a.velho ? 'velho' : 'pos'}" x="${(i * w + w * 0.17).toFixed(1)}" y="${Math.min(v, z).toFixed(1)}" width="${(w * 0.66).toFixed(1)}" height="${Math.max(1, Math.abs(v - z)).toFixed(1)}" rx="1.5"/>`; }).join('');
  const hot = L.map((a) => `<span${tipAttr({ title: vm.nome + ', ' + a.ano, lines: [[titulo, vm.mm(a[k])]], note: a.velho ? 'Inclui negócios que a empresa já separou.' : '' })} role="img" aria-label="${titulo} de ${a.ano}: ${vm.mm(a[k])}"></span>`).join('');
  return `<figure class="mini"><figcaption>${titulo}<b class="n">${vm.mm(u[k])}</b></figcaption><div class="mplot"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${bar}<line x1="0" x2="${W}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}"/></svg><div class="mhot">${hot}</div></div><div class="jl"><span>${L[0].ano}</span><span>${u.ano}</span></div></figure>`;
}

// The closes of the months and the last one: a line over the days, in dollars, all per share of today. The last value is written;
// the others are in the tips and in the table.
const dolar = (v) => fmt(v, 2) + ' $', PONTA = 1.2; // % of the width kept on each side for the last dot
function cotSec(vm) {
  if (!vm.serie) return '';
  const { L, corte, salto } = vm.serie, a = L[0], u = L[L.length - 1], hi = L.reduce((m, x) => (x.v > m.v ? x : m)), lo = L.reduce((m, x) => (x.v < m.v ? x : m)), m = (u.v / a.v - 1) * 100;
  const W = 640, H = 170, x = (d) => PONTA + days(a.d, d) / days(a.d, u.d) * (100 - 2 * PONTA), y = (v) => 10 + (hi.v - v) / (hi.v - lo.v || 1) * (H - 20), p = L.map((f) => `${(x(f.d) * W / 100).toFixed(1)} ${y(f.v).toFixed(1)}`);
  const hot = L.map((f, i) => { const e = i ? (x(L[i - 1].d) + x(f.d)) / 2 : 0, s = i < L.length - 1 ? (x(f.d) + x(L[i + 1].d)) / 2 : 100; return `<span style="left:${e.toFixed(2)}%;width:${(s - e).toFixed(2)}%"${tipAttr({ title: vm.nome + ', ' + dt(f.d), lines: [['Fecho', dolar(f.v)]] })} role="img" aria-label="Fecho de ${dt(f.d)}: ${dolar(f.v)}"></span>`; }).join('');
  return `<section class="hcard" id="empresas-cotacao"><div class="hh"><h2>O preço mês a mês</h2><span class="state none">fechos em dólares</span></div>
<p class="hint">De ${dt(a.d)} a ${dt(u.d)}, a ação ${Math.abs(m) < 0.05 ? 'ficou na mesma' : (m > 0 ? 'subiu ' : 'desceu ') + pct(Math.abs(m))}.</p>
<figure class="mini cot"><figcaption>Preço de uma ação<b class="n">${dolar(u.v)}</b></figcaption><div class="mplot"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="prc" d="M${p.join('L')}"/><path class="fim" d="M${p[p.length - 1]}h0"/></svg><div class="mhot">${hot}</div></div><div class="jl"><span>${dt(a.d)}</span><span>${dt(u.d)}</span></div></figure>
<p class="fine">Dos fechos no gráfico, o mais alto foi ${dolar(hi.v)}, a ${dt(hi.d)}, e o mais baixo ${dolar(lo.v)}, a ${dt(lo.d)}. Não contam os dividendos.${corte ? ' Começa em ' + dt(a.d) + ' porque a empresa trocou as ações antes disso, e os preços anteriores não se comparam.' : ''}</p>
${salto ? `<p class="hmsg warn">Entre ${dt(salto[0])} e ${dt(salto[1])}, o preço mudou de forma invulgar. Pode ser uma troca de ações que a fonte não regista: confirma no site da empresa.</p>` : ''}</section>`;
}

function precoSec(vm) {
  const q = vm.cota, inval = q.erro ? ' aria-invalid="true" aria-describedby="epErr"' : '';
  const head = '<div class="hh"><h2>O que o preço já pede</h2><span class="state none">estimativa</span></div>';
  const estado = `<p class="fine soecra" id="epCot" role="status">${esc(q.estado)}</p>`;
  if (q.sem) return `<section class="hcard" id="empresas-preco">${head}<p class="hint">${esc(q.sem)}</p>${q.auto ? `<p class="fine">${esc(q.ref)}</p>` : ''}${estado}</section>`;
  return `<section class="hcard" id="empresas-preco">${head}
${q.auto ? `<p class="hint">${esc(q.ref)}</p>\n${estado}\n` : ''}<form class="row" id="epForm" novalidate><label class="fld"><span>${q.auto ? 'Experimentar outro preço, em euros' : 'Preço de uma ação, em euros'}</span><input class="in n" id="epPreco" type="text" inputmode="decimal" autocomplete="off" value="${esc(q.txt)}"${inval}></label><button class="btn ghost" type="submit" id="epOk">Guardar preço</button></form>
${q.auto ? '' : estado + '\n'}<p class="fine">${q.auto ? '' : q.tem ? esc(q.ref) + ' ' : 'Escreve o preço que vês na Trade Republic. '}<span class="soecra">${vm.europa ? 'O da ação negociada na Europa, não o do certificado americano (ADR). ' : ''}${vm.demo ? 'Na demonstração, vale só para esta visita.' : q.auto ? 'Se escreveres outro, conta o teu até haver um fecho mais recente.' : 'Fica guardado só neste navegador.'}${q.tem && !q.auto ? ' Para o tirar, apaga-o e guarda.' : ''}</span></p>
<div role="status">${q.erro ? `<p class="hmsg warn" id="epErr">${esc(q.erro)}</p>` : ''}${q.estranho ? `<p class="hmsg warn">${esc(q.estranho)}</p>` : ''}${q.velho ? `<p class="hmsg warn">${esc(q.velho)}</p>` : ''}</div>
${q.pede ? `<div class="stats"><div class="stat"><div class="fig n">${q.per}</div><div class="t">vezes o lucro por ação de 12 meses</div></div><div class="stat"><div class="fig n">${q.por100}</div><div class="t">de lucro num ano, por cada 100 € investidos</div></div><div class="stat"><div class="fig n">${q.div100}</div><div class="t">de dividendo, por cada 100 € e antes de impostos</div></div></div>
<div class="segs" role="group" aria-label="Quanto queres ganhar por ano"><span>Quero ganhar por ano</span>${RETORNOS.map((r) => `<button type="button" class="seg" data-ret="${r}" aria-pressed="${r === vm.ret}">${r}%</button>`).join('')}</div>
<p class="hint">Para isso, só com a subida da ação em ${ANOS} anos, o lucro por ação teria de mudar assim:</p>
<div class="htbl"><table class="n"><thead><tr><th>Se daqui a ${ANOS} anos a ação valer</th><th class="r">Lucro por ação, por ano</th></tr></thead><tbody>${q.pede.map((x) => `<tr><td>${x.fim} vezes o lucro</td><td class="r"><b>${x.g}</b></td></tr>`).join('')}</tbody></table></div>
<p class="fine">${[q.c5 && 'Nos últimos ' + ANOS + ' anos fechados, o lucro total ' + q.c5 + ' por ano.', 'A conta deixa de fora os dividendos, os impostos e o câmbio.', q.cambio].filter(Boolean).map(esc).join(' ')}</p>` : ''}</section>`;
}

export function renderEmp(el, vm, L = null) {
  const A = vm.anos, X = mais('empresas', [
    vm.datas.length > 1 && { id: 'datas', t: 'Próximos resultados das que segues', v: 'a partir de ' + vm.datas[0].d, html: `<div class="htbl"><table class="n"><thead><tr><th>Empresa</th><th class="r">Por volta de</th></tr></thead><tbody>${vm.datas.map((x) => `<tr><td>${esc(x.nome)}</td><td class="r">${x.d}${x.passou ? ' <small>já passou</small>' : ''}</td></tr>`).join('')}</tbody></table></div><p class="fine">As que têm preço ou nota tua. São estimativas: confirma o dia no site da empresa.</p>` },
    A.length && { id: 'anos', t: 'Os anos em tabela', v: A[0].ano + ' a ' + A[A.length - 1].ano, html: `<div class="htbl"><table class="n"><thead><tr><th>Ano até</th><th class="r">Vendas</th><th class="r">Lucro</th><th class="r">Margem</th>${vm.financeira ? '' : '<th class="r">Caixa livre</th>'}</tr></thead><tbody>${A.slice().reverse().map((a) => `<tr><td>${dt(a.fim)}</td><td class="r">${vm.mm(a.vendas)}</td><td class="r">${vm.mm(a.lucro)}</td><td class="r">${has(a.lucro) && a.vendas > 0 ? pct(a.lucro / a.vendas * 100) : 'n/d'}</td>${vm.financeira ? '' : `<td class="r">${vm.mm(a.livre)}</td>`}</tr>`).join('')}</tbody></table></div>` },
    vm.serie && { id: 'precos', t: 'O preço mês a mês em tabela', v: vm.serie.L.length + ' fechos', html: `<div class="htbl"><table class="n"><thead><tr><th>Fecho de</th><th class="r">Preço de uma ação</th></tr></thead><tbody>${vm.serie.L.slice().reverse().map((f) => `<tr><td>${dt(f.d)}</td><td class="r">${dolar(f.v)}</td></tr>`).join('')}</tbody></table></div><p class="fine">Em dólares e por ação de hoje: os preços de antes de um desdobramento já estão divididos.</p>` },
    { id: 'fontes', t: 'De que relatório vem cada número', v: vm.fontes.length + (vm.fontes.length === 1 ? ' número' : ' números'), html: `<div class="htbl"><table class="n"><thead><tr><th>Número</th><th>Relatório</th><th>Até</th><th>Entregue</th><th>Nome nas contas</th></tr></thead><tbody>${vm.fontes.map((f) => `<tr><td>${esc(f.n)}</td><td><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.form)}</a></td><td>${f.ate}</td><td>${f.entregue}</td><td class="tag1">${esc(f.tag)}</td></tr>`).join('')}</tbody></table></div><p class="fine">10-K é o relatório anual, 10-Q o trimestral e 20-F o anual de uma empresa de fora dos EUA, entregues à SEC, o regulador americano. Nome oficial: ${esc(vm.oficial)}. Símbolo: ${esc(vm.t)}.</p>` },
    { id: 'palavras', t: 'As palavras desta página', v: vm.palavras.length + ' palavras', html: `<dl class="cs-words epw">${vm.palavras.map(([p, en, q, ex]) => `<div><dt>${esc(p)}<small lang="en">${esc(en)}</small></dt><dd>${esc(q)}${ex ? ' ' + esc(ex) : ''}</dd></div>`).join('')}</dl>` },
    { id: 'falta', t: 'O que estas contas não dizem', v: 'para estudares à parte', html: '<p class="hint">O que a empresa vende e a quem, quem são os concorrentes, quem a gere e o que pode correr mal. O relatório anual tem-no nos primeiros capítulos («Business» e «Risk Factors»). Também não há aqui preço-alvo de analistas nem uma nota: o lugar entre as outras empresas diz como foi o ano, não se a ação é boa compra.</p>' },
  ]);
  const minis = barras(vm, 'vendas', 'Vendas') + barras(vm, 'lucro', 'Lucro') + barras(vm, 'livre', 'Caixa livre');
  el.innerHTML = `${vm.vistas.length ? `<div class="segs soecra" role="group" aria-label="As que têm preço ou nota tua">${vm.vistas.map((e) => `<button type="button" class="seg" data-emp="${esc(e.t)}" aria-pressed="${e.sel}">${esc(e.nome)}</button>`).join('')}</div>` : ''}
<h2 id="epNome" tabindex="-1">${esc(vm.nome)}${vm.nome === vm.t ? '' : ` <small>${esc(vm.t)}</small>`}</h2>
${L ? `<p class="soecra"><button type="button" class="textbtn" id="epVai">${L.cols.length < 2 ? 'Comparar com outras empresas' : 'Lado a lado com ' + esc(L.cols.slice(1).map((c) => c.nome).join(', ').replace(/, ([^,]*)$/, ' e $1'))}</button></p>` : ''}
${essencial(vm.frase)}
<div class="ptbl etbl"><table class="n"><thead><tr><th><span class="vh">Número</span></th><th class="r">12 meses até ${vm.ate}</th><th class="r">12 anteriores</th><th>Face a ${vm.n} das maiores dos EUA</th></tr></thead><tbody>${vm.linhas.map(([a, b, v, w, l]) => `<tr><td><b>${esc(a)}</b><small>${esc(b)}</small></td><td class="r" data-l="12 meses"><b>${esc(v)}</b></td><td class="r" data-l="12 anteriores">${esc(w)}</td><td data-l="Face às maiores">${esc(l)}</td></tr>`).join('')}</tbody></table></div>
<p class="fine">${esc(vm.periodo)}</p>
${vm.parado ? `<p class="hmsg warn">${esc(vm.parado)}</p>` : ''}
${vm.prox ? `<p class="hint epprox">${esc(vm.prox)} <span class="state none">estimativa</span></p>` : ''}
${vm.avisos.length ? `<div class="notes">${vm.avisos.map(([t, x, agir]) => `<div class="note${agir ? ' warn' : ''}"><b>${esc(t)}</b>${esc(x)}</div>`).join('')}</div>` : ''}
${precoSec(vm)}
${cotSec(vm)}
${minis ? `<section class="hcard" id="empresas-graficos"><div class="hh"><h2>Ano a ano</h2><span class="state none">anos fechados</span></div>
<div class="minis">${minis}</div>
${vm.quebra ? `<p class="fine">Antes de ${vm.quebra}, a cor clara: as vendas desses anos incluem negócios que a empresa já separou, e não se comparam com as seguintes.</p>` : ''}</section>` : ''}
${L ? ladoSec(L) : ''}
${notaSec(vm)}
${X.ver}
${X.area}`;
}

const lista = (L, q, n, faz = 'emp') => (!q.trim() ? '' : L.length ? L.map((c) => `<button type="button" class="epr" data-${faz}="${esc(c.t)}"><b>${esc(c.nome)}</b><span>${esc(c.t)}</span></button>`).join('') : '<p class="hint">Nenhuma empresa com esse nome ou símbolo. A lista tem ' + n + ' das maiores cotadas nos EUA e algumas europeias.</p>');

// Opens the page: called once, by main.js. In the demo nothing is kept. key: the login's, for the closing prices.
export async function mountEmpresas(el, { demo = false, key = '', store = globalThis.localStorage } = {}) {
  const estado = (t) => { el.innerHTML = `<div class="empty"><p>${t}</p></div>`; };
  estado('A carregar as contas.');
  let B0 = null;
  try { const r = await fetch('empresas.json'); if (r.ok) B0 = prepara(await r.json()); } catch { /* said below */ }
  if (!B0) { estado('<b>As contas das empresas não chegaram.</b> As outras páginas não dependem delas. Recarrega o Folio para tentar outra vez.'); return; }
  const ui = demo ? { ...VAZIO, precos: {}, lado: [], notas: {}, demo } : loadEmp(store);
  ui.cot = demo || !temChave(key) ? null : loadCot(store); ui.cotE = demo ? { fase: 'demo' } : ui.cot ? {} : { fase: 'chave' };
  let B = comTrocas(B0, ui.cot);
  el.innerHTML = `<div data-nomask>
<form class="epq soecra" id="epQF" role="search"><label class="fld"><span>Procurar uma empresa</span><input class="in" id="epQ" type="search" autocomplete="off" spellcheck="false" placeholder="Nome ou símbolo, por exemplo Apple ou AAPL"></label><div id="epR" role="status"></div></form>
<div id="epCorpo"></div>
</div>`;
  const $ = (s) => el.querySelector(s), Q = $('#epQ');
  const pinta = () => comFoco(() => {
    const a = document.activeElement, on = a && $('#epCorpo').contains(a) ? a : null, keep = !on ? '' : on.id ? '#' + on.id : on.dataset.ret ? `[data-ret="${on.dataset.ret}"]` : '';
    renderEmp($('#epCorpo'), empVM(B, ui, isoToday()), ladoVM(B, ui, isoToday()));
    if (keep && $(keep)) $(keep).focus();
  });
  // What comes on its own is drawn when nobody is typing or pressing something in the page: a new drawing would take it away.
  const calma = () => { const C = $('#epCorpo'), a = document.activeElement, J = $('#epJ'); if (C.querySelector(':active') || (a && C.contains(a) && a.matches('input,textarea')) || (J && J.value) || ui.txt !== undefined) setTimeout(calma, 1000); else pinta(); };
  // The closing prices that are missing: the last one first, and then the months of the chart, which take some minutes the first time.
  const precos = async () => {
    const tickers = B0.lista.filter((c) => !c.europa).map((c) => c.t), hoje = hojeNY(Date.now()), f = falta(ui.cot, hoje, tickers);
    if (!f.dia && !f.meses.length) return;
    let cheio = false;
    const diz = (e) => { ui.cotE = { ...e, cheio }; const E = $('#epCot'), t = empVM(B, ui, isoToday()).cota.estado; if (E && E.textContent !== t) E.textContent = t; };
    diz(f.dia ? { fase: 'pede' } : { feitos: MESES - f.meses.length });
    const r = await pedeCot({ C: ui.cot, key, tickers, hoje, guarda: (c) => { ui.cot = c; cheio = !saveCot(c, store); }, avisa: (e) => { diz(e); if (e.dia && f.dia) { B = comTrocas(B0, ui.cot); calma(); } } });
    if (r.erro === 'codigo') { ui.cot = null; B = B0; } // what another login left in this browser is not for this one
    diz(r.ok ? {} : { erro: r.erro, dia: !!ui.cot && !falta(ui.cot, hoje, tickers).dia });
    calma();
  };
  // False when this browser would not keep it: the page goes on with it for the visit and says so.
  const guarda = () => demo || saveEmp(ui, store);
  const mostra = () => { $('#epR').innerHTML = lista(procura(B.lista, Q.value), Q.value, B.n); };
  // Opening one of the companies side by side only changes places with the one on the page: they stay together.
  const aqui = () => (B.E.get(ui.t) || B.lista[0]).t;
  const escolhe = (t) => { const a = aqui(); if (t !== a) ui.lado = ui.lado.map((x) => (x === t ? a : x)); ui.t = t; delete ui.txt; ui.erro = ''; guarda(); Q.value = ''; mostra(); pinta(); $('#epNome').focus(); };
  Q.addEventListener('input', mostra);
  $('#epQF').addEventListener('submit', (e) => { e.preventDefault(); const c = procura(B.lista, Q.value, 1)[0]; if (c) escolhe(c.t); });
  // Side by side: the others are kept with the one on the page; the search leaves out the ones that are already there.
  const poeLado = (L) => { const t = aqui(); Object.assign(ui, { t, lado: L.filter((x) => x !== t).slice(0, LADO) }); guarda(); pinta(); $('#epLado').focus(); };
  const junta = (t) => poeLado([...aoLado(B, ui, aqui()), t]);
  const outras = (q, max) => { const T = aoLado(B, ui, aqui()); return procura(B.lista.filter((c) => !T.includes(c.t)), q, max); };
  // A note is kept at each key and the page is not drawn again: the cursor stays where it is.
  const escreve = (x) => {
    const t = aqui(), notas = { ...ui.notas };
    if (x.trim()) notas[t] = { x: x.slice(0, MAX_NOTA), d: isoToday() }; else delete notas[t];
    Object.assign(ui, { t, notas });
    const ok = guarda(), E = $('#epNotaE'), txt = ok ? notaEstado({ nota: notas[t] ? x : '', demo, notaD: dt(isoToday()) }) : 'Este navegador não deixou guardar a nota: vale só para esta visita.';
    if (E.textContent !== txt) E.textContent = txt; // said once, not at each key
    $('#empresas-nota').classList.toggle('soecra', !notas[t]);
  };
  el.addEventListener('input', (e) => {
    if (e.target.id === 'epPreco') ui.txt = e.target.value;
    if (e.target.id === 'epNota') escreve(e.target.value);
    if (e.target.id !== 'epJ') return;
    const q = e.target.value, L = outras(q);
    $('#epJR').innerHTML = !L.length && procura(B.lista, q).length ? '<p class="hint">Já está na comparação.</p>' : lista(L, q, B.n, 'junta');
  });
  el.addEventListener('click', (e) => {
    if (e.target.id === 'epVai') { (aoLado(B, ui, aqui()).length < 2 ? $('#epJ') : $('#epLado')).focus(); return; }
    const b = e.target.closest('[data-emp],[data-ret],[data-junta],[data-tira],[data-preco]'), d = b && b.dataset;
    if (!b) return;
    if (d.emp) { escolhe(d.emp); return; }
    if (d.junta) { junta(d.junta); return; }
    if (d.tira) { poeLado(ui.lado.filter((x) => x !== d.tira)); return; }
    if (d.preco) { escolhe(d.preco); $('#epPreco').focus(); return; }
    ui.ret = Number(b.dataset.ret); guarda(); pinta();
  });
  el.addEventListener('submit', (e) => {
    if (e.target.id === 'epJF') { e.preventDefault(); const c = outras($('#epJ').value, 1)[0]; if (c) junta(c.t); return; }
    if (e.target.id !== 'epForm') return;
    e.preventDefault();
    const t = empVM(B, ui, isoToday()).t, txt = $('#epPreco').value.trim(), v = typedNum(txt);
    if (txt && !(v > 0)) { ui.txt = txt; ui.erro = 'Escreve o preço de uma ação em euros, por exemplo 185,40.'; pinta(); return; }
    const precos = { ...ui.precos };
    if (txt) precos[t] = { p: v, d: isoToday() }; else delete precos[t];
    Object.assign(ui, { t, precos, erro: '' }); delete ui.txt;
    if (!guarda()) ui.erro = 'Este navegador não deixou guardar o preço: vale só para esta visita.';
    pinta();
    if ($('#epPreco')) $('#epPreco').focus();
  });
  pinta();
  if (ui.cot) precos();
  const [pg, parte] = location.hash.slice(1).split('/'), alvo = pg === 'empresas' && parte && abre('empresas', parte);
  if (alvo) alvo.scrollIntoView({ block: 'start' });
}
