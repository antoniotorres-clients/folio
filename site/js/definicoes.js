// The Definições page: how the page behaves in this browser (app-settings.js). The investment preferences stay in
// Dados. Every change applies at once; in the demo it lasts for the visit only.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
import { APP_KEY, MINUTOS } from './app-settings.js';
import { kept, makeBackup, leftOut, readBackup, applyBackup, ALL_KEYS } from './backup.js';
import { MIN_FRASE, MAX_CIFRADA, NAO_ABRE, checkFrase, encrypt, readLocked, decrypt } from './cifra.js';
import { dt, isoToday } from './engine.js';
import { reload } from './unload.js';
import { guarda, guardado, dito } from './guardar.js';
import { aparelho, passos } from './instalar.js';
import { isKept, askToKeep } from './keep.js';
import { processa } from './processar.js';

const TEMA = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Do sistema']];
const LOCK = '<svg class="lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2"/><rect x="2.5" y="7" width="11" height="7.5" rx="1.5"/></svg>';

const sec = (title, body) => `<section class="step sset"><div class="sh"><h2>${esc(title)}</h2></div>${body}</section>`;
const msg = (m) => (m ? `<p class="msg ${m.tone}" role="status">${esc(m.t)}</p>` : '');
const kv = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const DONE = 'money.restored'; // in this tab: the restore reloads the page, which then says it went well

