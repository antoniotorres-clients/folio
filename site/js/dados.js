// The Dados tab. In sight: whether the data is up to date, the CSV import with its preview and today's prices. In the
// topics: the data in use and the user's preferences, one closed row per subject with what is set. Nothing personal is
// in the code: every choice of the user is entered here and stays in this browser.
import { calc, fmt, dt, isoToday, days } from './engine.js';
import { preview, decodeCsv, MAX_CSV, TOO_BIG, typedNum, summary, oldReading, oldReadingMsg } from './csv.js';
import { EQUITY, DEFENSIVE } from './instruments.js';
import { makeInst } from './inst.js';
import { CLASSES, MAX_RELATORIO, bcePossivel } from './settings.js';
import { lab, atraso } from './historico.js';
import { TIPOS, MAX_FORA } from './fora.js';
import { RESIDENCIAS } from './residencia.js';
import { readForm, changedFields, carryOver } from './form-edits.js';
import { askBeforeLeaving } from './unload.js';
import { processa, ocupado } from './processar.js';
import { essencial, mais, abre } from './mais.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CLASS_COLOR = { acoes: 'var(--c-acoes)', defensivo: 'var(--c-def)', liquidez: 'var(--c-cash)' };
const SHOWN = 40;
const lista = (l) => l.join(', ').replace(/, ([^,]*)$/, ' e $1');
const conta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

// The conclusion of the page and the figure of each topic. The ages are those of Resumo (resumo.js): movements over
// 35 days, prices over 7 days or older than the last movement.
export function dadosVM(C, M, S, { broken = '', today = isoToday() } = {}) {
  S = S || {};
  const falta = (sem, o, v) => (!sem ? { v } : M ? { tone: 'warn', chip: o } : { v: o }); // without a portfolio, the import comes first
  const pf = S.perfil, fi = S.filtros, rg = (S.regras || []).length, lb = (S.lembretes || []).length, co = S.conta;
  const linhas = {
    perfil: falta(!pf || !S.risco, !pf ? 'por definir' : 'falta a queda que aceitas', pf ? 'alvo ' + CLASSES.map(([k]) => numVal((pf[k] || {}).alvo)).join('/') : ''),
    reserva: falta(!S.fundo, 'por definir', S.fundo ? conta(S.fundo.meses, 'mês', 'meses').replace('.', ',') + ' de despesas' : ''),
    plano: falta(!S.plano || !S.cenario, !S.plano ? 'por definir' : 'falta o cenário base', S.plano ? fmt(S.plano.mensal, S.plano.mensal % 1 ? 2 : 0) + ' € por mês' : ''),
    conta: { v: !co || typeof co.bruta !== 'number' ? 'taxa por definir' : numVal(co.bruta) + '% bruta' + (co.bce ? ', a do BCE' : '') },
    impostos: { v: (RESIDENCIAS[S.residencia] || {}).nome || 'residência por indicar' },
    regras: { v: rg || lb || S.revisao ? lista([rg && conta(rg, 'regra', 'regras'), lb && conta(lb, 'lembrete', 'lembretes'), S.revisao && 'revisões'].filter(Boolean)) : 'por escrever' },
    etf: { v: fi ? 'TER até ' + numVal(fi.terMax) + '%' : 'filtros por definir' },
  };
  if (broken) return { linhas, frase: { tone: 'bad', t: 'A carteira guardada não se consegue ler: importa o extrato completo para a substituir.' } };
  if (!C) return { linhas, frase: { tone: 'none', t: 'Falta o teu extrato: importa o CSV da Trade Republic para as páginas terem números.' } };
  const idade = Math.max(0, days(C.ref, today)), velhos = C.pos.filter((p) => p.pd < C.ref || days(p.pd, today) > 7), pd = C.pos.map((p) => p.pd).sort()[0];
  const fazer = [
    C.short.length && ' Há vendas sem compras suficientes: importa o extrato completo.',
    idade > 35 && ' O último movimento tem ' + idade + ' dias: importa um extrato novo.',
    velhos.length && ' Atualiza ' + (velhos.length === 1 ? 'o preço de ' : 'os preços de ') + lista(velhos.map((p) => p.tk)) + '.',
    Object.values(linhas).some((x) => x.tone) && ' Faltam preferências de que as outras páginas precisam.',
  ].filter(Boolean);
  return { linhas, frase: { tone: C.short.length || idade > 90 ? 'bad' : fazer.length ? 'warn' : 'ok',
    t: 'Tens movimentos até ' + dt(C.ref) + (pd ? ' e preços de ' + dt(pd) + (C.pos.some((p) => p.pd !== pd) ? ' ou depois' : '') : '') + '.' + (fazer.join('') || ' Está tudo em dia.') } };
}

// The topic of a problem that check() found (settings.js), by how its message starts; '' when it is of no topic.
const TOPICO = [[/^(Perfil|Risco|Concentração)/, 'perfil'], [/^(Fundo de emergência|Património fora|Poupança)/, 'reserva'], [/^(Plano|Cenário)/, 'plano'], [/^Conta/, 'conta'],
  [/^(Residência|Relatório|Rendimento)/, 'impostos'], [/^(Regras|Revisões|Lembretes)/, 'regras'], [/^(Filtros|Instrumentos)/, 'etf']];
export const topicoDe = (msg) => (TOPICO.find(([r]) => r.test(msg)) || [0, ''])[1];

