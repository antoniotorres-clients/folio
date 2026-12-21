// The user's own choices. None of them is in the code: the user enters them in Dados and they stay in this browser,
// next to the imported CSV. The demo uses DEMO, fictional for a person who does not exist.
//
// Settings, version 1 (every part may be missing until the user fills it in):
//   perfil:  { acoes, defensivo, liquidez: { alvo, min, max (% of the total), funcao (free text) } }
//   fundo:   { despesas (fixed monthly expenses, €), meses }
//   plano:   { inicio (YYYY-MM-DD), mensal (€), defIsin, acoesIsin, fase1 (all to the defensive ETF until its target) }
//   cenario: { acoes, defensivo, conta (yearly returns of the base scenario, %),
//              prudente?, favoravel?: { acoes, defensivo } (the other two scenarios of Projeção; the account as in the base) }
//   conta:   { bruta (gross yearly rate paid on the account, %), desde (YYYY-MM-DD, optional),
//              bce? (true: the rate follows the ECB deposit rate, and each refresh brings it into bruta; no desde) }
//   risco:   { min, max (temporary drop of the total the user accepts, %), ano (loss in a calendar year, %, optional) }
//   regras:  [ short texts ]  the user's own rules, shown in Plano (at most 8)
//   revisao: { freq (months between reviews: 1, 3, 6 or 12), desde (YYYY-MM-DD, the date of one review) }
//   lembretes: [ { d? (YYYY-MM-DD), t (text) } ]  the user's own reminders, shown in Calendário (at most 12)
//   concentracao: { max }  the most one equity ETF should weigh in the equity class, %
//   filtros: { terMax, terRisco? (%, the second only for "diversify with more risk", shown as an exception),
//              aumMin (M€), anosMin, acumulacao (bool), domicilios: [ country codes ] }  the ETF filters of Recomendações
//   instrumentos: { ISIN: { classe?, eua?, ter?, tk? } }  corrections to the public facts
//   fora:    [ { nome, tipo (fora.js TIPOS), v (€, debts positive), d? (YYYY-MM-DD, when the value was seen),
//              fundo? (an account that holds the emergency fund) } ]  wealth outside Trade Republic (at most 12)
//   poupanca: what is left each month, on average, after the expenses (€); Plano compares the plan with it
//   relatorio: [ { ano, juros?, rea?, aq? } ]  figures of the Trade Republic tax report, per year (€): interest of the
//              German entity (Anexo J, E21), and the sales' realisation and acquisition with costs; Fiscalidade compares
//   residencia: 'continente' | 'acores' | 'madeira'  the residence for tax, which gives the IRS rates (residencia.js);
//              without it, the mainland's
//   rendimento: { ano, v }  the year's taxable income (€) without the gains on ETFs, to decide the mandatory aggregation rule and compare the option with the residence's rate
//   pontuais: [ { d, v (€), compras: { ISIN: € } } ]  the one-off reinforcements the user recorded in Plano (at most
//              40); planExec leaves their buys out of the plan's count
//   confirmados: { key: YYYY-MM-DD }  the points of "A confirmar" (Calendário) the user has confirmed, and when
//   sobre:   { objetivo?, prazo? }  what the money is for and when it is needed (sugestao.js OBJETIVOS, PRAZOS): they
//            only lead the setup to suggest a profile, and no calculation uses them
//   meta:    { v, ano }  the goal: an amount in today's euros by the end of a year (Projeção, meta.js)

import { TIPO_NOME, MAX_FORA } from './fora.js';
import { OBJETIVOS, PRAZOS } from './sugestao.js';
import { RESIDENCIAS, taxaConta } from './residencia.js';

const KEY = 'money.settings.v1';
export const CLASSES = [
  ['acoes', 'Ações'],
  ['defensivo', 'Defensivo'],
  ['liquidez', 'Liquidez'],
];

