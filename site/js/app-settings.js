// How the page behaves in this browser: the theme, hiding the amounts, when the login is asked again and the date of
// the last backup. Kept apart from the investment preferences (settings.js) because the theme and the login are read
// before anyone is in. In the demo every change lasts for the visit only.
//
// App settings, version 1:
//   tema:     'claro' | 'escuro' | 'sistema'
//   esconder: true hides the amounts in euros and the units (mask.js)
//   login:    'sempre' (remembered in this browser) | 'visita' (asked on every visit) | 'tempo' (asked after `minutos`
//             without use)
//   minutos:  5, 15, 30 or 60
//   copia:    YYYY-MM-DD of the last backup saved from this page, or null
// The theme is also read by the small script in the head of index.html, before the page shows: keep the key and the
// field in step with it.

export const APP_KEY = 'money.app.v1';
export const TEMAS = ['claro', 'escuro', 'sistema'];
export const LOGINS = ['sempre', 'visita', 'tempo'];
export const MINUTOS = [5, 15, 30, 60];
// The defaults keep the page as it was before these settings existed: light, amounts shown, the login remembered.
export const DEFAULT = Object.freeze({ tema: 'claro', esconder: false, login: 'sempre', minutos: 15, copia: null });

const iso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// Problems in words; an empty list means the settings can be used.
export function checkApp(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return ['As definições da página não são válidas.'];
  const out = [];
  if (!TEMAS.includes(a.tema)) out.push('Definições: o tema tem de ser claro, escuro ou do sistema.');
  if (typeof a.esconder !== 'boolean') out.push('Definições: esconder os valores tem de ser sim ou não.');
  if (!LOGINS.includes(a.login)) out.push('Definições: o modo do login não é válido.');
  if (!MINUTOS.includes(a.minutos)) out.push('Definições: os minutos do bloqueio têm de ser 5, 15, 30 ou 60.');
  if (a.copia !== null && !iso(a.copia)) out.push('Definições: a data da última cópia não é válida.');
  return out;
}

// What this browser keeps, over the defaults; a broken or older copy gives the defaults.
export function loadApp() {
  try {
    const a = JSON.parse(localStorage.getItem(APP_KEY) || 'null');
    if (!a || a.v !== 1) return { ...DEFAULT };
    const m = { ...DEFAULT, ...a };
    delete m.v;
    return checkApp(m).length ? { ...DEFAULT } : m;
  } catch { return { ...DEFAULT }; }
}

// True when the browser kept it.
export function saveApp(a) {
  if (checkApp(a).length) return false;
  try { localStorage.setItem(APP_KEY, JSON.stringify({ v: 1, ...a })); return true; } catch { return false; }
}

// The theme that shows: 'dark' or 'light'. "sistema" follows the device (dark: its prefers-color-scheme).
export const shownTheme = (tema, dark) => (tema === 'escuro' || (tema === 'sistema' && dark) ? 'dark' : 'light');
