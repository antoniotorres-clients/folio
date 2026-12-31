// Printing, or keeping as a PDF, the parts of Folio the user picks. A page has the parts it shows: the essential, its
// sections with a title of their own and each topic of "Informação complementar"; the Ficha Técnica, its sections. What
// is picked is copied, as it is at that moment, to a sheet that only the paper shows (.papel, app.css): the page on the
// screen does not change, closed topics come whole and the controls give way to what they say. Amounts hidden on the
// screen are hidden in the copy too.
import { dt, isoToday } from './engine.js';
import { HIDDEN } from './mask.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SO_ECRA = ['dados', 'definicoes']; // pages of controls: nothing in them to print
const TOPICO_ECRA = 'calendario-ficheiro'; // a topic that is only a button and how to use it

const ACAO = /^(?:Ver|Abrir|Alterar|Completar|Guardar) /; // a link that is something to do, not part of a sentence

// The name of the print, which the browser gives to the PDF.
export function nomePdf(nomes, hoje) {
  const o = nomes.length > 2 ? nomes.length + ' páginas' : nomes.join(' e ');
  return `Folio, ${o}, ${hoje}`;
}
// How much of a page is picked.
export const conta = (n, total) => (total === 1 ? '' : n === total ? `${total} partes` : `${n} de ${total} partes`);

// The parts of a page: { id, t: title, els: what it copies, topico: a row of "Informação complementar" }.
function partes(pane, nome) {
  const L = [], ess = { id: pane.id + '-essencial', t: pane.querySelector('.nivel') ? 'O essencial' : nome, els: [] };
  const ver = (el) => {
    for (const c of el.children) {
      const h = c.querySelector('h2');
      if (c.matches('div:not([class])')) ver(c); // only a place where the page draws
      else if (c.matches('.mais')) for (const d of c.querySelectorAll('.mt')) { if (d.id !== TOPICO_ECRA) L.push({ id: d.id, t: d.querySelector('h3').textContent, els: [d], topico: true }); }
      else if (h && c.matches('.cs, .hcard, .alloc')) L.push({ id: c.id || pane.id + '-' + h.textContent, t: h.textContent, els: [c] });
      else if (!c.matches('.nivel, .soecra')) ess.els.push(c);
    }
  };
  ver(pane.querySelector('.pb'));
  // A simulation still without its value has only the form, which stays on the screen.
  const cheia = (x) => x.els.some((el) => !el.querySelector('form') || el.querySelector('table, .rpl'));
  return (ess.els.length ? [ess, ...L] : L).filter(cheia);
}

// A copy for the paper. A field becomes its value, a choice the option picked, a link inside a sentence its words; the
// other controls go, and what they leave empty.
function copia(el, escondido) {
  const c = el.cloneNode(true), campos = [...el.querySelectorAll('input, select, textarea')];
  [...c.querySelectorAll('input, select, textarea')].forEach((x, i) => {
    const o = campos[i], lab = x.closest('label');
    if (/^(radio|checkbox)$/.test(o.type)) { if (o.checked || !lab) x.remove(); else lab.remove(); return; }
    const v = o.type === 'range' || o.type === 'file' ? '' : o.matches('select') ? (o.selectedOptions[0] || {}).text : o.value;
    if (v) x.replaceWith(Object.assign(document.createElement('b'), { className: 'n', textContent: escondido && /euro|€/i.test(lab ? lab.textContent : '') ? HIDDEN : v }));
    else if (o.type === 'range' || !lab) x.remove();
    else lab.remove();
  });
  // What only serves on the screen; the reminder of the backup among it.
  for (const x of c.querySelectorAll('.ftl, .fimp, .soecra, .cs-toc, .cs-go, .note:has(a[href="#definicoes"])')) x.remove();
  const texto = (x) => x.replaceWith(Object.assign(document.createElement('span'), { className: x.matches('.seg') ? 'dito' : '', textContent: x.textContent }));
  for (const b of c.querySelectorAll('button')) if (b.matches('[aria-pressed="true"], .cs-src button')) texto(b); else b.remove();
  for (const a of c.querySelectorAll('.mapa a')) a.removeAttribute('href'); // a company of the map stays a block, with its place and colour
  for (const a of c.querySelectorAll('a[href^="#"]')) if (ACAO.test(a.textContent)) a.remove(); else texto(a);
  for (const x of [...c.querySelectorAll('form, .row, .frow, .rbtns, .rmeta, .notes, .fine')].reverse()) if (!x.textContent.trim()) x.remove();
  for (const x of [c, ...c.querySelectorAll('*')]) for (const a of ['id', 'for', 'tabindex', 'aria-labelledby', 'aria-describedby', 'data-tip', 'data-mais']) x.removeAttribute(a);
  return c;
}
// A topic on paper is a section with its title and its figure, open or not on the screen.
function topico(d, escondido) {
  const s = document.createElement('section'), h = document.createElement('div'), sum = d.querySelector('summary');
  s.className = 'ptop'; h.className = 'pth';
  h.append(Object.assign(document.createElement('h2'), { textContent: sum.querySelector('h3').textContent }), ...[...sum.children].slice(1).map((x) => copia(x, escondido)));
  s.append(h, copia(d.querySelector('.mb'), escondido));
  return s;
}