export const DEMO = {
  v: 1,
  perfil: {
    acoes: { alvo: 55, min: 45, max: 60, funcao: 'crescer a longo prazo' },
    defensivo: { alvo: 30, min: 20, max: 40, funcao: 'amortecer quedas' },
    liquidez: { alvo: 15, min: 10, max: 20, funcao: 'fundo de emergência' },
  },
  fundo: { despesas: 900, meses: 6 },
  plano: { inicio: null, mensal: 800, defIsin: 'LU0290358497', acoesIsin: 'IE00BK5BQT80', fase1: true }, // inicio: set by demo.js
  cenario: { acoes: 7, defensivo: 2.3, prudente: { acoes: 4.5, defensivo: 1.5 }, favoravel: { acoes: 9.5, defensivo: 3 } },
  conta: { bruta: 2, desde: null },
  sobre: { objetivo: 'liberdade', prazo: 'p20' }, // fictional, like the rest
  sucursal: '2026-09-01', // fictional: the day the demo account moved to the Portuguese branch
  risco: { min: 15, max: 22, ano: 12 },
  regras: ['Reforçar todos os meses, no mesmo dia.', 'Rever a carteira uma vez por mês, com o CSV.', 'Não usar o fundo de emergência para investir.'],
  revisao: { freq: 3, desde: null }, // desde: set by demo.js
  lembretes: [{ d: null, t: 'Atualizar as despesas fixas e o fundo de emergência.' }, { t: 'Antes de uma despesa grande, passar o valor para o defensivo com 2 a 3 anos de antecedência.' }], // the first date: set by demo.js
  concentracao: { max: 30 },
  filtros: { terMax: 0.25, terRisco: 0.45, aumMin: 300, anosMin: 3, acumulacao: true, domicilios: ['IE', 'LU'] },
  instrumentos: {},
  // Fictional, like the rest; the dates are set by demo.js.
  fora: [
    { nome: 'Conta à ordem (outro banco)', tipo: 'conta', v: 6000, d: null, fundo: true },
    { nome: 'Depósito a prazo', tipo: 'conta', v: 10000, d: null },
    { nome: 'PPR', tipo: 'ppr', v: 8500, d: null },
    { nome: 'Casa', tipo: 'imovel', v: 210000, d: null },
    { nome: 'Crédito à habitação', tipo: 'credito', v: 132000, d: null },
  ],
  poupanca: 1200,
  relatorio: [], // set by demo.js, from the demo's own interest
  rendimento: { ano: null, v: 32000 }, // ano: set by demo.js
};
export const MAX_RELATORIO = 15;
export const MAX_PONTUAIS = 40;

const num = (v) => typeof v === 'number' && isFinite(v);

