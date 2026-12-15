// Hiding the amounts (Definições, and the eye next to the total): for use in public or while sharing the screen. The
// amounts in euros and the units become ••• and the percentages stay. The pages and their calculations do not change:
// a pass over the text, after each page is drawn, hides what it finds and keeps the original to give it back.
//
// It finds: a number with € after it ("1.234,56 €", "800 €/mês", a range "1.000 a 2.000 €"), the thousands of the
// charts' axes ("45 mil"), a number whose € is a separate element ("39.867,00<small>€</small>"), the units of a
// sentence ("Compra de 5,517241 XEON", "12,5000 un.") and every element marked data-mask, whose whole text becomes the
// attribute's value (the unit cells, the total in words). Text inside data-nomask, textarea, script and style, and the
// splash, is left alone; the form fields keep their values, and the copies made with the copy buttons are whole.

export const HIDDEN = '•••';
const NUM = '[+\\-−]?\\d[\\d.]*(?:,\\d+)?';
const PATTERNS = [
  new RegExp(`${NUM}(?:\\s?(?:a|–)\\s?${NUM})?\\s?€`, 'g'), // amounts and ranges of amounts
  new RegExp(`${NUM}\\s(?:mil\\b|un\\.)`, 'g'), // the axes' thousands, units with "un."
  new RegExp(`(?<=\\b(?:[Cc]ompra|[Vv]enda) de )${NUM}`, 'g'), // the units of a purchase or a sale
];
const ONE = new RegExp(`${NUM}`, 'g');
const LONE = new RegExp(`^\\s*${NUM}\\s*$`);
const SKIP = '#gate, textarea, script, style, [data-nomask]';

// A text with its amounts and units hidden; the same text when it has none.
export function hideText(s) {
  let out = String(s);
  for (const re of PATTERNS) out = out.replace(re, (m) => m.replace(ONE, HIDDEN));
  return out;
}

// The pass over the page, kept up while the page draws again (a slider, a new import). on() and off() switch it.
export function createMask(root = document.body) {
  const orig = new Map(); // text node or element -> its text before
  let shown = true;
  const pass = () => {
    for (const el of root.querySelectorAll('[data-mask]')) {
      if (el.closest(SKIP)) continue;
      if (el.textContent !== el.dataset.mask) { orig.set(el, el.textContent); el.textContent = el.dataset.mask; }
    }
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && !n.parentElement.closest(SKIP + ', [data-mask]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const n of nodes) {
      let h = hideText(n.data);
      const next = n.nextSibling;
      if (h === n.data && LONE.test(n.data) && next && next.nodeType === 1 && next.textContent.trim() === '€') h = n.data.replace(ONE, HIDDEN);
      if (h !== n.data) { orig.set(n, n.data); n.data = h; }
    }
    watch.takeRecords(); // the pass's own changes are not news
  };
  const watch = new MutationObserver(() => { if (!shown) pass(); });
  return {
    on() {
      if (!shown) return;
      shown = false;
      pass();
      watch.observe(root, { childList: true, subtree: true, characterData: true });
    },
    off() {
      if (shown) return;
      shown = true;
      watch.disconnect();
      for (const [k, v] of orig) if (k.isConnected) { if (k.nodeType === 3) k.data = v; else k.textContent = v; }
      orig.clear();
    },
  };
}
