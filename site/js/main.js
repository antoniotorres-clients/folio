// The page behind the splash: the header and the 11 tabs. Who comes in through the demo sees the invented portfolio;
// who comes in with the login sees what they imported, with their own settings, both from this browser.
import { enter, leave } from './gate.js';
import { calc, fmt, isoToday } from './engine.js';
import { makeInst } from './inst.js';
import { demoModel } from './demo.js';
import { load as loadSettings, save as saveSettings, clear as clearSettings, check } from './settings.js';
import { loadData, saveData, clearData } from './store.js';
import { resumoVM, renderResumo, renderEmpty } from './resumo.js';
import { tips } from './tip.js';
import { mountDados } from './dados.js';
import { posVM, renderPos, renderPosEmpty } from './posicoes.js';
import { riscoVM, mountRisco, renderRiscoEmpty, CRASH0 } from './risco.js';
import { evoVM, renderEvo, renderEvoEmpty } from './evolucao.js';
import { planoVM, renderPlano, renderPlanoEmpty } from './plano.js';
import { projVM, renderProj, renderProjEmpty, UI as PUI, resetUI as resetProj, withRates } from './projecao.js';
import { typedNum } from './csv.js';
import { fiscVM, renderFisc, renderFiscEmpty, UI as FUI } from './fiscalidade.js';
import { calVM, renderCal, renderCalEmpty } from './calendario.js';
import { loadRef, saveRef, clearRef } from './refdata.js';
import { recoVM, renderReco, renderRecoEmpty, norm as recoNorm, UI as RUI, loadPasted, applyPasted, resetPasted } from './recomendacoes.js';
import { prepare, histVM, renderHist, renderHistMissing, UI as HUI } from './historico.js';

const $ = (s) => document.querySelector(s);

