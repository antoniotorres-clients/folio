// The setup and the Perfil page. The setup opens by itself on the first login with nothing kept in this browser, and
// from Perfil at any time: seven steps, answered from lists, each saved when the user goes on. Beside the questions,
// the profile in words, whose blanks fill in as on a paper form. A step can be left for later: the page says what is
// missing without it, and Perfil (in the menu, with its count) leads back to it. Nothing is erased: every step starts
// from what is kept, then from what the imported CSV says (sugestao.js).
import { fmt, dt, isoToday, addM, mLab } from './engine.js';
import { makeInst } from './inst.js';
import { EQUITY, DEFENSIVE } from './instruments.js';
import { preview, typedNum } from './csv.js';
import { readRef } from './refdata.js';
import { readBackup, applyBackup } from './backup.js';
import { NIVEIS, OBJETIVOS, PRAZOS, QUEDAS, RETORNOS, FILTROS, PARTES, perfilDe, nivelDe, quedaDe, cenarioDe, sugere, comReserva, doCsv, estado, contagem, porExtenso } from './sugestao.js';

export const SEEN = 'money.setup.v1'; // the setup was opened once in this browser: it no longer opens by itself
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLORS = { acoes: 'var(--c-acoes)', defensivo: 'var(--c-def)', liquidez: 'var(--c-cash)' };
const N = PARTES.length, FIM = N + 1;
const month1 = () => isoToday().slice(0, 8) + '01';

// A sentence of the profile in words: the blanks as dotted rules, an amount never split from its €.
const linha = (parts) => parts.map(([t, x]) => (t === null ? `<span class="gap" style="width:${x}ch"><span class="vh">por preencher</span></span>`
  : x ? `<b>${esc(t).replace(/(\d) €/g, '$1\u00a0€')}</b>` : esc(t))).join('');

