// The page behind the splash: the rail with the total and the menu, and the 15 pages. Who comes in through the demo
// sees the fictional portfolio; who comes in with the login sees what they imported, with their own settings, both from
// this browser.
import { enter, leave, moveLogin, watchIdle, serverKey } from './gate.js';
import { mountMais, abre, comFoco } from './mais.js';
import { calc, fmt, isoToday } from './engine.js';
import { makeInst as instDe } from './inst.js';
import { demoModel } from './demo.js';
import { demoAcoes, APPLE } from './demo-acoes.js';
import { taxasDe } from './residencia.js';
import { load as loadSettings, save as saveSettings, clear as clearSettings, check, segueBce, MAX_PONTUAIS } from './settings.js';
import { loadData, saveData, clearData } from './store.js';
import { resumoVM, renderResumo, renderEmpty, copiaNote, mesNote } from './resumo.js';
import { askToKeep, backupDue } from './keep.js';
import { tips } from './tip.js';
import { mountDados } from './dados.js';
import { posVM, renderPos, renderPosEmpty } from './posicoes.js';
import { riscoVM, mountRisco, renderRiscoEmpty, CRASH0 } from './risco.js';
import { evoVM, renderEvo, renderEvoEmpty } from './evolucao.js';
import { planoVM, renderPlano, renderPlanoEmpty } from './plano.js';
import { projVM, renderProj, renderProjEmpty, UI as PUI, resetUI as resetProj, withRates } from './projecao.js';
import { metaVM, renderMeta, lerMeta, UI as GUI, resetUI as resetMeta } from './meta.js';
import { typedNum } from './csv.js';
import { fiscVM, renderFisc, renderFiscEmpty, UI as FUI } from './fiscalidade.js';
import { calVM, renderCal, renderCalEmpty } from './calendario.js';
import { eventos, paraIcs } from './ics.js';
import { loadRef, saveRef } from './refdata.js';
import { lePergunta } from './cenarios.js';
import { recoVM, renderReco, renderRecoEmpty, norm as recoNorm, UI as RUI, loadPasted, resetPasted } from './recomendacoes.js';
import { prepare, histVM, renderHist, renderHistMissing, UI as HUI } from './historico.js';
import { inWords } from './words.js';
import { loadApp, saveApp, shownTheme } from './app-settings.js';
import { mountDefinicoes } from './definicoes.js';
import { guarda, dito } from './guardar.js';
import { processa } from './processar.js';
import { mountImprimir } from './imprimir.js';
import { createMask } from './mask.js';
import { mountSetup } from './setup.js';
import { mountVisit, PRIMEIRA, STOPS } from './visita.js';
import { PRIMEIRA_DEV, STOPS_DEV, numeros } from './demo-dev.js';
import { dentroVM, renderDentro } from './dentro.js';
import { mountCalculos, PALAVRAS } from './calculos.js';
import { indiceVM, renderIndice } from './indice.js';
import { vendasIrsVM, renderVendasIrs, paraCopiar, paraCsv, UI as IUI } from './vendasirs.js';
import { pontualVM, renderPontual, UI as XUI } from './pontual.js';
import { vendaVM, renderVenda, UI as VUI } from './venda.js';
import { semVM, renderSem, renderSemEmpty, UI as SUI } from './semelhancas.js';
import { EMPTY as MKT0, loadMkt, saveMkt, clearToken, askBody, histAsk, mergeEtf, ask, askRef, applyQuotes, nextMkt, reportVM, failVM, renderReport, whenLab, whenTxt, lisbon } from './refresh.js';

const $ = (s) => document.querySelector(s);

