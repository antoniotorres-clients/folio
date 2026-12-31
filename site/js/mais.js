// The two levels of a page. "O essencial": the conclusion in one sentence, the figures behind it and the controls that
// change it. "Informação complementar", at the end: what is not needed to decide, one closed row per topic with its
// main figure, each with an address of its own (#fiscalidade/lotes). A topic with a warning is also named in the
// essential part, so that nothing to act on is only inside a closed row.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// The topics open in this visit ("page/topic"): a page is drawn whole at each change, so it cannot keep them itself.
const abertos = new Set();
const RESERVADO = 'mais'; // the address of the area itself (#resumo/mais)

// The conclusion: { t, tone }; extra: HTML under it. The € never starts a line of it.
export const essencial = (frase, extra = '') => `<p class="nivel">O essencial</p>
<div class="ess"><p class="verdict ${frase.tone || ''}">${esc(frase.t).replace(/ €/g, '\u00a0€')}</p>${extra}</div>`;

// topics: { id, t: title, v: main figure, html, tone, chip }, or a falsy value for one that does not apply. With a
// tone the row shows the chip instead of the figure. Gives back the area and ver, the line of the topics to act on.
// acoes: marks what only dev has. nota: the line under the title (HTML); caixa: what goes around the rows, given one by one (Dados has a form there).
export function mais(page, topics, { nota = 'Não precisas dela para decidir. Serve para perceber os números ou confirmá-los.', caixa = (rows) => rows.join('\n') } = {}) {
  const L = topics.filter((x) => x && x.html), key = (x) => page + '/' + x.id;
  if (L.some((x) => x.id === RESERVADO)) throw new Error('a topic cannot be called ' + RESERVADO);
  if (!L.length) return { ver: '', area: '' };
  const agir = L.filter((x) => x.tone === 'warn' || x.tone === 'bad');
  const ver = agir.length ? `<p class="hmsg warn">Para veres: ${agir.map((x) => `<a href="#${key(x)}">${esc(x.t)}, ${esc(x.chip)}</a>`).join('; ')}.</p>` : '';
  const row = (x) => `<details class="mt" id="${page}-${x.id}"${x.acoes ? ' data-acoes' : ''} data-mais="${key(x)}"${abertos.has(key(x)) ? ' open' : ''}><summary><h3>${esc(x.t)}</h3>${x.tone ? `<span class="state ${x.tone}">${esc(x.chip)}</span>` : `<span class="mv n">${esc(x.v)}</span>`}</summary><div class="mb">${x.html}</div></details>`;
  const area = `<section class="mais" id="${page}-${RESERVADO}" tabindex="-1" aria-labelledby="${page}-maisT">
<div class="mh"><h2 id="${page}-maisT">Informação complementar</h2><button type="button" class="textbtn" data-maisall>${rotulo(L.every((x) => abertos.has(key(x))))}</button></div>
<p class="hint">${nota}</p>
${caixa(L.map(row))}</section>`;
  return { ver, area };
}
const rotulo = (tudo) => (tudo ? 'Fechar tudo' : 'Abrir tudo');

// Opens what an address names (#page/id), for nav(): the topic, or the area. The element to show, or null.
export function abre(page, id) {
  const d = document.getElementById(page + '-' + id);
  if (!d || !d.matches('.mais, .mt')) return null;
  if (d.matches('.mt')) { d.open = true; abertos.add(d.dataset.mais); }
  return d;
}

// Draws the pages again without taking the focus from the title of a topic, or from the area, when it is there.
export function comFoco(draw) {
  const a = document.activeElement, d = a && a.closest('.mt > summary, .mais'), id = !d || (d.matches('.mais') && a !== d) ? '' : d.id || d.parentElement.id;
  draw();
  const el = id && document.getElementById(id);
  if (el && !el.contains(document.activeElement)) (el.querySelector(':scope > summary') || el).focus({ preventScroll: true });
}

// Keeps which topics are open and works the button that opens or closes them all. Called once.
export function mountMais() {
  const topicos = (el) => [...el.closest('.mais').querySelectorAll('.mt')];
  document.addEventListener('toggle', (e) => { // it does not bubble: heard on the way down
    const d = e.target;
    if (!d.matches || !d.matches('.mt') || !d.isConnected) return;
    if (d.open) abertos.add(d.dataset.mais); else abertos.delete(d.dataset.mais);
    d.closest('.mais').querySelector('[data-maisall]').textContent = rotulo(topicos(d).every((x) => x.open));
  }, true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-maisall]');
    if (!b) return;
    const L = topicos(b), open = !L.every((d) => d.open);
    for (const d of L) d.open = open;
  });
}