// What the account earns a year, net of the IRS on interest, as the projections use it: the account's own gross rate
// when it is set; settings saved before 2026-12-15 may still carry it in the base scenario.
export function contaLiq(S) {
  if (S.conta && num(S.conta.bruta)) return S.conta.bruta * (1 - taxaConta(S));
  return S.cenario && num(S.cenario.conta) ? S.cenario.conta : 0;
}
// Whether the account can be set to follow the ECB: only with a rate to keep meanwhile, the ECB's last answer or the
// account's own rate kept, since an account with no rate is refused (check). Without either, the page offers only a
// rate typed by hand until a refresh brings the ECB's.
export function bcePossivel(bce, conta) {
  return !!((bce && num(bce.taxa)) || (conta && num(conta.bruta)));
}
// An account that follows the ECB deposit rate takes the rate of the last answer when it differs: the settings to
// keep, or null when nothing changes.
export function segueBce(S, bce) {
  const co = S && S.conta;
  if (!co || co.bce !== true || !bce || !num(bce.taxa) || (num(co.bruta) && Math.abs(co.bruta - bce.taxa) < 0.005)) return null;
  return { ...S, conta: { ...co, bruta: bce.taxa, desde: null } };
}
const iso = (v) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const t = new Date(v + 'T00:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === v; };

// Problems with the settings, in words for the user. An empty list means they can be used. A missing part is not a
// problem: the tabs that need it say so.
export function check(s) {
  const out = [];
  if (!s || typeof s !== 'object') return ['As definições não são válidas.'];
  if (s.perfil) {
    let soma = 0;
    for (const [k, nome] of CLASSES) {
      const c = s.perfil[k];
      if (!c || !num(c.alvo) || !num(c.min) || !num(c.max)) { out.push(`Perfil: falta o alvo ou a banda de ${nome}.`); continue; }
      if (!(c.min <= c.alvo && c.alvo <= c.max)) out.push(`Perfil: o alvo de ${nome} tem de estar dentro da banda.`);
      if (c.min < 0 || c.max > 100) out.push(`Perfil: a banda de ${nome} tem de ficar entre 0 e 100%.`);
      soma += c.alvo;
    }
    if (Math.abs(soma - 100) > 1e-9 && out.length === 0) out.push(`Perfil: os alvos somam ${soma}%, e têm de somar 100%.`);
  }
  if (s.fundo && (!num(s.fundo.despesas) || !num(s.fundo.meses) || s.fundo.despesas < 0 || s.fundo.meses < 0)) out.push('Fundo de emergência: indica as despesas fixas por mês e o número de meses.');
  if (s.plano) {
    const p = s.plano;
    if (!iso(p.inicio)) out.push('Plano: falta a data de início.');
    if (!num(p.mensal) || p.mensal <= 0) out.push('Plano: o valor mensal tem de ser maior do que zero.');
    if (!p.defIsin || !p.acoesIsin) out.push('Plano: escolhe o ETF defensivo e o ETF de reforço das ações.');
    if (!s.perfil) out.push('Plano: precisa do perfil, que diz como se divide o reforço.');
  }
  if (s.cenario && !['acoes', 'defensivo'].every((k) => num(s.cenario[k]))) out.push('Cenário base: indica o retorno anual das ações e do defensivo.');
  if (s.sucursal !== undefined && s.sucursal !== null && s.sucursal !== 'alema' && !iso(s.sucursal)) out.push('Conta: indica a data em que passou para a sucursal portuguesa, ou que ainda está na entidade alemã.');
  for (const [k, nome] of [['prudente', 'prudente'], ['favoravel', 'favorável']]) {
    const c = s.cenario && s.cenario[k];
    if (c !== undefined && c !== null && !(num(c.acoes) && num(c.defensivo))) out.push(`Cenário ${nome}: indica o retorno das ações e do defensivo.`);
  }
  if (s.risco) {
    const r = s.risco;
    if (!num(r.min) || !num(r.max)) out.push('Risco: indica a queda temporária que aceitas, mínima e máxima.');
    else if (!(r.min >= 0 && r.min <= r.max && r.max <= 100)) out.push('Risco: a queda mínima tem de ser menor ou igual à máxima, entre 0 e 100%.');
    if (r.ano !== undefined && r.ano !== null && !(num(r.ano) && r.ano >= 0 && r.ano <= 100)) out.push('Risco: a perda num ano civil tem de ficar entre 0 e 100%.');
  }
  if (s.regras !== undefined && !(Array.isArray(s.regras) && s.regras.length <= 8 && s.regras.every((r) => typeof r === 'string' && r.trim() && r.length <= 200))) out.push('Regras: até 8 regras, uma por linha, com até 200 caracteres cada.');
  if (s.revisao && !([1, 3, 6, 12].includes(s.revisao.freq) && iso(s.revisao.desde))) out.push('Revisões: escolhe a frequência e a data de uma revisão.');
  if (s.lembretes !== undefined && !(Array.isArray(s.lembretes) && s.lembretes.length <= 12 && s.lembretes.every((r) => r && typeof r.t === 'string' && r.t.trim() && r.t.length <= 200 && (r.d === undefined || r.d === null || iso(r.d))))) out.push('Lembretes: até 12, um por linha, com até 200 caracteres e, se quiseres, uma data válida no início (dd/mm/aaaa).');
  if (s.concentracao && !(num(s.concentracao.max) && s.concentracao.max > 0 && s.concentracao.max <= 100)) out.push('Concentração: o peso máximo de um ETF nas ações tem de ficar entre 0 e 100%.');
  if (s.filtros) {
    const x = s.filtros;
    if (!(num(x.terMax) && x.terMax > 0 && x.terMax <= 2) || !(num(x.aumMin) && x.aumMin > 0) || !(num(x.anosMin) && x.anosMin >= 0)) out.push('Filtros dos ETF: indica a TER máxima, a dimensão mínima (maior do que zero) e os anos de histórico.');
    if (x.terRisco !== undefined && x.terRisco !== null && !(num(x.terRisco) && x.terRisco > 0 && x.terRisco <= 2)) out.push('Filtros dos ETF: a TER da exceção tem de ficar entre 0 e 2%.');
    if (!Array.isArray(x.domicilios) || !x.domicilios.every((c) => /^[A-Z]{2}$/.test(c))) out.push('Filtros dos ETF: os domicílios são códigos de país de 2 letras, separados por vírgulas (por exemplo IE, LU).');
  }
  if (s.conta && (!num(s.conta.bruta) || (s.conta.desde && !iso(s.conta.desde)) || (s.conta.bce !== undefined && typeof s.conta.bce !== 'boolean'))) out.push('Conta: indica a taxa bruta anual, ou que segue a taxa do BCE.');
  if (s.fora !== undefined) {
    if (!Array.isArray(s.fora) || s.fora.length > MAX_FORA) out.push('Património fora da Trade Republic: até ' + MAX_FORA + ' linhas.');
    else s.fora.forEach((x, i) => {
      const nome = (x && typeof x.nome === 'string' && x.nome.trim()) || 'a linha ' + (i + 1);
      if (!x || typeof x !== 'object') { out.push(`Património fora da Trade Republic: a linha ${i + 1} não é válida.`); return; }
      if (typeof x.nome !== 'string' || !x.nome.trim() || x.nome.length > 60) out.push(`Património fora da Trade Republic: dá um nome à linha ${i + 1} (até 60 caracteres).`);
      if (!TIPO_NOME[x.tipo]) out.push(`Património fora da Trade Republic: escolhe o tipo de ${nome}.`);
      if (!num(x.v) || x.v < 0) out.push(`Património fora da Trade Republic: indica o valor de ${nome}, em euros e sem sinal (as dívidas também).`);
      if (x.d !== undefined && x.d !== null && !iso(x.d)) out.push(`Património fora da Trade Republic: a data do valor de ${nome} não é válida.`);
      if (x.fundo && x.tipo !== 'conta') out.push(`Património fora da Trade Republic: só uma conta ou depósito pode ser o fundo de emergência (${nome}).`);
    });
  }
  if (s.residencia !== undefined && !(typeof s.residencia === 'string' && Object.hasOwn(RESIDENCIAS, s.residencia))) out.push('Residência fiscal: escolhe Portugal continental, Açores ou Madeira.');
  if (s.poupanca !== undefined && s.poupanca !== null && !(num(s.poupanca) && s.poupanca >= 0)) out.push('Poupança mensal: indica um valor em euros, zero ou mais.');
  if (s.relatorio !== undefined) {
    const anos = {};
    if (!Array.isArray(s.relatorio) || s.relatorio.length > MAX_RELATORIO) out.push('Relatório Fiscal: até ' + MAX_RELATORIO + ' anos.');
    else s.relatorio.forEach((r, i) => {
      if (!r || !Number.isInteger(r.ano) || r.ano < 2000 || r.ano > 2100) { out.push(`Relatório Fiscal: indica o ano da linha ${i + 1}.`); return; }
      if (anos[r.ano]) out.push(`Relatório Fiscal: o ano ${r.ano} aparece duas vezes.`);
      anos[r.ano] = 1;
      for (const [k, nome] of [['juros', 'os juros'], ['rea', 'a realização'], ['aq', 'a aquisição e despesas']]) {
        if (r[k] !== undefined && r[k] !== null && !(num(r[k]) && r[k] >= 0)) out.push(`Relatório Fiscal de ${r.ano}: ${nome} tem de ser um valor em euros, zero ou mais.`);
      }
      if ((r.rea === undefined || r.rea === null) !== (r.aq === undefined || r.aq === null)) out.push(`Relatório Fiscal de ${r.ano}: escreve a realização e a aquisição das vendas, ou nenhuma das duas.`);
    });
  }
  if (s.rendimento !== undefined && s.rendimento !== null) {
    const r = s.rendimento;
    if (!r || !Number.isInteger(r.ano) || r.ano < 2000 || r.ano > 2100 || !num(r.v) || r.v < 0) out.push('Rendimento coletável: indica o ano e o valor em euros, zero ou mais.');
  }
  if (s.pontuais !== undefined && !(Array.isArray(s.pontuais) && s.pontuais.length <= MAX_PONTUAIS && s.pontuais.every((p) => p && iso(p.d) && num(p.v) && p.v > 0 && p.compras && typeof p.compras === 'object' && !Array.isArray(p.compras) &&
    Object.keys(p.compras).length && Object.entries(p.compras).every(([k, v]) => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(k) && num(v) && v > 0)))) out.push('Reforços pontuais: até ' + MAX_PONTUAIS + ', cada um com a data, o valor e as compras.');
  if (s.confirmados !== undefined && !(s.confirmados && typeof s.confirmados === 'object' && !Array.isArray(s.confirmados) && Object.values(s.confirmados).every(iso))) out.push('Pontos confirmados: as datas não são válidas.');
  if (s.sobre !== undefined) {
    const o = s.sobre;
    if (!o || typeof o !== 'object' || (o.objetivo !== undefined && !OBJETIVOS.some((x) => x[0] === o.objetivo)) || (o.prazo !== undefined && !PRAZOS.some((x) => x[0] === o.prazo))) out.push('Objetivo: o objetivo ou o prazo não são válidos.');
  }
  if (s.meta !== undefined) {
    const g = s.meta;
    if (!g || typeof g !== 'object' || !num(g.v) || !(g.v > 0 && g.v <= 1e9) || !Number.isInteger(g.ano) || g.ano < 2000 || g.ano > 2100) out.push('Objetivo em euros: indica o valor, acima de zero, e o ano.');
  }
  for (const [isin, o] of Object.entries(s.instrumentos || {})) {
    const nome = (o && o.tk) || isin;
    if (!o || typeof o !== 'object') { out.push(`Instrumentos: a correção de ${nome} não é válida.`); continue; }
    if (o.classe !== undefined && !['Ações', 'Defensivo'].includes(o.classe)) out.push(`Instrumentos: a classe de ${nome} tem de ser Ações ou Defensivo.`);
    if (o.eua !== undefined && !(num(o.eua) && o.eua >= 0 && o.eua <= 100)) out.push(`Instrumentos: o peso dos EUA em ${nome} tem de ficar entre 0 e 100%.`);
    if (o.ter !== undefined && !(num(o.ter) && o.ter >= 0 && o.ter <= 5)) out.push(`Instrumentos: a TER de ${nome} tem de ficar entre 0 e 5%.`);
  }
  return out;
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return s && s.v === 1 ? s : null;
  } catch { return null; }
}

export function save(s) {
  const problems = check(s);
  if (problems.length) return problems;
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: 1 })); } catch { return ['Este navegador não deixou guardar as definições.']; }
  return [];
}

export function clear() {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
