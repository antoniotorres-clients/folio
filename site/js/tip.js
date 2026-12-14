// One floating tip for the whole page: any element with data-tip='{"title","lines":[[label, value, tone]],"note"}'
// shows it on hover and on keyboard focus; it goes on leave, blur or Escape. A line labelled Unidades is marked for
// mask.js, which hides it with the amounts when the user asks.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function tips() {
  const box = document.createElement('div');
  box.className = 'tip';
  box.id = 'tip';
  box.setAttribute('role', 'tooltip');
  box.hidden = true;
  document.body.appendChild(box);
  let on = null;

  const show = (el) => {
    let t;
    try { t = JSON.parse(el.dataset.tip); } catch { return; }
    on = el;
    box.innerHTML = `<b>${esc(t.title)}</b>` +
      (t.lines || []).map(([k, v, tone]) => `<div class="tl"><span>${esc(k)}</span><span class="n${tone ? ' ' + tone : ''}"${k === 'Unidades' ? ' data-mask="•••"' : ''}>${esc(v)}</span></div>`).join('') +
      (t.note ? `<p>${esc(t.note)}</p>` : '');
    box.hidden = false;
    el.setAttribute('aria-describedby', 'tip');
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), pad = 8;
    let x = r.left + r.width / 2 - b.width / 2, y = r.top - b.height - 10;
    if (y < pad) y = r.bottom + 10;
    x = Math.max(pad, Math.min(x, innerWidth - b.width - pad));
    box.style.transform = `translate(${Math.round(x + scrollX)}px, ${Math.round(y + scrollY)}px)`;
  };
  const hide = () => { if (on) on.removeAttribute('aria-describedby'); on = null; box.hidden = true; };
  const target = (e) => e.target.closest && e.target.closest('[data-tip]');

  document.addEventListener('pointerover', (e) => { const el = target(e); if (el && el !== on) show(el); });
  document.addEventListener('pointerout', (e) => { const el = target(e); if (el && el === on && !el.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', (e) => { const el = target(e); if (el) show(el); });
  document.addEventListener('focusout', (e) => { if (target(e) === on) hide(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  // No hiding on scroll: the tip sits in page coordinates, so it stays next to its element (and focus scrolls).
}