// Navigation: one page at a time, each with its own address (#posicoes). The menu holds plain links, so the back
// button, a reload and a shared link all land on the same page. On a wide screen the menu is the rail on the left; on
// a phone it opens as a sheet from the bar on top. Every page ends with the previous and the next one. The Ficha
// Técnica also has an address for each of its sections (#calculos/risco), and a page for each topic of its
// "Informação complementar" (#fiscalidade/lotes, mais.js), which it opens: nav() gives back the function that shows the
// address, for a visit that opens on one of them before it is drawn.
function nav() {
  const links = [...document.querySelectorAll('.nl')];
  const ids = links.map((a) => a.hash.slice(1));
  const name = (id) => links[ids.indexOf(id)].firstChild.textContent;
  const menu = (open) => {
    document.body.classList.toggle('menu', open);
    $('#navBtn').setAttribute('aria-expanded', open);
    if (open) $('#rail .nl[aria-current]').focus();
  };
  const show = (moved) => {
    const [to, part] = location.hash.slice(1).split('/'), id = ids.includes(to) ? to : ids[0];
    for (const a of links) { if (a.hash === '#' + id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
    for (const p of document.querySelectorAll('.pane')) p.hidden = p.id !== id;
    const at = ids.indexOf(id);
    for (const [el, pg] of [[$('#pgPrev'), ids[at - 1]], [$('#pgNext'), ids[at + 1]]]) {
      el.hidden = !pg;
      if (pg) { el.href = '#' + pg; el.querySelector('.t').textContent = name(pg); }
    }
    $('#mNow').textContent = name(id);
    $('#skip').href = '#' + id; // past the menu to the page open: a link to it goes to its title (below)
    document.title = name(id) + ' · Folio';
    if (document.body.classList.contains('menu')) menu(false);
    if (!moved) return;
    const sec = !part ? null : id === 'calculos' ? document.getElementById('cs-' + part) : abre(id, part);
    if (sec) { sec.scrollIntoView({ block: 'start', behavior: 'auto' }); (sec.querySelector(':scope > summary') || sec).focus({ preventScroll: true }); }
    else { scrollTo(0, 0); document.getElementById(id).focus({ preventScroll: true }); } // the reader starts at the title
  };
  $('#navBtn').addEventListener('click', () => menu(!document.body.classList.contains('menu')));
  $('#navClose').addEventListener('click', () => { menu(false); $('#navBtn').focus(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu')) { menu(false); $('#navBtn').focus(); } });
  addEventListener('hashchange', () => show(true));
  // A link to the page already open changes no address: it still closes the sheet and goes back to the title.
  document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a && a.hash === location.hash) show(true); });
  show(false);
  return show;
}

// How the page behaves in this browser (app-settings.js), changed in Definições. The theme is first set by the head
// script of index.html; from here on it also follows the device when the choice is "Do sistema".
let A = loadApp();
const dark = matchMedia('(prefers-color-scheme: dark)');
const theme = () => {
  const root = document.documentElement;
  root.setAttribute('data-theme', shownTheme(A.tema, dark.matches));
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--mbar-bg').trim(); // the phone's own bar
};
theme();
dark.addEventListener('change', theme);
// Hiding the amounts and the units (mask.js), with the eye next to the total or in Definições.
const mask = createMask();
const hide = () => {
  if (A.esconder) mask.on(); else mask.off();
  const t = A.esconder ? 'Mostrar os valores' : 'Esconder os valores';
  for (const b of document.querySelectorAll('.eye')) { b.setAttribute('aria-pressed', A.esconder); b.setAttribute('aria-label', t); b.title = t; }
};

// The total counts up the first time it is seen (tabular figures keep its width still), unless motion is reduced: once
// the splash is gone, or, while the setup covers the page, as the setup closes (countUp). After a change in Dados it is
// simply written; a change during the count only moves where it ends. Under it, the same amount in words, as on a cheque.
let counted = false, target = null;
const putTotal = (v) => { $('#total').innerHTML = $('#mTotal').innerHTML = v === null ? '–' : `${fmt(v, 2)}<small>€</small>`; };
function countUp(when) {
  counted = true;
  putTotal(0);
  when.then(() => {
    const t0 = performance.now(), ms = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      putTotal(target === null ? null : target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function total(T, gone) {
  target = T;
  const said = T === null ? '' : inWords(T);
  $('#totalWords').textContent = said;
  $('#mWords').textContent = said; // on a phone the rail is a sheet: Resumo shows the total too
  if (counted || T === null || still() || document.body.classList.contains('su')) { putTotal(T); return; }
  countUp(gone);
}

// Draws one page; an error stays in it, so that the others still open. True when it was drawn.
function draw(id, fn) {
  try { fn(); return true; } catch (e) {
    console.error('Folio: ' + id, e);
    $('#' + id + ' .pb').innerHTML = '<div class="empty"><p><b>Esta página não abriu por causa de um erro.</b> As outras continuam a funcionar. Recarrega o Folio; se voltar a acontecer, ' + (id === 'dados' ? '' : 'revê o que está em <a href="#dados">Dados</a>, ou ') + 'guarda uma cópia de segurança e recomeça em <a href="#definicoes">Definições</a>.</p></div>';
    return false;
  }
}

// The pages drawn from the calculated portfolio.
const FROM_C = ['resumo', 'posicoes', 'semelhancas', 'risco', 'evolucao', 'plano', 'historico', 'projecao', 'fiscalidade', 'calendario', 'recomendacoes'];

// Only dev has the page Empresas (worker/dev.js). Its demo opens with one share and has a visit of its own (demo-dev.js); in the address,
// "?etf" opens the demo of /folio and "?acoes" one with four shares.
const pede = (k) => new URLSearchParams(location.search).has(k), soDev = () => !!$('#empresas'), demoDev = () => soDev() && !pede('etf');

// The state of the page: the portfolio (M) and the settings (S). The demo starts from the fictional ones and keeps
// every change in memory; with the login, both come from this browser and every change is saved there.
function start(gone, demo) {
  const app = { demo, sample: demo, M: null, broken: '', S: {}, hasSettings: false };
  const makeInst = (mine) => instDe(mine, (app.M || {}).classes);
  // The key to the page's server, derived at login (gate.js): prices and reference data. None in the demo.
  const key = demo ? '' : serverKey();
  // The server refused that key (401): its data are only for the logins allowed on it. Known once it answers, kept in
  // memory only; the pages then say so instead of waiting for data that will not come.
  let semAcesso = false;
  const acesso = (r) => { const was = semAcesso; if (r.status === 401) semAcesso = true; else if (r.ok) semAcesso = false; return was !== semAcesso; };
  let demoFechos = null; // the demo's fictional monthly closes, for Evolução
  if (demo) ({ model: app.M, settings: app.S, fechos: demoFechos } = demoDev() ? demoAcoes(new Date(), pede('acoes') ? undefined : [APPLE]) : demoModel());
  else { ({ M: app.M, problem: app.broken } = loadData()); const S = loadSettings(); app.S = S || {}; app.hasSettings = !!S; }

  let C = null, risco = null; // the Risco slider is drawn once and keeps its position while the data changes
  // The index series of Histórico come in a data file of their own, loaded once; an installation without it says so.
  let D = null, Dstate = 'loading';
  // Reference data from third parties (refdata.js): the files of this installation (site/data/, local only), else the
  // copy that came from the page's server and is kept in this browser (pedirRef, below). The demo has none: the server
  // gives them only to who has a login.
  let RB = { raw: null, base: null, fonte: '' };
  const ref = { hist: null, reco: null }; // where each part comes from: 'instalação' or 'navegador'
  const kept = demo ? null : loadRef();
  const useReco = (part, src) => { const r = recoNorm(part.base, null); RB = { raw: part.base, base: r.ok ? r.ds : null, fonte: part.fonte || '' }; ref.reco = src; };
  const useHist = (part, src) => { D = prepare(part); Dstate = 'ok'; ref.hist = src; };
  Promise.all([
    import('../data/reco.js').then((m) => { useReco(m, 'instalação'); }, () => { if (kept && kept.reco) useReco(kept.reco, 'navegador'); })
      .then(() => { loadPasted(RB.base, RB.raw, !app.demo); }),
    import('../data/historico.js').then((raw) => { useHist(raw, 'instalação'); }, () => { if (kept && kept.historico) useHist(kept.historico, 'navegador'); else Dstate = 'missing'; }),
  ]).then(() => { if (Dstate !== 'ok' && !demo && key) Dstate = 'pedido'; paint(); refMudou(); if (!demo) pedirRef(); });
  // The reference data changed: Dados says it (dados.js), when it is there.
  const refMudou = () => { if (dados && app.refChanged) draw('dados', app.refChanged); };
  const crashNow = () => (risco ? risco.crash() : CRASH0);
  const hist = () => {
    if (!D) return null;
    const inst = makeInst(app.S.instrumentos), crash = crashNow();
    return histVM(C, withRates(app.S, PUI), inst, D, HUI, { crash, lossE: C.AC * crash / 100, lossP: C.T ? C.AC * crash / C.T : 0, hoje: isoToday() });
  };
  // For the pages that only borrow a figure of Histórico: without it, they still draw.
  const histOr = () => { try { return hist(); } catch { return null; } };
  // Evolução still draws when the comparison cannot; the demo's prices are fictional, so it has none.
  const indiceOr = (inst) => { if (demo) return ''; try { return renderIndice(indiceVM(C, app.M, inst, D, mkt.fechos)); } catch { return ''; } };
  const paintHist = () => draw('historico', () => {
    const el = $('#historico .pb');
    if (!app.M) { renderHistMissing(el, '<b>Ainda sem dados.</b> Importa o extrato de transações da Trade Republic (CSV) na página Dados.'); return; }
    if (Dstate !== 'ok') { renderHistMissing(el, Dstate === 'loading' ? 'A carregar as séries históricas.' : Dstate === 'pedido' ? 'A pedir as séries históricas ao servidor da página.' : demo ? '<b>Na demonstração não há séries históricas.</b> O servidor da página só as dá às entradas autorizadas nele.' : semAcesso ? '<b>Esta entrada não recebe as séries históricas.</b> O servidor da página só as dá às entradas autorizadas nele.' : '<b>As séries históricas ainda não chegaram do servidor.</b> Chegam quando entras e em cada atualização.'); return; }
    const a = document.activeElement, keep = a && el.contains(a) ? (a.id ? '#' + a.id : a.dataset.prof ? `[data-prof="${a.dataset.prof}"]` : a.dataset.def ? `[data-def="${a.dataset.def}"]` : '') : '';
    renderHist(el, hist());
    if (keep && el.querySelector(keep)) el.querySelector(keep).focus();
  });
  $('#historico .pb').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prof],[data-def]');
    if (!b) return;
    if (b.dataset.prof) HUI.prof = b.dataset.prof; else HUI.def = b.dataset.def;
    paintHist();
  });
  $('#historico .pb').addEventListener('input', (e) => { if (e.target.id === 'hEq') { HUI.eq = Number(e.target.value); paintHist(); } });
  // Plano: the month of the slider and the one-off amount stay while the data change; the control in use keeps the focus
  // as the tab redraws.
  let plMes = 0;
  const paintPlano = () => draw('plano', () => {
    if (!app.M || !C) return;
    const el = $('#plano .pb'), on = document.activeElement, id = on && el.contains(on) && /^(plMes|rp)/.test(on.id) ? on.id : '', inst = makeInst(app.S.instrumentos);
    renderPlano(el, planoVM(C, app.M, app.S, inst, isoToday(), plMes), renderPontual(pontualVM(C, app.M, app.S, inst, XUI)));
    if (id && document.getElementById(id)) document.getElementById(id).focus();
  });
  $('#plano .pb').addEventListener('input', (e) => { if (e.target.id === 'plMes') { plMes = Number(e.target.value); paintPlano(); } else if (e.target.id === 'rpAmt') XUI.txt = e.target.value; });
  $('#plano .pb').addEventListener('change', (e) => { if (e.target.name === 'rpOnde') { XUI.naConta = e.target.value === 'conta'; paintPlano(); } });
  $('#plano .pb').addEventListener('submit', (e) => {
    e.preventDefault();
    processa($('#rpBtn'), 'A calcular…', () => {
      const v = typedNum(XUI.txt);
      XUI.valor = v !== null && v > 0 ? Math.round(v * 100) / 100 : null;
      paintPlano();
    });
  });
  // Recording a one-off reinforcement, or removing one, is a setting, kept with the others.
  $('#plano .pb').addEventListener('click', (e) => {
    const b = e.target.closest('#rpReg,[data-rpdel]');
    if (!b || !app.S) return;
    let L = app.S.pontuais || [];
    if (b.id === 'rpReg') {
      const vm = pontualVM(C, app.M, app.S, makeInst(app.S.instrumentos), XUI);
      if (!vm || !vm.registo || vm.registado) return;
      L = L.concat({ d: isoToday(), ...vm.registo }).slice(-MAX_PONTUAIS);
    } else L = L.filter((_, i) => i !== Number(b.dataset.rpdel));
    const S = { ...app.S, pontuais: L };
    if (!L.length) delete S.pontuais;
    if (!app.setSettings(S).length) { const h = $('#rpFeito') || $('#rpAmt'); if (h) h.focus(); }
  });
  // Projeção: the controls change the view for this visit only (projecao.js UI); the focus stays on the control.
  const paintProj = () => draw('projecao', () => {
    if (!app.M || !C) return;
    const el = $('#projecao .pb'), id = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
    renderProj(el, projVM(C, app.S, PUI, histOr()), renderMeta(metaVM(C, app.S, PUI, GUI)));
    if (id && document.getElementById(id)) document.getElementById(id).focus();
  });
  $('#projecao .pb').addEventListener('input', (e) => {
    if (e.target.id === 'pjRef') { PUI.reforco = Number(e.target.value); paintProj(); }
    if (e.target.id === 'pjAno') { PUI.ano = Number(e.target.value); paintProj(); }
    if (e.target.id === 'pjMv') GUI.v = e.target.value;
    if (e.target.id === 'pjMa') GUI.a = e.target.value;
  });
  // The goal is a setting, kept with the others (null removes it).
  const setMeta = (meta) => {
    const S = { ...app.S, meta };
    if (!meta) delete S.meta;
    const e = app.setSettings(S);
    if (e.length) { GUI.erro = e[0]; paintProj(); return; }
    resetMeta(); PUI.anos = null; PUI.ano = null; paintProj();
    const h = $(meta ? '#pjMt' : '#pjMv'); if (h) h.focus();
  };
  $('#projecao .pb').addEventListener('submit', (e) => {
    e.preventDefault();
    processa($('#pjMok'), 'A calcular…', () => {
      if (!C || !app.S) return;
      const r = lerMeta(GUI.v, GUI.a, C.ref);
      if (r.meta) setMeta(r.meta); else { GUI.erro = r.erro; paintProj(); }
    });
  });
  $('#projecao .pb').addEventListener('change', (e) => {
    const key = { pjRP: 'rP', pjRB: 'rB', pjRF: 'rF' }[e.target.id];
    if (!key) return;
    const v = typedNum(e.target.value);
    if (v !== null && v >= 0 && v <= 30) PUI[key] = v;
    paintProj();
    paintHist();
  });
  $('#projecao .pb').addEventListener('click', (e) => {
    if (e.target.id === 'pjReset' || e.target.id === 'pjRepor') processa(e.target, 'A calcular…', () => { resetProj(); paintProj(); paintHist(); if (e.target.id === 'pjRepor') $('#pjRef').focus(); });
    if (e.target.id === 'pjMd') setMeta(null);
    if (e.target.id === 'pjMe') { const m = app.S.meta; Object.assign(GUI, { edit: true, v: String(m.v), a: String(m.ano), erro: '' }); paintProj(); $('#pjMv').focus(); }
    if (e.target.id === 'pjMc') { resetMeta(); paintProj(); $('#pjMe').focus(); }
    if (e.target.dataset.pjanos) { PUI.anos = Number(e.target.dataset.pjanos); PUI.ano = null; paintProj(); }
    if (e.target.dataset.pjhoje) { PUI.hoje = e.target.dataset.pjhoje === '1'; paintProj(); }
  });
  // Fiscalidade: the moment of the simulated sale and the amount of the partial one are kept for the visit; the pressed
  // button, or the field, keeps the focus.
  const irsVM = () => vendasIrsVM(C, app.M, app.S, makeInst(app.S.instrumentos), IUI);
  const paintFisc = () => draw('fiscalidade', () => {
    if (!app.M || !C) return;
    const el = $('#fiscalidade .pb'), a = document.activeElement, on = a && el.contains(a) ? a : null;
    const keep = !on ? '' : on.dataset.tax !== undefined ? `[data-tax="${on.dataset.tax}"]` : on.dataset.irsano ? `[data-irsano="${on.dataset.irsano}"]` : on.dataset.irscopy ? `[data-irscopy="${on.dataset.irscopy}"]` : on.dataset.irscsv ? `[data-irscsv="${on.dataset.irscsv}"]` : on.id.startsWith('fv') ? '#' + on.id : '';
    renderFisc(el, fiscVM(C, app.M, app.S, FUI), renderVenda(vendaVM(C, app.S, VUI, isoToday())), renderVendasIrs(irsVM()));
    if (keep && el.querySelector(keep)) el.querySelector(keep).focus();
  });
  $('#fiscalidade .pb').addEventListener('click', (e) => { const b = e.target.closest('[data-tax]'); if (b) { FUI.tax = Number(b.dataset.tax); paintFisc(); } });
  // The lines for the IRS: the year, the copy and the file, made here and sent nowhere.
  $('#fiscalidade .pb').addEventListener('click', (e) => {
    const b = e.target.closest('[data-irsano],[data-irscopy],[data-irscsv]');
    if (!b) return;
    const say = (t, tone) => { IUI.msg = { t, tone }; paintFisc(); };
    if (b.dataset.irsano) { IUI.ano = b.dataset.irsano; IUI.msg = null; paintFisc(); return; }
    const vm = irsVM(), a = b.dataset.irscopy || b.dataset.irscsv, x = vm && vm.anexos.find((q) => q.a === a);
    if (!x) return;
    if (b.dataset.irscopy) {
      const ko = () => say('O navegador não deixou copiar. Descarrega o CSV.', 'warn');
      try { navigator.clipboard.writeText(paraCopiar(x.linhas, a)).then(() => say('Linhas do Anexo ' + a + ' copiadas: cola-as numa folha de cálculo.', 'ok'), ko); } catch { ko(); }
      return;
    }
    const name = 'folio-irs-' + vm.ano + '-anexo-' + a + '.csv';
    guarda(name, paraCsv(x.linhas, a), 'text/csv;charset=utf-8').then((como) => { const m = dito(como, name, 'Guardado'); say(m.t, m.tone); });
  });
  $('#fiscalidade .pb').addEventListener('input', (e) => { if (e.target.id === 'fvAmt') VUI.txt = e.target.value; });
  $('#fiscalidade .pb').addEventListener('submit', (e) => {
    e.preventDefault();
    processa($('#fvBtn'), 'A calcular…', () => {
      const v = typedNum(VUI.txt);
      VUI.valor = v !== null && v > 0 ? v : null;
      paintFisc();
    });
  });
  // Semelhanças: the ETF to join into and the horizon are kept for the visit; the pressed button keeps the focus.
  const paintSem = () => draw('semelhancas', () => {
    if (!app.M || !C) return;
    const el = $('#semelhancas .pb'), a = document.activeElement, on = a && el.contains(a) ? a.dataset : {};
    const keep = on.dest ? `[data-dest="${CSS.escape(on.dest)}"]` : on.anos ? `[data-anos="${CSS.escape(on.anos)}"]` : '';
    renderSem(el, semVM(C, app.M, app.S, makeInst(app.S.instrumentos), RB.base, D, SUI));
    if (keep && el.querySelector(keep)) el.querySelector(keep).focus();
  });
  $('#semelhancas .pb').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dest],[data-anos]');
    if (!b) return;
    if (b.dataset.dest) SUI.dest = b.dataset.dest; else SUI.anos = Number(b.dataset.anos);
    paintSem();
  });
  const paintReco = () => draw('recomendacoes', () => {
    if (!app.M || !C) return;
    const el = $('#recomendacoes .pb'), a = document.activeElement, keep = a && el.contains(a) && a.id ? '#' + a.id : '';
    const vm = recoVM(C, app.M, app.S, makeInst(app.S.instrumentos), RB, RUI, isoToday(), D);
    if (vm.faltaDados && semAcesso) vm.falta = 'Esta entrada não recebe a base de ETF: o servidor da página só a dá às entradas autorizadas nele.';
    renderReco(el, vm);
    if (keep && el.querySelector(keep)) el.querySelector(keep).focus();
  });
  $('#recomendacoes .pb').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'rcTer') RUI.ter = !RUI.ter;
    else if (b.id === 'rcRest') RUI.rest = !RUI.rest;
    else if (b.id === 'rcReset') { processa(b, 'A calcular…', () => { resetPasted(RB.base); paintReco(); }); return; }
    else if (b.id === 'rcSat') RUI.sat = !RUI.sat;
    else if (b.dataset.rcv) { RUI.txt = b.dataset.rcv; Object.assign(RUI, lePergunta(RUI)); }
    else if (b.dataset.rcreg) return registaCenario(b.dataset.rcreg);
    else return;
    paintReco();
  });
  // The question of the scenarios: the two amounts are read when the form is sent, as in Plano's one-off reinforcement.
  $('#recomendacoes .pb').addEventListener('input', (e) => {
    const k = { rcAmt: 'txt', rcConta: 'txtConta' }[e.target.id];
    if (k) RUI[k] = e.target.value;
  });
  $('#recomendacoes .pb').addEventListener('submit', (e) => {
    e.preventDefault();
    processa($('#rcBtn'), 'A calcular…', () => { Object.assign(RUI, lePergunta(RUI)); paintReco(); });
  });
  // Following a scenario records its buys with the one-off reinforcements (settings `pontuais`), one a month, so that
  // the plan's execution leaves them out. They are seen and removed in Plano.
  const registaCenario = (k) => {
    if (!app.S || !app.M || !C) return;
    const vm = recoVM(C, app.M, app.S, makeInst(app.S.instrumentos), RB, RUI, isoToday(), D), cen = vm.cen || {}, r = (cen.registos || []).concat((cen.mais || {}).registos || []).find((x) => x && x.k === k);
    if (!r || r.feito) return;
    const L = (app.S.pontuais || []).concat(r.lista).slice(-MAX_PONTUAIS);
    if (!app.setSettings({ ...app.S, pontuais: L }).length) { const h = $('#rcFeito-' + k); if (h) h.focus(); }
  };
  // Aprender, Descobrir, Mapa, Empresas, Radar de Fundos and Glossário, pages that only dev has (worker/dev.js puts them in): their code comes when
  // each is first opened, the accounts with the first of them that needs them, and nothing of the portfolio goes into them.
  let contas = null;
  const contasEmp = () => (contas ||= import('./empresas-dados.js').then((m) => m.abreDados({ demo, key })));
  for (const [id, traz] of [['aprender', () => import('./aprender.js').then((m) => m.mountAprender)], ['descobrir', () => import('./descobrir.js').then((m) => m.mountDescobrir)], ['mapa', () => import('./mapa.js').then((m) => m.mountMapa)], ['empresas', () => import('./empresas.js').then((m) => m.mountEmpresas)], ['radar', () => import('./radar.js').then((m) => m.mountRadar)], ['glossario', () => import('./glossario.js').then((m) => (el) => m.mountGlossario(el, PALAVRAS))]]) {
    const pane = $('#' + id);
    if (!pane) continue;
    const abrir = () => {
      if (pane.hidden) return;
      removeEventListener('hashchange', abrir);
      const dados = ['radar', 'glossario'].includes(id) ? null : contasEmp();
      traz().then((mount) => mount($(`#${id} .pb`), { demo, dados })).catch((e) => draw(id, () => { throw e; }));
    };
    addEventListener('hashchange', abrir);
    abrir();
  }
  // Calendário, in dev alone: when the companies should give their next results, once the accounts are here. Asked again each time
  // the page opens, because following a company in Empresas changes it.
  let resEmp = null;
  const paintCal = () => { if (!app.M) renderCalEmpty($('#calendario .pb'), resEmp); else if (C) draw('calendario', () => renderCal($('#calendario .pb'), calVM(C, app.M, app.S, makeInst(app.S.instrumentos)), resEmp)); };
  if ($('#empresas')) {
    const abrir = async () => {
      if ($('#calendario').hidden) return;
      const novo = await import('./resultados.js').then((m) => m.resultados(contasEmp(), isoToday(), { demo })).catch(() => null);
      if (!novo || JSON.stringify(novo) === JSON.stringify(resEmp)) return;
      const primeira = !resEmp;
      resEmp = novo;
      comFoco(paintCal);
      if (primeira && location.hash === '#calendario/resultados') { const d = abre('calendario', 'resultados'); if (d) d.scrollIntoView({ block: 'start' }); }
    };
    addEventListener('hashchange', abrir);
    abrir();
  }
  let setup = null, dados = null;
  // Dados keeps what the user is typing, so it is repainted only while out of sight: behind another page or under the
  // setup. Its own changes repaint it themselves. Otherwise its form would keep what the page had when it opened, and
  // saving it would erase what the setup kept.
  const paint = () => {
    comFoco(paint0);
    if (setup) draw('perfil', () => setup.changed());
    if (dados && ($('#dados').hidden || document.body.classList.contains('su'))) draw('dados', () => dados.sync());
  };
  const paint0 = () => {
    const age = $('#age');
    if (!app.M) { renderEmpty($('#resumo .pb'), app.broken); renderPosEmpty($('#posicoes .pb')); renderSemEmpty($('#semelhancas .pb')); renderRiscoEmpty($('#risco .pb')); risco = null; renderEvoEmpty($('#evolucao .pb')); renderPlanoEmpty($('#plano .pb')); renderProjEmpty($('#projecao .pb')); renderFiscEmpty($('#fiscalidade .pb')); renderCalEmpty($('#calendario .pb'), resEmp); renderRecoEmpty($('#recomendacoes .pb')); paintHist(); age.hidden = true; total(null, gone); updState(); return; }
    let inst, vm = null;
    C = null;
    try { inst = makeInst(app.S.instrumentos); C = calc(app.M, inst, taxasDe(app.S)); } catch (e) { for (const id of FROM_C) draw(id, () => { throw e; }); risco = null; }
    if (C) {
      // Evolução's month by month, once for the two pages; a failure there leaves the Resumo without its note only.
      let E = null;
      const evo = () => (E = E || evoVM(app.M, C, inst, mkt.fechos)), mesOr = () => { try { return evo(); } catch { return { mes: '' }; } };
      draw('resumo', () => { vm = resumoVM(C, app.M, app.S, inst, isoToday()); const e = mesOr(); if (e.mes) vm.notes.unshift(mesNote(e.mes, e.mesGanho)); const due = demo ? null : backupDue(A.copia, isoToday()); if (due !== null) vm.notes.push(copiaNote(A.copia, due)); renderResumo($('#resumo .pb'), vm); });
      draw('posicoes', () => renderPos($('#posicoes .pb'), posVM(C, app.M, app.S, inst), demoDev() ? renderDentro(dentroVM(C, app.M, inst, RB.base)) : ''));
      paintSem();
      if (!draw('risco', () => { if (risco) risco.refresh(); else { risco = mountRisco($('#risco .pb'), (crash) => riscoVM(C, app.S, crash), () => { const h = histOr(); return h ? h.risco : ''; }); risco.onMove(paintHist); } })) risco = null;
      draw('evolucao', () => renderEvo($('#evolucao .pb'), evo(), indiceOr(inst)));
      paintPlano();
      paintHist();
      paintProj();
      paintFisc();
      paintCal();
      paintReco();
    }
    if (vm) { age.textContent = vm.idadeLab; age.className = 'age ' + vm.idadeTone; }
    age.hidden = !vm;
    total(vm ? vm.total : C ? C.T : null, gone);
    updState();
  };
  // The refresh (refresh.js): the icon beside the eye and in the phone bar asks the page's own Worker for
  // today's prices and the ECB rate; the report shows at the top of the page shown until it is closed. Not in the demo,
  // whose prices are fictional.
  let mkt = demo ? { ...MKT0, fechos: demoFechos } : loadMkt(localStorage);
  if (!demo) clearToken(localStorage); // the refresh code typed before the login became the key
  let busy = false;
  const rep = document.createElement('section');
  rep.className = 'rep';
  rep.setAttribute('role', 'status');
  rep.setAttribute('aria-label', 'Resultado da atualização');
  rep.hidden = true;
  const placeRep = () => { const p = $('.pane:not([hidden])'); if (p && rep.parentNode !== p) p.querySelector('.phead').after(rep); };
  addEventListener('hashchange', placeRep);
  const shownBtn = () => [$('#updBtn'), $('#mUpd')].find((b) => b.offsetParent) || $('#updBtn');
  rep.addEventListener('click', (e) => { if (e.target.closest('[data-act="repClose"]')) { rep.hidden = true; shownBtn().focus(); } });
  function updState() {
    // No line under the total (the menu must fit a laptop): the state is in the button's name and tip.
    const t = busy ? 'A atualizar os preços…' : 'Atualizar os preços. ' + whenLab({ demo, key, mkt, now: Date.now(), semAcesso });
    for (const b of [$('#updBtn'), $('#mUpd')]) {
      b.hidden = !app.M;
      b.disabled = demo || busy;
      b.setAttribute('aria-busy', String(busy));
      b.title = t;
      b.setAttribute('aria-label', t);
    }
  }
  const showReport = (vm) => { rep.innerHTML = renderReport(vm); rep.hidden = false; placeRep(); };
  // The reference data from the server (refresh.js askRef): after the login and with each refresh, saying which
  // versions this browser keeps, so that only what is newer comes. A part this installation has in its files is not
  // asked. The month's returns and risk of the ETF base are merged here (mergeEtf). Returns what the report shows
  // (refRows).
  async function pedirRef() {
    if (demo || !key) return null;
    const inst = { hist: ref.hist === 'instalação', reco: ref.reco === 'instalação' };
    if (inst.hist && inst.reco) return { ok: true, hist: { inst: true }, reco: { inst: true } };
    const v = (loadRef() || {}).versoes || {};
    const r = await askRef({ etf: inst.reco ? null : v.etf, hist: inst.hist ? null : v.hist }, key);
    const mudou = acesso(r);
    const out = { ok: r.ok, status: r.status, hist: inst.hist ? { inst: true } : null, reco: inst.reco ? { inst: true } : null };
    const save = { versoes: {}, recebido: {} }, hoje = isoToday();
    if (r.ok) {
      const a = r.ans;
      if (!inst.hist && a.hist) {
        if (a.hist.dados) { save.historico = a.hist.dados; save.versoes.hist = a.hist.versao; save.recebido.hist = hoje; }
        out.hist = { ate: a.hist.ate, hicpAte: a.hist.hicpAte };
      }
      if (!inst.reco && a.etf) {
        let raw = a.etf.base || RB.raw;
        const fonte = a.etf.base ? a.etf.fonte || '' : RB.fonte, mg = raw ? mergeEtf(raw, a.etf.mes) : null;
        if (mg) raw = mg.base;
        if (raw && (a.etf.base || mg)) { save.reco = { base: raw, fonte }; save.versoes.etf = a.etf.pub; save.recebido.etf = hoje; }
        out.reco = raw && Array.isArray(raw.etfs) ? { n: raw.etfs.length, ref: raw.data_ref, mes: a.etf.mes, mg } : null;
      }
    }
    let kept = true;
    if (save.historico || save.reco) kept = app.setRef(save);
    if (out.reco && !out.reco.inst) out.reco.kept = kept;
    if (Dstate === 'pedido' || mudou) { if (Dstate === 'pedido') Dstate = 'missing'; paint(); }
    if (mudou) defs.paint();
    refMudou();
    return out;
  }
  // calado: the refresh the setup starts once a CSV is in, so that the first visit shows today's total. It draws no
  // report; the age of the prices beside the total says how it went. A refresh under way is joined, never repeated.
  let running = null;
  function doRefresh({ calado = false } = {}) {
    if (running) return running;
    if (demo || !app.M) return null;
    running = refreshNow(calado).finally(() => { running = null; });
    return running;
  }
  async function refreshNow(calado) {
    const showRep = calado ? () => {} : showReport;
    const h = lisbon(Date.now() / 1000).h;
    if (!key) { showRep(failVM({ noKey: true }, h)); return null; }
    const inst = makeInst(app.S.instrumentos), before = app.M, C0 = calc(before, inst, taxasDe(app.S)), isins = C0.pos.map((p) => p.isin);
    // The monthly closes Evolução still needs, about a year back: asked in the same call.
    const hist = histAsk(C0.tx, mkt, isoToday());
    busy = true;
    updState();
    const r = await ask(askBody(isins, mkt, hist), key);
    if (!r.ok) { const mudou = acesso(r); busy = false; if (mudou) paint(); updState(); showRep(failVM(r, h)); if (mudou) refMudou(); defs.paint(); return r; }
    const out = applyQuotes(app.M, r.ans, isins);
    mkt = nextMkt(mkt, r.ans, new Date().toISOString(), isoToday());
    saveMkt(mkt, localStorage);
    if (Object.values(out.res).some((x) => x.ok)) app.setData(out.M); else paint();
    const refe = await pedirRef();
    busy = false;
    updState();
    // An account that follows the ECB takes the rate it brought (settings.js segueBce).
    const co = app.S.conta || {}, nS = segueBce(app.S, r.ans.bce);
    if (nS) app.setSettings(nS);
    showRep(reportVM({ isins, res: out.res, ans: r.ans, tk: (i) => inst(i, (before.nomes || {})[i]).tk, acao: (i) => !!inst(i, (before.nomes || {})[i]).acao, old: (i) => (before.precos || {})[i], conta: typeof co.bruta === 'number' ? co.bruta : undefined, segue: co.bce === true, ref: before.ref, refe, today: isoToday(), h, hist }));
    if (dados) draw('dados', () => dados.refresh());
    defs.paint();
    return r;
  }
  for (const b of [$('#updBtn'), $('#mUpd')]) b.addEventListener('click', () => doRefresh());

  // Once the visitor of the demo brings their own file or choices, the page no longer shows fictional numbers only.
  const changed = () => { if (demo) { $('#demoNote').title = 'Na demonstração, o que mudas em Dados vale só para esta visita'; $('#demoNote .long').textContent = 'Demonstração: nada fica guardado'; $('#demoNote .short').textContent = 'Nada fica guardado'; } };

  // Calendário: confirming a point (or undoing it) is a setting, kept with the others.
  $('#calendario .pb').addEventListener('click', (e) => {
    const k = e.target.closest('[data-ics]');
    if (k && app.M) { // the dates as a file, for the user's own calendar
      const inst = makeInst(app.S.instrumentos), C = calc(app.M, inst, taxasDe(app.S)), ev = eventos(C, app.S, calVM(C, app.M, app.S, inst).irs, isoToday());
      const name = demo ? 'folio-demonstracao.ics' : 'folio-calendario.ics';
      guarda(name, paraIcs(ev, new Date()), 'text/calendar;charset=utf-8').then((como) => {
        const m = dito(como, name, ev.length + (ev.length === 1 ? ' data guardada' : ' datas guardadas'));
        $('#calendario .ics [role="status"]').innerHTML = `<p class="hmsg ${m.tone}">${m.t}${demo ? ' São da demonstração, não tuas.' : ''}</p>`;
      });
      return;
    }
    const b = e.target.closest('[data-conf],[data-unconf]');
    if (!b || !app.S) return;
    const conf = { ...(app.S.confirmados || {}) };
    if (b.dataset.conf) conf[b.dataset.conf] = isoToday(); else delete conf[b.dataset.unconf];
    const S = { ...app.S, confirmados: conf };
    if (!Object.keys(conf).length) delete S.confirmados;
    if (!app.setSettings(S).length) { const h = $('#cConf') || $('#calendario-confirmados summary'); if (h) h.focus(); }
  });

  Object.assign(app, {
    setData(M) {
      // A new import (its own csv, not a change of prices): the moment to ask the browser to keep the data.
      if (!demo && M.csv && M.csv !== (app.M || {}).csv) askToKeep().then(() => defs.paint());
      app.M = M; app.broken = ''; app.sample = false; changed(); const ok = demo || saveData(M); paint(); return ok;
    },
    setSettings(S) {
      const problems = check(S);
      if (problems.length) return problems;
      if (!demo) { const e = saveSettings(S); if (e.length) return e; app.hasSettings = true; }
      app.S = S; changed(); paint(); return [];
    },
    clearData() { clearData(); app.M = null; app.broken = ''; paint(); },
    clearSettings() { clearSettings(); app.S = {}; app.hasSettings = false; paint(); },
    refInfo() {
      const k = demo ? null : loadRef();
      return { ...ref, kept: !!k, recebido: (k && k.recebido) || {}, D, semAcesso, reco: RB.raw && Array.isArray(RB.raw.etfs) ? { n: RB.raw.etfs.length, ref: RB.raw.data_ref } : null };
    },
    // data: the parts read by refdata.readRef. Returns false when this browser would not keep them.
    setRef(data) {
      const ok = demo || saveRef(data);
      if (data.historico) useHist(data.historico, 'navegador');
      if (data.reco) { useReco(data.reco, 'navegador'); RUI.ds = null; }
      paint();
      return ok;
    },
    refresh: doRefresh,
    // The setup closing: the total it covered counts up as the page shows (see total).
    contar() { if (!counted && target !== null && !still()) countUp(Promise.resolve()); },
    mkt: () => mkt,
    // The ECB rate alone, for the setup's question on the account: no ETF is asked, so EODHD is not called. A refresh
    // under way (the one the setup started) brings it: it is awaited, not asked twice.
    async bce() {
      if (running) await running.catch(() => null);
      if (mkt.bce) return mkt.bce;
      if (demo || !key || semAcesso) return null;
      const r = await ask({ isins: [], tickers: {} }, key);
      if (!r.ok || !r.ans.bce) return null;
      mkt = { ...mkt, bce: r.ans.bce };
      saveMkt(mkt, localStorage);
      return mkt.bce;
    },
  });
  // Definições is mounted before any page is drawn: whatever happens to the others, the backup and "Apagar tudo" are
  // there. Every change applies at once and is kept in this browser; in the demo, for the visit only.
  const setApp = (patch) => {
    A = { ...A, ...patch };
    theme();
    hide();
    if (demo) return true;
    const ok = saveApp(A);
    if ('login' in patch) moveLogin(A.login);
    if ('copia' in patch) paint(); // the reminder in Resumo
    return ok;
  };
  // The state of the refresh, for Definições.
  const code = {
    has: () => !!key,
    sem: () => semAcesso,
    last() { if (!mkt.ultima) return 'nunca neste navegador'; const u = lisbon(Date.parse(mkt.ultima) / 1000); return whenTxt(u.d, u.h, isoToday()); },
  };
  // The first visit of a login (visita.js): it opens when the setup that opened by itself closes, and Definições shows
  // it again. The demo has its own, mounted in enter().
  if (!demo) { const first = mountVisit({ stops: soDev() ? PRIMEIRA_DEV : PRIMEIRA, empty: () => !app.M }); app.firstVisit = () => first.start(); }
  const defs = mountDefinicoes($('#definicoes .pb'), { demo, app: () => A, set: setApp, code, visita: app.firstVisit });
  for (const b of document.querySelectorAll('.eye')) b.addEventListener('click', () => { setApp({ esconder: !A.esconder }); defs.paint(); });
  paint();
  draw('dados', () => { dados = mountDados($('#dados .pb'), app); });
  draw('calculos', () => mountCalculos($('#calculos .pb'))); // the same for everyone: worked examples from the demo, never the user's data
  app.gone = gone; app.C = () => (app.M ? calc(app.M, makeInst(app.S.instrumentos), taxasDe(app.S)) : null);
  draw('perfil', () => { setup = mountSetup($('#setup'), $('#perfil .pb'), app); });
  mountImprimir({ escondido: () => A.esconder, nota: () => (!demo ? '' : app.sample ? 'Demonstração com dados fictícios' : 'Demonstração') });
  // The figures in the card of dev's visit.
  app.numeros = (page) => (C ? numeros(page, { C, M: app.M, S: app.S, inst: makeInst(app.S.instrumentos), base: RB.base, crash: crashNow(), ui: PUI, fechos: mkt.fechos, mapa: async () => { const D = await contasEmp(); return D && (await import('./mapa.js')).contasNoEcra(D.B); } }) : []);
  hide();
  if (!demo) watchIdle(() => A);
  return app;
}

