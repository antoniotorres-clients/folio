// Leaving the page with something typed and not saved: the browser asks first. The page's own reloads (the lock after
// some time without use, "Sair", a restore, "Apagar tudo") go through reload() and never ask: a question left open on
// the screen would keep the amounts in sight, or show a page whose data are already gone.
let own = false;

export function askBeforeLeaving(unsaved) {
  addEventListener('beforeunload', (e) => { if (!own && unsaved()) e.preventDefault(); });
}
export function reload() {
  own = true;
  location.reload();
}
