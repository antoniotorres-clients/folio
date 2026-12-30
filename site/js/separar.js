// Only for the dev version (worker/dev.js puts it in the page, before any other script): keeps dev's data apart from that
// of /folio. The browser gives one storage to the whole address, so every key of dev gets a mark in front: dev sees only
// its own keys and cannot reach the others. It also stops at half of the space, so that /folio can always save.
// The page itself (js/main.js) is started from here and from nowhere else: if this file is missing or fails, nothing runs.
(function (w) {
  const MARK = 'folio-dev:', LIMIT = 2500000; // characters, keys included
  const own = (real) => Array.from({ length: real.length }, (_, i) => real.key(i)).filter((k) => k.startsWith(MARK));
  const apart = (real) => ({
    get length() { return own(real).length; },
    key: (i) => { const k = own(real)[i]; return k === undefined ? null : k.slice(MARK.length); },
    getItem: (k) => real.getItem(MARK + k),
    setItem: (k, v) => {
      const used = own(real).reduce((n, x) => n + (x === MARK + k ? 0 : x.length + real.getItem(x).length), 0);
      if (used + MARK.length + String(k).length + String(v).length > LIMIT) throw new DOMException('O dev já usa o espaço que lhe cabe.', 'QuotaExceededError');
      real.setItem(MARK + k, v);
    },
    removeItem: (k) => real.removeItem(MARK + k),
    clear: () => own(real).forEach((k) => real.removeItem(k)),
  });
  for (const name of ['localStorage', 'sessionStorage']) {
    let real;
    try { real = w[name]; } catch { continue; } // storage blocked in this browser: there is nothing to share
    Object.defineProperty(w, name, { value: apart(real) });
    if (w[name] === real) throw new Error('The storage is still shared with /folio');
  }
  w.addEventListener('DOMContentLoaded', () => {
    const s = w.document.createElement('script');
    s.type = 'module'; s.src = 'js/main.js';
    w.document.body.append(s);
  });
})(window);