// el: the setup's own layer; pane: the body of the Perfil page; app: the page's state (main.js).
export function mountSetup(el, pane, app) {
  let at = 0, d = null, hints = {}, ui = {}, seen = [];
  const inst = () => makeInst((d || app.S || {}).instrumentos);
  const temRef = () => { const r = app.refInfo(); return !!(r.hist && r.reco); };
  const feito = () => estado({ S: app.S || {}, M: app.M, code: app.code.has(), ref: temRef(), demo: app.demo });
  const texto = (S) => porExtenso({ S, C: app.C(), inst: makeInst(S.instrumentos), code: app.code.has(), ref: temRef(), demo: app.demo });

  // ---------- the pieces ----------
  // One answer out of a list: opts [[value, label, note?]]; outro: the unit of an amount written by hand.
  const pick = (key, label, opts, value, { outro = '', nota = '' } = {}) => {
    const on = (v) => v === value, own = outro && value !== undefined && value !== null && !opts.some(([v]) => on(v));
    const extra = !outro ? '' : own || ui['o:' + key]
      ? `<label class="op own"><input class="n" type="text" inputmode="decimal" autocomplete="off" data-own="${key}" value="${own ? esc(String(value).replace('.', ',')) : ''}" aria-label="${esc(label)}, outro valor"><span>${outro}</span></label>`
      : `<button type="button" class="op" data-outro="${key}">Outro valor</button>`;
    return `<div class="q" role="group" aria-labelledby="q-${key}"><p class="ql" id="q-${key}">${esc(label)}</p><div class="ops">
      ${opts.map(([v, t, s]) => `<button type="button" class="op" data-k="${key}" data-v="${esc(v)}" aria-pressed="${on(v) && !ui['o:' + key]}">${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('')}${extra}
    </div>${nota ? `<p class="qn">${nota}</p>` : ''}</div>`;
  };
  const sel = (key, label, opts, value, vazio) => `<label class="q"><span class="ql">${esc(label)}</span><select class="in" data-sel="${key}">${vazio && !value ? `<option value="">${esc(vazio)}</option>` : ''}${opts.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const msg = (m) => (m ? `<p class="msg ${m.tone}" role="status">${esc(m.t)}</p>` : '');
  const etfs = (list, classe) => {
    const C = app.C(), held = C ? C.pos.filter((p) => p.classe === classe) : [], ids = new Set(held.map((p) => p.isin));
    return held.map((p) => [p.isin, `${p.tk} · já tens · ${p.nome}`]).concat(list.filter((e) => !ids.has(e.isin)).map((e) => [e.isin, `${e.tk} · ${e.nome}`]));
  };
  // What the CSV answered, for step 1.
  const respostas = () => {
    const h = hints, i = inst(), out = [];
    if (h.mensal) out.push(['Investes por mês', 'cerca de ' + fmt(h.mensal) + ' €']);
    if (h.acoesIsin) out.push(['ETF de ações principal', i(h.acoesIsin).tk]);
    if (h.defIsin) out.push(['ETF defensivo', i(h.defIsin).tk]);
    if (h.sucursal) out.push(['Conta em Portugal desde', dt(h.sucursal)]);
    return out;
  };
  // The reserve kept in the Trade Republic account against the account's target (sugestao.comReserva): the change it
  // makes to a level of the table, or { proprio } for a profile of one's own, which only gets a warning.
  const fe = () => (d.fundo && d.fundo.despesas && d.fundo.meses ? d.fundo.despesas * d.fundo.meses : 0);
  function ajuste() {
    const C = app.C(), i = d.perfil ? nivelDe(d.perfil) : -1;
    if (ui.onde !== 'tr' || !d.perfil || !C || !fe()) return null;
    if (i >= 0) return comReserva(perfilDe(NIVEIS[i], d.perfil), fe(), C.T);
    return fe() > C.T * d.perfil.liquidez.alvo / 100 ? { proprio: true } : null;
  }
  const aplica = () => {
    const i = d.perfil ? nivelDe(d.perfil) : -1;
    if (i < 0) return;
    const r = ajuste();
    d.perfil = r && r.perfil ? r.perfil : perfilDe(NIVEIS[i], d.perfil);
  };
  const ajusteTxt = (r) => {
    if (!r) return '';
    const pct = fmt(Math.ceil(fe() / app.C().T * 100));
    if (r.proprio) return `A reserva é ${pct}% do que tens, mais do que os ${fmt(d.perfil.liquidez.alvo)}% da conta no teu perfil. Ajusta-o em Dados.`;
    return `A reserva é ${pct}% do que tens. Para caber, a conta sobe de ${r.de} para ${r.para}% e o defensivo desce de ${r.defDe} para ${r.defPara}%.${r.curto ? ' Mesmo assim não chega: guardá-la noutro banco deixa o perfil como está.' : ''}`;
  };

  // ---------- the steps: { titulo, corpo, ok (complete: can go on) } ----------
  const passos = {
    1: () => {
      const C = app.C(), M = app.M, I = ui.imp, R = respostas();
      const antes = `<p class="lead">Basta um ficheiro da Trade Republic. É lido aqui e não sai deste navegador.</p>
        <ol class="how"><li>Na app Trade Republic, toca no teu <b>perfil</b>.</li><li>Abre <b>Extratos</b> e depois <b>Extratos de transações</b>.</li><li>Escolhe <b>Todas as transações</b>, toca em <b>Criar</b> e guarda o ficheiro CSV.</li></ol>`;
      const lido = !M ? '' : `<p class="lead">${app.invented ? 'A carteira inventada da demonstração' : 'Lido até ' + esc(dt(M.ref))}: ${M.tx.length} compras e vendas, ${C.pos.length} fundos.</p>
        ${R.length ? `<p class="ql">${app.invented ? 'Daqui já se sabe isto' : 'O ficheiro já respondeu a isto'}</p><dl class="got">${R.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="qn">Confirmas ou mudas nos passos seguintes.</p>` : ''}`;
      const pend = !I ? '' : `${I.log.map((m) => `<p class="msg ${m.tone}">${esc(m.t)}</p>`).join('')}${I.block ? '' : '<div class="row"><button type="button" class="btn ghost" data-do="aplicar">Usar o ficheiro assim</button></div>'}`;
      return { titulo: M ? 'A tua carteira está cá' : 'Traz a tua carteira', corpo: `${M ? lido : antes}
        <div class="row"><button type="button" class="${M ? 'textbtn' : 'btn'}" data-do="csv">${M ? 'Escolher outro ficheiro' : 'Escolher o ficheiro CSV'}</button><input type="file" data-file="csv" accept=".csv,text/csv,text/plain" hidden></div>${msg(ui.msg)}${pend}`, ok: !!M };
    },
    2: () => {
      const so = d.sobre || {}, C = app.C(), T = C ? C.T : 0, q = quedaDe(d.risco);
      return { titulo: 'Para que é este dinheiro?', corpo: pick('objetivo', 'O objetivo', OBJETIVOS.map(([k, t]) => [k, t]), so.objetivo)
        + pick('prazo', 'Quando contas precisar dele', PRAZOS.map(([k, t]) => [k, t]), so.prazo)
        + pick('queda', 'A maior queda que aguentavas sem vender', QUEDAS.map(([m], i) => [String(i), '-' + m + '%', T ? '-' + fmt(T * m / 100) + ' €' : '']), q < 0 ? undefined : String(q), { nota: 'Desde 1999, uma carteira só de ações já caiu para metade.' }),
        ok: !!(so.objetivo && so.prazo && d.risco) };
    },
    3: () => {
      const s = sugere(d.sobre, quedaDe(d.risco)), i = d.perfil ? nivelDe(d.perfil) : -1, n = NIVEIS[i], w = hints.peso, ce = d.cenario, aj = ajuste();
      const bars = `<div class="lv" role="group" aria-label="Perfis">${NIVEIS.map((x, j) => `<button type="button" class="lvb" data-nivel="${j}" aria-pressed="${j === i}" aria-label="${x.nome}: ${x.a[0]}% em ações, ${x.d[0]}% no defensivo, ${x.l[0]}% na conta${s && s.n === j ? ', sugerido' : ''}">
        <span class="stk" aria-hidden="true"><i style="flex:${x.l[0]};background:${COLORS.liquidez}"></i><i style="flex:${x.d[0]};background:${COLORS.defensivo}"></i><i style="flex:${x.a[0]};background:${COLORS.acoes}"></i></span>
        <span class="ln">${x.nome}</span><span class="sg">${s && s.n === j ? 'sugerido' : ''}</span></button>`).join('')}</div>`;
      const row = (k, nome, v) => `<tr><th scope="row"><i style="background:${COLORS[k]}"></i>${nome}</th><td>${fmt(v.alvo)}%</td><td>${fmt(v.min)} a ${fmt(v.max)}%</td>${w ? `<td>${fmt(w[k])}%</td>` : ''}</tr>`;
      const t = !d.perfil ? '' : `<table class="alv n"><thead><tr><th><span class="vh">Classe</span></th><th>Alvo</th><th>Banda</th>${w ? '<th>Hoje</th>' : ''}</tr></thead><tbody>${row('acoes', 'Ações', d.perfil.acoes)}${row('defensivo', 'Defensivo', d.perfil.defensivo)}${row('liquidez', 'Conta', d.perfil.liquidez)}</tbody></table>`;
      const mais = n && d.risco && n.queda > d.risco.max ? ` <b class="mais">É mais do que os ${fmt(d.risco.max)}% que aguentas.</b>` : '';
      const facto = n ? `<p class="qn facto">Desde 1999, uma carteira assim caiu no máximo ${n.queda}% (${n.ano}) e demorou até ${n.rec} a recuperar.${mais}${aj && aj.perfil ? ' A conta está mais alta para caber a tua reserva.' : ''}</p>` : '';
      return { titulo: n ? 'O teu perfil: ' + n.nome : d.perfil ? 'O teu perfil: à medida' : 'Escolhe o teu perfil', corpo: `<p class="lead">${s ? esc(s.porque) : d.perfil && i < 0 ? 'É o perfil que definiste em Dados. Escolher um destes substitui-o.' : 'Sem o passo Objetivo não há sugestão: escolhe tu, do mais calmo ao mais ousado.'}</p>${bars}${t}${facto}`
        + pick('retorno', 'Quanto esperas que as ações rendam por ano', RETORNOS.map((r) => [r, r + '%']), ce ? ce.acoes : undefined, { nota: 'Uma hipótese para a Projeção, que mostra também 2 pontos abaixo e acima.' })
        + '<p class="qn">Indicativo, não é aconselhamento financeiro. Afinas cada número em Dados.</p>', ok: !!(d.perfil && ce) };
    },
    4: () => {
      const fu = d.fundo || {}, res = fe(), x = (d.fora || []).find((y) => y.fundo);
      return { titulo: 'A tua reserva para imprevistos', corpo: pick('despesas', 'Quanto gastas por mês, no essencial', [500, 750, 1000, 1500, 2000].map((v) => [v, fmt(v) + ' €']), fu.despesas, { outro: '€', nota: 'Casa, comida, contas e transportes.' })
        + pick('meses', 'Quantos meses queres ter de lado', [[3, '3 meses'], [6, '6 meses'], [9, '9 meses'], [12, '12 meses']], fu.meses, { nota: '6 com um rendimento estável, 12 com um que varia.' })
        + pick('onde', 'Onde está esse dinheiro', [['tr', 'Na conta da Trade Republic'], ['fora', 'Noutro banco']], ui.onde, { nota: esc(ajusteTxt(ajuste())) })
        + (ui.onde === 'fora' ? pick('quanto', 'Quanto tens lá', res ? [[res, 'A reserva toda', fmt(res) + ' €'], [Math.round(res / 2), 'Metade', fmt(res / 2) + ' €']] : [], x ? x.v : undefined, { outro: '€' }) : ''),
        ok: !!(fu.despesas && fu.meses && ui.onde && (ui.onde === 'tr' || x)) };
    },
    5: () => {
      if (!d.perfil) return { titulo: 'O teu plano mensal', corpo: '<p class="lead">O plano divide o reforço pelos alvos do perfil, que ainda está por escolher.</p><div class="row"><button type="button" class="btn ghost" data-ir="3">Escolher o perfil primeiro</button></div>', ok: false };
      const pl = d.plano || {}, w = hints.peso, base = [50, 100, 200, 300, 500];
      const vals = hints.mensal && !base.includes(hints.mensal) ? base.concat(hints.mensal).sort((a, b) => a - b) : base;
      const meses = [1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12].map((m) => addM(month1(), m));
      if (pl.inicio && !meses.includes(pl.inicio)) meses.push(pl.inicio);
      const pf = d.perfil;
      return { titulo: 'O teu plano mensal', corpo: pick('mensal', 'Quanto investes por mês', vals.map((v) => [v, fmt(v) + ' €', v === hints.mensal ? 'do teu CSV' : '']), pl.mensal, { outro: '€' })
        + `<div class="q2">${sel('acoesIsin', 'ETF de ações', etfs(EQUITY, 'Ações'), pl.acoesIsin, 'Escolhe um')}${sel('defIsin', 'ETF defensivo', etfs(DEFENSIVE, 'Defensivo'), pl.defIsin, 'Escolhe um')}</div>`
        + pick('fase1', 'Como divides cada reforço', [['1', 'Primeiro o defensivo', 'até chegar aos ' + fmt(pf.defensivo.alvo) + '%'], ['0', 'Sempre pelos alvos', `${fmt(pf.acoes.alvo)}, ${fmt(pf.defensivo.alvo)} e ${fmt(pf.liquidez.alvo)}%`]], pl.fase1 === undefined ? undefined : pl.fase1 ? '1' : '0', { nota: w ? `O defensivo está hoje em ${fmt(w.defensivo)}%.` : '' })
        + `<div class="q2">${sel('inicio', 'Desde quando', meses.map((m, i) => [m, mLab(m) + (i === 0 ? ' (o próximo)' : i === 1 ? ' (este mês)' : '')]), pl.inicio)}</div>`,
        ok: !!(pl.mensal > 0 && pl.acoesIsin && pl.defIsin && pl.inicio && pl.fase1 !== undefined) };
    },
    6: () => {
      const b = app.mkt().bce, taxas = [...new Set([1.5, 1.75, 2, 2.25, 2.5, 3].concat(b ? b.taxa : []))].sort((x, y) => x - y);
      const iban = ui.iban || (d.sucursal === 'alema' ? 'DE' : d.sucursal ? 'PT' : undefined);
      const nota = iban === 'PT' && hints.sucursal && d.sucursal === hints.sucursal ? `O teu CSV diz que mudou para Portugal a ${dt(hints.sucursal)}. Conta para o IRS dos juros.` : 'Conta para o IRS dos juros.';
      return { titulo: 'Os teus hábitos', corpo: pick('freq', 'De quanto em quanto tempo revês a carteira', [[1, 'Todos os meses'], [3, 'De 3 em 3 meses'], [6, 'De 6 em 6 meses'], [12, 'Uma vez por ano']], (d.revisao || {}).freq)
        + pick('acc', 'Que ETF queres ver nas Recomendações', [['1', 'Só de acumulação', 'reinvestem os dividendos'], ['0', 'Todos', 'também os que pagam dividendos']], d.filtros ? (d.filtros.acumulacao ? '1' : '0') : undefined, { nota: 'Sempre com custo até 0,25% ao ano, mais de 300 milhões e 3 anos de histórico.' })
        + pick('taxa', 'Quanto te rende a conta, por ano', taxas.map((t) => [t, fmt(t, 2) + '%', b && t === b.taxa ? 'taxa do BCE' : '']), (d.conta || {}).bruta, { outro: '%', nota: 'A taxa bruta que a app mostra no saldo.' })
        + pick('iban', 'O IBAN da tua conta começa por', [['PT', 'PT'], ['DE', 'DE']], iban, { nota: esc(nota) }),
        ok: !!(d.revisao && d.filtros && d.conta && iban) };
    },
    7: () => {
      if (app.demo) return { titulo: 'Liga os preços e o passado', corpo: '<p class="lead">Na demonstração, os preços são inventados e não se atualizam. Com o teu login, este passo liga os preços do dia e as séries desde 1999.</p>', ok: true };
      const has = app.code.has(), ref = temRef();
      return { titulo: 'Liga os preços e o passado', corpo: `<section class="lig"><h3>Preços do dia${has ? '<span class="state ok">ligado</span>' : ''}</h3>
          <p>Um toque passa a trazer os preços de hoje e a taxa do BCE.</p>
          ${has && !ui.trocaCod ? '<button type="button" class="textbtn" data-do="trocaCod">Trocar o código</button>' : `<div class="inl"><input class="in" type="password" id="suCode" autocomplete="off" spellcheck="false" aria-label="Código de atualização" placeholder="Cola o código de atualização"><button type="button" class="btn ghost" data-do="code"${ui.aLigar ? ' disabled' : ''}>${ui.aLigar ? 'A ligar…' : 'Ligar'}</button></div>`}
          ${msg(ui.codMsg)}
          <details><summary>Onde encontro o código?</summary><p>Quem te deu o login também tem o código. Se foste tu a configurar o servidor, é o valor de FOLIO_TOKEN, guardado no teu gestor de palavras-passe.</p></details></section>
        <section class="lig"><h3>Séries históricas e base de ETF${ref ? '<span class="state ok">importado</span>' : ''}</h3>
          <p>Mostram como a tua carteira passava pelas crises e quais os melhores ETF para ti.</p>
          ${ref ? '' : '<div class="inl"><button type="button" class="btn ghost" data-do="ref">Escolher o folio-dados.json</button></div>'}<input type="file" data-file="ref" accept=".json,application/json" hidden>
          ${msg(ui.refMsg)}
          <details><summary>Onde encontro o ficheiro?</summary><p>Quem te deu o login tem-no. São dados de terceiros, por isso não vêm com a página. Importas uma vez por navegador.</p></details></section>`, ok: has && ref };
    },
  };

  // ---------- drawing ----------
  function nota(S) {
    const { feitas, total } = contagem(feito());
    const ps = texto(S).map((l, i) => {
      const h = linha(l), novo = seen[i] !== undefined && seen[i] !== h;
      seen[i] = h;
      return `<p class="${at === i + 1 ? 'now' : ''}${novo ? ' new' : ''}">${h}</p>`;
    }).join('');
    return `<aside class="ext" style="--p:${feitas / total}" aria-label="O teu perfil, por extenso"><p class="et">O meu perfil, por extenso</p><div class="tx">${ps}</div>
      <p class="ef"><span>${feitas === total ? 'Completo' : feitas + ' de ' + total + ' partes'}</span><span>${esc(dt(isoToday()))}</span></p></aside>`;
  }
  function draw(foco) {
    const F = feito(), dentro = at > 0 && at < FIM;
    document.querySelector('.app').inert = true;
    document.body.classList.add('su');
    const bar = dentro ? `<ol class="sbar2" aria-label="Passos">${PARTES.map(([nm], i) => `<li><button type="button" data-ir="${i + 1}" class="${F[i] ? 'done' : ''}"${at === i + 1 ? ' aria-current="step"' : ''}><span>${nm}</span></button></li>`).join('')}</ol>` : '';
    let main;
    if (at === 0) {
      main = `<h1 id="suH" tabindex="-1">Vamos preencher o teu perfil</h1>
        <p class="lead">Sete passos, quase tudo a escolher de listas. Das tuas respostas saem o plano, a projeção, o calendário e as recomendações.</p>
        <div class="row"><button type="button" class="btn" data-ir="1">Começar</button><button type="button" class="btn ghost" data-do="copia">Restaurar uma cópia</button><input type="file" data-file="copia" accept=".json,application/json" hidden></div>${msg(ui.msg)}
        <p class="qn ini">Cada passo fica guardado, só neste navegador. Podes parar e voltar. <button type="button" class="textbtn" data-do="fechar">Agora não</button></p>`;
    } else if (at === FIM) {
      const falta = PARTES.map((p, i) => [i + 1, ...p]).filter(([i]) => F[i - 1] === false);
      main = `<h1 id="suH" tabindex="-1">${falta.length ? (falta.length === 1 ? 'Falta uma parte' : 'Faltam ' + falta.length + ' partes') : 'Está tudo pronto'}</h1>
        <p class="lead">${falta.length ? 'O Folio já funciona com o que deste. Completa o resto quando quiseres, em Perfil, no menu.' : 'Todas as páginas têm o que precisam. Quando algo mudar na tua vida, muda-o em Perfil, no menu.'}</p>
        ${falta.length ? `<ul class="mis">${falta.map(([i, nm, sem]) => `<li><span><b>${nm}</b>${sem}</span><button type="button" class="textbtn" data-ir="${i}">Preencher<span class="vh"> ${nm}</span></button></li>`).join('')}</ul>` : ''}
        <div class="row"><button type="button" class="btn" data-do="plano">${app.M && F[4] ? 'Ver o meu plano' : 'Abrir o Folio'}</button></div>`;
    } else {
      const p = passos[at]();
      main = `<h1 id="suH" tabindex="-1">${esc(p.titulo)}</h1><div class="sb">${p.corpo}</div>
        <div class="foot"><div class="row"><button type="button" class="btn" data-do="seguinte"${p.ok ? '' : ' disabled'}>${at === N ? 'Terminar' : 'Continuar'}</button>${p.ok ? '' : '<button type="button" class="textbtn" data-do="saltar">Saltar por agora</button>'}</div>
        ${p.ok ? '' : `<p class="qn">${PARTES[at - 1][1]} Preenches depois em Perfil, no menu.</p>`}${msg(ui.erro)}</div>`;
    }
    const top = el.scrollTop;
    el.innerHTML = `<header class="sh2"><span class="brand">Folio</span>${bar}${dentro ? '<button type="button" class="textbtn" data-do="fechar">Continuar depois</button>' : ''}</header>
      <div class="sg2${dentro ? '' : ' open'}"><div class="sm">${main}</div>${nota(d)}</div>`;
    el.hidden = false;
    if (foco === true) { el.scrollTop = 0; el.querySelector('#suH').focus({ preventScroll: true }); return; }
    el.scrollTop = top;
    const f = foco && el.querySelector(foco);
    if (f) f.focus({ preventScroll: true });
  }

  // ---------- the answers ----------
  // A step starts from what is kept, then from what the CSV says. Only the step's own suggestions are added.
  function load() {
    d = structuredClone(app.S || {});
    hints = doCsv(app.C(), app.M, isoToday());
    ui = { onde: (d.fora || []).some((y) => y.fundo) ? 'fora' : d.fundo ? 'tr' : undefined };
    if (at === 3 && !d.perfil) { const s = sugere(d.sobre, quedaDe(d.risco)); if (s) { d.perfil = perfilDe(NIVEIS[s.n]); aplica(); } }
    if (at === 3 && !d.cenario) d.cenario = cenarioDe(5);
    if (at === 5 && !d.plano && d.perfil) d.plano = { inicio: addM(month1(), 1), mensal: hints.mensal, acoesIsin: hints.acoesIsin || '', defIsin: hints.defIsin || '', fase1: hints.peso ? hints.peso.defensivo < d.perfil.defensivo.alvo : undefined };
    if (at === 6 && !d.sucursal && hints.sucursal) d.sucursal = hints.sucursal; // the CSV's move to the Portuguese branch
  }
  function go(n) { at = n; ui = {}; load(); seen = []; draw(true); }
  function close() {
    el.hidden = true;
    document.querySelector('.app').inert = false;
    document.body.classList.remove('su');
    if (!app.demo) try { localStorage.setItem(SEEN, '1'); } catch { /* opens again on the next visit */ }
    at = 0; d = null;
    changed();
  }
  function set(k, v) {
    const num = Number(v);
    if (k === 'objetivo' || k === 'prazo') d.sobre = { ...(d.sobre || {}), [k]: v };
    else if (k === 'queda') d.risco = { ...(d.risco || {}), min: QUEDAS[num][1], max: QUEDAS[num][0] };
    else if (k === 'retorno') d.cenario = cenarioDe(num);
    else if (k === 'despesas' || k === 'meses') { d.fundo = { ...(d.fundo || {}), [k]: num }; aplica(); }
    else if (k === 'onde') {
      ui.onde = v;
      if (v === 'tr' && d.fora) { d.fora = d.fora.map(({ fundo, ...x }) => x); if (!d.fora.length) delete d.fora; }
      aplica();
    } else if (k === 'quanto') {
      const L = (d.fora || []).slice(), i = L.findIndex((x) => x.fundo);
      const x = { nome: 'Reserva (outro banco)', tipo: 'conta', ...(L[i] || {}), v: num, d: isoToday(), fundo: true };
      if (i < 0) L.push(x); else L[i] = x;
      d.fora = L;
    } else if (k === 'mensal') d.plano = { ...d.plano, mensal: num };
    else if (k === 'fase1') d.plano = { ...d.plano, fase1: v === '1' };
    else if (['acoesIsin', 'defIsin', 'inicio'].includes(k)) d.plano = { ...d.plano, [k]: v };
    else if (k === 'freq') d.revisao = { freq: num, desde: (d.revisao || {}).desde || addM(month1(), 1) };
    else if (k === 'acc') d.filtros = { ...FILTROS, ...(d.filtros || {}), acumulacao: v === '1' };
    else if (k === 'taxa') d.conta = { ...(d.conta || {}), bruta: num };
    else if (k === 'iban') {
      // An account with a PT IBAN and no move in the CSV was opened at the Portuguese branch: since its first movement.
      ui.iban = v;
      if (v === 'DE') d.sucursal = 'alema';
      else if (d.sucursal === 'alema' || !d.sucursal) { if (hints.sucursal || hints.inicio) d.sucursal = hints.sucursal || hints.inicio; else delete d.sucursal; }
    }
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const D = b.dataset;
    if (D.ir) { go(Number(D.ir)); return; }
    if (D.k) { delete ui['o:' + D.k]; set(D.k, D.v); draw(`[data-k="${D.k}"][data-v="${CSS.escape(D.v)}"]`); return; }
    if (D.outro) { ui['o:' + D.outro] = true; draw(`[data-own="${D.outro}"]`); return; }
    if (D.nivel) { d.perfil = perfilDe(NIVEIS[Number(D.nivel)], d.perfil); aplica(); draw(`[data-nivel="${D.nivel}"]`); return; }
    if (D.do === 'csv' || D.do === 'ref' || D.do === 'copia') el.querySelector(`[data-file="${D.do}"]`).click();
    else if (D.do === 'aplicar') { app.setData(ui.imp.M); go(1); }
    else if (D.do === 'seguinte') {
      const p = at > 1 && at < N ? app.setSettings(d) : [];
      if (p.length) { ui.erro = { t: p[0], tone: 'bad' }; draw('[data-do="seguinte"]'); return; }
      go(at + 1);
    } else if (D.do === 'saltar') go(at + 1);
    else if (D.do === 'fechar') close();
    else if (D.do === 'plano') { const to = app.M && feito()[4] ? '#plano' : '#resumo'; close(); location.hash = to; }
    else if (D.do === 'trocaCod') { ui.trocaCod = true; ui.codMsg = null; draw('#suCode'); }
    else if (D.do === 'code') {
      if (app.code.save(el.querySelector('#suCode').value.trim()) === 'bad') { ui.codMsg = { t: 'O código tem entre 20 e 200 letras, algarismos, - ou _, sem espaços. Copia-o outra vez.', tone: 'bad' }; draw('#suCode'); return; }
      // The code is tried at once: with a portfolio, the refresh itself, quietly; without one, a request for the rate.
      ui.aLigar = true; ui.codMsg = null; draw();
      const a = await app.ligar();
      ui.aLigar = false;
      if (a && a.ok) { const n = Object.keys(a.ans.precos || {}).length; ui.trocaCod = false; ui.codMsg = { t: n ? `Ligado: os ${n} preços de hoje já cá estão.` : 'Ligado.', tone: 'ok' }; draw('[data-do="trocaCod"]'); return; }
      app.code.clear();
      ui.codMsg = { t: a && a.status === 401 ? 'O servidor não reconhece este código. Copia-o outra vez.' : a && a.status === 404 ? 'Esta morada não tem o servidor de atualização. Abre a página em antoniotorres.eu/folio.' : 'Não consegui falar com o servidor. Tenta daqui a pouco.', tone: 'bad' };
      draw('#suCode');
    }
  });
  el.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.sel) { set(t.dataset.sel, t.value); draw(`[data-sel="${t.dataset.sel}"]`); return; }
    if (t.dataset.own) {
      const v = typedNum(t.value);
      if (v !== null && v > 0) { set(t.dataset.own, v); delete ui['o:' + t.dataset.own]; }
      draw('[data-do="seguinte"]');
      return;
    }
    if (!t.dataset.file || !t.files.length) return;
    const f = t.files[0];
    t.value = '';
    const txt = await f.text();
    if (t.dataset.file === 'csv') {
      const r = preview(txt, f.name, app.invented ? null : app.M, inst(), isoToday());
      if (r.ok && !r.block && !r.tipos.length) { app.setData(r.M); go(1); return; }
      ui.imp = r.ok ? r : null; ui.msg = r.msgs[0]; draw();
    } else if (t.dataset.file === 'ref') {
      const r = readRef(txt);
      if (r.ok) app.setRef(r.data);
      ui.refMsg = r.ok ? { t: 'Importado. O Histórico e as Recomendações já o usam.', tone: 'ok' } : r.msgs[0];
      draw();
    } else {
      const r = readBackup(txt);
      if (!r.ok) { ui.msg = r.msgs[0]; draw(); return; }
      if (applyBackup(r, localStorage)) { try { localStorage.setItem(SEEN, '1'); } catch { /* asks again */ } location.reload(); return; }
      ui.msg = { t: 'Este navegador não deixou guardar a cópia: ficou tudo como estava.', tone: 'bad' }; draw();
    }
  });

  // ---------- the Perfil page and the count in the menu ----------
  function changed() {
    const F = feito(), { feitas, total } = contagem(F), L = texto(app.S || {});
    document.querySelector('.nl[href="#perfil"]').innerHTML = 'Perfil' + (feitas < total ? ` <span class="cnt" aria-label="${feitas} de ${total} partes preenchidas">${feitas} de ${total}</span>` : '');
    const falta = PARTES.filter((p, i) => F[i] === false).map((p) => p[0].toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1');
    pane.innerHTML = `${feitas < total ? `<div class="prog"><p><b>${feitas} de ${total} partes preenchidas.</b> ${total - feitas > 1 ? 'Faltam' : 'Falta'}: ${esc(falta)}.</p><button type="button" class="btn" data-abre="${F.indexOf(false) + 1}">Completar o perfil</button></div>` : ''}
      <ul class="prf">${L.map((l, i) => `<li><div><p class="s">${linha(l)}</p>${F[i] === false ? `<p class="w">${PARTES[i][1]}</p>` : ''}</div>${F[i] === null ? '' : `<button type="button" class="textbtn" data-abre="${i + 1}">${F[i] ? 'Alterar' : 'Preencher'}<span class="vh"> ${PARTES[i][0]}</span></button>`}</li>`).join('')}</ul>`;
  }
  pane.addEventListener('click', (e) => { const b = e.target.closest('[data-abre]'); if (b) go(Number(b.dataset.abre)); });
  changed();
  // The first login, with nothing kept in this browser, opens on the setup once the splash is gone.
  let visto = false;
  try { visto = !!localStorage.getItem(SEEN); } catch { /* opens on every visit */ }
  if (!app.demo && !app.M && !app.hasSettings && !visto) app.gone.then(() => go(0));
  return { changed, go };
}
