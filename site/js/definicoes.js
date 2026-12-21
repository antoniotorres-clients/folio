// The Definições page: how the page behaves in this browser (app-settings.js). The investment preferences stay in
// Dados. Every change applies at once; in the demo it lasts for the visit only.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
import { MINUTOS } from './app-settings.js';
import { kept, makeBackup, leftOut, readBackup, applyBackup, ALL_KEYS, MAX_FILE } from './backup.js';
import { dt, isoToday } from './engine.js';
import { reload } from './unload.js';
import { isKept, askToKeep } from './keep.js';

const TEMA = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Do sistema']];
const LOCK = '<svg class="lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2"/><rect x="2.5" y="7" width="11" height="7.5" rx="1.5"/></svg>';

const sec = (title, body) => `<section class="step sset"><div class="sh"><h2>${esc(title)}</h2></div>${body}</section>`;
const msg = (m) => (m ? `<p class="msg ${m.tone}" role="status">${esc(m.t)}</p>` : '');
const kv = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const DONE = 'money.restored'; // in this tab: the restore reloads the page, which then says it went well

// ctx: { demo, app() -> the app settings, set(patch) -> true when this browser kept it, code: the refresh code (main.js) }
export function mountDefinicoes(el, ctx) {
  const ui = { msg: {}, restore: null, confirm: false, keeps: null };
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
    const what = 'O botão de atualizar, ao lado do total, traz os preços do dia (Xetra, pelo EODHD) e a taxa de depósito do BCE através do servidor da página.';
    if (ctx.demo || !ctx.code) return sec('Atualização', `<p class="hint">${what} Na demonstração os preços são fictícios e não se atualizam.</p>`);
    return sec('Atualização', `<p class="hint">${what} O servidor responde só às entradas autorizadas nele, porque as fontes dos preços só permitem uso pessoal: não há código para escrever.</p>
      ${kv([['Neste navegador', !ctx.code.has() ? 'sem chave: sai e entra outra vez' : ctx.code.sem && ctx.code.sem() ? 'esta entrada não recebe os dados do servidor' : 'ligado pela tua entrada'], ['Preços', 'no máximo dois pedidos por ETF e por dia, guardados no servidor até ao fecho da bolsa e, depois dele, até à abertura seguinte'], ['Última atualização', ctx.code.last()]])}
      <p class="snote">${LOCK}<span>Uma entrada autorizada recebe também os dados do Histórico e das Recomendações. A página só envia os ISIN, nunca unidades nem valores.</span></p>`);
  };

  // The backup: save one file with everything, or restore one after seeing what it has. Not in the demo, which keeps
  // nothing in this browser.
  const copia = () => {
    if (ctx.demo) return sec('Cópia de segurança', '<p class="hint">Guarda num ficheiro tudo o que este navegador tem para a página, para mudar de computador ou recuperar depois de limpar o navegador. Na demonstração não há nada guardado neste navegador.</p>');
    const has = kept(get), a = ctx.app();
    const R = ui.restore;
    const prev = R ? `<div class="step prev sprev">${'<div class="sh"><h2 tabindex="-1" id="sPrevH">Restaurar: ' + esc(R.nome) + '</h2><span class="state warn">ainda não restaurado</span></div>'}
        ${kv(R.resumo.concat(R.criado ? [['Cópia feita a', R.criado]] : []))}
        <p class="hint">Substitui tudo o que este navegador guarda para a página pelo que o ficheiro tem; o que o ficheiro não tiver é apagado daqui. O login fica como está.</p>
        <div class="row"><button class="btn" type="button" data-act="restore">Restaurar</button><button class="btn ghost" type="button" data-act="noRestore">Cancelar</button></div></div>` : '';
    return sec('Cópia de segurança', `<p class="hint">Tudo o que este navegador guarda para a página, num só ficheiro: a carteira importada, as preferências de Dados, os dados de referência, os da última atualização e estas definições. Serve para mudar de computador ou para recuperar depois de limpar o navegador. O login e a chave do servidor, que nasce dele, não vão na cópia.</p>
      ${kv([['Última cópia', a.copia ? dt(a.copia) : 'nunca'], ['Neste navegador', has.length ? has.join(' · ') : 'nada guardado'], ['Limpeza automática', ui.keeps === true ? 'este navegador não apaga os dados do Folio sozinho' : ui.keeps === false ? 'este navegador pode apagar os dados do Folio por falta de espaço ou de uso' : 'este navegador não diz se pode apagar os dados do Folio']])}
      <div class="row"><button class="btn" type="button" data-act="save"${has.length ? '' : ' disabled'}>Guardar uma cópia</button><button class="btn ghost" type="button" data-act="pick">Restaurar de um ficheiro</button>${ui.keeps === false && has.length ? '<button class="btn ghost" type="button" data-act="keep">Pedir ao navegador que não apague</button>' : ''}<input type="file" id="sFile" accept=".json,application/json" hidden></div>
      <p class="msg warn">O ficheiro tem os números da tua carteira, sem cifra. Guarda-o num sítio só teu.</p>
      ${msg(ui.msg.copia)}${prev}`);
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
    const sel = keep ? `[${keep}="${a.getAttribute(keep)}"]` : '';
    el.innerHTML = (ctx.demo ? '<p class="msg info sdemo">Na demonstração, o que mudares aqui vale só para esta visita.</p>' : '') + visita() + aspeto() + privacidade() + entrada() + atualizacao() + copia() + apagar();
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
    const act = b.dataset.act;
    if (act === 'visita') { ctx.visita(); return; }
    if (b.dataset.tema) saved('aspeto', ctx.set({ tema: b.dataset.tema }));
    else if (act === 'save') {
      let copy = makeBackup(get, new Date().toISOString());
      const fora = leftOut(get, copy);
      const falta = fora.length ? 'Ficou de fora o que a página não consegue ler: ' + fora.join(' · ') + '.' : '';
      if (!Object.keys(copy.partes).length) { ui.msg.copia = { t: 'Não há nada para guardar. ' + falta, tone: 'warn' }; paint(); return; }
      // The date goes in the file too, so that a restore knows how old its backup is.
      ctx.set({ copia: isoToday() });
      copy = makeBackup(get, new Date().toISOString());
      const name = 'folio-copia-' + isoToday() + '.json';
      const url = URL.createObjectURL(new Blob([JSON.stringify(copy)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      ui.msg.copia = { t: 'Cópia guardada no ficheiro ' + name + ', na pasta de transferências do navegador.' + (falta ? ' ' + falta : ''), tone: falta ? 'warn' : 'ok' };
    }
    else if (act === 'keep') {
      askToKeep().then((v) => {
        ui.keeps = v;
        ui.msg.copia = v ? { t: 'O navegador aceitou: não apaga os dados do Folio sozinho. Se limpares tu os dados do navegador, só a cópia os recupera.', tone: 'ok' } : { t: 'O navegador não aceitou por agora. Guarda uma cópia: é a proteção que funciona sempre.', tone: 'warn' };
        paint();
        el.querySelector(v ? '[data-act="save"]' : '[data-act="keep"]').focus();
      });
      return;
    }
    else if (act === 'pick') { el.querySelector('#sFile').click(); return; }
    else if (act === 'noRestore') { ui.restore = null; ui.msg.copia = null; }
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
    ui.restore = null;
    if (f.size > MAX_FILE) ui.msg.copia = { t: 'O ficheiro é grande demais para uma cópia do Folio.', tone: 'bad' };
    else {
      const r = readBackup(await f.text());
      if (r.ok) { ui.restore = { ...r, nome: f.name }; ui.msg.copia = null; } else ui.msg.copia = r.msgs[0];
    }
    paint();
    const h = el.querySelector('#sPrevH');
    if (h) h.focus();
  });

  paint();
  const look = () => isKept().then((v) => { if (v !== ui.keeps) { ui.keeps = v; paint(); } });
  look();
  return { paint() { paint(); look(); } };
}
