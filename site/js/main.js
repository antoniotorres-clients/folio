// The page behind the splash: the header and the 11 tabs. The tabs are still empty; each one gets the artifact's
// content and calculations in its own step.
import { enter, leave } from './gate.js';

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

enter((gone, demo) => {
  document.body.classList.toggle('demo', demo);
  $('#demoNote').hidden = !demo;
  tabs();
  $('#leaveBtn').addEventListener('click', leave);
});
