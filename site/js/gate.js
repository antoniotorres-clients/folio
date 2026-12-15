// The splash, shown on every load, and the login screen that is part of it.
// The login keeps passers-by out, and nothing more: this code is public and runs in the visitor's browser, so it can
// be bypassed. No portfolio sits behind it: the page ships an invented one, and real numbers enter only through the
// CSV import and stay in this browser.
import { LOGIN } from './config.js';
import { digest, stillIn } from './login.js';
import { loadApp } from './app-settings.js';

const KEY = 'money.login';
const SEEN = 'money.seen'; // the last use, for the mode that locks after some minutes without use
const IDLE_CHECK = 15000; // ms between two looks at the time without use
const SEEN_EVERY = 20000; // ms: a use is written at most this often
// Where the login is kept, by the mode chosen in Definições: this tab only ("Pedir em cada visita") or this browser.
const store = (mode) => (mode === 'visita' ? sessionStorage : localStorage);
function forget() {
  for (const s of [() => localStorage, () => sessionStorage]) try { s().removeItem(KEY); } catch { /* nothing kept */ }
  try { localStorage.removeItem(SEEN); } catch { /* nothing kept */ }
}
function keep(mode) {
  forget();
  try {
    store(mode).setItem(KEY, LOGIN.hash);
    if (mode === 'tempo') localStorage.setItem(SEEN, String(Date.now()));
  } catch { /* storage blocked: asks on every visit */ }
}
const SPLASH = 2100; // ms on screen for who is already in: the name and its rule arrive in about half (app.css)
const FADE = 450; // as .gate in app.css
const $ = (s) => document.querySelector(s);

// Takes the splash away after some time, or at once on a click or key. Resolves when it is gone.
function clear(ms) {
  return new Promise((gone) => {
    const out = () => {
      clearTimeout(timer);
      removeEventListener('keydown', out);
      $('#gate').classList.add('out');
      setTimeout(() => { $('#gate').hidden = true; gone(); }, FADE);
    };
    const timer = setTimeout(out, ms);
    addEventListener('keydown', out);
    $('#gate').addEventListener('click', out, { once: true });
  });
}

// Runs start(gone, demo) once the visitor is in. The page starts behind the splash, so the splash delays nothing;
// "gone" is for what must wait for it. The browser remembers the hash, so new credentials ask everyone again; where and
// for how long follows the mode chosen in Definições. "demo" is true for who came in through "Vê a demonstração":
// nothing is remembered, and a reload asks again.
export function enter(start) {
  const open = (ms, demo = false) => {
    document.body.classList.remove('locked');
    const gone = clear(ms);
    start(gone, demo);
    return gone;
  };
  const A = loadApp();
  let saved = null, seen = 0;
  try { saved = store(A.login).getItem(KEY); seen = Number(localStorage.getItem(SEEN)); } catch { /* storage blocked: asks on every visit */ }
  if (stillIn(A.login, A.minutos, saved, LOGIN.hash, seen, Date.now())) {
    const painted = performance.getEntriesByType('paint')[0]?.startTime ?? performance.now(); // a slow download counts as splash
    open(Math.max(0, painted + SPLASH - performance.now()));
    return;
  }
  forget(); // a login kept elsewhere by another mode, or one whose time ran out

  const error = $('#gateError');
  $('#gateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = $('#gateBtn');
    if (button.disabled) return;
    button.disabled = true;
    error.hidden = true;
    try {
      if (await digest($('#gateUser').value, $('#gatePass').value, LOGIN.salt) === LOGIN.hash) {
        $('#gatePass').value = '';
        keep(A.login);
        open(0);
        return;
      }
      error.textContent = 'Utilizador ou palavra-passe errados.';
    } catch {
      error.textContent = 'Este navegador não conseguiu verificar o login. Experimenta atualizá-lo ou usar outro.';
    }
    error.hidden = false;
    button.disabled = false;
    $('#gatePass').select();
  });
  $('#gateDemo').addEventListener('click', (e) => {
    e.stopPropagation(); // a click on the splash closes it
    if ($('#gateBtn').disabled) return;
    $('#gateBtn').disabled = true;
    open(0, true);
  });
  $('#gate').classList.add('ask');
  $('#gateUser').focus();
}

// Only the login is forgotten: the imported portfolio stays in this browser until it is removed in Dados.
export function leave() {
  forget();
  location.reload();
}

// A new mode chosen in Definições, by who is in: the login moves to where that mode keeps it.
export function moveLogin(mode) { keep(mode); }

// For the mode that locks after some minutes without use: every use is written down (in this browser, so a use in
// another tab counts), and once the time is up the page goes back to the login. app() gives the current choice, so a
// change in Definições applies at once.
export function watchIdle(app) {
  let wrote = 0;
  const used = () => {
    if (app().login !== 'tempo' || Date.now() - wrote < SEEN_EVERY) return;
    wrote = Date.now();
    try { localStorage.setItem(SEEN, String(wrote)); } catch { /* storage blocked */ }
  };
  const look = () => {
    const a = app();
    if (a.login !== 'tempo') return;
    let seen = 0;
    try { seen = Number(localStorage.getItem(SEEN)); } catch { /* storage blocked */ }
    if (!stillIn('tempo', a.minutos, LOGIN.hash, LOGIN.hash, seen, Date.now())) leave();
  };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, used, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  setInterval(look, IDLE_CHECK);
}
