// The guided visits: a few stops, each a page of the menu and one block of it, lit by a thin ring, with a card docked
// at the foot of the page, as the stub of a cheque. Two lists: the demo's (eight stops, opens once the splash is gone,
// seen again from the rail) and the first visit of a login (six stops, opens when the setup that opened by itself
// closes, whatever way it closes, and is seen again from Definições). It keeps nothing: the setup's own mark
// (money.setup.v1) is what keeps it from opening again, and "Apagar tudo" removes it. tests/visita.test.mjs checks that every stop and what it
// names exist.
const $ = (s) => document.querySelector(s);
const narrow = () => matchMedia('(max-width: 1199px)').matches; // the rail is a sheet (app.css)

// page: the address; at: the block lit; narrow: the block on a narrow screen, when it differs. The texts name only
// what the page shows to anyone, in the demo or not.
export const STOPS = [
  { page: 'resumo', at: '.worth', narrow: '#resumo .mworth', t: 'O total, como num cheque',
    p: 'Quanto vale a carteira hoje, em números e por extenso. O olho ao lado esconde os valores, para quando há alguém a ver.' },
  { page: 'resumo', at: '#resumo .alloc', t: 'Dentro do teu perfil?',
    p: 'Cada classe, ações, defensivo e conta, face à banda que o teu perfil aceita. A frase por cima diz a conclusão. O resto fica no fim, na informação complementar.' },
  { page: 'posicoes', at: '#posicoes .ptbl', t: 'Cada fundo que tens',
    p: 'Quanto vale cada ETF hoje, quanto ganhou e quanto pesa. O custo anual e o peso dos EUA estão na informação complementar.' },
  { page: 'risco', at: '#risco .crash', t: 'Numa queda forte',
    p: 'Arrasta a queda e vê quanto perderias em euros, e se o defensivo e a conta chegam sem vender ações.' },
  { page: 'plano', at: '#plano .fases', t: 'Para onde vai o reforço',
    p: 'O plano em fases: primeiro o defensivo, depois manter as proporções. A página compara-o com o que já compraste.' },
  { page: 'projecao', at: '#projecao .evo', t: 'Até ao teu prazo',
    p: 'Três cenários, prudente, base e favorável, com o teu reforço mensal, a 10, 20 ou 30 anos. Muda o reforço e a curva acompanha. As taxas mudam-se nos pressupostos, na informação complementar.' },
  { page: 'fiscalidade', at: '#fiscalidade .ftiles', t: 'O IRS, se vendesses',
    p: 'Quanto pagarias se vendesses hoje, e quando a antiguidade dos lotes baixa a taxa.' },
  { page: 'dados', at: '#dImp', t: 'Agora com os teus números',
    p: 'Importa o extrato de transações da app Trade Republic. Os números ficam só neste navegador.' },
];

// The first visit of a login. Without a portfolio a page shows only its "Ainda sem dados" note: the stop lights it,
// and the first stop says why the pages are empty.
export const PRIMEIRA = [
  { page: 'resumo', at: '.worth', narrow: '#resumo .mworth', t: 'O teu total',
    p: 'Quanto vale a carteira hoje, em números e por extenso. O olho ao lado esconde os valores.' },
  { page: 'resumo', at: '.nav', narrow: '#navBtn', t: 'O menu, em quatro áreas',
    p: 'A carteira hoje, risco e passado, plano e futuro, impostos. No fim, a Ficha Técnica explica cada número e diz de onde vem.' },
  { page: 'resumo', at: '#resumo .alloc', t: 'Dentro do teu perfil?',
    p: 'Cada classe face à banda que o teu perfil aceita. A frase por cima diz a conclusão. O resto fica no fim, na informação complementar.' },
  { page: 'risco', at: '#risco .crash', t: 'Numa queda forte',
    p: 'Arrasta a queda e vê quanto perderias, e se o defensivo e a conta chegam sem vender ações.' },
  { page: 'fiscalidade', at: '#fiscalidade .ftiles', t: 'O IRS, se vendesses',
    p: 'Quanto pagarias se vendesses hoje, quando a taxa baixa e até quando se declara.' },
  { page: 'dados', at: '#dImp', t: 'O extrato, todos os meses',
    p: 'Os movimentos não entram sozinhos: importa aqui, uma vez por mês, o extrato de transações da Trade Republic.' },
];
export const VAZIO = '<b>Ainda sem dados teus.</b> As páginas ficam vazias até importares o extrato. A última paragem mostra onde.';

const GAP = 14; // px between the lit block and the card
const TOP = { wide: 32, narrow: 82 }; // px from the top of the window to the block (on a narrow screen, under the bar)

