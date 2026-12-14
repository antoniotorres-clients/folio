// The user's imported portfolio, kept only in this browser (the CSV import in Dados writes it). Never sent anywhere.
const KEY = 'money.data.v1';

export function loadData() {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || 'null');
    return m && m.v === 1 && Array.isArray(m.tx) && Array.isArray(m.mov) ? m : null;
  } catch { return null; }
}

// True when the browser kept it.
export function saveData(M) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...M, v: 1 })); return true; } catch { return false; }
}

export function clearData() {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