// ctx: { demo, app() -> the app settings, set(patch) -> true when this browser kept it, code: the refresh code (main.js) }
export function mountDefinicoes(el, ctx) {
  // cifrar: the backup is to be saved with a passphrase; frase: what is typed in its fields (a, b) and in that of a
  // restore (r), kept only while they are in use, as the page is drawn again; locked: an encrypted file still to open;
  // busy: 'save' or 'open' while the key is derived; pronto: a backup made that the browser would not save without
  // another tap (guardar.js).
  const ui = { msg: {}, restore: null, confirm: false, keeps: null, cifrar: false, frase: {}, locked: null, busy: '', pronto: null };
  try { if (sessionStorage.getItem(DONE)) { sessionStorage.removeItem(DONE); ui.msg.copia = { t: 'Cópia restaurada: a página já usa o que o ficheiro tinha.', tone: 'ok' }; } } catch { /* nothing to say */ }

  const aspeto = () => {
    const a = ctx.app();
    return sec('Aspeto', `<p class="hint">O tema da página neste navegador. "Do sistema" segue o que o computador ou o telemóvel usam.</p>
      <div class="segs" role="group" aria-label="Tema">${TEMA.map(([k, lab]) => `<button class="seg" type="button" data-tema="${k}" aria-pressed="${a.tema === k}">${lab}</button>`).join('')}</div>
      ${msg(ui.msg.aspeto)}`);
  };

  // The first visit (visita.js), seen again. Not in the demo, which has its own in the rail.
  const visita = () => (ctx.visita ? sec('Visita guiada', `<p class="hint">Seis paragens pelo essencial do Folio, as mesmas de depois do primeiro login.</p>
      <div class="row"><button class="btn ghost" type="button" data-act="visita">Rever a visita</button></div>`) : '');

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

  // How the refresh reaches the page's server: by the login, with no code to type (refresh.js). Not in the demo, whose
  // prices are fictional.
  const atualizacao = () => {
    const what = 'O botão de atualizar, ao lado do total, traz os preços do dia e a taxa de depósito do BCE através do servidor da página.';
    if (ctx.demo || !ctx.code) return sec('Atualização', `<p class="hint">${what} Na demonstração os preços são fictícios e não se atualizam.</p>`);
    return sec('Atualização', `<p class="hint">${what} O servidor responde só às entradas autorizadas nele, porque as fontes dos preços só permitem uso pessoal: não há código para escrever.</p>
      ${kv([['Neste navegador', !ctx.code.has() ? 'sem chave: sai e entra outra vez' : ctx.code.sem && ctx.code.sem() ? 'esta entrada não recebe os dados do servidor' : 'ligado pela tua entrada'], ['Última atualização', ctx.code.last()]])}
      <p class="snote">${LOCK}<span>Uma entrada autorizada recebe também os dados do Histórico e das Recomendações. A página só envia os ISIN, nunca unidades nem valores.</span></p>`);
  };

  // How to install Folio on this device; nothing once it is, nor in the demo.
  const instalar = () => {
    const p = ctx.demo ? null : passos(aparelho(navigator, matchMedia('(display-mode: standalone)').matches));
    return p ? sec('Instalar', `<p class="hint">O Folio pode ter um ícone próprio e abrir numa janela só dele. Continua a precisar de ligação à internet.</p>
      <ol class="passos">${p.passos.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><p class="hint">${esc(p.nota)}</p>`) : '';
  };

  // The backup: save one file with everything, with a passphrase or not, or restore one after seeing what it has. Not in
  // the demo, which keeps nothing in this browser. The fields are no form of login: the browser is asked not to fill
  // them with the page's password.
  const frase = (k, lab, auto) => `<label class="fld wide"><span>${lab}</span><input class="in" type="password" data-frase="${k}" autocomplete="${auto}" autocapitalize="none" spellcheck="false"></label>`;
  const copia = () => {
    if (ctx.demo) return sec('Cópia de segurança', '<p class="hint">Guarda num ficheiro tudo o que este navegador tem para a página, para mudar de computador ou recuperar depois de limpar o navegador. Na demonstração não há nada guardado neste navegador.</p>');
    const has = kept(get), a = ctx.app();
    const R = ui.restore, K = ui.locked, busy = (k) => (ui.busy === k ? ' aria-busy="true"' : '');
    const prev = R ? `<div class="step prev sprev">${'<div class="sh"><h2 tabindex="-1" id="sPrevH">Restaurar: ' + esc(R.nome) + '</h2><span class="state warn">ainda não restaurado</span></div>'}
        ${kv(R.resumo.concat(R.criado ? [['Cópia feita a', R.criado]] : []))}
        <p class="hint">Substitui tudo o que este navegador guarda para a página pelo que o ficheiro tem; o que o ficheiro não tiver é apagado daqui. O login fica como está.</p>
        <div class="row"><button class="btn" type="button" data-act="restore">Restaurar</button><button class="btn ghost" type="button" data-act="noRestore">Cancelar</button></div></div>` : K ? `<div class="step prev sprev"><div class="sh"><h2 tabindex="-1" id="sPrevH">Abrir: ${esc(K.nome)}</h2><span class="state warn">cifrado</span></div>
        <p class="hint">Esta cópia tem frase-passe. Escreve-a para veres o que o ficheiro tem, antes de restaurar.</p>
        <div class="frow">${frase('r', 'Frase-passe da cópia', 'off')}</div>
        ${msg(ui.msg.copia)}
        <div class="row"><button class="btn" type="button" data-act="open"${busy('open')}>${ui.busy === 'open' ? 'A abrir…' : 'Abrir'}</button><button class="btn ghost" type="button" data-act="noRestore">Cancelar</button></div></div>` : '';
    return sec('Cópia de segurança', `<p class="hint">Tudo o que este navegador guarda para a página, num só ficheiro: a carteira importada, as preferências de Dados, os dados de referência, os da última atualização e estas definições. Serve para mudar de computador ou para recuperar depois de limpar o navegador. O login e a chave do servidor, que nasce dele, não vão na cópia.</p>
      ${kv([['Última cópia', a.copia ? dt(a.copia) : 'nunca'], ['Neste navegador', has.length ? has.join(' · ') : 'nada guardado'], ['Limpeza automática', ui.keeps === true ? 'este navegador não apaga os dados do Folio sozinho' : ui.keeps === false ? 'este navegador pode apagar os dados do Folio por falta de espaço ou de uso' : 'este navegador não diz se pode apagar os dados do Folio']])}
      <label class="stog cifrar"><input type="checkbox" role="switch" data-cifrar="1"${ui.cifrar ? ' checked' : ''}><span class="knob" aria-hidden="true"></span><span class="swl"><b>Proteger com frase-passe</b><span>Cifra o ficheiro neste navegador: só abre com a frase que escolheres.</span></span></label>
      ${ui.cifrar ? `<div class="frow">${frase('a', `Frase-passe, ${MIN_FRASE} caracteres ou mais`, 'new-password')}${frase('b', 'Repete a frase-passe', 'new-password')}</div>` : ''}
      <p class="msg warn">${ui.cifrar ? 'Sem a frase-passe ninguém abre o ficheiro, nem tu, e não há forma de a recuperar. O Folio não a guarda: guarda-a tu, longe do ficheiro.' : 'O ficheiro tem os números da tua carteira, sem cifra. Guarda-o num sítio só teu.'}</p>
      <div class="row"><button class="btn" type="button" data-act="save"${has.length ? '' : ' disabled'}${busy('save')}>${ui.busy === 'save' ? 'A cifrar…' : 'Guardar uma cópia'}</button><button class="btn ghost" type="button" data-act="pick">Restaurar de um ficheiro</button>${ui.keeps === false && has.length ? '<button class="btn ghost" type="button" data-act="keep">Pedir ao navegador que não apague</button>' : ''}<input type="file" id="sFile" accept=".json,application/json" hidden></div>
      ${K ? '' : msg(ui.msg.copia)}${ui.pronto ? '<div class="row"><button class="btn" type="button" data-act="entregar">Guardar o ficheiro pronto</button></div>' : ''}${prev}`);
  };

  // Everything this browser keeps for the page, gone in one step, after a confirmation.
  const apagar = () => {
    if (ctx.demo) return '';
    const body = ui.confirm
      ? `<div class="confirm" role="group" aria-label="Confirmar"><p>Apagar deste navegador a carteira, as preferências, os dados de referência, estas definições e o login? Para voltar, restauras uma cópia ou importas o CSV outra vez.</p>
        <div class="row"><button class="btn danger" type="button" data-act="wipe">Apagar tudo</button><button class="btn ghost" type="button" data-act="noWipe">Cancelar</button></div></div>`
      : '<div class="row"><button class="btn danger-o" type="button" data-act="askWipe">Apagar tudo deste navegador</button></div>';
    return sec('Apagar tudo', `<p class="hint">Apaga deste navegador a carteira, as preferências, os dados de referência, estas definições e o login. Para apagar só uma parte, usa os botões de Dados.</p>${body}`);
  };

  function paint() {
    // The focus stays on the control that was used, as the page is drawn again.
    const a = document.activeElement, keep = a && el.contains(a) ? [...a.attributes].map((x) => x.name).find((n) => n.startsWith('data-')) : null;
    const sel = keep ? `[${keep}="${a.getAttribute(keep)}"]` : '', at = a && a.matches('[data-frase]') ? [a.selectionStart, a.selectionEnd] : null;
    el.innerHTML = (ctx.demo ? '<p class="msg info sdemo">Na demonstração, o que mudares aqui vale só para esta visita.</p>' : '') + visita() + aspeto() + privacidade() + entrada() + atualizacao() + instalar() + copia() + apagar();
    for (const f of el.querySelectorAll('[data-frase]')) f.value = ui.frase[f.dataset.frase] || ''; // never in the HTML
    const f = sel && el.querySelector(sel);
    if (f) { f.focus(); if (at) f.setSelectionRange(...at); }
  }

  // Saves one file with everything; with a passphrase, encrypted first.
  async function save() {
    ui.pronto = null;
    let copy = makeBackup(get, new Date().toISOString());
    const fora = leftOut(get, copy);
    const falta = fora.length ? 'Ficou de fora o que a página não consegue ler: ' + fora.join(' · ') + '.' : '';
    if (!Object.keys(copy.partes).length) { ui.msg.copia = { t: 'Não há nada para guardar. ' + falta, tone: 'warn' }; paint(); return; }
    const errada = ui.cifrar ? checkFrase(ui.frase.a, ui.frase.b) : null;
    if (errada) { ui.msg.copia = { t: errada.t, tone: 'bad' }; paint(); el.querySelector(`[data-frase="${errada.campo}"]`).focus(); return; }
    // The date goes in the file too, so that a restore knows how old its backup is. This browser keeps it only once
    // there is a file: the reminder in Resumo counts from it.
    const hoje = isoToday(), app = JSON.stringify({ v: 1, ...ctx.app(), copia: hoje });
    copy = makeBackup((k) => (k === APP_KEY ? app : get(k)), new Date().toISOString());
    let text = JSON.stringify(copy);
    if (ui.cifrar) {
      ui.busy = 'save'; ui.msg.copia = null; paint();
      try { text = await encrypt(text, ui.frase.a); ui.frase = { r: ui.frase.r }; } catch { text = null; }
      ui.busy = '';
      if (text === null) { ui.msg.copia = { t: 'Este navegador não conseguiu cifrar a cópia: nenhum ficheiro foi guardado.', tone: 'bad' }; paint(); return; }
    }
    const name = 'folio-copia-' + (ui.cifrar ? 'cifrada-' : '') + hoje + '.json';
    await entrega({ name, text, hoje, extra: (ui.cifrar ? ' Só abre com a frase-passe.' : '') + (falta ? ' ' + falta : ''), falta });
  }
  // Hands the file over. Only then is there a backup, with its date; a file that still needs a tap waits for it.
  async function entrega(f) {
    const como = await guarda(f.name, f.text, 'application/json'), m = dito(como, f.name, 'Cópia guardada'), ok = guardado(como);
    if (ok) ctx.set({ copia: f.hoje });
    ui.pronto = ok || como === 'falhou' ? null : f;
    ui.msg.copia = { t: m.t + (ok ? f.extra : ''), tone: ok && f.falta ? 'warn' : m.tone };
    paint();
    if (!el.contains(document.activeElement)) { const b = el.querySelector('[data-act="save"]'); if (b) b.focus({ preventScroll: true }); } // its button is gone
  }

  // What the text of a chosen file has, to see before restoring.
  function show(text, nome) {
    const r = readBackup(text);
    ui.locked = null; ui.frase.r = '';
    if (r.ok) { ui.restore = { ...r, nome }; ui.msg.copia = null; } else ui.msg.copia = r.msgs[0];
  }
  async function unlock() {
    const K = ui.locked;
    ui.busy = 'open'; ui.msg.copia = null; paint();
    const text = await decrypt(K.box, ui.frase.r);
    ui.busy = ''; ui.frase.r = '';
    if (text === null) { ui.msg.copia = { t: NAO_ABRE, tone: 'bad' }; paint(); el.querySelector('[data-frase="r"]').focus(); return; }
    show(text, K.nome);
    paint();
    const h = el.querySelector('#sPrevH');
    if (h) h.focus();
  }

  const saved = (part, ok) => { ui.msg[part] = ok || ctx.demo ? null : { t: 'Este navegador não deixou guardar: vale só para esta visita.', tone: 'warn' }; };

  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.cifrar) { if (!ui.busy) { ui.cifrar = t.checked; ui.frase = { r: ui.frase.r }; ui.msg.copia = null; ui.pronto = null; } }
    else if (t.dataset.esconder) saved('privacidade', ctx.set({ esconder: t.checked }));
    else if (t.dataset.login) saved('entrada', ctx.set({ login: t.dataset.login }));
    else if (t.dataset.minutos) saved('entrada', ctx.set({ minutos: Number(t.value) }));
    else return;
    paint();
  });

  el.addEventListener('input', (e) => { if (e.target.dataset.frase) { if (ui.busy) paint(); else ui.frase[e.target.dataset.frase] = e.target.value; } });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset.frase) return;
    e.preventDefault();
    el.querySelector(e.target.dataset.frase === 'r' ? '[data-act="open"]' : '[data-act="save"]').click();
  });

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || ui.busy) return;
    const act = b.dataset.act;
    if (act === 'visita') { ctx.visita(); return; }
    if (b.dataset.tema) saved('aspeto', ctx.set({ tema: b.dataset.tema }));
    else if (act === 'save') { save(); return; }
    else if (act === 'entregar') { entrega(ui.pronto); return; }
    else if (act === 'keep') {
      processa(b, 'A pedir…', (v) => {
        ui.keeps = v;
        ui.msg.copia = v ? { t: 'O navegador aceitou: não apaga os dados do Folio sozinho. Se limpares tu os dados do navegador, só a cópia os recupera.', tone: 'ok' } : { t: 'O navegador não aceitou por agora. Guarda uma cópia: é a proteção que funciona sempre.', tone: 'warn' };
        paint();
        el.querySelector(v ? '[data-act="save"]' : '[data-act="keep"]').focus();
      }, askToKeep());
      return;
    }
    else if (act === 'pick') { el.querySelector('#sFile').click(); return; }
    else if (act === 'open') { unlock(); return; }
    else if (act === 'noRestore') { ui.restore = null; ui.locked = null; ui.frase.r = ''; ui.msg.copia = null; }
    else if (act === 'restore') {
      if (!applyBackup(ui.restore, localStorage)) { ui.restore = null; ui.msg.copia = { t: 'Este navegador não deixou guardar a cópia: ficou tudo como estava.', tone: 'bad' }; }
      else { try { sessionStorage.setItem(DONE, '1'); } catch { /* the page just says nothing */ } reload(); return; }
    } else if (act === 'askWipe') ui.confirm = true;
    else if (act === 'noWipe') ui.confirm = false;
    else if (act === 'wipe') {
      for (const k of ALL_KEYS) try { localStorage.removeItem(k); } catch { /* nothing kept */ }
      for (const k of ['money.login', 'money.acesso']) try { sessionStorage.removeItem(k); } catch { /* nothing kept */ }
      reload();
      return;
    } else return;
    paint();
    if (act === 'askWipe') el.querySelector('[data-act="wipe"]').focus();
    if (act === 'noWipe') el.querySelector('[data-act="askWipe"]').focus();
  });

  // A file chosen to restore: read here, never sent; nothing changes before "Restaurar".
  el.addEventListener('change', async (e) => {
    if (e.target.id !== 'sFile' || !e.target.files.length) return;
    const f = e.target.files[0];
    e.target.value = '';
    if (ui.busy) return;
    ui.restore = null; ui.locked = null; ui.pronto = null; ui.frase.r = '';
    if (f.size > MAX_CIFRADA) ui.msg.copia = { t: 'O ficheiro é grande demais para uma cópia do Folio.', tone: 'bad' };
    else {
      const text = await f.text(), box = readLocked(text);
      if (!box) show(text, f.name);
      else if (box.ok) { ui.locked = { box, nome: f.name }; ui.msg.copia = null; } else ui.msg.copia = box.msgs[0];
    }
    paint();
    const h = el.querySelector(ui.locked ? '[data-frase="r"]' : '#sPrevH');
    if (h) h.focus();
  });

  paint();
  const look = () => isKept().then((v) => { if (v !== ui.keeps) { ui.keeps = v; paint(); } });
  look();
  return { paint() { paint(); look(); } };
}
