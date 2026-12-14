// The Definições page: how the page behaves in this browser (app-settings.js). The investment preferences stay in
// Dados. Every change applies at once; in the demo it lasts for the visit only.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TEMA = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Do sistema']];

const sec = (title, body) => `<section class="step sset"><div class="sh"><h3>${esc(title)}</h3></div>${body}</section>`;
const msg = (m) => (m ? `<p class="msg ${m.tone}" role="status">${esc(m.t)}</p>` : '');

// ctx: { demo, app() -> the app settings, set(patch) -> true when this browser kept it }
export function mountDefinicoes(el, ctx) {
  const ui = { msg: {} };

  const aspeto = () => {
    const a = ctx.app();
    return sec('Aspeto', `<p class="hint">O tema da página neste navegador. "Do sistema" segue o que o computador ou o telemóvel usam.</p>
      <div class="segs" role="group" aria-label="Tema">${TEMA.map(([k, lab]) => `<button class="seg" type="button" data-tema="${k}" aria-pressed="${a.tema === k}">${lab}</button>`).join('')}</div>
      ${msg(ui.msg.aspeto)}`);
  };

  const privacidade = () => sec('Privacidade', `<label class="stog"><input type="checkbox" role="switch" data-esconder="1"${ctx.app().esconder ? ' checked' : ''}><span class="knob" aria-hidden="true"></span><span class="swl"><b>Esconder os valores em euros e as unidades</b><span>Os montantes e as unidades aparecem como •••, e as percentagens continuam à vista. Útil em público ou a partilhar o ecrã. O olho ao lado do património faz o mesmo.</span></span></label>
      ${msg(ui.msg.privacidade)}`);

  function paint() {
    // The focus stays on the control that was used, as the page is drawn again.
    const a = document.activeElement, keep = a && el.contains(a) ? [...a.attributes].map((x) => x.name).find((n) => n.startsWith('data-')) : null;
    const sel = keep ? `[${keep}="${a.getAttribute(keep)}"]` : '';
    el.innerHTML = (ctx.demo ? '<p class="msg info sdemo">Na demonstração, o que mudares aqui vale só para esta visita.</p>' : '') + aspeto() + privacidade();
    if (sel && el.querySelector(sel)) el.querySelector(sel).focus();
  }

  const saved = (part, ok) => { ui.msg[part] = ok || ctx.demo ? null : { t: 'Este navegador não deixou guardar: vale só para esta visita.', tone: 'warn' }; };

  el.addEventListener('change', (e) => {
    if (!e.target.dataset.esconder) return;
    saved('privacidade', ctx.set({ esconder: e.target.checked }));
    paint();
  });

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tema) saved('aspeto', ctx.set({ tema: b.dataset.tema }));
    else return;
    paint();
  });

  paint();
  return { paint };
}
