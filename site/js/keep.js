// Keeping what exists only in this browser: asking the browser not to erase it by itself (for lack of space, or, in
// Safari, after days without use), and when to remind of the backup. The browser may refuse, and never tells why; the
// backup (backup.js) is the protection that always works.
import { days } from './engine.js';

export const COPIA_DIAS = 30; // a backup older than this is worth another

// true or false: whether the browser promised to keep the data; null when it does not say.
export async function isKept() {
  try { return await navigator.storage.persisted(); } catch { return null; }
}
// Asks it. Some browsers ask the user in turn, so only after something the user did (an import, a button).
export async function askToKeep() {
  try { return (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch { return null; }
}

// The reminder of the backup: null while the last one (YYYY-MM-DD, or null for none) is recent, else its age in days,
// or -1 when there is none.
export function backupDue(copia, today) {
  if (!copia) return -1;
  const n = days(copia, today);
  return n > COPIA_DIAS ? n : null;
}
