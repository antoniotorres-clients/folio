// The page behind the splash: the header and the 11 tabs. Who comes in through the demo sees the invented portfolio;
// who comes in with the login sees what they imported, with their own settings, both from this browser.
import { enter, leave } from './gate.js';
import { calc, fmt, isoToday } from './engine.js';
import { makeInst } from './inst.js';
import { demoModel } from './demo.js';
import { load as loadSettings } from './settings.js';
import { loadData } from './store.js';
import { resumoVM, renderResumo, renderEmpty } from './resumo.js';
import { tips } from './tip.js';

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

// The total counts up once the splash is gone (tabular figures keep its width still), unless motion is reduced.
function total(T, gone) {
  const fig = $('#total');
  const put = (v) => { fig.innerHTML = `${fmt(v, 2)}<small>€</small>`; };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { put(T); return; }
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

function show(gone, demo) {
  let M, S;
  if (demo) ({ model: M, settings: S } = demoModel());
  else { M = loadData(); S = loadSettings() || {}; }
  if (!M) { renderEmpty($('#resumo')); return; }
  const inst = makeInst(S.instrumentos);
  const vm = resumoVM(calc(M, inst), M, S, inst, isoToday());
  renderResumo($('#resumo'), vm);
  const age = $('#age');
  age.textContent = vm.idadeLab;
  age.className = 'pill ' + vm.idadeTone;
  age.hidden = false;
  total(vm.total, gone);
}

enter((gone, demo) => {
  document.body.classList.toggle('demo', demo);
  $('#demoNote').hidden = !demo;
  tabs();
  tips();
  show(gone, demo);
  $('#leaveBtn').addEventListener('click', leave);
  $('#csvBtn').addEventListener('click', () => { location.hash = '#dados'; });
});
