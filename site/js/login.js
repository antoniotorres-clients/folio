// The check behind the login screen, kept apart from the DOM so that tools/login-hash.mjs and the tests can use it.
// A salted PBKDF2 hash: only the hashes and the salt are published (config.js), never the users or the passwords.

export const ROUNDS = 1_000_000; // slow on purpose: the result is public, and each guess should cost something

// User names ignore case and outer spaces, because phones add both.
export async function digest(user, password, salt) {
  const bytes = (text) => new TextEncoder().encode(text);
  const key = await crypto.subtle.importKey('raw', bytes(`${user.trim().toLowerCase()}\n${password}`), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: ROUNDS }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The key that opens the page's own server (worker/site.js, secret FOLIO_ACESSOS) to who has a login: the prices of the
// day and the reference data of Histórico and Recomendações. Derived at login from the same user and password and
// kept beside the login, never in the backup. Cheap on purpose: the slow public hash above already decides how hard a
// password is to guess. 64 hexadecimal characters.
export async function accessKey(user, password) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`folio-acesso\n${user.trim().toLowerCase()}\n${password}`));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export const keyOk = (k) => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);

// Whether who came in before is still in, by the mode chosen in Definições (app-settings.js): 'sempre' and 'visita'
// only need the hash kept (in this browser, or in this tab) to be one of the logins' hashes; 'tempo' also needs the
// last use (ms) to be no older than the minutes chosen.
export function stillIn(mode, minutos, saved, hashes, seen, now) {
  if (!saved || !hashes.includes(saved)) return false;
  if (mode !== 'tempo') return true;
  return Number.isFinite(seen) && seen > 0 && now - seen <= minutos * 60000;
}