// ctx: { escondido() -> the amounts are hidden, nota() -> what the paper must say about the numbers (the demo's) }
export function mountImprimir(ctx) {
  const grupos = [...document.querySelectorAll('#rail .grp')].map((g) => ({
    t: g.querySelector('.gl') ? g.querySelector('.gl').textContent : 'Cálculo e fontes',
    ids: [...g.querySelectorAll('.nl')].map((a) => a.hash.slice(1)).filter((id) => !SO_ECRA.includes(id)),
  }));
  const nome = (id) => document.getElementById('h-' + id).textContent;
  const paginas = () => grupos.flatMap((g) => g.ids).map((id) => ({ id, nome: nome(id), partes: partes(document.getElementById(id), nome(id)) }))
    .filter((p) => p.partes.length); // Empresas is empty until it is opened
  const aberta = () => document.querySelector('.pane:not([hidden])').id;

  // The sheet. It stays after the print is asked for, out of sight: a phone goes on reading the page after print() came
  // back, and may say too early that it is done. The next touch, key or address takes it away.
  let papel = null, titulo = '';
  const tirar = () => { if (papel) { papel.remove(); papel = null; } if (titulo) { document.title = titulo; titulo = ''; } };
  function montar(P, sel) {
    tirar();
    const esconde = ctx.escondido(), idade = document.querySelector('#age'), usadas = [];
    papel = document.createElement('div');
    papel.className = 'papel';
    papel.innerHTML = `<header class="ptopo"><span class="brand">Folio</span><span>${[ctx.nota(), idade.hidden ? '' : idade.textContent, 'Impresso a ' + dt(isoToday())].filter(Boolean).map(esc).join(' · ')}</span></header>`;
    for (const p of P) {
      const L = p.partes.filter((x) => sel.has(x.id));
      if (!L.length) continue;
      usadas.push(p.nome);
      const s = document.createElement('section'), head = copia(document.querySelector(`#${p.id} .phead`), esconde);
      s.className = 'pfolha p-' + p.id;
      s.append(head);
      for (const x of L) for (const el of x.els) s.append(x.topico ? topico(el, esconde) : copia(el, esconde));
      papel.append(s);
    }
    document.body.append(papel);
    titulo = document.title;
    document.title = nomePdf(usadas, isoToday());
  }
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, tirar, true);
  addEventListener('hashchange', tirar);
  // The browser's own print (Ctrl+P): the page shown, with the topics that are open.
  let sozinho = false;
  addEventListener('beforeprint', () => {
    if (papel || document.body.matches('.locked, .su') || SO_ECRA.includes(aberta())) return;
    const p = paginas().find((x) => x.id === aberta());
    montar([p], new Set(p.partes.filter((x) => !x.topico || x.els[0].open).map((x) => x.id)));
    sozinho = true;
  });
  addEventListener('afterprint', () => { if (sozinho) tirar(); sozinho = false; });

  // The choice, kept for the visit.
  let sel = new Set(), P = [];
  const dlg = document.createElement('dialog');
  dlg.className = 'impr';
  dlg.setAttribute('aria-labelledby', 'imprT');
  document.body.append(dlg);
  const $ = (s) => dlg.querySelector(s);
  const linha = (p) => {
    const caixa = `<label class="chk"><input type="checkbox" data-pag="${p.id}"><span>${esc(p.nome)}</span></label>`;
    if (p.partes.length < 2) return `<div class="ipag">${caixa}</div>`;
    return `<div class="ipag">${caixa}<button type="button" class="textbtn" data-ver="${p.id}" aria-expanded="false" aria-controls="ip-${p.id}"><span data-conta="${p.id}"></span><span class="vh"> de ${esc(p.nome)}: escolher</span></button></div>
<div class="ipartes" id="ip-${p.id}" role="group" aria-label="Partes de ${esc(p.nome)}" hidden>${p.partes.map((x) => `<label class="chk"><input type="checkbox" data-parte="${esc(x.id)}"><span>${esc(x.t)}</span></label>`).join('')}</div>`;
  };
  // The ticks and the counts, from the choice.
  const marcar = () => {
    for (const p of P) {
      const n = p.partes.filter((x) => sel.has(x.id)).length, c = $(`[data-pag="${p.id}"]`), q = $(`[data-conta="${p.id}"]`);
      c.checked = n > 0 && n === p.partes.length;
      c.indeterminate = n > 0 && n < p.partes.length;
      if (q) q.textContent = conta(n, p.partes.length);
    }
    for (const c of dlg.querySelectorAll('[data-parte]')) c.checked = sel.has(c.dataset.parte);
    $('[data-imp="sim"]').disabled = !sel.size;
    $('#imprN').textContent = sel.size ? '' : 'Escolhe pelo menos uma parte.';
  };
  const ver = (id, abre) => { const b = $(`[data-ver="${id}"]`); if (b) { b.setAttribute('aria-expanded', abre); $('#ip-' + id).hidden = !abre; } };
  function abrir() {
    const id = aberta(), sec = 'cs-' + location.hash.split('/')[1];
    P = paginas().filter((p) => p.partes.length);
    const ha = new Set(P.flatMap((p) => p.partes.map((x) => x.id))), aqui = P.find((p) => p.id === id);
    sel = new Set([...sel].filter((x) => ha.has(x)));
    // A page left out of the last choice starts a new one; the Ficha Técnica, with the section it was opened on.
    if (aqui && !aqui.partes.some((x) => sel.has(x.id))) sel = new Set(id === 'calculos' && ha.has(sec) ? [sec] : aqui.partes.map((x) => x.id));
    dlg.innerHTML = `<div class="ihead"><h2 id="imprT">Imprimir ou guardar em PDF</h2><p class="hint">Escolhe o que vai para o papel. Os tópicos fechados saem abertos.${ctx.escondido() ? ' Os valores estão escondidos e saem como •••.' : ''}</p>
<div class="row"><button type="button" class="textbtn" data-imp="tudo">Toda a carteira</button><button type="button" class="textbtn" data-imp="nada">Limpar a escolha</button></div></div>
<div class="ilista">${grupos.map((g) => { const L = P.filter((p) => g.ids.includes(p.id)); return L.length ? `<fieldset><legend>${esc(g.t)}</legend>${L.map(linha).join('')}</fieldset>` : ''; }).join('')}</div>
<div class="ifim"><p class="hint">Na janela seguinte, escolhe a impressora ou "Guardar como PDF".</p><div class="row"><button type="button" class="btn" data-imp="sim">Imprimir</button><button type="button" class="btn ghost" data-imp="nao">Cancelar</button><span class="msg warn" id="imprN" role="status"></span></div></div>`;
    marcar();
    ver(id, true);
    dlg.showModal();
    const c = $(`[data-pag="${id}"]`);
    if (c) { c.focus({ preventScroll: true }); const l = $('.ilista'); l.scrollTop += c.closest('.ipag').getBoundingClientRect().top - l.getBoundingClientRect().top - 34; } // 34: the name of its group
  }
  dlg.addEventListener('change', (e) => {
    const { pag, parte } = e.target.dataset;
    if (pag) for (const x of P.find((p) => p.id === pag).partes) { if (e.target.checked) sel.add(x.id); else sel.delete(x.id); }
    if (parte) { if (e.target.checked) sel.add(parte); else sel.delete(parte); }
    marcar();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) { dlg.close(); return; } // outside the box
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ver) ver(b.dataset.ver, b.getAttribute('aria-expanded') !== 'true');
    if (b.dataset.imp === 'tudo') { sel = new Set(P.filter((p) => p.id !== 'calculos').flatMap((p) => p.partes.map((x) => x.id))); marcar(); }
    if (b.dataset.imp === 'nada') { sel = new Set(); marcar(); }
    if (b.dataset.imp === 'nao') dlg.close();
    if (b.dataset.imp === 'sim') { montar(P, sel); dlg.close(); window.print(); }
  });
  for (const id of grupos.flatMap((g) => g.ids)) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'textbtn fimp', textContent: 'Imprimir' });
    b.addEventListener('click', abrir);
    const h = document.querySelector(`#${id} .phead`), depois = [...h.querySelectorAll('.ftl')].pop() || h.querySelector('.intro');
    depois.after(b);
  }
}
