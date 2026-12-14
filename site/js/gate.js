// The splash, shown on every load, and the login screen that is part of it (as in Field, Bici and Eco Viewer).
// The login keeps passers-by out, and nothing more: this code is public and runs in the visitor's browser, so it can
// be bypassed. No portfolio sits behind it: the page ships an invented one, and real numbers enter only through the
// CSV import and stay in this browser.
import { LOGIN } from './config.js';
import { digest } from './login.js';

const KEY = 'money.login';
const SPLASH = 2100; // ms on screen for who is already in: the drawing in app.css takes about as long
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

// The word under the name turns while the splash shows (.at-turn in app.css), unless motion is reduced.
const TURN = 2600; // ms per word
function turnWords() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const box of document.querySelectorAll('#gate .at-turn')) {
    const words = [...box.children];
    let at = 0;
    const timer = setInterval(() => {
      if ($('#gate').hidden) return clearInterval(timer);
      box.classList.add('turned');
      words[at].className = 'off';
      at = (at + 1) % words.length;
      words[at].className = 'on';
    }, TURN);
  }
}

// Runs start(gone, demo) once the visitor is in. The page starts behind the splash, so the splash delays nothing;
// "gone" is for what must wait for it. The browser remembers the hash, so new credentials ask everyone again. "demo"
// is true for who came in through "Vê a demonstração": nothing is remembered, and a reload asks again.
export function enter(start) {
  const open = (ms, demo = false) => {
    document.body.classList.remove('locked');
    const gone = clear(ms);
    start(gone, demo);
    return gone;
  };
  turnWords();
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage blocked: asks on every visit */ }
  if (saved === LOGIN.hash) {
    const painted = performance.getEntriesByType('paint')[0]?.startTime ?? performance.now(); // a slow download counts as splash
    open(Math.max(0, painted + SPLASH - performance.now()));
    return;
  }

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
        try { localStorage.setItem(KEY, LOGIN.hash); } catch { /* storage blocked */ }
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
  try { localStorage.removeItem(KEY); } catch { /* nothing was saved */ }
  location.reload();
}
