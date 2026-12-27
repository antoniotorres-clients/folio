// The state of a button while its calculation or its request runs: a turning ring (app.css) and what it is doing in
// words. Most calculations here take a few milliseconds and end in the same place of the page, often with the same
// figures: without a moment to be seen, the press looks lost. Not for the buttons that only choose what is shown, whose
// pressed state is the answer, nor for the ones that hand a file over, copy or print: the browser wants those in the
// tap itself (guardar.js).
export const ESPERA = 600; // ms the state stays at least

// b: the button; txt: what it says meanwhile; depois: what to do then, with the answer of pedido (a promise already
// under way, for what takes its own time). A button already busy does nothing. The page may draw the button again
// meanwhile, so depois reads the state of the page when it runs, not the one of the press.
export async function processa(b, txt, depois, pedido = null) {
  if (ocupado(b)) return;
  const t = [...b.childNodes].filter((n) => n.nodeType === 3).pop(), antes = t.data, largura = b.style.minWidth;
  b.style.minWidth = b.offsetWidth + 'px'; // a shorter text does not move what is beside it
  b.setAttribute('aria-busy', 'true');
  t.data = txt;
  try {
    const [r] = await Promise.all([pedido, new Promise((ok) => setTimeout(ok, ESPERA))]);
    await depois(r);
  } finally {
    b.removeAttribute('aria-busy');
    b.style.minWidth = largura;
    t.data = antes;
  }
}
export const ocupado = (b) => b.getAttribute('aria-busy') === 'true';
