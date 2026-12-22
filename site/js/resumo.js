// The Resumo tab and the header: the total, the age of the data, the conclusion, three figures and the allocation
// against the user's profile; the rest is in the topics of "Informação complementar" (mais.js). resumoVM is pure (numbers and sentences, as in the "Carteira TR" tool); renderResumo draws
// it. Every personal value comes from the settings S; a part the user has not set yet is named, never guessed.
import { fmt, pct, sg, dt, mLab, days, excl, addY, projM, planExec } from './engine.js';
import { CLASSES, contaLiq } from './settings.js';
import { taxaTxt, retidoTxt } from './residencia.js';
import { oldReading, oldReadingMsg } from './csv.js';
import { fundoFora, patrimonioVM } from './fora.js';
import { essencial, mais } from './mais.js';

const COLORS = { acoes: 'var(--c-acoes)', defensivo: 'var(--c-def)', liquidez: 'var(--c-cash)' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

// The monthly projection of the base scenario, when the plan, the profile and the scenario are all set.
export function baseScenario(C, S) {
  if (!S.plano || !S.perfil || !S.cenario) return null;
  const p = S.perfil;
  return projM(C, {
    mensal: S.plano.mensal, ra: S.cenario.acoes / 100, rd: S.cenario.defensivo / 100, rc: contaLiq(S) / 100,
    fase1: !!S.plano.fase1, alvoDef: p.defensivo.alvo / 100, split: { a: p.acoes.alvo / 100, d: p.defensivo.alvo / 100, c: p.liquidez.alvo / 100 },
  }, 120);
}

export function resumoVM(C, M, S, inst, today) {
  const f = fmt, T = C.T, AC = C.AC, DV = C.DV, CASH = C.CASH, REF = C.ref, AV = C.av;

  // Age of the movements and of the prices (the CSV has no quotes, so the movements say nothing about the prices).
  const idade = Math.max(0, days(REF, today));
  let pxD = null;
  C.pos.forEach((p) => { if (pxD === null || p.pd < pxD) pxD = p.pd; });
  // The time of the oldest quote of that day, when every price of that day came from the refresh.
  const hs = C.pos.filter((p) => p.pd === pxD).map((p) => p.ph);
  const pxH = hs.length && hs.every(Boolean) ? hs.sort()[0] : null;
  const pxIdade = Math.max(0, days(pxD || REF, today));
  const pxVelho = !!pxD && (pxIdade > 7 || pxD < REF);
  const dias = (n) => plural(n, 'dia', 'dias');
  const idadeLab = 'Movimentos até ' + dt(REF) + ' · preços de ' + dt(pxD || REF) + (pxIdade ? ' (há ' + dias(pxIdade) + ')' : pxH ? ' (hoje às ' + pxH + ')' : ' (hoje)') +
    (idade > 90 ? ' · desatualizados' : idade > 35 ? ' · atualizar' : pxVelho ? ' · atualizar preços' : '');
  const idadeTone = idade > 90 ? 'bad' : (idade > 35 || pxVelho) ? 'warn' : 'ok';
  const velho = [];
  if (idade > 35) velho.push(idade > 90
    ? 'Movimentos com ' + dias(idade) + ' (mais de 90): potencialmente desatualizados. Não decidas com estes números sem atualizar a carteira: importa o CSV na página Dados.'
    : 'Movimentos com ' + dias(idade) + ' (mais de 35): faz a atualização mensal, importando o CSV na página Dados.');
  if (pxVelho) velho.push('Há preços de ' + dt(pxD) + (pxD < REF ? ', anteriores ao último movimento (' + dt(REF) + ')' : ', com mais de 7 dias') +
    ': valores, pesos, exposição aos EUA e IRS latente estão desatualizados. Carrega no botão de atualizar, ao lado do total, ou escreve os preços na página Dados.');
  if (oldReading(M)) velho.push(oldReadingMsg(M));

  const w = { acoes: T ? AC / T * 100 : 0, defensivo: T ? DV / T * 100 : 0, liquidez: T ? CASH / T * 100 : 0 };
  const valor = { acoes: AC, defensivo: DV, liquidez: CASH };
  const eqs = C.pos.filter((p) => p.classe === 'Ações');
  const defs = C.pos.filter((p) => p.classe !== 'Ações');
  const tkOf = (isin) => (isin ? inst(isin).tk : '');
  const fe = S.fundo ? S.fundo.despesas * S.fundo.meses : null;
  const ff = fe !== null ? fundoFora(S) : null; // an account outside Trade Republic marked as the fund

  // Tiles.
  const tiles = [
    { lab: 'Depósitos líquidos', fig: f(C.depLiq, 2), sub: f(C.dep, 2) + ' € depositados, ' + f(C.lev, 2) + ' € levantados' + (C.out ? ', ' + sg(C.out) + ' € de outros movimentos' : '') },
    { lab: 'Retorno total', fig: sg(T - C.depLiq), sub: C.depLiq > 0 ? (T - C.depLiq >= 0 ? '+' : '') + pct((T - C.depLiq) / C.depLiq * 100) + ' sobre depósitos líquidos' + (C.tir === null ? '' : '; ' + (C.tir >= 0 ? '+' : '') + pct(C.tir * 100) + ' por ano (TIR)') : 'sem percentagem: os levantamentos chegam aos depósitos' },
    { lab: 'Mais-valia latente (ações)', fig: sg(C.eqGain), sub: (C.eqGain >= 0 ? '+' : '') + pct(C.eqCost ? C.eqGain / C.eqCost * 100 : 0) + ' sobre custo; não realizada' },
    { lab: 'Juros recebidos na conta', fig: f(C.jur, 2), sub: S.conta ? f(S.conta.bruta, 1) + '% bruto, ' + f(contaLiq(S), 1) + '% líquido' + (S.conta.bce ? ', taxa do BCE' : S.conta.desde ? ', desde ' + dt(S.conta.desde) : '') : 'taxa da conta por definir em Dados' },
  ];

  // Projection of the base scenario: the month the defensive class reaches its target, the month shares come back
  // under their maximum, and the month their weight is lowest.
  const mb = baseScenario(C, S);
  let tm = -1, mMax = -1, mMin = 0;
  if (mb) {
    const pf = S.perfil;
    for (let i = 0; i < mb.length; i++) {
      if (tm < 0 && mb[i].D / mb[i].T >= pf.defensivo.alvo / 100) tm = i;
      if (mMax < 0 && mb[i].A / mb[i].T <= pf.acoes.max / 100 + 1e-9) mMax = i;
      if (mb[i].A / mb[i].T < mb[mMin].A / mb[mMin].T) mMin = i;
    }
  }

  // Allocation against the profile: one band per class, on a scale of 0 to 80%, longer when a band goes past it.
  let bands = null, escala = 80;
  if (S.perfil) {
    const pf = S.perfil;
    const tip = (key, nome, membros, extra) => {
      const c = pf[key], v = valor[key], wv = w[key], dA = v - c.alvo / 100 * T;
      const lines = [['Valor', f(v, 2) + ' €'], ['Peso no património', pct(wv)], ['Alvo de ' + c.alvo + '%', f(c.alvo / 100 * T, 2) + ' €'],
        [dA >= 0 ? 'Acima do alvo' : 'Abaixo do alvo', f(Math.abs(dA), 2) + ' €', Math.abs(dA) < 0.005 ? '' : dA > 0 ? 'warn' : 'bad'],
        ['Banda de ' + c.min + ' a ' + c.max + '%', f(c.min / 100 * T) + ' a ' + f(c.max / 100 * T) + ' €']];
      if (wv > c.max + 1e-9) lines.push(['Excesso face ao máximo', f(v - c.max / 100 * T, 2) + ' €', 'bad']);
      else if (wv < c.min - 1e-9) lines.push(['Falta para o mínimo', f(c.min / 100 * T - v, 2) + ' €', 'warn']);
      else lines.push(['Estado', 'dentro da banda', 'ok']);
      const n = membros.length ? 'Nesta classe: ' + membros.map((p) => p.tk + ' ' + pct(v ? p.valor / v * 100 : 0)).join(', ') + '.' : '';
      return { title: nome, lines, note: (n + ' ' + (extra || '')).trim() };
    };
    const extra = {
      acoes: S.plano ? 'Os reforços de ações vão para ' + tkOf(S.plano.acoesIsin) + '.' : '',
      defensivo: '',
      liquidez: fe === null ? '' : 'Fundo de emergência: ' + f(fe) + ' € (' + plural(S.fundo.meses, 'mês', 'meses') + ' de despesas fixas de ' + f(S.fundo.despesas) + ' €); ' +
        (ff ? (ff.v >= fe ? 'está fora da Trade Republic (' + ff.nomes + ').' : f(ff.v) + ' € estão fora da Trade Republic (' + ff.nomes + ').') : 'a conta cobre ' + f(S.fundo.despesas ? CASH / S.fundo.despesas : 0, 1) + ' meses.'),
    };
    const membros = { acoes: eqs, defensivo: defs, liquidez: [] };
    escala = Math.max(80, Math.ceil(Math.max(...CLASSES.map(([key]) => pf[key].max)) / 10) * 10);
    bands = CLASSES.map(([key, nome]) => {
      const c = pf[key], wv = w[key];
      const chip = wv > c.max + 1e-9 ? 'Acima da banda' : wv < c.min - 1e-9 ? 'Abaixo da banda' : 'Dentro da banda';
      return {
        key, nome, color: COLORS[key], valor: f(valor[key], 2), peso: pct(wv), alvo: c.alvo + '%', banda: c.min + ' a ' + c.max + '%', funcao: c.funcao || '', chip,
        tone: chip === 'Dentro da banda' ? 'ok' : chip === 'Acima da banda' ? 'bad' : 'warn',
        bandL: c.min / escala * 100, bandW: (c.max - c.min) / escala * 100, alvoL: c.alvo / escala * 100, mk: Math.min(100, wv / escala * 100),
        tip: tip(key, key === 'liquidez' ? 'Liquidez (conta)' : nome, membros[key], extra[key]),
      };
    });
  }

  // The conclusion: every class out of its band is named, not only the shares.
  let frase = { t: 'Define o teu perfil para saberes se a carteira está como queres.', tone: 'none', falta: true };
  if (S.perfil) {
    const pf = S.perfil, fora = bands.filter((b) => b.tone !== 'ok'), tkEq = S.plano ? tkOf(S.plano.acoesIsin) : '';
    const onde = (b) => b.peso + ', ' + (b.tone === 'bad' ? 'acima do teu máximo de ' + pf[b.key].max : 'abaixo do teu mínimo de ' + pf[b.key].min) + '%';
    const outras = fora.filter((b) => b.key !== 'acoes').map((b) => (b.key === 'defensivo' ? 'o defensivo está em ' : 'a liquidez está em ') + onde(b)).join(', e ');
    const a = fora.find((b) => b.key === 'acoes');
    if (!fora.length) frase = { t: 'Está tudo dentro do teu perfil' + (S.plano ? ': mantém o plano.' : '.'), tone: 'ok' };
    else if (!a) frase = { t: 'As ações estão dentro do teu perfil, mas ' + outras + '.', tone: 'warn' };
    else {
      const volta = a.tone === 'bad' && mb && mMax > 0;
      frase = {
        t: (volta ? 'Não precisas de vender nada: as ações estão em ' + onde(a) + ', e os reforços trazem-nas de volta por volta de ' + mLab(REF, mMax) + ' (cenário base).'
          : 'As ações estão em ' + onde(a) + (a.tone !== 'bad' ? (tkEq ? ': os reforços de ações vão para ' + tkEq + '.' : '.')
            : mb ? ', e os reforços do plano não chegam para as trazer de volta em 10 anos (mínimo de ' + pct(mb[mMin].A / mb[mMin].T * 100) + ' em ' + mLab(REF, mMin) + ', cenário base): revê o plano.'
              : '. Define o plano e o cenário base para veres quando os reforços as trazem de volta.')) + (outras ? ' Também ' + outras + '.' : ''),
        tone: a.tone === 'bad' && mb && !volta ? 'bad' : 'warn',
      };
    }
  }

  // Notes.
  const big = eqs.slice().sort((x, y) => y.valor - x.valor)[0] || null;
  const rConc = big ? big.tk + ' representa ' + pct(AC ? big.valor / AC * 100 : 0) + ' das ações e ' + pct(big.valor / T * 100) + ' do património.' : 'Sem posições em ações.';
  const rEua = pct(T ? C.usac / T * 100 : 0) + ' do património, ' + pct(AC ? C.usac / AC * 100 : 0) + ' das ações.';

  let reforco = { fig: 'Por definir', sub: 'define o plano em Dados' };
  let rPlano = 'Ainda sem plano: define-o em Dados (valor mensal, ETF defensivo, ETF de reforço das ações).';
  if (S.plano && S.perfil) {
    const pf = S.perfil, m = S.plano.mensal, tkD = tkOf(S.plano.defIsin), tkA = tkOf(S.plano.acoesIsin);
    const split = f(m * pf.acoes.alvo / 100) + ' € ' + tkA + ', ' + f(m * pf.defensivo.alvo / 100) + ' € ' + tkD + ', ' + f(m * pf.liquidez.alvo / 100) + ' € conta';
    let planoTxt;
    if (!S.plano.fase1) planoTxt = 'Por mês: ' + split + '.';
    else if (!mb) planoTxt = f(m) + ' €/mês em ' + tkD + ' até o defensivo chegar a ' + pf.defensivo.alvo + '%; depois ' + split + '. Define o cenário base em Dados para ver quando.';
    else if (tm > 0) planoTxt = f(m) + ' €/mês em ' + tkD + ' até ' + mLab(REF, tm) + ' (estimativa); depois ' + split + '.';
    else if (tm === 0) planoTxt = 'Defensivo no alvo: ' + split + '.';
    else planoTxt = f(m) + ' €/mês em ' + tkD + ': o defensivo não chega a ' + pf.defensivo.alvo + '% em 10 anos (cenário base); depois ' + split + '.';
    const alvo = pf.defensivo.alvo + '%';
    reforco = !S.plano.fase1 || tm === 0 ? { fig: f(m) + ' €', sub: split }
      : { fig: f(m) + ' € em ' + tkD, sub: !mb ? 'até o defensivo chegar a ' + alvo + '; depois divide-se pelo alvo' : tm > 0 ? 'até ' + mLab(REF, tm) + ' (estimativa); depois divide-se pelo alvo' : 'o defensivo não chega a ' + alvo + ' em 10 anos (cenário base)' };
    const PX = planExec(C, M, S.plano, inst, pf, S.pontuais);
    rPlano = planoTxt + (PX.txt ? ' Execução: ' + PX.txt.charAt(0).toLowerCase() + PX.txt.slice(1) : '');
  }

  // Lots outside the exclusion (a derivative, a certificate) never reach a lower rate.
  const exL = C.openLots.filter((l) => !l.sx);
  const lots2 = exL.map((l) => addY(l.d, 2, 1)).filter((d) => d > AV).sort();
  const n2 = exL.filter((l) => excl(l.d, AV) > 0).length;
  // Accumulating funds pay no tax until the sale; dividends pay it in the year they come in.
  const pols = C.pos.map((p) => inst(p.isin, (M.nomes || {})[p.isin]).pol);
  const rFisc = (C.div || pols.includes('distribuicao') ? 'os dividendos pagam IRS (' + taxaTxt(C.taxas.mais) + (retidoTxt(C.taxas) ? '; ' + retidoTxt(C.taxas) : '') + ') no ano em que são recebidos; as mais-valias, só na venda. '
    : pols.every((x) => x === 'acumulacao') ? 'sem imposto até à venda (ETF de acumulação). '
      : 'sem imposto até à venda nos ETF de acumulação; confirma em Posições a política dos outros fundos. ') + (n2 ? 'Já há lotes com mais de 2 anos.' : lots2.length ? 'Primeiros lotes com mais de 2 anos a ' + dt(lots2[0]) + '.' : '');

  let rFundo = 'Ainda sem fundo de emergência definido: indica em Dados as despesas fixas por mês e quantos meses queres cobrir.', fundoOk = true;
  if (fe !== null) {
    const fundoTxt = f(fe) + ' € (' + plural(S.fundo.meses, 'mês', 'meses') + ' de despesas fixas de ' + f(S.fundo.despesas) + ' €)';
    if (ff) {
      const resto = Math.max(0, fe - ff.v);
      fundoOk = CASH >= resto;
      rFundo = ff.v >= fe ? 'está fora da Trade Republic, em ' + ff.nomes + ' (' + f(ff.v) + ' €), que cobre os ' + fundoTxt + '. A conta da Trade Republic (' + f(CASH, 2) + ' €) fica toda fora do fundo.'
        : ff.nomes + ' (fora da Trade Republic) tem ' + f(ff.v) + ' € para ' + fundoTxt + '. ' + (fundoOk ? 'A conta da Trade Republic (' + f(CASH, 2) + ' €) cobre os ' + f(resto, 2) + ' € que faltam.' : 'Com a conta da Trade Republic (' + f(CASH, 2) + ' €), faltam ' + f(resto - CASH, 2) + ' €.');
    } else {
    fundoOk = CASH >= fe;
    rFundo = fundoOk ? 'a conta (' + f(CASH, 2) + ' €) cobre os ' + fundoTxt + '.'
      : 'a conta tem ' + f(CASH, 2) + ' € para ' + fundoTxt + ': cobre ' + f(S.fundo.despesas ? CASH / S.fundo.despesas : 0, 1) + ' meses e faltam ' + f(fe - CASH, 2) + ' €.' +
        (S.plano && S.plano.fase1 ? ' Enquanto o reforço vai todo para o defensivo, a conta não se repõe sozinha.' : '');
    }
  }

  // The three figures of the essential part.
  const essenciais = [
    { lab: 'Retorno total', fig: sg(T - C.depLiq) + ' €', sub: C.depLiq > 0 ? (T - C.depLiq >= 0 ? '+' : '') + pct((T - C.depLiq) / C.depLiq * 100) + ' sobre ' + f(C.depLiq, 2) + ' € de depósitos líquidos' + (C.tir === null ? '' : '; ' + (C.tir >= 0 ? '+' : '') + pct(C.tir * 100) + ' por ano (TIR)') : tiles[1].sub },
    { lab: 'Reforço mensal', ...reforco },
    { lab: 'Fundo de emergência', fig: fe === null ? 'Por definir' : fundoOk ? 'Coberto' : 'Incompleto', sub: fe === null ? 'indica em Dados as despesas fixas' : f(fe) + ' €, ' + plural(S.fundo.meses, 'mês', 'meses') + ' de despesas fixas' + (ff && ff.v >= fe ? ', fora da Trade Republic' : '') },
  ];

  return {
    total: T, patrimonio: f(T, 2), idadeLab, idadeTone, velho,
    tiles, frase, essenciais, maior: big ? big.tk + ', ' + pct(AC ? big.valor / AC * 100 : 0) + ' das ações' : 'sem ações',
    bands, escala, fora: patrimonioVM(S, T),
    notes: [['Concentração', rConc], ['Exposição aos EUA', rEua, 'estimativa'], ['Plano', rPlano], ['Fiscalidade', rFisc], ['Fundo de emergência', rFundo, '', !fundoOk]],
  };
}

// ---------- drawing ----------

const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');

function band(b) {
  return `<div class="band">
  <div class="row1"><div class="name"><span class="sw" style="background:${b.color}"></span><span class="nm">${esc(b.nome)}</span><span class="val n">${b.valor} € · <b>${b.peso}</b></span></div><span class="state ${b.tone}">${b.chip}</span></div>
  <div class="track"${tipAttr(b.tip)} aria-label="${esc(b.nome)}: ${esc(b.peso)}, alvo ${esc(b.alvo)}, banda ${esc(b.banda)}"><div class="zone" style="left:${b.bandL}%;width:${b.bandW}%;background:${b.color}"></div><div class="tgt" style="left:${b.alvoL}%"></div><div class="dot" style="left:${b.mk}%;background:${b.color}"></div></div>
  <div class="foot">Alvo <b>${b.alvo}</b> · banda <b>${b.banda}</b>${b.funcao ? ' · ' + esc(b.funcao) : ''}</div>
</div>`;
}

// The reminder of the backup, one more note (keep.js backupDue): copia: its date, or null; n: its age in days, -1 for none.
export function copiaNote(copia, n) {
  return ['Cópia de segurança', (n < 0 ? 'Ainda não guardaste nenhuma.' : 'A última é de ' + dt(copia) + ', há ' + n + ' dias.') +
    ' A carteira e as preferências só existem neste navegador. Se ele as apagar, voltas a importar o CSV, mas as preferências e os fechos mensais com mais de um ano perdem-se.', '', true, ['#definicoes', 'Guardar uma cópia em Definições']];
}

// What changed in the last month (evolucao.js), the first of the notes; ganho: the month's gain, for the closed topic.
export const mesNote = (txt, ganho = '') => ['O que mudou', txt, '', false, ['#evolucao', 'Ver mês a mês'], ganho];

export function renderResumo(el, vm) {
  const velho = vm.velho.length ? `<div class="velho" role="status">${vm.velho.map(esc).join(' ')}</div>` : '';
  const tile = (t, fig) => `<div class="tile"><div class="lab">${t.lab}</div><div class="fig d n">${fig}</div><div class="sub">${esc(t.sub)}</div></div>`;
  const alloc = vm.bands
    ? `<div class="bands"><h2>Alocação face ao perfil</h2>${vm.bands.map(band).join('')}<div class="legend"><span>Escala 0 a ${vm.escala}%</span><span>Zona sombreada: banda do perfil</span><span>Traço: alvo</span><span>Círculo: posição atual</span></div></div>`
    : '<div class="bands"><h2>Alocação face ao perfil</h2><p class="missing">Ainda sem perfil: define em Dados o alvo e a banda de cada classe (ações, defensivo, liquidez).</p></div>';
  const P = vm.fora;
  const fora = !P ? '' : `<div class="ptot">
<table class="ptt n"><tbody>${P.rows.map((r) => `<tr class="${r.cls || ''}"><th scope="row">${esc(r.k)}${r.sub ? `<span class="sub">${esc(r.sub)}</span>` : ''}</th><td>${esc(r.v)}</td></tr>`).join('')}</tbody></table>
<p class="hint">${esc(P.nota)} <a href="#dados/perfil">Alterar em Dados</a></p></div>`;
  // A note with a warning (the emergency fund not covered, the backup due) stays in the essential part.
  const notas = (L) => (L.length ? `<div class="notes">${L.map(([k, v, tag, warn, link]) => `<div class="note${warn ? ' warn' : ''}"><b>${k}</b>${esc(v)}${tag ? ` <span class="tag">${tag}</span>` : ''}${link ? ` <a href="${link[0]}">${esc(link[1])}</a>` : ''}</div>`).join('')}</div>` : '');
  const de = (...ks) => vm.notes.filter((n) => ks.includes(n[0]) && !n[3]), mes = de('O que mudou'), fundo = de('Fundo de emergência');
  const M = mais('resumo', [
    mes.length && { id: 'mes', t: 'O que mudou no último mês', v: mes[0][5], html: notas(mes) },
    { id: 'ganhos', t: 'Depósitos, mais-valias e juros', v: vm.tiles[2].fig + ' € nas ações', html: `<div class="tiles t3">${vm.tiles.filter((_, i) => i !== 1).map((t) => tile(t, t.fig + '<small>€</small>')).join('')}</div>` },
    P && { id: 'patrimonio', t: 'Património líquido, com o que tens fora da Trade Republic', v: P.rows.find((r) => r.cls === 'tot').v, html: fora },
    { id: 'concentracao', t: 'Concentração e exposição aos EUA', v: vm.maior, html: notas(de('Concentração', 'Exposição aos EUA')) },
    { id: 'plano', t: fundo.length ? 'Plano, fundo de emergência e impostos, por extenso' : 'Plano e impostos, por extenso', v: '', html: notas(de('Plano').concat(fundo, de('Fiscalidade'))) },
  ]);
  el.innerHTML = `${velho}
${essencial(vm.frase, vm.frase.falta ? '<p class="hint"><a href="#perfil" data-setup="falta">Completar o perfil</a></p>' : '')}
<div class="tiles t3 tx">${vm.essenciais.map((t) => tile(t, esc(t.fig))).join('')}</div>
${notas(vm.notes.filter((n) => n[3]))}
<div class="alloc">${alloc}</div>
${M.ver}
${M.area}`;
}

// The page with no data yet (who came in with the login and has not imported a CSV), or with a portfolio kept that the
// page cannot use (problem, store.js readData).
export function renderEmpty(el, problem = '') {
  el.innerHTML = problem ? `<div class="empty"><p><b>A página não consegue ler a carteira guardada neste navegador:</b> ${esc(problem)}. Não foi apagada. Importa outra vez o extrato de transações completo (CSV) na página <a href="#dados">Dados</a>, ou restaura uma cópia de segurança em <a href="#definicoes">Definições</a>.</p></div>` : '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) e define as tuas preferências na página Dados. Tudo fica só neste navegador.</p></div>';
}