const msgs = (list, live = true) => `<div class="msgs"${live ? ' role="status"' : ''}>${(list || []).map((m) => `<p class="msg ${m.tone}">${esc(m.t)}</p>`).join('')}</div>`;
const kv = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="n">${esc(v)}</dd></div>`).join('')}</dl>`;
const head = (no, title, extra = '') => `<div class="sh">${no ? `<span class="no">${no}</span>` : ''}<h2>${esc(title)}</h2>${extra}</div>`;
const ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.4 8.6A5.5 5.5 0 1 1 11.9 4"/><path d="M13.2 1.9v3.4H9.8"/></svg>';
// A number as a form shows it: 2,5 and not 2.5; nothing when unset.
const numVal = (v) => (typeof v === 'number' && isFinite(v) ? String(v).replace('.', ',') : '');
// One year of the Trade Republic tax report in the form.
function relRow(r = {}) {
  const n = (k, label) => `<input class="in n" type="text" inputmode="decimal" autocomplete="off" data-r="${k}" value="${esc(numVal(r[k]))}" aria-label="${label}">`;
  return `<tr data-rel><td data-l="Ano"><input class="in n" type="text" inputmode="numeric" autocomplete="off" maxlength="4" data-r="ano" value="${esc(r.ano || '')}" aria-label="Ano"></td>
    <td data-l="Juros da entidade alemã (E21, €)">${n('juros', 'Juros da entidade alemã, código E21, em euros')}</td>
    <td data-l="Vendas: realização (€)">${n('rea', 'Vendas: realização, em euros')}</td>
    <td data-l="Vendas: aquisição e despesas (€)">${n('aq', 'Vendas: aquisição e despesas, em euros')}</td>
    <td class="c"><button type="button" class="textbtn" data-act="relDel">Apagar</button></td></tr>`;
}
// One line of wealth outside Trade Republic in the form; only an account can be the emergency fund.
let foraSeq = 0;
function foraRow(x = {}) {
  const i = ++foraSeq, tipo = x.tipo || 'conta';
  return `<tr data-fora><td data-l="Nome"><input class="in" type="text" maxlength="60" autocomplete="off" data-f="nome" value="${esc(x.nome || '')}" aria-label="Nome da linha" placeholder="por exemplo, Depósito a prazo"></td>
    <td data-l="Tipo"><select class="in" data-f="tipo" aria-label="Tipo">${TIPOS.map(([k, t]) => `<option value="${k}"${k === tipo ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
    <td data-l="Valor (€)"><input class="in n" type="text" inputmode="decimal" autocomplete="off" data-f="v" value="${esc(numVal(x.v))}" aria-label="Valor em euros"></td>
    <td data-l="Data do valor"><input class="in n" type="date" data-f="d" value="${esc(x.d || '')}" aria-label="Data do valor"></td>
    <td data-l="Fundo de emergência" class="c"><label class="fchk" for="fo${i}"><input type="checkbox" id="fo${i}" data-f="fundo"${x.fundo && tipo === 'conta' ? ' checked' : ''}${tipo === 'conta' ? '' : ' disabled'}><span class="vh">É o fundo de emergência</span></label></td>
    <td class="c"><button type="button" class="textbtn" data-act="foraDel">Apagar</button></td></tr>`;
}

// app: { demo, sample, M, broken (why the portfolio kept cannot be used, or ''), S, setData(M) -> saved, setSettings(S) -> problems, clearData(), clearSettings(), refresh(),
//   mkt() -> what the last refresh kept (refresh.js) }
export function mountDados(el, app) {
  const ui = { imp: null, impMsgs: app.broken ? [{ t: 'A página não consegue ler a carteira guardada neste navegador: ' + app.broken + '. Não foi apagada: importar o extrato completo substitui-a.', tone: 'bad' }] : [], paste: false, txt: '', draft: {}, priceMsgs: [], prefMsgs: [], copy: '', confirm: '', held: '' };
  el.innerHTML = `
    <div id="dEss"></div><div id="dImp"></div><div id="dPrev"></div><div id="dPx"></div><div id="dPref"></div>`;
  const part = (id) => el.querySelector('#' + id);
  const inst = () => makeInst((app.S || {}).instrumentos, (app.M || {}).classes);
  const C = () => (app.M ? calc(app.M, inst()) : null);
  const base = () => (app.sample ? null : app.M); // a file is never merged with the fictional demo portfolio

  // ---------- The conclusion ----------
  const vm = () => dadosVM(C(), app.M, app.S, { broken: app.broken });
  function paintEss() {
    const old = app.M && oldReading(app.M) ? `<p class="hint">${esc(oldReadingMsg(app.M))}</p>` : '';
    part('dEss').innerHTML = essencial(vm().frase, old + '<p class="hint demoonly">Na demonstração, o que mudares aqui vale só para esta visita.</p>') + (ui.ver || '');
  }

  // ---------- 1. Import ----------
  function paintImp() {
    const b = base();
    part('dImp').innerHTML = `<section class="step">${head(1, 'Importar o CSV')}
      <p class="hint">${b
        ? 'Serve o histórico completo ou só os meses mais recentes, desde que comece em ' + esc(dt(b.ref)) + ' ou antes. O que vier no ficheiro substitui o que a página tem entre a primeira e a última data do ficheiro; o resto mantém-se.'
        : 'Carrega o extrato de transações (CSV) da app Trade Republic: a página refaz com ele as posições, os lotes, os depósitos, os juros e o saldo da conta. Usa o histórico completo, desde a abertura da conta: os lotes FIFO e as mais-valias precisam de todas as compras.'} Nada muda antes de carregares em Aplicar.</p>
      <div class="row"><button class="btn" type="button" data-act="pick">Escolher o ficheiro CSV</button><input type="file" id="dFile" accept=".csv,text/csv,text/plain" hidden>
      <button class="textbtn" type="button" data-act="paste" aria-expanded="${ui.paste}">${ui.paste ? 'Esconder o texto colado' : 'Colar o conteúdo do CSV em vez do ficheiro'}</button></div>
      ${ui.paste ? `<label class="fld wide"><span>Conteúdo do CSV, com a linha de cabeçalho</span><textarea class="in" id="dTxt" rows="6" spellcheck="false" placeholder="datetime,date,account_type,category,type,...">${esc(ui.txt)}</textarea></label>
      <div class="row"><button class="btn ghost" type="button" data-act="readTxt">Ler o texto colado</button></div>` : ''}
      ${msgs(ui.impMsgs)}</section>`;
  }

  // src: the file read, to read it again for another account.
  function run(text, nome, enc = 'utf-8', conta) {
    ui.imp = null; ui.novosOk = false; ui.src = { text, nome, enc };
    const r = preview(text, nome, base(), inst(), isoToday(), { enc, ...(conta !== undefined ? { conta } : {}) });
    ui.impMsgs = r.msgs;
    if (r.ok) ui.imp = r;
    paintImp(); paintPrev();
    if (ui.imp) part('dPrev').querySelector('h2').focus();
  }

  // ---------- Preview ----------
  function paintPrev() {
    const I = ui.imp;
    if (!I) { part('dPrev').innerHTML = ''; return; }
    const n = I.novos.length;
    const lab = I.ref0
      ? (n ? n + ' movimento(s) depois de ' + dt(I.ref0) : 'Nenhum movimento depois de ' + dt(I.ref0) + '.')
      : n + ' movimento(s) no ficheiro';
    const rows = I.novos.slice(-SHOWN);
    part('dPrev').innerHTML = `<section class="step prev">${head('', 'Pré-visualização: ' + I.nome, '<span class="state warn">ainda não aplicado</span>')}
      ${I.contas.length > 1 ? `<label class="fld csvconta"><span>Conta a importar</span><select class="in" id="dConta"><option value=""${I.conta ? '' : ' selected'}>Todas, juntas</option>${I.contas.map((c) => `<option value="${esc(c.id)}"${I.conta === c.id ? ' selected' : ''}>${esc(c.id)} (${c.n} ${c.n === 1 ? 'linha' : 'linhas'})</option>`).join('')}</select></label>` : ''}
      ${kv(I.stats)}
      ${msgs(I.log, false)}
      <p class="hint">${esc(lab)}${n > SHOWN ? ' (os ' + SHOWN + ' mais recentes)' : ''}${n ? ':' : ''}</p>
      ${n ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Data</th><th>Tipo</th><th>Produto</th><th class="r">Unidades</th><th class="r">Efeito na conta</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td class="n">${esc(r.data)}</td><td>${esc(r.tipo)}</td><td>${esc(r.tk)}</td><td class="r n"${r.un ? ' data-mask="•••"' : ''}>${esc(r.un)}</td><td class="r n">${esc(r.val)}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
      ${I.rever ? `<label class="chk"><input type="checkbox" id="dNovos"${ui.novosOk ? ' checked' : ''}><span>${I.tipos.length ? 'Revi os tipos de linha novos e os avisos, e quero aplicar o ficheiro assim.' : 'Revi os avisos e quero aplicar o ficheiro assim.'}</span></label>` : ''}
      <div class="row"><button class="btn" type="button" data-act="apply"${I.block || (I.rever && !ui.novosOk) ? ' disabled' : ''}>Aplicar à carteira</button><button class="btn ghost" type="button" data-act="cancel">Cancelar</button></div>
    </section>`;
    part('dPrev').querySelector('h2').tabIndex = -1;
  }

  // ---------- 2. Prices ----------
  function paintPx() {
    const c = C();
    if (!c || !c.pos.length) { part('dPx').innerHTML = ''; return; }
    const today = isoToday();
    part('dPx').innerHTML = `<section class="step">${head(2, 'Preços do dia')}
      <p class="hint">O CSV só tem o preço de cada compra. ${app.demo ? 'Na demonstração os preços são fictícios e não se atualizam; podes escrever outros para ver o efeito.' : 'Numa entrada autorizada no servidor, o botão de atualizar, ao lado do total ou aqui em baixo, traz a cotação do dia. Em qualquer entrada podes escrever o preço por unidade que a app mostra: fica até à próxima atualização.'} Os campos vazios ficam como estão.</p>
      <table class="tbl px"><thead><tr><th>Produto</th><th>Preço em uso</th><th>Escrever à mão (€)</th></tr></thead><tbody>
      ${c.pos.map((p) => `<tr><td><b>${esc(p.tk)}</b><span class="sub">${esc(p.nome)}</span></td>
        <td data-l="Preço em uso"><span class="n">${esc(fmt(p.preco, 2))} €</span><span class="sub n">${esc(dt(p.pd))}${p.ph ? ' ' + esc(p.ph) : ''} · ${esc(p.psrc)}${days(p.pd, today) > 7 ? ' · <b class="old">há mais de 7 dias</b>' : ''}</span></td>
        <td data-l="Escrever à mão (€)"><input class="in n" type="text" inputmode="decimal" autocomplete="off" data-px="${esc(p.isin)}" value="${esc(ui.draft[p.isin] ?? '')}" aria-label="Preço de hoje de ${esc(p.tk)}, em euros" placeholder="ex.: ${esc(fmt(p.preco, 2))}"></td></tr>`).join('')}
      </tbody></table>
      <div class="row"><button class="btn" type="button" data-act="refresh"${app.demo ? ' disabled' : ''}>${ICON}Atualizar agora</button><button class="btn ghost" type="button" data-act="prices">Guardar os preços escritos</button></div>
      ${msgs(ui.priceMsgs)}</section>`;
  }

  function savePrices() {
    const cur = app.M, np = { ...cur.precos }, warn = [], tk = (isin) => inst()(isin, (cur.nomes || {})[isin]).tk;
    let n = 0;
    for (const [isin, raw] of Object.entries(ui.draft)) {
      if (String(raw).trim() === '') continue;
      const v = typedNum(raw);
      if (v === null) { warn.push({ t: tk(isin) + ': não é um número, ignorado.', tone: 'bad' }); continue; }
      if (v <= 0 || v > 100000) { warn.push({ t: tk(isin) + ': preço inválido, ignorado.', tone: 'bad' }); continue; }
      const old = ((cur.precos || {})[isin] || {}).p;
      if (old && Math.abs(v / old - 1) > 0.3) warn.push({ t: tk(isin) + ': preço ' + Math.round(Math.abs(v / old - 1) * 100) + '% diferente do anterior. Confirma que é o preço por unidade em euros.', tone: 'warn' });
      np[isin] = { p: v, d: isoToday(), src: 'escrito por ti' };
      n++;
    }
    if (!n) { ui.priceMsgs = warn.length ? warn : [{ t: 'Nenhum preço novo para guardar.', tone: 'warn' }]; paintPx(); return; }
    ui.draft = {};
    const saved = app.setData({ ...cur, precos: np });
    ui.priceMsgs = [{ t: n + ' preço(s) guardado(s) com a data de hoje.' + (saved ? '' : ' Não foi possível guardar neste navegador.'), tone: saved ? 'ok' : 'warn' }].concat(warn);
    paintAll(false);
  }

  // ---------- 3. Preferences ----------
  function heldKey() { const c = C(); return c ? c.pos.map((p) => p.isin).join(',') : null; }

  function etfOptions(list, extra, chosen) {
    const seen = new Set(), opts = [];
    for (const e of list.concat(extra)) if (!seen.has(e.isin)) { seen.add(e.isin); opts.push(e); }
    if (chosen && !seen.has(chosen)) opts.push({ isin: chosen, tk: chosen, nome: '' });
    return '<option value="">por definir</option>' + opts.map((e) => `<option value="${esc(e.isin)}"${e.isin === chosen ? ' selected' : ''}>${esc(e.tk)}${e.nome ? ' · ' + esc(e.nome) : ''}</option>`).join('');
  }

  // What the user typed and has not saved stays when the form is drawn again from settings changed elsewhere (the setup,
  // Calendário, a refresh): only the fields they changed go on top of the new ones. fresh: drop it (saved, or undone).
  const TABLES = ['dFora', 'dRel'];
  let form0 = null; // the form as it was drawn, before any change
  const form = () => part('dPref').querySelector('form');
  const edits = () => (form0 && form() ? changedFields(form0, readForm(form(), TABLES)) : []);
  // The line with the save button follows the reader down the form while there is something to save or to say.
  function mark() {
    const n = edits().length, bar = part('dPref').querySelector('.psave');
    bar.classList.toggle('on', n > 0 || ui.prefMsgs.length > 0);
    bar.querySelector('.pend').hidden = !n;
    const meus = new Set(edits().map(topico));
    for (const d of form().querySelectorAll('.mt')) d.querySelector('.porg').hidden = !meus.has(d.id);
  }
  // The topic a field of the form is in (its id), and a topic opened so that the reader sees what is there.
  const topico = (k) => { const x = k[0] === '#' ? form().querySelector(k) : form().elements[k]; return (x.closest ? x : x[0]).closest('.mt').id; };
  const abrir = (id) => abre('dados', id.replace('dados-', ''));

  function paintPref(fresh = false) {
    const old = form(), mine = fresh ? [] : edits(), typed = mine.length ? readForm(old, TABLES) : null;
    for (const k of mine) abrir(topico(k)); // what is not saved is never only inside a closed row
    seen.S = app.S;
    const S = app.S || {}, rg = S.regras || [], rv = S.revisao || {}, lb = S.lembretes || [], cx = S.concentracao || {}, fx = S.filtros || {}, pf = S.perfil || {}, ri = S.risco || {}, fu = S.fundo || {}, pl = S.plano || {}, ce = S.cenario || {}, co = S.conta || {}, own = S.instrumentos || {};
    const c = C(), pub = makeInst({}, (app.M || {}).classes);
    const held = c ? c.pos : [];
    ui.held = heldKey();
    const inp = (name, v, label, ph = '', cls = '') => `<input class="in n ${cls}" type="text" inputmode="decimal" autocomplete="off" name="${name}" value="${esc(numVal(v))}" aria-label="${esc(label)}"${ph ? ` placeholder="${esc(ph)}"` : ''}>`;
    const fld = (label, inner, cls = '') => `<label class="fld ${cls}"><span>${label}</span>${inner}</label>`;
    const heldBy = (classe) => held.filter((p) => p.classe === classe && !p.acao).map((p) => ({ isin: p.isin, tk: p.tk, nome: p.nome }));
    const L = vm().linhas, tema = (id, t, html) => ({ id, t, ...L[id], html });
    const M = mais('dados', [
      { id: 'uso', t: 'Dados em uso e de referência', v: '', html: '<div id="dInfo"></div><div id="dRef"></div>' },
      tema('perfil', 'Perfil e risco', `<fieldset><legend>Perfil: alvo e banda de cada classe, em % do património</legend>
          <div class="pgrid"><span class="e"></span><span class="ph">Alvo</span><span class="ph">Mínimo</span><span class="ph">Máximo</span><span class="ph fnh">Para que serve</span>
          ${CLASSES.map(([k, nome]) => { const x = pf[k] || {}; return `<span class="cl"><i style="background:${CLASS_COLOR[k]}"></i>${nome}</span>
            ${inp(`p.${k}.alvo`, x.alvo, nome + ', alvo (%)', 'alvo', 'pct')}${inp(`p.${k}.min`, x.min, nome + ', mínimo da banda (%)', 'mín.', 'pct')}${inp(`p.${k}.max`, x.max, nome + ', máximo da banda (%)', 'máx.', 'pct')}
            <input class="in fn" type="text" name="p.${k}.funcao" value="${esc(x.funcao || '')}" aria-label="${nome}, para que serve" placeholder="opcional">`; }).join('')}
          </div><p class="sum n" id="dSum"></p></fieldset>
        <fieldset><legend>Risco: a queda que aceitas, em % do património</legend><div class="frow">
          ${fld('Queda temporária mínima', inp('r.min', ri.min, ''))}${fld('Queda temporária máxima', inp('r.max', ri.max, ''))}${fld('Perda num ano civil (opcional)', inp('r.ano', ri.ano, ''))}${fld('Peso máximo de um ETF nas ações (opcional)', inp('x.max', cx.max, ''))}</div></fieldset>`),
      tema('reserva', 'Fundo de emergência e património fora', `<fieldset><legend>Fundo de emergência</legend><div class="frow">
          ${fld('Despesas fixas por mês (€)', inp('f.despesas', fu.despesas, ''))}${fld('Meses de despesas', inp('f.meses', fu.meses, ''))}</div>
          <p class="hint">Se o fundo está noutro banco, marca essa conta em Património fora da Trade Republic. Sem marca, conta a liquidez da Trade Republic.</p></fieldset>
        <fieldset class="fora"><legend>Património fora da Trade Republic</legend>
          <p class="hint">O que tens noutros sítios, para o Resumo, o Risco e o Plano verem o quadro todo. Escreve o valor e a data em que o viste; atualiza quando mudar. Não entra no perfil nem nas bandas, que medem só a carteira da Trade Republic. As dívidas escrevem-se como valor positivo.</p>
          <table class="tbl fora"><thead><tr><th>Nome</th><th>Tipo</th><th>Valor (€)</th><th>Data do valor</th><th class="c">Fundo de emergência</th><th><span class="vh">Apagar</span></th></tr></thead>
          <tbody id="dFora">${(S.fora && S.fora.length ? S.fora : [{}]).map(foraRow).join('')}</tbody></table>
          <div class="row"><button type="button" class="btn ghost" data-act="foraAdd"${(S.fora || []).length >= MAX_FORA ? ' disabled' : ''}>Acrescentar uma linha</button><span class="hint">até ${MAX_FORA} linhas; uma linha vazia não conta</span></div>
          <div class="frow">${fld('Poupança mensal (€)', inp('po.mensal', S.poupanca, ''))}</div>
          <p class="hint">O que sobra por mês, em média, depois das despesas. O Plano compara-a com o reforço mensal.</p></fieldset>`),
      tema('plano', 'Plano de reforço e cenários', `<fieldset><legend>Plano de reforço</legend><div class="frow">
          ${fld('Início', `<input class="in n" type="date" name="pl.inicio" value="${esc(pl.inicio || '')}">`)}${fld('Valor por mês (€)', inp('pl.mensal', pl.mensal, ''))}
          ${fld('ETF defensivo', `<select class="in" name="pl.defIsin">${etfOptions(DEFENSIVE, heldBy('Defensivo'), pl.defIsin)}</select>`, 'wide')}
          ${fld('ETF de reforço das ações', `<select class="in" name="pl.acoesIsin">${etfOptions(heldBy('Ações'), EQUITY, pl.acoesIsin)}</select>`, 'wide')}</div>
          <label class="chk"><input type="checkbox" name="pl.fase1"${pl.fase1 ? ' checked' : ''}><span>Fase 1: todo o reforço vai para o ETF defensivo até o defensivo chegar ao alvo; depois divide-se pelos alvos do perfil.</span></label></fieldset>
        <fieldset><legend>Cenários: retorno anual esperado, em %</legend><div class="frow">
          ${fld('Ações', inp('c.acoes', ce.acoes, ''))}${fld('Defensivo', inp('c.defensivo', ce.defensivo, ''))}</div>
          <p class="hint">A conta rende nos três cenários a taxa indicada em Conta, líquida de IRS. Opcional, para a Projeção comparar três cenários:</p><div class="frow">
          ${fld('Ações, prudente', inp('c.p.acoes', (ce.prudente || {}).acoes, ''))}${fld('Defensivo, prudente', inp('c.p.defensivo', (ce.prudente || {}).defensivo, ''))}${fld('Ações, favorável', inp('c.f.acoes', (ce.favoravel || {}).acoes, ''))}${fld('Defensivo, favorável', inp('c.f.defensivo', (ce.favoravel || {}).defensivo, ''))}</div></fieldset>`),
      tema('conta', 'Conta: taxa e entidade', `<fieldset class="conta"><legend class="vh">Conta</legend>
          <p class="hint">A taxa anual bruta que a conta paga. A Trade Republic segue a taxa de depósito do BCE, que muda quando o BCE a muda.</p>
          <div role="radiogroup" aria-label="Taxa da conta">
          <label class="chk"><input type="radio" name="k.modo" value="bce"${co.bce ? ' checked' : ''}${bcePossivel(app.mkt ? app.mkt().bce : null, co) ? '' : ' disabled'}><span>Segue a taxa do BCE<span class="ecbslot">${ecbLine()}</span></span></label>
          <label class="chk"><input type="radio" name="k.modo" value="propria"${co.bce ? '' : ' checked'}><span>Outra taxa, escrita por mim</span></label></div>
          <div class="frow" id="dTaxa"${co.bce ? ' hidden' : ''}>${fld('Taxa bruta anual (%)', inp('k.bruta', co.bruta, ''))}${fld('Desde (opcional)', `<input class="in n" type="date" name="k.desde" value="${esc(co.bce ? '' : co.desde || '')}">`)}</div>
          <div class="frow suc">${fld('Na sucursal portuguesa (IBAN PT) desde', `<input class="in n" type="date" name="k.pt" value="${esc(S.sucursal && S.sucursal !== 'alema' ? S.sucursal : '')}">`, 'wide')}</div>
          <label class="chk"><input type="checkbox" name="k.alema"${S.sucursal === 'alema' ? ' checked' : ''}><span>A conta ainda está na entidade alemã (IBAN DE).</span></label>
          <p class="hint">Separa os juros que se declaram no Anexo J (entidade alemã) dos que já têm o imposto retido (sucursal portuguesa). Sem data, a Fiscalidade usa a da migração (MIGRATION) do CSV, se existir.</p></fieldset>`),
      tema('impostos', 'Impostos: residência, Relatório Fiscal e rendimento', `<fieldset class="irs"><legend class="vh">Impostos: residência, Relatório Fiscal e rendimento</legend>
          <div class="frow resid">${fld('Residência fiscal', `<select class="in" name="ir.resid"><option value="">por indicar (conta como continente)</option>${Object.values(RESIDENCIAS).map((r) => `<option value="${r.k}"${S.residencia === r.k ? ' selected' : ''}>${esc(r.nome)}</option>`).join('')}</select>`, 'wide')}</div>
          <p class="hint">Os Açores e a Madeira têm taxas de IRS próprias. A escolha vale para todos os anos da página.</p>
          <p class="hint">Copia do Relatório Fiscal da Trade Republic os valores de cada ano. A Fiscalidade compara-os com o que o CSV dá. Sem vendas nesse ano, deixa a realização e a aquisição vazias.</p>
          <table class="tbl irs"><thead><tr><th>Ano</th><th>Juros da entidade alemã (E21, €)</th><th>Vendas: realização (€)</th><th>Vendas: aquisição e despesas (€)</th><th><span class="vh">Apagar</span></th></tr></thead>
          <tbody id="dRel">${(S.relatorio && S.relatorio.length ? S.relatorio : [{}]).map(relRow).join('')}</tbody></table>
          <div class="row"><button type="button" class="btn ghost" data-act="relAdd"${(S.relatorio || []).length >= MAX_RELATORIO ? ' disabled' : ''}>Acrescentar um ano</button></div>
          <div class="frow">${fld('Ano do rendimento', `<input class="in n" type="text" inputmode="numeric" maxlength="4" autocomplete="off" name="ir.ano" value="${esc((S.rendimento || {}).ano || new Date().getFullYear())}">`)}${fld('Rendimento coletável (€)', inp('ir.v', (S.rendimento || {}).v, ''))}</div>
          <p class="hint">Da nota de liquidação do IRS, ou a tua estimativa para este ano, sem as mais-valias dos ETF: a Fiscalidade soma as das vendas do CSV e as de uma venda hoje. Decide se uma venda de lotes com menos de 365 dias obriga ao englobamento, e se escolhê-lo sai mais barato do que a taxa das mais-valias. Para decidir na declaração do ano anterior, indica aqui o rendimento desse ano.</p></fieldset>`),
      tema('regras', 'Regras, revisões e lembretes', `<fieldset><legend>As tuas regras (aparecem no Plano)</legend>
          ${fld('Uma por linha, até 8', `<textarea class="in" name="g.regras" rows="4">${esc(rg.join('\n'))}</textarea>`, 'wide')}</fieldset>
        <fieldset><legend>Revisões da carteira (aparecem no Calendário)</legend><div class="frow">
          ${fld('Frequência', `<select class="in" name="v.freq"><option value="">sem revisões</option>${[[1, 'mensal'], [3, 'trimestral'], [6, 'semestral'], [12, 'anual']].map(([k, t]) => `<option value="${k}"${rv.freq === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`)}${fld('Data de uma revisão', `<input class="in n" type="date" name="v.desde" value="${esc(rv.desde || '')}">`)}</div></fieldset>
        <fieldset><legend>Lembretes (aparecem no Calendário)</legend>
          ${fld('Um por linha, até 12; uma data no início (dd/mm/aaaa) põe-no na data', `<textarea class="in" name="g.lembretes" rows="4">${esc(lb.map((r) => (r.d ? dt(r.d) + ' ' : '') + r.t).join('\n'))}</textarea>`, 'wide')}</fieldset>`),
      tema('etf', 'Filtros e correções dos ETF', `<fieldset><legend>Filtros dos ETF (Recomendações)</legend><div class="frow">
          ${fld('TER máxima (%)', inp('x.terMax', fx.terMax, ''))}${fld('TER máxima em mais risco (opcional)', inp('x.terRisco', fx.terRisco, ''))}${fld('Dimensão mínima (M€)', inp('x.aumMin', fx.aumMin, ''))}${fld('Anos de histórico mínimos', inp('x.anosMin', fx.anosMin, ''))}${fld('Domicílios (códigos)', `<input class="in" name="x.dom" value="${esc((fx.domicilios || []).join(', '))}" placeholder="IE, LU">`)}</div>
          <label class="chk"><input type="checkbox" name="x.acc"${fx.acumulacao ? ' checked' : ''}><span>Só ETF de acumulação.</span></label></fieldset>
        ${held.length ? `<fieldset><legend>Instrumentos: corrige o que a página assume</legend>
          <p class="hint">Vazio fica o valor público ou, num produto que a página não conhece, a classificação pelo nome.</p>
          <table class="tbl ins"><thead><tr><th>Produto</th><th>Classe</th><th>EUA (%)</th><th>TER (%)</th></tr></thead><tbody>
          ${held.map((p) => { const o = own[p.isin] || {}, pb = pub(p.isin, (app.M.nomes || {})[p.isin]); return `<tr><td><b>${esc(p.tk)}</b><span class="sub">${esc(pb.auto ? pb.auto : 'valores públicos')}</span></td>
            <td data-l="Classe"><select class="in" name="i.${esc(p.isin)}.classe" aria-label="Classe de ${esc(p.tk)}"><option value="">${esc(pb.classe)}${pb.auto && !pb.acao ? ' (pelo nome)' : ''}</option>${['Ações', 'Defensivo'].map((k) => `<option${o.classe === k ? ' selected' : ''}>${k}</option>`).join('')}</select></td>
            <td data-l="EUA (%)">${inp(`i.${p.isin}.eua`, o.eua, 'Peso dos EUA em ' + p.tk + ' (%)', pb.eua === null ? 'n/d' : fmt(pb.eua, 1))}</td>
            <td data-l="TER (%)">${inp(`i.${p.isin}.ter`, o.ter, 'TER de ' + p.tk + ' (%)', pb.ter.replace('%', ''))}</td></tr>`; }).join('')}
          </tbody></table></fieldset>` : ''}`),
    ], { nota: 'As tuas preferências, uma linha por tema com o que está definido, e os dados em uso. Um tema vazio fica por definir, e as páginas que precisam dele dizem o que falta.',
      caixa: ([uso, ...temas]) => `${uso}
      <form id="dPrefForm" novalidate>${temas.join('\n')}
        <div class="psave"><p class="hint">Aceita vírgula ou ponto nas casas decimais. O perfil, o objetivo, a reserva, o plano e os hábitos também se preenchem passo a passo em <a href="#perfil">Perfil</a>.</p>
        <div class="row"><button class="btn" type="submit">Guardar preferências</button><span class="pend" hidden><span role="status">Alterações por guardar</span> <button class="textbtn" type="button" data-act="prefUndo">Desfazer</button></span></div>
        ${msgs(ui.prefMsgs)}</div>
      </form>` });
    ui.ver = M.ver;
    part('dPref').innerHTML = M.area;
    for (const h of form().querySelectorAll('.mt > summary h3')) h.insertAdjacentHTML('afterend', '<span class="state warn porg" hidden>por guardar</span>');
    paintEss(); paintInfo(); paintRef();
    form0 = readForm(form(), TABLES);
    if (typed) {
      carryOver(old, form(), typed, mine);
      el.querySelector('#dTaxa').hidden = form().elements['k.modo'].value === 'bce';
      el.querySelector('[data-act="foraAdd"]').disabled = el.querySelector('#dFora').children.length >= MAX_FORA;
      el.querySelector('[data-act="relAdd"]').disabled = el.querySelector('#dRel').children.length >= MAX_RELATORIO;
    }
    sum();
    mark();
  }

  function sum() {
    const f = part('dPref').querySelector('form');
    if (!f) return;
    const v = CLASSES.map(([k]) => typedNum(f.elements[`p.${k}.alvo`].value));
    const out = part('dPref').querySelector('#dSum');
    if (v.every((x) => x === null)) { out.textContent = ''; return; }
    const s = Math.round(v.reduce((a, x) => a + (x || 0), 0) * 100) / 100;
    out.textContent = 'Soma dos alvos: ' + fmt(s, s % 1 ? 1 : 0) + '%' + (s === 100 ? '' : ' (tem de dar 100%)');
    out.className = 'sum n ' + (s === 100 ? 'ok' : 'warn');
  }

  // The settings from the form. A group left empty is left out; a field with text that is not a number becomes null,
  // so the check names it.
  function readPref(f) {
    const get = (n) => String((f.elements[n] || {}).value ?? '').trim();
    const N = (n) => { const s = get(n); return s === '' ? undefined : typedNum(s); };
    const any = (o) => Object.values(o).some((x) => x !== undefined && x !== ''); // null (text that is not a number) counts
    const S = { v: 1 };
    const perfil = {};
    let pfAny = false;
    for (const [k] of CLASSES) {
      perfil[k] = { alvo: N(`p.${k}.alvo`), min: N(`p.${k}.min`), max: N(`p.${k}.max`), funcao: get(`p.${k}.funcao`) };
      if (any(perfil[k])) pfAny = true;
    }
    if (pfAny) S.perfil = perfil;
    const risco = { min: N('r.min'), max: N('r.max'), ano: N('r.ano') };
    if (any(risco)) S.risco = risco;
    const fundo = { despesas: N('f.despesas'), meses: N('f.meses') };
    if (any(fundo)) S.fundo = fundo;
    const plano = { inicio: get('pl.inicio') || null, mensal: N('pl.mensal'), defIsin: get('pl.defIsin'), acoesIsin: get('pl.acoesIsin') };
    if (plano.inicio || any({ m: plano.mensal, d: plano.defIsin, a: plano.acoesIsin })) S.plano = { ...plano, fase1: f.elements['pl.fase1'].checked };
    // The account's net rate came from the base scenario before 2026-12-15; a value kept there stays as it was.
    const cenario = { acoes: N('c.acoes'), defensivo: N('c.defensivo') };
    const segue = f.elements['k.modo'].value === 'bce';
    if (!segue && !N('k.bruta') && (app.S || {}).cenario && (app.S.cenario.conta !== undefined)) cenario.conta = app.S.cenario.conta;
    const pru = { acoes: N('c.p.acoes'), defensivo: N('c.p.defensivo') }, fav = { acoes: N('c.f.acoes'), defensivo: N('c.f.defensivo') };
    if (any(pru)) cenario.prudente = pru;
    if (any(fav)) cenario.favoravel = fav;
    if (any(cenario)) S.cenario = cenario;
    // Following the ECB keeps the rate of the last refresh, or the one already kept until a refresh brings it.
    const r = app.mkt ? app.mkt().bce : null, co = (app.S || {}).conta || {};
    if (segue) S.conta = { bruta: r ? r.taxa : typeof co.bruta === 'number' ? co.bruta : undefined, desde: null, bce: true };
    else {
      const conta = { bruta: N('k.bruta'), desde: get('k.desde') || null };
      if (conta.desde || any({ b: conta.bruta })) S.conta = conta;
    }
    const fora = [...f.querySelectorAll('tr[data-fora]')].map((tr) => {
      const g = (k) => String((tr.querySelector(`[data-f="${k}"]`) || {}).value ?? '').trim();
      const x = { nome: g('nome'), tipo: g('tipo'), v: g('v') === '' ? undefined : typedNum(g('v')), d: g('d') || null };
      if (!x.nome && x.v === undefined && !x.d) return null; // an empty line does not count
      if (x.v === undefined) x.v = null;
      if (x.tipo === 'conta' && tr.querySelector('[data-f="fundo"]').checked) x.fundo = true;
      return x;
    }).filter(Boolean);
    if (fora.length) S.fora = fora;
    const po = N('po.mensal');
    if (po !== undefined) S.poupanca = po;
    const relatorio = [...f.querySelectorAll('tr[data-rel]')].map((tr) => {
      const g = (k) => String((tr.querySelector(`[data-r="${k}"]`) || {}).value ?? '').trim();
      const v = (k) => (g(k) === '' ? undefined : typedNum(g(k)));
      const r = { ano: g('ano') === '' ? undefined : (/^\d{4}$/.test(g('ano')) ? Number(g('ano')) : null), juros: v('juros'), rea: v('rea'), aq: v('aq') };
      if (Object.values(r).every((x) => x === undefined)) return null; // an empty line does not count
      if (r.ano === undefined) r.ano = null;
      for (const k of ['juros', 'rea', 'aq']) if (r[k] === undefined) delete r[k];
      return r;
    }).filter(Boolean);
    if (relatorio.length) S.relatorio = relatorio;
    if (get('ir.resid')) S.residencia = get('ir.resid');
    const rv2 = N('ir.v'), ra = get('ir.ano');
    if (rv2 !== undefined) S.rendimento = { ano: /^\d{4}$/.test(ra) ? Number(ra) : null, v: rv2 };
    // The points confirmed in Calendário are not on this form: they stay as they were.
    // Nor are the one-off reinforcements recorded in Plano.
    if ((app.S || {}).pontuais) S.pontuais = app.S.pontuais;
    // Nor are the objective and the horizon of the setup (Perfil).
    if ((app.S || {}).sobre) S.sobre = app.S.sobre;
    // Nor is the goal of Projeção.
    if ((app.S || {}).meta) S.meta = app.S.meta;
    if ((app.S || {}).confirmados) S.confirmados = app.S.confirmados;
    if (f.elements['k.alema'].checked) S.sucursal = 'alema';
    else if (get('k.pt')) S.sucursal = get('k.pt');
    const regras = get('g.regras').split('\n').map((r) => r.trim()).filter(Boolean);
    if (regras.length) S.regras = regras;
    const freq = get('v.freq'), desde = get('v.desde');
    if (freq || desde) S.revisao = { freq: freq ? Number(freq) : null, desde: desde || null };
    const lembretes = get('g.lembretes').split('\n').map((r) => r.trim()).filter(Boolean).map((r) => {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(.+)$/.exec(r);
      return m ? { d: m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), t: m[4].trim() } : { t: r };
    });
    if (lembretes.length) S.lembretes = lembretes;
    const fl = { terMax: N('x.terMax'), terRisco: N('x.terRisco'), aumMin: N('x.aumMin'), anosMin: N('x.anosMin') }, dom = get('x.dom');
    if (any(fl) || dom) S.filtros = { ...fl, acumulacao: f.elements['x.acc'].checked, domicilios: dom ? dom.split(/[,;\s]+/).filter(Boolean).map((c) => c.toUpperCase()) : [] };
    const cmax = N('x.max');
    if (cmax !== undefined) S.concentracao = { max: cmax };
    // Corrections: those of products not on the form (not held now) are kept as they were.
    const c = C(), held = c ? c.pos : [], ins = {};
    for (const [isin, o] of Object.entries((app.S || {}).instrumentos || {})) if (!held.some((p) => p.isin === isin)) ins[isin] = o;
    for (const p of held) {
      const o = {}, cl = get(`i.${p.isin}.classe`), eua = N(`i.${p.isin}.eua`), ter = N(`i.${p.isin}.ter`);
      if (cl) o.classe = cl;
      if (eua !== undefined) o.eua = eua;
      if (ter !== undefined) o.ter = ter;
      if (Object.keys(o).length) ins[p.isin] = { ...o, tk: p.tk };
    }
    if (Object.keys(ins).length) S.instrumentos = ins;
    return S;
  }

  function savePref(f) {
    const problems = app.setSettings(readPref(f));
    ui.prefMsgs = problems.length
      ? problems.map((t) => ({ t, tone: 'bad' }))
      : [{ t: app.demo ? 'Preferências aplicadas a esta visita. Na demonstração não ficam guardadas.' : 'Preferências guardadas neste navegador.', tone: 'ok' }];
    if (problems.length) {
      part('dPref').querySelector('.msgs').outerHTML = msgs(ui.prefMsgs); mark();
      const ts = [...new Set(problems.map(topicoDe).filter(Boolean))].map(abrir).filter(Boolean);
      if (ts.length) ts.sort((a, b) => a.offsetTop - b.offsetTop)[0].scrollIntoView({ block: 'start' });
      return;
    }
    paintAll(true, true);
    form().querySelector('[type="submit"]').focus({ preventScroll: true });
  }

  // ---------- Reference data (Histórico and Recomendações) ----------
  app.refChanged = () => paintRef();
  function paintRef() {
    const r = app.refInfo ? app.refInfo() : { hist: null, reco: null, recebido: {} };
    const em = (d, f) => (d ? ', ' + f + ' a ' + dt(d) : '');
    const late = r.D ? atraso(lab(r.D, r.D.r.sp.length), r.D.hicpAte, isoToday()) : {};
    const falta = [late.series && 'as séries de ' + late.series, late.inflacao && 'a inflação de ' + late.inflacao].filter(Boolean).join(' e ');
    const hist = r.hist === 'instalação' ? 'ficheiro desta instalação' : r.D ? 'séries até ' + lab(r.D, r.D.r.sp.length) + em(r.recebido.hist, 'recebidas') + (falta ? '; atrasado: já devia ter ' + falta : '') : r.semAcesso ? 'esta entrada não as recebe do servidor' : 'ainda não chegaram do servidor';
    const reco = r.reco === 'instalação' ? 'ficheiro desta instalação' : r.reco ? r.reco.n + ' ETF' + (r.reco.ref ? ', fecho de ' + dt(r.reco.ref) : '') + em(r.recebido.etf, 'recebidos') : r.semAcesso ? 'esta entrada não a recebe do servidor' : 'ainda não chegou do servidor';
    const what = 'As séries do Histórico e a base de ETF das Recomendações';
    part('dRef').innerHTML = `<h4>Dados de referência</h4>
      ${app.demo ? `<p class="hint">${what} chegam do servidor da página às entradas autorizadas nele. Na demonstração não há: o Histórico e as Recomendações dizem o que falta.</p>`
        : `<p class="hint">${what} chegam do servidor da página às entradas autorizadas nele, quando entras e em cada atualização. O servidor renova-as depois do fim de cada mês: não há nada a importar.</p>
      ${kv([['Histórico', hist], ['Recomendações', reco]])}`}`;
  }

  // ---------- Data in use ----------
  function paintInfo() {
    const M = app.M, c = C();
    let body;
    if (!M) body = `<p class="hint">${app.broken ? 'A carteira guardada neste navegador não se consegue ler.' : 'Ainda sem carteira neste navegador.'}</p>`;
    else {
      const rows = [
        ['Fonte', app.sample ? 'Demonstração: carteira fictícia' : M.csv ? 'CSV "' + M.csv.nome + '", importado a ' + dt(M.csv.em) : 'Importada neste navegador'],
        ['Data de referência', dt(c.ref) + ' (último movimento conhecido)'],
        ['Último ficheiro', M.csv ? dt(M.csv.de) + ' a ' + dt(M.csv.ate) + (M.csv.full ? ', histórico completo' : ', parcial') : 'nenhum importado'],
        ['Transações', M.tx.length + ' compras e vendas · ' + M.mov.length + ' movimentos de caixa · ' + c.openLots.length + ' lotes abertos'],
        ['Calculado', fmt(c.T, 2) + ' € de património · conta ' + fmt(c.CASH, 2) + ' €'],
      ];
      if (c.short.length) rows.push(['Atenção', 'vendas sem lotes suficientes: falta histórico de compras']);
      if (oldReading(M)) rows.push(['Atenção', oldReadingMsg(M)]);
      body = kv(rows) + `<div class="row"><button class="btn ghost" type="button" data-act="copy">Copiar o resumo em texto</button><span class="msg ${ui.copy === 'ko' ? 'bad' : 'ok'}" role="status">${ui.copy === 'ok' ? 'Resumo copiado.' : ui.copy === 'ko' ? 'Não deu para copiar: seleciona o texto abaixo.' : ''}</span></div>
        ${ui.copy === 'ko' ? `<textarea class="in dump n" readonly rows="8" aria-label="Resumo dos dados">${esc(summary(c, M, app.sample))}</textarea>` : ''}`;
    }
    let del = '';
    if (!app.demo && (app.M || app.broken || app.hasSettings)) {
      del = ui.confirm
        ? `<div class="confirm" role="group" aria-label="Confirmar"><p>${ui.confirm === 'data' ? 'Apagar a carteira importada deste navegador? Para a voltar a ver, importas o CSV outra vez.' : 'Apagar as tuas preferências deste navegador? Para as voltar a ter, escreves tudo outra vez.'}</p>
          <div class="row"><button class="btn danger" type="button" data-act="del">Apagar</button><button class="btn ghost" type="button" data-act="noDel">Cancelar</button></div></div>`
        : `<div class="row">${app.M || app.broken ? '<button class="textbtn" type="button" data-act="askData">Apagar a carteira deste navegador</button>' : ''}${app.hasSettings ? '<button class="textbtn" type="button" data-act="askPrefs">Apagar as preferências deste navegador</button>' : ''}</div>`;
    }
    part('dInfo').innerHTML = `${body}${del}
      <p class="privacy"><b>Privacidade.</b> O ficheiro é lido só neste navegador e não sai daqui. A página guarda apenas datas, ISIN, unidades, valores, preços e nomes de produtos, e as tuas preferências, no armazenamento local deste navegador; IBAN, descrições e referências são descartados na leitura. Noutro dispositivo, volta a importar o CSV e a definir as preferências. Linhas MIGRATION, cripto e moedas diferentes do euro ficam de fora.</p>`;
    el.querySelector('#dados-uso .mv').textContent = !M ? 'sem carteira' : app.sample ? 'demonstração' : M.csv ? 'CSV de ' + dt(M.csv.em) : 'neste navegador';
  }

  // The ECB deposit rate of the last refresh, beside the choice of following it: each refresh brings the new one.
  // With no rate known nor kept the choice is off (settings.js bcePossivel) until a refresh brings one.
  function ecbLine() {
    const r = app.mkt ? app.mkt().bce : null;
    if (r) return `: <b class="n">${esc(fmt(r.taxa, 2))}%</b> a ${esc(dt(r.data))}. Cada atualização traz a nova.`;
    if (app.demo) return '. Na demonstração não se atualiza.';
    return bcePossivel(r, (app.S || {}).conta) ? '. A primeira atualização traz a taxa.' : '. Ainda sem a taxa: podes escolher esta quando uma atualização a trouxer. Até lá, escreve a taxa em Outra taxa.';
  }
  // seen: the portfolio and the settings the steps and the form were last painted from (sync).
  const seen = { M: undefined, S: undefined };
  function paintAll(withPref, fresh = false) {
    paintImp(); paintPrev(); paintPx();
    seen.M = app.M;
    if (withPref || ui.held !== heldKey()) paintPref(fresh); else { paintEss(); paintInfo(); paintRef(); }
  }

  // ---------- Events ----------
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || ocupado(b)) return;
    const act = b.dataset.act;
    if (act === 'pick') el.querySelector('#dFile').click();
    else if (act === 'paste') { ui.paste = !ui.paste; paintImp(); if (ui.paste) el.querySelector('#dTxt').focus(); }
    else if (act === 'readTxt') processa(b, 'A ler…', () => run(ui.txt, 'texto colado'));
    else if (act === 'cancel') { ui.imp = null; ui.impMsgs = []; paintImp(); paintPrev(); el.querySelector('[data-act="pick"]').focus(); }
    else if (act === 'apply') processa(b, 'A aplicar…', () => {
      const I = ui.imp;
      if (!I || I.block || (I.rever && !ui.novosOk)) return;
      const saved = app.setData(I.M);
      ui.imp = null; ui.txt = ''; ui.draft = {}; ui.copy = '';
      ui.impMsgs = [{ t: 'Carteira atualizada com o CSV (dados até ' + dt(I.M.ref) + ').' + (app.demo ? ' Na demonstração não fica guardada.' : saved ? ' Guardada neste navegador.' : ' Não foi possível guardar neste navegador: ao reabrir, volta aos dados anteriores.'), tone: saved || app.demo ? 'ok' : 'warn' }];
      paintAll(false);
      el.querySelector('[data-act="pick"]').focus();
    });
    else if (act === 'foraAdd') {
      const tb = el.querySelector('#dFora');
      if (tb.children.length >= MAX_FORA) return;
      tb.insertAdjacentHTML('beforeend', foraRow());
      tb.lastElementChild.querySelector('[data-f="nome"]').focus();
      mark();
      b.disabled = tb.children.length >= MAX_FORA;
    } else if (act === 'foraDel') {
      const tr = b.closest('tr'), tb = tr.parentElement;
      tr.remove();
      if (!tb.children.length) tb.insertAdjacentHTML('beforeend', foraRow());
      el.querySelector('[data-act="foraAdd"]').disabled = tb.children.length >= MAX_FORA;
      el.querySelector('[data-act="foraAdd"]').focus();
      mark();
    } else if (act === 'relAdd') {
      const tb = el.querySelector('#dRel');
      if (tb.children.length >= MAX_RELATORIO) return;
      tb.insertAdjacentHTML('beforeend', relRow());
      tb.lastElementChild.querySelector('[data-r="ano"]').focus();
      mark();
      b.disabled = tb.children.length >= MAX_RELATORIO;
    } else if (act === 'relDel') {
      const tr = b.closest('tr'), tb = tr.parentElement;
      tr.remove();
      if (!tb.children.length) tb.insertAdjacentHTML('beforeend', relRow());
      el.querySelector('[data-act="relAdd"]').disabled = tb.children.length >= MAX_RELATORIO;
      el.querySelector('[data-act="relAdd"]').focus();
      mark();
    } else if (act === 'prefUndo') {
      ui.prefMsgs = [];
      paintPref(true);
      form().querySelector('[type="submit"]').focus({ preventScroll: true });
    } else if (act === 'prices') processa(b, 'A guardar…', savePrices);
    else if (act === 'refresh') processa(b, 'A atualizar os preços…', () => {}, app.refresh());
    else if (act === 'copy') {
      const txt = summary(C(), app.M, app.sample);
      const done = (r) => { ui.copy = r; paintInfo(); };
      try { navigator.clipboard.writeText(txt).then(() => done('ok'), () => done('ko')); } catch { done('ko'); }
    } else if (act === 'askData' || act === 'askPrefs') { ui.confirm = act === 'askData' ? 'data' : 'prefs'; paintInfo(); el.querySelector('[data-act="noDel"]').focus(); }
    else if (act === 'noDel') { ui.confirm = ''; paintInfo(); }
    else if (act === 'del') {
      const what = ui.confirm;
      ui.confirm = '';
      if (what === 'data') { ui.imp = null; ui.impMsgs = [{ t: 'Carteira apagada deste navegador.', tone: 'ok' }]; app.clearData(); }
      else { ui.prefMsgs = []; app.clearSettings(); ui.impMsgs = [{ t: 'Preferências apagadas deste navegador.', tone: 'ok' }]; }
      paintAll(true, what === 'prefs');
      el.querySelector('[data-act="pick"]').focus();
    }
  });
  el.addEventListener('change', (e) => {
    if (form() && form().contains(e.target)) queueMicrotask(mark);
    if (e.target.id === 'dConta' && ui.src) { run(ui.src.text, ui.src.nome, ui.src.enc, e.target.value); return; }
    if (e.target.name === 'k.modo') { el.querySelector('#dTaxa').hidden = e.target.value === 'bce'; return; }
    if (e.target.dataset && e.target.dataset.f === 'tipo') {
      const c = e.target.closest('tr').querySelector('[data-f="fundo"]');
      c.disabled = e.target.value !== 'conta';
      if (c.disabled) c.checked = false;
      return;
    }
    if (e.target.id !== 'dFile') return;
    const fl = e.target.files && e.target.files[0];
    if (!fl) return;
    e.target.value = '';
    if (fl.size > MAX_CSV) { ui.imp = null; ui.impMsgs = [{ t: TOO_BIG, tone: 'bad' }]; paintImp(); paintPrev(); return; }
    processa(el.querySelector('[data-act="pick"]'), 'A ler o ficheiro…', (buf) => {
      if (buf) { const r = decodeCsv(buf); run(r.text, fl.name, r.enc); return; }
      ui.impMsgs = [{ t: 'Não consegui ler o ficheiro. Usa a opção de colar o conteúdo.', tone: 'bad' }];
      paintImp();
    }, fl.arrayBuffer().catch(() => null));
  });
  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.px) ui.draft[t.dataset.px] = t.value;
    else if (t.id === 'dTxt') ui.txt = t.value;
    else if (t.id === 'dNovos') { ui.novosOk = t.checked; const b = el.querySelector('[data-act="apply"]'); if (b) b.disabled = !t.checked; }
    else if (form() && form().contains(t)) {
      if (/^p\.\w+\.alvo$/.test(t.name || '')) sum();
      if (ui.prefMsgs.length) { ui.prefMsgs = []; part('dPref').querySelector('.msgs').outerHTML = msgs([]); } // said about what was there before
      mark();
    }
  });
  el.addEventListener('submit', (e) => { e.preventDefault(); processa(e.target.querySelector('[type="submit"]'), 'A guardar…', () => savePref(form())); });

  paintAll(true);
  app.unsaved = () => edits().length > 0;
  askBeforeLeaving(app.unsaved);
  // The word that it was saved is not repeated on coming back to the page.
  addEventListener('hashchange', () => { if (ui.prefMsgs.some((m) => m.tone === 'ok')) { ui.prefMsgs = []; part('dPref').querySelector('.msgs').outerHTML = msgs([]); mark(); } });
  // After the Atualizar button: the prices and the ECB line, without repainting the preferences being edited.
  // Repaints what the portfolio or the settings changed since, when they were changed elsewhere (the setup, Calendário).
  const sync = () => { if (app.S !== seen.S) paintAll(true); else if (app.M !== seen.M) paintAll(false); };
  return { sync, refresh: () => { paintAll(false); const slot = el.querySelector('.ecbslot'); if (slot) slot.innerHTML = ecbLine();
    const bce = el.querySelector('input[name="k.modo"][value="bce"]'); if (bce) bce.disabled = !bcePossivel(app.mkt ? app.mkt().bce : null, (app.S || {}).conta); } };
}
