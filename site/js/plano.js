// The Plano tab: the classes against the profile, the phases of the monthly plan, how the plan has gone (from the
// CSV), the defensive class month by month in the base scenario, and the user's rules. The calculations are those of
// the "Carteira TR" tool; every amount, ticker, target and rule comes from the settings (S), and a part not set yet
// is named, never guessed.
import { fmt, pct, mLab, dt, planExec } from './engine.js';
import { resumoVM, baseScenario } from './resumo.js';
import { contaLiq } from './settings.js';
import { reforcoVM } from './fora.js';
import { essencial, mais } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');
const tip = (title, lines, note) => ({ title, lines: lines.map((q) => q.filter((v) => v !== null && v !== undefined)), note: note || '' });
const COLORS = { acoes: 'var(--c-acoes)', defensivo: 'var(--c-def)', liquidez: 'var(--c-cash)' };

export function planoVM(C, M, S, inst, today, mes = 0) {
  const f = fmt, T = C.T, DV = C.DV, REF = C.ref;
  const R = resumoVM(C, M, S, inst, today);
  const pf = S.perfil || null, pl = S.plano || null, ce = S.cenario || null;
  const tkOf = (isin) => (isin ? inst(isin).tk : '');
  const eqs = C.pos.filter((p) => p.classe === 'Ações'), defs = C.pos.filter((p) => p.classe !== 'Ações');

  // The classes.
  const tkD = pl ? tkOf(pl.defIsin) : '', tkA = pl ? tkOf(pl.acoesIsin) : '';
  const inst3 = {
    acoes: (eqs.map((p) => p.tk).join(', ') || 'sem ações') + (tkA ? ' (reforços em ' + tkA + ')' : ''),
    defensivo: defs.map((p) => p.tk).join(', ') || (tkD ? tkD + ' (por comprar)' : 'sem defensivo'),
    liquidez: 'Conta',
  };
  const classes = R.bands ? R.bands.map((b) => ({ key: b.key, nome: b.nome, color: COLORS[b.key], funcao: b.funcao, inst: inst3[b.key], atual: b.peso, alvo: b.alvo, banda: b.banda, tone: b.tone, chip: b.chip, tip: b.tip })) : null;

  // The base scenario, month by month (needs the plan, the profile and the scenario).
  const mb = pl && pf ? baseScenario(C, S) : null;
  const alvoD = pf ? pf.defensivo.alvo : null;
  let tm = -1, mMax = -1, mMin = 0, cMin = 100, cMax = 0;
  if (mb) {
    for (let i = 0; i < mb.length; i++) {
      if (tm < 0 && mb[i].D / mb[i].T >= alvoD / 100) tm = i;
      if (mMax < 0 && mb[i].A / mb[i].T <= pf.acoes.max / 100 + 1e-9) mMax = i;
      if (mb[i].A / mb[i].T < mb[mMin].A / mb[mMin].T) mMin = i;
    }
    mb.forEach((o) => { const w = o.C / o.T * 100; if (w < cMin) cMin = w; if (w > cMax) cMax = w; });
  }
  const PX = pl ? planExec(C, M, pl, inst, pf, S.pontuais) : null;
  const scenTxt = ce ? 'Cenário base (ações ' + f(ce.acoes, 1).replace(/,0$/, '') + '%, defensivo ' + f(ce.defensivo, 1).replace(/,0$/, '') + '%, conta ' + f(contaLiq(S), 1).replace(/,0$/, '') + '% líquido), ' + (pl ? f(pl.mensal) + ' € por mês' : '') + '; estimativa.' : '';

  // The phases.
  let fases = null;
  if (pl && pf) {
    const m = pl.mensal, parts = [['acoes', tkA + ' (ações)', tkA], ['defensivo', tkD + ' (defensivo)', tkD], ['liquidez', 'conta (liquidez)', 'conta']].map(([k, nome, curto]) => ({ k, v: m * pf[k].alvo / 100, w: pf[k].alvo, nome, curto }));
    const f1Chip = !mb ? 'cenário base por definir' : tm > 0 ? mLab(REF, 1) + ' a ' + mLab(REF, tm) + ' (estimativa)' : tm === 0 ? 'concluída' : 'não termina em 10 anos (estimativa)';
    const f2Chip = !mb ? 'cenário base por definir' : tm >= 0 ? 'a partir de ' + mLab(REF, Math.max(tm, 0) + 1) + ' (estimativa)' : 'depois de 10 anos (estimativa)';
    const f2s = (p) => tip(f(p.v) + ' € por mês · ' + p.nome, [['Parte do reforço', f(p.w) + '%'], ['Por ano', f(p.v * 12) + ' €'], ['Alvo da classe', p.w + '%']], pl.fase1 ? 'Fase 2 ' + f2Chip + '.' : '');
    const split = pf.acoes.alvo + '/' + pf.defensivo.alvo + '/' + pf.liquidez.alvo;
    const f2Txt = 'Divide o reforço como o alvo (' + split + ').' + (pl.fase1 ? ' Num mês em que o defensivo volte a ficar abaixo de ' + alvoD + '%, o reforço vai todo para ele, como na Projeção.' : '') + (mb ? ' No cenário base ' + (mMax > 0 ? 'as ações descem para ' + pf.acoes.max + '% por volta de ' + mLab(REF, mMax) : mMax === 0 ? 'as ações já estão na banda' : 'as ações não descem para ' + pf.acoes.max + '% em 10 anos (mínimo de ' + pct(mb[mMin].A / mb[mMin].T * 100) + ' em ' + mLab(REF, mMin) + ')') + ' e a conta fica entre ' + pct(cMin) + ' e ' + pct(cMax) + ' do património (ver Projeção).' : ' Define o cenário base em Dados para ver como evolui.');
    fases = {
      fase1: !!pl.fase1, mensal: f(m), tkD, f1Chip, f2Chip, f2Txt,
      f1Tip: tip('Fase 1 · construir o defensivo', [['Reforço mensal', f(m) + ' € em ' + tkD], ['Período', f1Chip], ['Executado desde ' + dt(pl.inicio), PX.conta ? f(PX.def, 2) + ' € de ' + f(PX.prev, 2) + ' €' : 'por começar', PX.conta ? (PX.ok ? 'ok' : 'warn') : null]], 'Termina quando o defensivo chega a ' + alvoD + '% do património.'),
      f1Txt: 'Até o defensivo atingir ' + alvoD + '% do património.',
      parts: parts.map((p) => ({ ...p, lab: f(p.v) + ' € ' + p.curto, tip: f2s(p) })),
    };
  }

  // How the plan has gone, from the CSV.
  const exec = !pl ? null : {
    txt: PX.txt || 'O plano começa a ' + dt(pl.inicio) + '.',
    chip: !PX.conta ? 'por começar' : PX.ok === null ? 'perfil por definir' : (PX.ok ? 'em linha com ' : 'diferente d') + (PX.fase1 ? 'a fase 1' : 'o plano'),
    tone: PX.ok === null ? 'none' : PX.ok ? 'ok' : 'warn',
  };

  // The defensive class, month by month: 0 is the reference date.
  let prog = null;
  if (mb) {
    const k = Math.max(0, Math.min(12, Math.round(mes))), pm = mb[k], wD = T ? DV / T * 100 : 0, top = alvoD + 5;
    const lo = pf.defensivo.min, hi = pf.defensivo.max;
    let tag, msg, tone;
    if (k === 0) { tag = 'Data de referência'; msg = 'Defensivo a ' + pct(wD) + ': ' + (wD < lo ? 'abaixo da banda (mín. ' + lo + '%)' : wD > hi ? 'acima da banda (máx. ' + hi + '%)' : 'dentro da banda (mín. ' + lo + '%)') + (wD < alvoD ? ', abaixo do alvo de ' + alvoD + '%.' : ', no alvo de ' + alvoD + '% ou acima.'); tone = 'none'; }
    else if (pl.fase1 && (tm < 0 || k < tm)) { tag = 'Fase 1'; msg = f(pl.mensal) + ' € por mês em ' + tkD + '.'; tone = 'warn'; }
    else if (pl.fase1 && k === tm) { tag = 'Alvo atingido'; msg = 'Defensivo acima de ' + alvoD + '% no mês ' + tm + ' (' + mLab(REF, tm) + ').'; tone = 'ok'; }
    else { tag = pl.fase1 ? 'Fase 2' : 'Plano'; msg = fases.parts.map((p) => p.lab).join(', ') + '.'; tone = 'bad'; }
    const on = pm.D >= alvoD / 100 * pm.T;
    prog = {
      mes: k, mesLabel: mLab(REF, k) + (k ? ' (mês ' + k + ')' : ' (data de referência)'),
      w: Math.min(top / 100, pm.D / pm.T) / (top / 100) * 100, mark: alvoD / top * 100, top, alvoD,
      pct: f(pm.D / pm.T * 100, 1) + '%', eur: f(pm.D), tot: f(pm.T), tag, msg, tone,
      tip: tip('Defensivo em ' + mLab(REF, k) + (k ? ' (mês ' + k + ')' : ' (data de referência)'), [['Defensivo', f(pm.D) + ' € (' + f(pm.D / pm.T * 100, 1) + '%)'], ['Património', f(pm.T) + ' €'], [alvoD + '% do património', f(alvoD / 100 * pm.T) + ' €'], [on ? 'Acima de ' + alvoD + '%' : 'Falta para ' + alvoD + '%', f(Math.abs(alvoD / 100 * pm.T - pm.D)) + ' €', on ? 'ok' : 'warn'], ['Ações', f(pm.A) + ' € (' + f(pm.A / pm.T * 100, 1) + '%)'], ['Conta', f(pm.C) + ' € (' + f(pm.C / pm.T * 100, 1) + '%)']], scenTxt),
    };
  }

  // The conclusion: where the monthly amount goes now, and whether what was bought follows the plan.
  const e = (l) => l.join(', ').replace(/, ([^,]*)$/, ' e $1');
  let frase = { tone: 'none', t: 'Falta definir ' + e([!pf && 'o perfil', !pl && 'o plano de reforço'].filter(Boolean)) + ' para saberes para onde vai cada reforço.' };
  if (pf && pl) {
    const defensivo = pl.fase1 && (mb ? tm !== 0 : !T || DV / T * 100 < alvoD);
    frase = { tone: PX.ok === null ? '' : PX.ok ? 'ok' : 'warn', t: (!(pl.mensal > 0) ? 'O teu plano não tem reforço mensal.'
      : defensivo ? 'O reforço mensal de ' + f(pl.mensal) + ' € vai todo para ' + tkD + (tm > 0 ? ' até ' + mLab(REF, tm) + ' (estimativa).' : mb ? ': no cenário base, o defensivo não chega a ' + alvoD + '% em 10 anos.' : ' até o defensivo chegar a ' + alvoD + '%.')
        : 'O reforço mensal de ' + f(pl.mensal) + ' € divide-se por ' + e(fases.parts.filter((p) => p.w > 0).map((p) => f(p.v) + ' € ' + (p.k === 'liquidez' ? 'na conta' : 'em ' + p.curto))) + '.')
      + (REF < pl.inicio ? ' O plano começa a ' + dt(pl.inicio) + '.' : !PX.conta || PX.ok === null ? '' : PX.ok ? ' O que compraste segue o plano.' : ' O que compraste não segue o plano.') };
  }

  const falta = [];
  if (!pf) falta.push('o perfil');
  if (!pl) falta.push('o plano de reforço');
  if (!ce) falta.push('o cenário base');
  return { frase, classes, fases, exec, poup: reforcoVM(S), prog, regras: S.regras || [], falta: falta.length ? 'Por definir: ' + falta.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.' : '' };
}

// pontual: the one-off reinforcement's card, already drawn (pontual.js).
export function renderPlano(el, vm, pontual = '') {
  const cls = vm.classes ? `<div class="htbl"><table class="n plt"><thead><tr><th>Classe</th><th>Função</th><th>Instrumentos</th><th class="r">Atual</th><th class="r">Alvo</th><th class="r">Banda</th></tr></thead><tbody>${vm.classes.map((c) => `<tr${tipAttr(c.tip)}><td class="cn"><span class="sw" style="background:${c.color}"></span>${esc(c.nome)}</td><td class="wrap" data-l="Função">${esc(c.funcao)}</td><td class="wrap" data-l="Instrumentos">${esc(c.inst)}</td><td class="r" data-l="Atual"><b>${esc(c.atual)}</b> <span class="state ${c.tone}">${esc(c.chip)}</span></td><td class="r" data-l="Alvo">${esc(c.alvo)}</td><td class="r" data-l="Banda">${esc(c.banda)}</td></tr>`).join('')}</tbody></table></div>` : '';
  const F = vm.fases;
  // The account's share is narrow: its segment shows the amount only, as in the tool; the tip names it.
  const seg = (p) => `<div class="pseg" style="width:${p.w}%;background:${COLORS[p.k]}"${tipAttr(p.tip)} aria-label="${esc(p.lab)}"><span>${esc(p.k === 'liquidez' ? p.lab.replace(/ conta$/, '') : p.lab)}</span></div>`;
  const fases = !F ? '' : `<div class="fases">
${F.fase1 ? `<div class="fase"><div class="fh"><b>Fase 1 · Construir o defensivo</b><span class="state warn">${esc(F.f1Chip)}</span></div>
<div class="pbar"><div class="pseg" style="width:100%;background:${COLORS.defensivo}"${tipAttr(F.f1Tip)}><span>${esc(F.mensal)} € → ${esc(F.tkD)}</span></div></div><p class="hint">${esc(F.f1Txt)}</p></div>` : ''}
<div class="fase"><div class="fh"><b>${F.fase1 ? 'Fase 2 · Manutenção' : 'Reforço mensal'}</b><span class="state ok">${esc(F.fase1 ? F.f2Chip : F.mensal + ' € por mês')}</span></div>
<div class="pbar split">${F.parts.filter((p) => p.w > 0).map(seg).join('')}</div><div class="plg">${F.parts.filter((p) => p.w > 0).map((p) => `<span><i style="background:${COLORS[p.k]}"></i>${esc(p.lab)}</span>`).join('')}</div><p class="hint">${esc(F.f2Txt)}</p></div></div>`;
  const P = vm.prog;
  const prog = !P ? '' : `<p class="hint"><span class="state none">cenário base, estimativa</span></p>
<label class="slide"><span>Mês: <b class="n" id="plMesL">${esc(P.mesLabel)}</b></span><input type="range" id="plMes" min="0" max="12" step="1" value="${P.mes}" aria-label="Mês da projeção" aria-valuetext="${esc(P.mesLabel)}"></label>
<div class="dbar"${tipAttr(P.tip)} aria-label="Defensivo ${esc(P.pct)}"><span class="n">${esc(P.pct)} · ${esc(P.eur)} € de ${esc(P.tot)} €</span><div class="df" style="width:${P.w.toFixed(2)}%"><span class="n" aria-hidden="true">${esc(P.pct)} · ${esc(P.eur)} € de ${esc(P.tot)} €</span></div><div class="dm" style="left:${P.mark.toFixed(2)}%"></div></div>
<div class="jl"><span>0%</span><span>alvo ${P.alvoD}% (traço)</span><span>${P.top}%</span></div>
<p class="fase-msg"><span class="state ${P.tone}">${esc(P.tag)}</span> ${esc(P.msg)}</p>`;
  const fora = (vm.classes || []).filter((c) => c.tone !== 'ok');
  const M = mais('plano', [
    { id: 'pontual', t: 'Reforço pontual', v: 'um subsídio ou um prémio', html: pontual },
    vm.exec && { id: 'execucao', t: 'Execução do plano', v: '', tone: vm.exec.tone, chip: vm.exec.chip, html: `<p class="hint">A partir do CSV. ${esc(vm.exec.txt)}</p>` },
    vm.poup && { id: 'poupanca', t: 'Reforço e poupança', v: '', tone: vm.poup.tone, chip: vm.poup.chip, html: `<p class="hint">${esc(vm.poup.txt)}</p>` },
    P && { id: 'progresso', t: 'Progresso do defensivo até ' + P.alvoD + '%', v: vm.classes.find((c) => c.key === 'defensivo').atual + ' hoje', html: prog },
    cls && { id: 'classes', t: 'As classes face ao teu perfil', v: 'todas na banda', ...(fora.length ? { tone: 'warn', chip: fora.length === 1 ? fora[0].nome + ' ' + fora[0].chip.toLowerCase() : fora.length + ' fora da banda' } : {}), html: cls },
    { id: 'regras', t: 'As tuas regras', v: vm.regras.length ? vm.regras.length + (vm.regras.length === 1 ? ' regra' : ' regras') : 'por escrever', html: vm.regras.length ? `<ol class="regras">${vm.regras.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>` : '<p class="hint">Ainda sem regras. Escreve-as em Dados, uma por linha, para as teres à vista aqui.</p>' },
  ]);
  el.innerHTML = `${essencial(vm.frase)}
${vm.falta ? `<p class="hmsg warn">${esc(vm.falta)} <a href="#perfil" data-setup="falta">Completar o perfil</a></p>` : ''}
${fases}
${M.ver}
${M.area}`;
}

export function renderPlanoEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
