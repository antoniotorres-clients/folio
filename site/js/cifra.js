// The backup protected with a passphrase (Definições): the same file as backup.js makes, encrypted in this browser with
// WebCrypto. AES-GCM with a key derived from the passphrase; the salt and the IV are new in each file. In sight stay
// only the type and what is needed to derive the key again. The passphrase is never kept: without it nobody opens the
// file. A file made here must open in every later version of the page.
import { MAX_FILE } from './backup.js';

export const TIPO_CIFRADA = 'folio-copia-cifrada';
export const MIN_FRASE = 12;
export const ROUNDS = 1_000_000; // slow on purpose: whoever has the file can guess for as long as they want
export const MAX_CIFRADA = Math.ceil((MAX_FILE * 4) / 3) + 1000; // the same limit, in base64
// The rounds accepted from a file: fewer would be no protection, and many more would hold the browser.
const ROUNDS_OK = [100_000, 10_000_000];

const enc = (t) => new TextEncoder().encode(t);
// The same letters on every system: accents are typed as one or two characters, and phones add a space at the end.
const norm = (frase) => String(frase ?? '').normalize('NFC').trim();

function toB64(u) {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(t) {
  if (typeof t !== 'string') return null;
  try { return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); } catch { return null; }
}
async function keyOf(frase, sal, voltas, use) {
  const k = await crypto.subtle.importKey('raw', enc(norm(frase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltas }, k, { name: 'AES-GCM', length: 256 }, false, [use]);
}

// What is wrong with a new passphrase, typed twice: { t, campo: 'a' or 'b' }, or null when it can be used.
export function checkFrase(a, b) {
  if ([...norm(a)].length < MIN_FRASE) return { t: `A frase-passe precisa de pelo menos ${MIN_FRASE} caracteres.`, campo: 'a' };
  if (norm(a) !== norm(b)) return { t: 'As duas frases-passe não são iguais.', campo: 'b' };
  return null;
}

// The text of the encrypted file.
export async function encrypt(text, frase) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(frase, sal, ROUNDS, 'encrypt'), enc(text));
  return JSON.stringify({ v: 1, tipo: TIPO_CIFRADA, voltas: ROUNDS, sal: toB64(sal), iv: toB64(iv), dados: toB64(new Uint8Array(dados)) });
}

// null when the text is not an encrypted backup (readBackup then reads it); else { ok: true, voltas, sal, iv, dados },
// still closed, or { ok: false, msgs } when not even the right passphrase could open it.
export function readLocked(text) {
  let o;
  if (String(text || '').length > MAX_CIFRADA) return null; // too big for either: readBackup says so
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || o.tipo !== TIPO_CIFRADA) return null;
  const sal = fromB64(o.sal), iv = fromB64(o.iv), dados = fromB64(o.dados);
  if (o.v !== 1 || !Number.isInteger(o.voltas) || o.voltas < ROUNDS_OK[0] || o.voltas > ROUNDS_OK[1] || !sal || sal.length < 16 || !iv || iv.length !== 12 || !dados) return { ok: false, msgs: [{ t: 'A cópia cifrada está estragada ou incompleta.', tone: 'bad' }] };
  return { ok: true, voltas: o.voltas, sal, iv, dados };
}

// The text inside, or null: a wrong passphrase and a damaged file look the same.
export async function decrypt(box, frase) {
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, await keyOf(frase, box.sal, box.voltas, 'decrypt'), box.dados));
  } catch { return null; }
}
export const NAO_ABRE = 'O ficheiro não abriu: a frase-passe não é esta ou o ficheiro está estragado. Nada mudou neste navegador.';