// Tabs: one panel at a time, chosen by click, by the arrow keys (WAI-ARIA tabs pattern) or by the address (#posicoes),
// so a reload or a shared link keeps the tab.
function tabs() {
  const list = [...document.querySelectorAll('[role="tab"]')];
  const show = (tab, focus = false) => {
    for (const t of list) {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
    const id = tab.getAttribute('aria-controls');
    if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
  };
  const fromHash = () => list.find((t) => t.getAttribute('aria-controls') === location.hash.slice(1)) ?? list[0];
  for (const t of list) t.addEventListener('click', () => show(t));
  $('[role="tablist"]').addEventListener('keydown', (e) => {
    const at = list.indexOf(document.activeElement);
    if (at < 0) return;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(list[(to + list.length) % list.length], true);
  });
  addEventListener('hashchange', () => show(fromHash()));
  show(fromHash());
}

// The total counts up the first time, once the splash is gone (tabular figures keep its width still), unless motion
// is reduced. After a change in Dados it is simply written.
let counted = false;
function total(T, gone) {
  const fig = $('#total');
  const put = (v) => { fig.innerHTML = T === null ? '–' : `${fmt(v, 2)}<small>€</small>`; };
  if (counted || T === null || matchMedia('(prefers-reduced-motion: reduce)').matches) { put(T); return; }
  counted = true;
  put(0);
  gone.then(() => {
    const t0 = performance.now(), ms = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      put(T * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// The state of the page: the portfolio (M) and the settings (S). The demo starts from the invented ones and keeps
// every change in memory; with the login, both come from this browser and every change is saved there.
function start(gone, demo) {
  const app = { demo, invented: demo, M: null, S: {}, hasSettings: false };
  if (demo) ({ model: app.M, settings: app.S } = demoModel());
  else { app.M = loadData(); const S = loadSettings(); app.S = S || {}; app.hasSettings = !!S; }

  let C = null, risco = null; // the Risco slider is drawn once and keeps its position while the data changes
  // The index series of Histórico come in a data file of their own, loaded once; an installation without it says so.
  let D = null, Dstate = 'loading';
  // Reference data from third parties (refdata.js): the files of this installation (site/data/, local only), else the
  // copy imported in Dados and kept in this browser (in the demo, for the visit only).
  let RB = { raw: null, base: null, fonte: '' };
  const ref = { hist: null, reco: null }; // where each part comes from: 'instalação' or 'navegador'
  const kept = demo ? null : loadRef();
  const useReco = (part, src) => { const r = recoNorm(part.base, null); RB = { raw: part.base, base: r.ok ? r.ds : null, fonte: part.fonte || '' }; ref.reco = src; };
  const useHist = (part, src) => { D = prepare(part); Dstate = 'ok'; ref.hist = src; };
  Promise.all([
    import('../data/reco.js').then((m) => { useReco(m, 'instalação'); }, () => { if (kept && kept.reco) useReco(kept.reco, 'navegador'); })
      .then(() => { loadPasted(RB.base, RB.raw, !app.demo); }),
    import('../data/historico.js').then((raw) => { useHist(raw, 'instalação'); }, () => { if (kept && kept.historico) useHist(kept.historico, 'navegador'); else Dstate = 'missing'; }),
  ]).then(() => { paint(); if (app.refChanged) app.refChanged(); });
  const crashNow = () => (risco ? risco.crash() : CRASH0);
  const hist = () => {
    if (!D) return null;
    const inst = makeInst(app.S.instrumentos), crash = crashNow();
    return histVM(C, withRates(app.S, PUI), inst, D, HUI, { crash, lossE: C.AC * crash / 100, lossP: C.T ? C.AC * crash / C.T : 0 });
  };
  const paintHist = () => {
    const el = $('#historico');
    if (!app.M) { renderHistMissing(el, '<b>Ainda sem dados.</b> Importa o Transaction export da Trade Republic (CSV) no separador Dados.'); return; }
    if (Dstate !== 'ok') { renderHistMissing(el, Dstate === 'loading' ? 'A carregar as séries históricas.' : '<b>Séries históricas em falta.</b> Importa o ficheiro de dados de referência no separador Dados: fica guardado neste navegador.'); return; }
    const a = document.activeElement, keep = a && el.contains(a) ? (a.id ? '#' + a.id : a.dataset.prof ? `[data-prof="${a.dataset.prof}"]` : a.dataset.def ? `[data-def="${a.dataset.def}"]` : '') : '';
    renderHist(el, hist());
    if (keep && el.querySelector(keep)) el.querySelector(keep).focus();
  };
  $('#historico').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prof],[data-def]');
    if (!b) return;
    if (b.dataset.prof) HUI.prof = b.dataset.prof; else HUI.def = b.dataset.def;
    paintHist();
  });
  $('#historico').addEventListener('input', (e) => { if (e.target.id === 'hEq') { HUI.eq = Number(e.target.value); paintHist(); } });
  // Plano: the month of the slider stays while the data change; the slider keeps the focus as the tab redraws.
  let plMes = 0;
  const paintPlano = () => {
    if (!app.M || !C) return;
    const el = $('#plano'), had = document.activeElement && document.activeElement.id === 'plMes';
    renderPlano(el, planoVM(C, app.M, app.S, makeInst(app.S.instrumentos), isoToday(), plMes));
    if (had && $('#plMes')) $('#plMes').focus();
  };
  $('#plano').addEventListener('input', (e) => { if (e.target.id === 'plMes') { plMes = Number(e.target.value); paintPlano(); } });
  // Projeção: the controls change the view for this visit only (projecao.js UI); the focus stays on the control.
  const paintProj = () => {
    if (!app.M || !C) return;
    const el = $('#projecao'), id = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
    renderProj(el, projVM(C, app.S, PUI, hist()));
    if (id && document.getElementById(id)) document.getElementById(id).focus();
  };
  $('#projecao').addEventListener('input', (e) => {
    if (e.target.id === 'pjRef') { PUI.reforco = Number(e.target.value); paintProj(); }
    if (e.target.id === 'pjAno') { PUI.ano = Number(e.target.value); paintProj(); }
  });
  $('#projecao').addEventListener('change', (e) => {
    const key = { pjRP: 'rP', pjRB: 'rB', pjRF: 'rF' }[e.target.id];
    if (!key) return;
    const v = typedNum(e.target.value);
    if (v !== null && v >= 0 && v <= 30) PUI[key] = v;
    paintProj();
    paintHist();
  });
  $('#projecao').addEventListener('click', (e) => { if (e.target.id === 'pjReset') { resetProj(); paintProj(); paintHist(); } });
  // Fiscalidade: the moment of the simulated sale is kept for the visit; the pressed button keeps the focus.
  const paintFisc = () => {
    if (!app.M || !C) return;
    const el = $('#fiscalidade'), a = document.activeElement, k = a && el.contains(a) && a.dataset.tax !== undefined ? a.dataset.tax : null;
    renderFisc(el, fiscVM(C, app.M, app.S, FUI));
    if (k !== null && el.querySelector(`[data-tax="${k}"]`)) el.querySelector(`[data-tax="${k}"]`).focus();
  };
  $('#fiscalidade').addEventListener('click', (e) => { const b = e.target.closest('[data-tax]'); if (b) { FUI.tax = Number(b.dataset.tax); paintFisc(); } });
  const paintReco = () => {
    if (!app.M || !C) return;
    const el = $('#recomendacoes'), a = document.activeElement, keep = a && el.contains(a) && a.id ? '#' + a.id : '';
    renderReco(el, recoVM(C, app.M, app.S, makeInst(app.S.instrumentos), RB, RUI, isoToday()));
    if (keep && el.querySelector(keep)) el.querySelector(keep).focus();
  };
  $('#recomendacoes').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'rcUpd') RUI.upd = !RUI.upd;
    else if (b.id === 'rcTer') RUI.ter = !RUI.ter;
    else if (b.id === 'rcRest') RUI.rest = !RUI.rest;
    else if (b.id === 'rcShowPrompt') RUI.prompt = !RUI.prompt;
    else if (b.id === 'rcApply') applyPasted(RB.raw, !app.demo);
    else if (b.id === 'rcReset') resetPasted(RB.base);
    else if (b.id === 'rcCopy') {
      const vm = recoVM(C, app.M, app.S, makeInst(app.S.instrumentos), RB, { ...RUI, prompt: true }, isoToday());
      const done = (ok) => { RUI.copy = ok ? 'ok' : 'ko'; paintReco(); };
      try { navigator.clipboard.writeText(vm.prompt).then(() => done(true), () => done(false)); } catch { done(false); }
      return;
    } else return;
    paintReco();
  });
  $('#recomendacoes').addEventListener('input', (e) => { if (e.target.id === 'rcJson') RUI.json = e.target.value; });
  $('#recomendacoes').addEventListener('change', (e) => {
    if (e.target.id !== 'rcAmt') return;
    const v = typedNum(e.target.value);
    if (v !== null && v >= 0 && v <= 1000000) RUI.amount = v;
    paintReco();
  });
  const paint = () => {
    const age = $('#age');
    if (!app.M) { renderEmpty($('#resumo')); renderPosEmpty($('#posicoes')); renderRiscoEmpty($('#risco')); risco = null; renderEvoEmpty($('#evolucao')); renderPlanoEmpty($('#plano')); renderProjEmpty($('#projecao')); renderFiscEmpty($('#fiscalidade')); renderCalEmpty($('#calendario')); renderRecoEmpty($('#recomendacoes')); paintHist(); age.hidden = true; total(null, gone); return; }
    const inst = makeInst(app.S.instrumentos);
    C = calc(app.M, inst);
    const vm = resumoVM(C, app.M, app.S, inst, isoToday());
    renderResumo($('#resumo'), vm);
    renderPos($('#posicoes'), posVM(C, app.M, app.S, inst));
    if (risco) risco.refresh(); else { risco = mountRisco($('#risco'), (crash) => riscoVM(C, app.S, crash), () => { const h = hist(); return h ? h.risco : ''; }); risco.onMove(paintHist); }
    renderEvo($('#evolucao'), evoVM(app.M, C, inst));
    paintPlano();
    paintHist();
    paintProj();
    paintFisc();
    renderCal($('#calendario'), calVM(C, app.M, app.S, makeInst(app.S.instrumentos)));
    paintReco();
    age.textContent = vm.idadeLab;
    age.className = 'pill ' + vm.idadeTone;
    age.hidden = false;
    total(vm.total, gone);
  };
  // Once the visitor of the demo brings their own file or choices, the page no longer shows invented numbers only.
  const changed = () => { if (demo) { $('#demoNote').title = 'Na demonstração, o que mudas em Dados vale só para esta visita'; $('#demoNote .long').textContent = 'Demonstração: nada fica guardado'; $('#demoNote .short').textContent = 'Nada fica guardado'; } };

  Object.assign(app, {
    setData(M) { app.M = M; app.invented = false; changed(); const ok = demo || saveData(M); paint(); return ok; },
    setSettings(S) {
      const problems = check(S);
      if (problems.length) return problems;
      if (!demo) { const e = saveSettings(S); if (e.length) return e; app.hasSettings = true; }
      app.S = S; changed(); paint(); return [];
    },
    clearData() { clearData(); app.M = null; paint(); },
    clearSettings() { clearSettings(); app.S = {}; app.hasSettings = false; paint(); },
    refInfo() { return { ...ref, kept: !demo && !!loadRef() }; },
    // data: the parts read by refdata.readRef. Returns false when this browser would not keep them.
    setRef(data) {
      const ok = demo || saveRef(data);
      if (data.historico) useHist(data.historico, 'navegador');
      if (data.reco) { useReco(data.reco, 'navegador'); RUI.ds = null; }
      paint();
      return ok;
    },
    clearRef() {
      clearRef();
      if (ref.hist === 'navegador') { D = null; Dstate = 'missing'; ref.hist = null; }
      if (ref.reco === 'navegador') { RB = { raw: null, base: null, fonte: '' }; ref.reco = null; }
      paint();
    },
  });
  paint();
  mountDados($('#dados'), app);
}

enter((gone, demo) => {
  document.body.classList.toggle('demo', demo);
  $('#demoNote').hidden = !demo;
  tabs();
  tips();
  start(gone, demo);
  $('#leaveBtn').addEventListener('click', leave);
  $('#csvBtn').addEventListener('click', () => { $('#tab-dados').click(); $('#dados [data-act="pick"]').focus(); });
});