// stops: STOPS or PRIMEIRA. leave: the way out of the demo (the demo only: its band and its last buttons). empty: true
// while there is no portfolio (the first visit only).
export function mountVisit({ stops = STOPS, leave = null, empty = () => false } = {}) {
  const LAST = stops.length - 1;
  const card = document.createElement('section');
  Object.assign(card, { className: 'visit', id: 'visit', hidden: true });
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'false');
  card.setAttribute('aria-labelledby', 'visitT');
  card.setAttribute('aria-describedby', 'visitP');
  card.innerHTML = `<div class="vprog"><p class="vcount"><span class="vlab">Visita guiada</span><span class="vnum n"><b id="visitN">1</b> de ${stops.length}</span></p>`
    + `<span class="vticks" aria-hidden="true">${stops.map(() => '<i></i>').join('')}</span></div>`
    + '<div class="vbody"><h2 class="d" id="visitT"></h2><p id="visitP"></p><p class="vnote" id="visitV" hidden></p></div>'
    + '<div class="vacts"><button class="textbtn" id="visitSkip" type="button"></button>'
    + '<button class="btn ghost" id="visitBack" type="button">Anterior</button><button class="btn" id="visitNext" type="button"></button></div>';
  const ring = document.createElement('div');
  ring.className = 'vring';
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(card, ring);

  // On a narrow screen the rail is a sheet: a band at the top of the page says it is the demo, with the way out.
  if (leave) {
    const band = document.createElement('div');
    band.className = 'demoband';
    band.innerHTML = '<span>Demonstração com dados fictícios</span><button class="textbtn" type="button">Sair</button>';
    $('#main').prepend(band);
    band.querySelector('button').addEventListener('click', leave);
  }

  let at = 0, wait = null;
  const where = () => { const s = stops[at]; return narrow() && s.narrow ? s.narrow : s.at; };
  // The block of the stop, or the page's "Ainda sem dados" note while there is no portfolio.
  const target = () => $(where()) || $(`#${stops[at].page} .empty`);
  // Lights the block of the stop. A block in the page taller than the room above the card is lit down to the card, so
  // the ring always closes; a block that does not show (the visitor opened another page) is not lit.
  const place = () => {
    if (card.hidden) return;
    const el = target();
    ring.hidden = !el || !el.getClientRects().length;
    if (ring.hidden) return;
    // A block of the rail keeps a smaller margin, and a button of the phone's top bar, 8 px from the top of the window,
    // a smaller one still, so the ring and its halo stay inside the window. The rail is beside the card, never above it.
    const r = el.getBoundingClientRect(), rail = !!el.closest('.rail'), pad = el.closest('.mbar') ? 2 : rail ? 6 : 8;
    const bottom = rail ? r.bottom + pad : Math.min(r.bottom + pad, card.getBoundingClientRect().top - GAP);
    Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + 2 * pad}px`, height: `${Math.max(0, bottom - r.top + pad)}px` });
  };
  // The menu scrolls on a low window: the page of the stop is brought into sight there too.
  const inMenu = () => {
    const nav = $('.nav'), on = nav && nav.querySelector('[aria-current]');
    if (!on || narrow()) return;
    const a = on.getBoundingClientRect(), b = nav.getBoundingClientRect();
    if (a.bottom > b.bottom) nav.scrollTop += a.bottom - b.bottom + 24;
    else if (a.top < b.top) nav.scrollTop -= b.top - a.top + 24;
  };
  // Brings the block to the top of the window, once its page shows (main.js shows it on the hashchange); for a block of
  // the rail or of the phone's top bar, which do not scroll, the page goes to its top.
  const settle = () => requestAnimationFrame(() => {
    const el = target();
    if (el && !el.closest('.rail, .mbar')) scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - TOP[narrow() ? 'narrow' : 'wide']), behavior: 'instant' });
    else scrollTo({ top: 0, behavior: 'instant' });
    inMenu();
    place();
    $('#visitNext').focus({ preventScroll: true });
  });
  // A page that brings its data when it opens draws the block later: the stop is lit again then, if it is still the one in sight.
  const watch = () => {
    if (wait) wait.disconnect();
    wait = null;
    if (card.hidden || $(where())) return;
    wait = new MutationObserver(() => { const el = $(where()); if (!el) return; wait.disconnect(); wait = null; if (el.getClientRects().length) settle(); });
    wait.observe($('#' + stops[at].page), { childList: true, subtree: true });
  };
  const show = (i) => {
    at = i;
    watch();
    const s = stops[i], last = i === LAST;
    $('#visitN').textContent = i + 1;
    $('#visitT').textContent = s.t;
    $('#visitP').textContent = s.p;
    $('#visitV').hidden = !(i === 0 && !leave && empty());
    if (!$('#visitV').hidden) $('#visitV').innerHTML = VAZIO;
    card.querySelectorAll('.vticks i').forEach((t, k) => { t.className = k < i ? 'done' : k === i ? 'now' : ''; });
    $('#visitBack').hidden = i === 0;
    $('#visitSkip').hidden = last && !leave;
    $('#visitSkip').textContent = last ? 'Sair da demonstração' : 'Saltar a visita';
    $('#visitNext').textContent = last ? (leave ? 'Explorar sozinho' : 'Concluir') : 'Seguinte';
    if (location.hash === '#' + s.page) { settle(); return; }
    addEventListener('hashchange', settle, { once: true });
    location.hash = '#' + s.page;
  };
  const end = () => {
    card.hidden = true;
    watch();
    document.body.classList.remove('visiting');
    document.querySelector('.pane:not([hidden])')?.focus({ preventScroll: true });
  };

  // The first visit ends on Dados: without a portfolio it stays there, on the button that picks the CSV; with one it
  // goes back to Resumo. The demo's ends where it is.
  const done = () => {
    end();
    if (leave) return;
    if (empty()) document.querySelector('#dados [data-act="pick"]')?.focus();
    else location.hash = '#resumo';
  };
  $('#visitNext').addEventListener('click', () => (at < LAST ? show(at + 1) : done()));
  $('#visitBack').addEventListener('click', () => show(at - 1));
  $('#visitSkip').addEventListener('click', () => (at < LAST || !leave ? end() : leave()));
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