enter((gone, demo) => {
  document.body.classList.toggle('demo', demo);
  $('#demoNote').hidden = !demo;
  mountMais();
  const show = nav();
  tips();
  const app = start(gone, demo);
  if (location.hash.includes('/')) show(true); // the sections and topics are drawn only now
  $('#leaveBtn').addEventListener('click', () => { if (!app.unsaved || !app.unsaved() || confirm('Tens preferências por guardar em Dados. Sair sem as guardar?')) leave(); });
  // The demo opens with the guided visit (visita.js), once the splash is gone; the rail can show it again.
  if (demo) {
    const visit = mountVisit(demoDev() ? { stops: STOPS_DEV, leave, numeros: app.numeros, importar: () => $('#csvBtn').click() } : { stops: STOPS, leave });
    $('#leaveBtn').textContent = 'Sair da demonstração';
    const again = Object.assign(document.createElement('button'), { className: 'textbtn', type: 'button', id: 'visitAgain', textContent: 'Rever a visita' });
    again.addEventListener('click', () => { if (document.body.classList.contains('menu')) $('#navClose').click(); visit.start(); });
    $('#csvBtn').after(again);
    gone.then(() => visit.start());
  }
  // The CSV button opens Dados and puts the focus on its file button. The page shows on the hashchange, in nav(),
  // whose listener comes first.
  $('#csvBtn').addEventListener('click', () => {
    const pick = () => $('#dados [data-act="pick"]').focus();
    if (location.hash === '#dados') { pick(); return; }
    addEventListener('hashchange', pick, { once: true });
    location.hash = '#dados';
  });
});
