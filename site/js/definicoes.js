// The Definições page: how the page behaves in this browser (app-settings.js). The investment preferences stay in
// Dados. Every change applies at once; in the demo it lasts for the visit only.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
import { MINUTOS } from './app-settings.js';

const TEMA = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Do sistema']];
const LOCK = '<svg class="lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2"/><rect x="2.5" y="7" width="11" height="7.5" rx="1.5"/></svg>';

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

  // When the login is asked again (gate.js). The demo has no login: the choices show, but cannot change.
  const entrada = () => {
    const a = ctx.app(), off = ctx.demo ? ' disabled' : '';
    const opt = (k, title, sub) => `<label class="ra"><input type="radio" name="dLogin" data-login="${k}"${a.login === k ? ' checked' : ''}${off}><span><b>${title}</b><span>${sub}</span></span></label>`;
    const min = `<select class="in sm" data-minutos="1" aria-label="Minutos sem uso"${off}>${MINUTOS.map((m) => `<option value="${m}"${a.minutos === m ? ' selected' : ''}>${m}</option>`).join('')}</select>`;
    return sec('Entrada', `<p class="hint">Quando é que a página volta a pedir o utilizador e a palavra-passe.${ctx.demo ? ' Na demonstração não há login.' : ''}</p>
      <fieldset class="radios"${off}><legend class="vh">Lembrar o login</legend>
        ${opt('sempre', 'Lembrar neste navegador', 'Entras uma vez e a página não volta a pedir.')}
        ${opt('visita', 'Pedir em cada visita', 'Fechar o separador chega para sair.')}
        ${opt('tempo', 'Bloquear depois de algum tempo parada', `Volta a pedir ao fim de ${min} minutos sem uso, também noutros separadores.`)}
      </fieldset>
      <p class="snote">${LOCK}<span>O login afasta curiosos e mais nada: o código é público, e quem usar este computador pode ler o que o navegador guarda. Os números nunca saem daqui.</span></p>
      ${msg(ui.msg.entrada)}`);
  };

  function paint() {
    // The focus stays on the control that was used, as the page is drawn again.
    const a = document.activeElement, keep = a && el.contains(a) ? [...a.attributes].map((x) => x.name).find((n) => n.startsWith('data-')) : null;
    const sel = keep ? `[${keep}="${a.getAttribute(keep)}"]` : '';
    el.innerHTML = (ctx.demo ? '<p class="msg info sdemo">Na demonstração, o que mudares aqui vale só para esta visita.</p>' : '') + aspeto() + privacidade() + entrada();
    if (sel && el.querySelector(sel)) el.querySelector(sel).focus();
  }

  const saved = (part, ok) => { ui.msg[part] = ok || ctx.demo ? null : { t: 'Este navegador não deixou guardar: vale só para esta visita.', tone: 'warn' }; };

  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.esconder) saved('privacidade', ctx.set({ esconder: t.checked }));
    else if (t.dataset.login) saved('entrada', ctx.set({ login: t.dataset.login }));
    else if (t.dataset.minutos) saved('entrada', ctx.set({ minutos: Number(t.value) }));
    else return;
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
