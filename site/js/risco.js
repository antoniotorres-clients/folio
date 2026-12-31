// The Risco tab: a drop simulator. A slider applies a fall to the shares; the page shows the loss, what is left, where
// the loss sits against the drop the user accepts (a setting) and whether the defensive part and the account cover it.
// riscoVM is pure and gives the same numbers and sentences as the "Carteira TR" tool; the tool's tolerance (20 to 25%,
// about 15% in a calendar year), its emergency fund and its "regra 1" were its owner's, so they come from the settings
// or are left out. The tool's 2025 precedent held the owner's own figures: it is not here.
import { fmt, pct } from './engine.js';
import { fundoFora, fundoNaTR, perdaNoPatrimonio } from './fora.js';
import { essencial, mais } from './mais.js';

export const CRASH0 = 35; // where the slider starts

export function riscoVM(C, S, crash) {
  const f = fmt, T = C.T, AC = C.AC, DV = C.DV, CASH = C.CASH, R = S.risco || null;
  const lossE = AC * crash / 100, lossP = T ? lossE / T * 100 : 0, lossR = Math.round(lossP * 10) / 10;
  const faixa = R ? R.min + ' a ' + R.max + '%' : '';
  let tag, tone, msg;
  if (!R) { tag = 'Sem limite definido'; tone = 'none'; msg = 'Define em Dados a queda temporária que aceitas, para a comparar com esta perda.'; }
  else if (lossR < R.min) { tag = 'Dentro do perfil'; tone = 'ok'; msg = 'Perda abaixo do limite aceite pelo perfil.'; }
  else if (lossR <= R.max) { tag = 'No limite do perfil'; tone = 'warn'; msg = 'Perda dentro do intervalo máximo aceite (' + faixa + ').'; }
  else { tag = 'Acima do perfil'; tone = 'bad'; msg = 'Perda superior ao máximo aceite pelo perfil (' + faixa + ').'; }

  // What can absorb the loss without selling shares: the defensive part and the account, less the emergency fund
  // when it is set (the fund is not there to make up for losses). An account outside Trade Republic marked as the
  // fund takes it, or part of it, off the Trade Republic account.
  const ff = S.fundo ? fundoFora(S) : null, naTR = fundoNaTR(S);
  const FE = naTR === null || (ff && naTR === 0) ? null : naTR;
  const cob = DV + (FE !== null ? Math.max(0, CASH - FE) : CASH), coverOk = lossE <= cob + 1e-9;
  const what = FE !== null ? 'Defensivo e liquidez acima do fundo de emergência' : 'Defensivo e liquidez';
  const cover = coverOk
    ? what + ' (' + f(cob) + ' €) chegam para esta perda: não é preciso vender ações' + (FE !== null ? ' nem usar o fundo.' : '.') + (FE !== null && CASH < FE ? ' A conta (' + f(CASH) + ' €) está abaixo do fundo de emergência de ' + f(FE) + ' €.' : '')
    : 'Esta perda (' + f(lossE) + ' €) é maior do que ' + (FE !== null ? 'o defensivo e a liquidez acima do fundo de emergência' : 'o defensivo e a liquidez juntos') + ' (' + f(cob) + ' €).' + (FE !== null ? (lossE <= DV + CASH + 1e-9 ? ' Só chegaria usando o fundo de emergência (' + f(FE) + ' €), que não serve para compensar perdas.' : ' O fundo de emergência não serve para compensar a perda.') : '');
  const foraTxt = !ff || !(ff.v > 0) ? '' : FE === null ? ' O fundo de emergência está fora da Trade Republic (' + ff.nomes + ', ' + f(ff.v) + ' €) e não conta aqui.'
    : ' Parte do fundo de emergência (' + f(ff.v) + ' €) está fora da Trade Republic (' + ff.nomes + '); aqui conta só o resto, ' + f(FE) + ' €.';

  // The conclusion: the loss against what the user accepts, and whether it forces a sale.
  const fica = { ok: 'fica dentro do que aceitas', warn: 'fica no limite do que aceitas', bad: 'passa do que aceitas' }[tone];
  const resto = 'o defensivo e a liquidez' + (FE !== null ? ' acima do fundo de emergência' : ''), queda = 'Uma queda de ' + crash + '% das ações ';
  const frase = { tone: tone === 'bad' ? 'bad' : !coverOk || tone === 'warn' ? 'warn' : R ? 'ok' : '', t: !(AC > 0) ? 'Não tens ações: uma queda delas não te tira nada.' : crash === 0 ? 'Sem queda não há perda: arrasta a régua para simular uma.'
    : R ? queda + fica + (coverOk ? (tone === 'ok' ? ' e' : ', mas') + ' não te obriga a vender ações.' : (tone === 'ok' ? ', mas ' : ', e ') + resto + ' não chegam para a cobrir.')
      : queda + (coverOk ? 'não te obriga a vender ações.' : 'é uma perda maior do que ' + resto + '.') + ' Define em Dados a queda que aceitas, para saberes se é de mais.' };

  // The ruler: 0 to 40% of the total, longer only when the accepted drop needs it.
  const max = R && R.max > 35 ? Math.ceil((R.max + 10) / 10) * 10 : 40;
  const qAc = (pt) => (AC ? pt * T / AC : 0);
  const lines = [
    ['Perda', '-' + f(lossE) + ' € (' + f(lossP, 1) + '% do património)', 'bad'],
    ['Património após a queda', f(T - lossE) + ' €'],
  ];
  if (R) lines.push(['Perda de ' + R.min + '% do património', 'ações a -' + f(qAc(R.min), 1) + '%'], ['Perda de ' + R.max + '% do património', 'ações a -' + f(qAc(R.max), 1) + '%']);
  lines.push([FE !== null ? 'Defensivo e liquidez fora do fundo' : 'Defensivo e liquidez', f(cob) + ' €'], ['Cobrem quedas das ações até', '-' + f(AC ? cob / AC * 100 : 0, 1) + '%']);
  const tip = {
    title: 'Queda de ' + crash + '% nas ações', lines,
    note: 'Régua de 0 a ' + max + '% do património' + (R ? '; riscado: ' + faixa + ', a queda temporária aceite pelo perfil.' : '.'),
  };
  const legend = R
    ? 'Queda temporária aceite pelo perfil: ' + faixa + ' (riscado)' + (R.ano !== undefined && R.ano !== null ? '; perda num ano civil: cerca de ' + R.ano + '%' : '')
    : 'Queda que aceitas: por definir em Dados';
  const wA = T ? AC / T * 100 : 0, usA = AC ? C.usac / AC * 100 : 0;
  return {
    frase, wA: pct(wA), crash, lossEur: '-' + f(lossE), lossPct: '-' + f(lossP, 1) + '%', depois: f(T - lossE),
    gaugeW: Math.min(100, lossP / max * 100), zone: R ? { l: Math.min(100, R.min / max * 100), w: Math.min(100, R.max / max * 100) - Math.min(100, R.min / max * 100) } : null,
    max, legend, tag, tone, msg, cover: cover + foraTxt, coverOk, cob, tip, liq: perdaNoPatrimonio(S, T, lossE),
    fonte: 'As ações valem ' + pct(wA) + ' do património e cerca de ' + pct(usA) + ' delas têm exposição aos EUA (estimativa). Uma queda do mercado americano afeta ' + (usA > 85 ? 'quase toda a parte acionista.' : usA > 50 ? 'a maior parte das ações.' : usA > 0 ? 'uma parte das ações (' + pct(usA) + ').' : 'diretamente as ações: nenhuma tem exposição aos EUA.'),
  };
}

