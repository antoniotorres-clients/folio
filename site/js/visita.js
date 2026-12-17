// The guided visit of the demo: eight stops, each a page of the menu and one block of it, lit by a thin ring, with a
// card docked at the foot of the page, as the stub of a cheque. Its markup is built here, so it exists only in the
// demo. It opens once the splash is gone and can be seen again from the rail ("Rever a visita"); it keeps nothing.
// Leaving the demo is a reload (gate.js). tests/visita.test.mjs checks that every stop and what it names exist.
const $ = (s) => document.querySelector(s);
const narrow = () => matchMedia('(max-width: 1199px)').matches; // the rail is a sheet (app.css)

// page: the address; at: the block lit; narrow: the block on a narrow screen, when it differs. The texts name only
// what the page shows to anyone, in the demo or not.
export const STOPS = [
  { page: 'resumo', at: '.worth', narrow: '#resumo .mworth', t: 'O total, como num cheque',
    p: 'Quanto vale a carteira hoje, em números e por extenso. O olho ao lado esconde os valores, para quando há alguém a ver.' },
  { page: 'resumo', at: '#resumo .alloc', t: 'Dentro do teu perfil?',
    p: 'Cada classe, ações, defensivo e conta, face à banda que o teu perfil aceita. A frase por baixo diz o que fazer.' },
  { page: 'posicoes', at: '#posicoes .ptbl', t: 'Cada fundo que tens',
    p: 'Quanto vale cada ETF hoje, quanto custou e quanto ganhou, com o custo anual e o peso dos EUA.' },
  { page: 'risco', at: '#risco .crash', t: 'Numa queda forte',
    p: 'Arrasta a queda e vê quanto perderias em euros, e se o defensivo e a conta chegam sem vender ações.' },
  { page: 'plano', at: '#plano .fases', t: 'Para onde vai o reforço',
    p: 'O plano em fases: primeiro o defensivo, depois manter as proporções. A página compara-o com o que já compraste.' },
  { page: 'projecao', at: '#projecao .evo', t: 'Os próximos dez anos',
    p: 'Três cenários, prudente, base e favorável, com o teu reforço mensal. Muda as taxas e a curva acompanha.' },
  { page: 'fiscalidade', at: '#fiscalidade .hcard', t: 'O IRS, lote a lote',
    p: 'Quanto pagarias se vendesses, e como a antiguidade de cada lote baixa a taxa de 28%.' },
  { page: 'dados', at: '#dImp', t: 'Agora com os teus números',
    p: 'Importa o extrato de transações da app Trade Republic. Os números ficam só neste navegador.' },
];
const LAST = STOPS.length - 1;
const GAP = 14; // px between the lit block and the card
const TOP = { wide: 32, narrow: 82 }; // px from the top of the window to the block (on a narrow screen, under the bar)

export function mountVisit({ leave }) {
  const card = document.createElement('section');
  Object.assign(card, { className: 'visit', id: 'visit', hidden: true });
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'false');
  card.setAttribute('aria-labelledby', 'visitT');
  card.setAttribute('aria-describedby', 'visitP');
  card.innerHTML = `<div class="vprog"><p class="vcount"><span class="vlab">Visita guiada</span><span class="vnum n"><b id="visitN">1</b> de ${STOPS.length}</span></p>`
    + `<span class="vticks" aria-hidden="true">${STOPS.map(() => '<i></i>').join('')}</span></div>`
    + '<div class="vbody"><h2 class="d" id="visitT"></h2><p id="visitP"></p></div>'
    + '<div class="vacts"><button class="textbtn" id="visitSkip" type="button"></button>'
    + '<button class="btn ghost" id="visitBack" type="button">Anterior</button><button class="btn" id="visitNext" type="button"></button></div>';
  const ring = document.createElement('div');
  ring.className = 'vring';
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(card, ring);

  // On a narrow screen the rail is a sheet: a band at the top of the page says it is the demo, with the way out.
  const band = document.createElement('div');
  band.className = 'demoband';
  band.innerHTML = '<span>Demonstração com dados fictícios</span><button class="textbtn" type="button">Sair</button>';
  $('#main').prepend(band);
  band.querySelector('button').addEventListener('click', leave);

  let at = 0;
  const target = () => { const s = STOPS[at]; return $(narrow() && s.narrow ? s.narrow : s.at); };
  // Lights the block of the stop. A block taller than the room above the card is lit down to the card, so the ring
  // always closes; a block that does not show (the visitor opened another page) is not lit.
  const place = () => {
    if (card.hidden) return;
    const el = target();
    ring.hidden = !el || !el.getClientRects().length;
    if (ring.hidden) return;
    const r = el.getBoundingClientRect(), pad = el.closest('.rail') ? 6 : 8;
    const bottom = Math.min(r.bottom + pad, card.getBoundingClientRect().top - GAP);
    Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + 2 * pad}px`, height: `${Math.max(0, bottom - r.top + pad)}px` });
  };
  // Brings the block to the top of the window, once its page shows (main.js shows it on the hashchange).
  const settle = () => requestAnimationFrame(() => {
    const el = target();
    if (el && !el.closest('.rail')) scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - TOP[narrow() ? 'narrow' : 'wide']), behavior: 'instant' });
    else scrollTo({ top: 0, behavior: 'instant' });
    place();
    $('#visitNext').focus({ preventScroll: true });
  });
  const show = (i) => {
    at = i;
    const s = STOPS[i], last = i === LAST;
    $('#visitN').textContent = i + 1;
    $('#visitT').textContent = s.t;
    $('#visitP').textContent = s.p;
    card.querySelectorAll('.vticks i').forEach((t, k) => { t.className = k < i ? 'done' : k === i ? 'now' : ''; });
    $('#visitBack').hidden = i === 0;
    $('#visitSkip').textContent = last ? 'Sair da demonstração' : 'Saltar a visita';
    $('#visitNext').textContent = last ? 'Explorar sozinho' : 'Seguinte';
    if (location.hash === '#' + s.page) { settle(); return; }
    addEventListener('hashchange', settle, { once: true });
    location.hash = '#' + s.page;
  };
  const end = () => {
    card.hidden = true;
    document.body.classList.remove('visiting');
    document.querySelector('.pane:not([hidden])')?.focus({ preventScroll: true });
  };

  $('#visitNext').addEventListener('click', () => (at < LAST ? show(at + 1) : end()));
  $('#visitBack').addEventListener('click', () => show(at - 1));
  $('#visitSkip').addEventListener('click', () => (at < LAST ? end() : leave()));
  // Escape ends the visit wherever the focus is, unless it is closing the menu of a narrow screen (main.js): this
  // listener runs first, in the capture, while the menu is still open.
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !card.hidden && !document.body.classList.contains('menu')) end();
  }, { capture: true });
  card.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' && at < LAST) show(at + 1);
    if (e.key === 'ArrowLeft' && at > 0) show(at - 1);
  });
  for (const ev of ['resize', 'scroll', 'hashchange']) addEventListener(ev, place, { passive: true });

  return {
    start() { card.hidden = false; document.body.classList.add('visiting'); show(0); },
  };
}