// ---------- drawing ----------
// The slider is drawn once; moving it rewrites the sentence, the figures and the topics, so it keeps the focus.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function mountRisco(el, getVM, getHist) {
  let crash = CRASH0;
  el.innerHTML = `<div id="rkEss"></div>
<div class="crash">
  <label class="slide"><span>Queda aplicada às ações: <b class="n" id="rkCrash"></b></span>
    <input type="range" id="rkIn" min="0" max="50" step="1" value="${crash}" aria-label="Queda das ações em percentagem"></label>
  <div class="ink3">
    <div><span>Perda em euros</span><b class="d n neg" id="rkEur"></b></div>
    <div><span>Perda em % do património</span><b class="d n neg" id="rkPct"></b></div>
    <div><span>Património após a queda</span><b class="d n pos" id="rkAfter"></b></div>
  </div>
  <div class="gauge" id="rkGauge" tabindex="0"><div class="gz" id="rkZone"></div><div class="gf" id="rkFill"></div></div>
  <div class="gscale"><span>0%</span><span id="rkLegend"></span><span id="rkMax"></span></div>
  <p class="cover" id="rkCover"></p>
</div>
<div id="rkMais"></div>`;
  const $ = (id) => el.querySelector('#' + id);
  const paint = () => {
    const v = getVM(crash);
    if (!v) return;
    $('rkCrash').textContent = '-' + v.crash + '%';
    $('rkEur').textContent = v.lossEur + ' €';
    $('rkPct').textContent = v.lossPct;
    $('rkAfter').textContent = v.depois + ' €';
    $('rkFill').style.width = v.gaugeW.toFixed(2) + '%';
    $('rkZone').hidden = !v.zone;
    if (v.zone) { $('rkZone').style.left = v.zone.l.toFixed(2) + '%'; $('rkZone').style.width = v.zone.w.toFixed(2) + '%'; }
    $('rkGauge').dataset.tip = JSON.stringify(v.tip);
    $('rkGauge').setAttribute('aria-label', v.tip.title + ': ' + v.tip.lines.map(([k, x]) => k + ' ' + x).join('; '));
    $('rkLegend').textContent = v.legend;
    $('rkMax').textContent = v.max + '%';
    $('rkEss').innerHTML = essencial(v.frase);
    $('rkCover').textContent = v.cover;
    $('rkCover').className = 'cover ' + (v.coverOk ? 'ok' : 'bad');
    const h = getHist ? getHist(v) : '';
    $('rkMais').innerHTML = mais('risco', [
      { id: 'fonte', t: 'De onde vem o risco', v: v.wA + ' em ações', html: `<p class="hint">${esc(v.fonte)}</p>` },
      { id: 'limite', t: 'O limite do teu perfil', v: v.tag, html: `<p class="hint">${esc(v.msg)}</p>` },
      v.liq && { id: 'patrimonio', t: 'A perda no património líquido', v: 'com o que tens fora', html: `<p class="hint">${esc(v.liq)}</p>` },
      h && { id: 'historico', t: 'As piores crises, repetidas hoje', v: 'simulação', html: `<p class="hint">${esc(h)} <a href="#historico">Ver a página Histórico</a></p>` },
    ]).area;
  };
  const moved = [];
  $('rkIn').addEventListener('input', (e) => { crash = Number(e.target.value); paint(); moved.forEach((fn) => fn()); });
  paint();
  // crash: where the slider is; onMove: other tabs that quote the simulator (Histórico) follow it.
  return { refresh: paint, crash: () => crash, onMove: (fn) => moved.push(fn) };
}

export function renderRiscoEmpty(el) {
  el.innerHTML = '<div class="empty"><p><b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.</p></div>';
}
