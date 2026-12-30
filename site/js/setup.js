// The setup and the Perfil page. The setup opens by itself on the first login with nothing kept in this browser, and
// from Perfil at any time: seven steps, answered from lists, each saved when the user goes on. The bar of steps marks
// what is done; at the end, the profile in words, one part a row, to review. A step can be left for later: the page
// says what is missing without it, and Perfil (in the menu, with its count) leads back to it. Nothing is erased: every
// step starts from what is kept, then from what the imported CSV says (sugestao.js).
import { fmt, dt, isoToday, addM, mLab } from './engine.js';
import { makeInst } from './inst.js';
import { EQUITY, DEFENSIVE } from './instruments.js';
import { preview, decodeCsv, MAX_CSV, TOO_BIG, typedNum } from './csv.js';
import { readBackup, applyBackup } from './backup.js';
import { NAO_ABRE, readLocked, decrypt } from './cifra.js';
import { reload } from './unload.js';
import { processa, ocupado } from './processar.js';
import { NIVEIS, OBJETIVOS, PRAZOS, QUEDAS, RETORNOS, FILTROS, PARTES, perfilDe, nivelDe, quedaDe, cenarioDe, sugere, comReserva, doCsv, estado, contagem, porExtenso } from './sugestao.js';
import { contaLiq, bcePossivel } from './settings.js';
import { taxaConta } from './residencia.js';

export const SEEN = 'money.setup.v1'; // the setup was opened once in this browser: it no longer opens by itself
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLORS = { acoes: 'var(--c-acoes)', defensivo: 'var(--c-def)', liquidez: 'var(--c-cash)' };
const N = PARTES.length, FIM = N + 1;
const month1 = () => isoToday().slice(0, 8) + '01';

// A sentence of the profile in words, with what was answered in ink; an amount never split from its €. A part can be
// complete with a word still missing (settings written in Dados before the setup had no goal): an ellipsis.
const linha = (parts) => parts.map(([t, x]) => (t === null ? '<span class="gap"><span aria-hidden="true">…</span><span class="vh">por preencher</span></span>'
  : x ? `<b>${esc(t).replace(/(\d) €/g, '$1\u00a0€')}</b>` : esc(t))).join('');
// The profile in words as a statement, one row a part: its name, the sentence once the part is complete, otherwise
// what is missing without it, and a link to change or fill it in (attr: data-ir in the setup, data-abre in Perfil).
const ficha = (F, L, attr) => `<ul class="prf">${L.map((l, i) => `<li${F[i] === false ? ' class="off"' : ''}><span class="part">${PARTES[i][0]}</span>
  <div>${F[i] === false ? `<p class="w">${PARTES[i][1]}</p>` : `<p class="s">${linha(l)}</p>`}</div>
  ${F[i] === null ? '<span></span>' : `<button type="button" class="textbtn" data-${attr}="${i + 1}">${F[i] ? 'Alterar' : 'Preencher'}<span class="vh"> ${PARTES[i][0]}</span></button>`}</li>`).join('')}</ul>`;

// el: the setup's own layer; pane: the body of the Perfil page; app: the page's state (main.js).
export function mountSetup(el, pane, app) {
  let at = 0, d = null, hints = {}, ui = {};
  // The setup opened by itself (the first login): when it closes, whatever way it closes, the first visit opens
  // (visita.js). Opened from Perfil it does not.
  let sozinho = false;
  // Today's prices, asked quietly once a CSV is in (main.js refresh): the first visit waits for them, at most ESPERA ms,
  // so that it opens on today's total. fechando: the setup is closing, its buttons no longer act.
  let precos = null, fechando = false;
  const ESPERA = 8000, FADE = 350; // FADE as .setup.out in app.css
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const usa = (M) => { app.setData(M); const p = app.refresh({ calado: true }); if (p) precos = p; };
  const inst =() => makeInst((d || app.S || {}).instrumentos, (app.M || {}).classes);
  const feito = () => estado({ S: app.S || {}, M: app.M });
  const texto = (S) => porExtenso({ S, C: app.C(), inst: makeInst(S.instrumentos, (app.M || {}).classes) });

  // ---------- the pieces ----------
  // One answer out of a list: opts [[value, label, note?, off?]] (off: shown but not to be chosen now); outro: the unit
  // of an amount written by hand.
  const pick = (key, label, opts, value, { outro = '', nota = '' } = {}) => {
    const on = (v) => v === value, own = outro && value !== undefined && value !== null && !opts.some(([v]) => on(v));
    const extra = !outro ? '' : own || ui['o:' + key]
      ? `<label class="op own"><input class="n" type="text" inputmode="decimal" autocomplete="off" data-own="${key}" value="${own ? esc(String(value).replace('.', ',')) : ''}" aria-label="${esc(label)}, outro valor"><span>${outro}</span></label>`
      : `<button type="button" class="op" data-outro="${key}">Outro valor</button>`;
    return `<div class="q" role="group" aria-labelledby="q-${key}"><p class="ql" id="q-${key}">${esc(label)}</p><div class="ops">
      ${opts.map(([v, t, s, off]) => `<button type="button" class="op" data-k="${key}" data-v="${esc(v)}" aria-pressed="${on(v) && !ui['o:' + key]}"${off ? ' disabled' : ''}>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('')}${extra}
    </div>${nota ? `<p class="qn">${nota}</p>` : ''}</div>`;
  };
  const sel = (key, label, opts, value, vazio) => `<label class="q"><span class="ql">${esc(label)}</span><select class="in" data-sel="${key}">${vazio && !value ? `<option value="">${esc(vazio)}</option>` : ''}${opts.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const msg = (m) => (m ? `<p class="msg ${m.tone}" role="status">${esc(m.t)}</p>` : '');
  const etfs = (list, classe) => {
    const C = app.C(), held = C ? C.pos.filter((p) => p.classe === classe && !p.acao) : [], ids = new Set(held.map((p) => p.isin));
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

  // What the whole portfolio would earn a year at the profile's targets: shares at the return chosen, the defensive
  // class at the scenario's rate, the account at its own rate less the IRS (the ECB's, or 2%, until step 6 gives it).
  function rende(ce) {
    const nota = 'Uma hipótese para a Projeção, que mostra também 2 pontos abaixo e acima.';
    if (!ce || !d.perfil) return nota;
    const b = app.mkt().bce, c = d.conta && typeof d.conta.bruta === 'number' ? contaLiq(d) : (b ? b.taxa : 2) * (1 - taxaConta(d)), p = d.perfil, i = nivelDe(p);
    const r = (a, df) => fmt((p.acoes.alvo * a + p.defensivo.alvo * df + p.liquidez.alvo * c) / 100, 1);
    return `${i >= 0 ? 'Com o perfil ' + NIVEIS[i].nome : 'Com o teu perfil'}, a carteira toda rende cerca de <b>${r(ce.acoes, ce.defensivo)}% ao ano</b> (de ${r(ce.prudente.acoes, ce.prudente.defensivo)} a ${r(ce.favoravel.acoes, ce.favoravel.defensivo)}%). ${nota}`;
  }

  // ---------- the steps: { titulo, corpo, ok (complete: can go on) } ----------
  const passos = {
    1: () => {
      const C = app.C(), M = app.M, I = ui.imp, R = respostas();
      const antes = `<p class="lead">Basta um ficheiro da Trade Republic. É lido aqui e não sai deste navegador.</p>
        <ol class="how"><li>Na app Trade Republic, toca no teu <b>perfil</b>.</li><li>Abre <b>Extratos</b> e depois <b>Extratos de transações</b>.</li><li>Escolhe <b>Todas as transações</b>, toca em <b>Criar</b> e guarda o ficheiro CSV.</li></ol>`;
      const lido = !M ? '' : `<p class="lead">${app.sample ? 'A carteira fictícia da demonstração' : 'Lido até ' + esc(dt(M.ref))}: ${M.tx.length} compras e vendas, ${C.pos.length} ${C.pos.some((p) => p.acao) ? 'posições' : 'fundos'}.</p>
        ${R.length ? `<p class="ql">${app.sample ? 'Daqui já se sabe isto' : 'O ficheiro já respondeu a isto'}</p><dl class="got">${R.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="qn">Confirmas ou mudas nos passos seguintes.</p>` : ''}`;
      const contas = !I || I.contas.length < 2 ? '' : `<label class="fld csvconta"><span>Conta a importar</span><select class="in" data-conta><option value=""${I.conta ? '' : ' selected'}>Todas, juntas</option>${I.contas.map((c) => `<option value="${esc(c.id)}"${I.conta === c.id ? ' selected' : ''}>${esc(c.id)} (${c.n} ${c.n === 1 ? 'linha' : 'linhas'})</option>`).join('')}</select></label>`;
      const pend = !I ? '' : `${contas}${I.log.map((m) => `<p class="msg ${m.tone}">${esc(m.t)}</p>`).join('')}${I.block ? '' : '<div class="row"><button type="button" class="btn ghost" data-do="aplicar">Usar o ficheiro assim</button></div>'}`;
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
      const mais = n && d.risco && n.queda > d.risco.max ? ` <b class="excede">É mais do que os ${fmt(d.risco.max)}% que aguentas.</b>` : '';
      const facto = n ? `<p class="qn facto">Desde 1999, uma carteira assim caiu no máximo ${n.queda}% (${n.ano}) e chegou a estar cerca de ${n.rec} abaixo de um máximo anterior.${mais}${aj && aj.perfil ? ' A conta está mais alta para caber a tua reserva.' : ''}</p>` : '';
      return { titulo: n ? 'O teu perfil: ' + n.nome : d.perfil ? 'O teu perfil: à medida' : 'Escolhe o teu perfil', corpo: `<p class="lead">${s ? esc(s.porque) : d.perfil && i < 0 ? 'É o perfil que definiste em Dados. Escolher um destes substitui-o.' : 'Sem o passo Objetivo não há sugestão: escolhe tu, do mais calmo ao mais ousado.'}</p>${bars}${t}${facto}`
        + pick('retorno', 'Quanto esperas que as ações rendam por ano', RETORNOS.map((r) => [r, r + '%']), ce ? ce.acoes : undefined, { nota: rende(ce) })
        + '<p class="qn">Indicativo, não é aconselhamento financeiro. Afinas cada número em Dados.</p>', ok: !!(d.perfil && ce) };
    },
    4: () => {
      const fu = d.fundo || {}, res = fe(), x = (d.fora || []).find((y) => y.fundo);
      return { titulo: 'A tua reserva para imprevistos', corpo: pick('despesas', 'Quanto gastas por mês, no essencial', [500, 750, 1000, 1500, 2000].map((v) => [v, fmt(v) + ' €']), fu.despesas, { outro: '€', nota: 'Casa, comida, contas e transportes.' })
        + pick('meses', 'Quantos meses queres ter de lado', [[3, '3 meses'], [6, '6 meses'], [9, '9 meses'], [12, '12 meses']], fu.meses, { nota: '6 com um rendimento estável, 12 com um que varia.' })
        + pick('onde', 'Onde fica a reserva', [['tr', 'Na conta da Trade Republic'], ['fora', 'Noutro banco']], ui.onde, { nota: 'Onde a tens, ou onde a vais juntar.' + (ajuste() ? ' ' + esc(ajusteTxt(ajuste())) : '') })
        + (ui.onde === 'fora' ? pick('quanto', 'Quanto já tens lá', (res ? [[res, 'A reserva toda', fmt(res) + ' €'], [Math.round(res / 2), 'Metade', fmt(res / 2) + ' €']] : []).concat([[0, 'Ainda nada']]), x ? x.v : undefined, { outro: '€' }) : ''),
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
        + `<div class="q2">${sel('acoesIsin', 'Que ETF de ações recebe o reforço', etfs(EQUITY, 'Ações'), pl.acoesIsin, 'Escolhe um')}${sel('defIsin', 'Que ETF defensivo recebe o reforço', etfs(DEFENSIVE, 'Defensivo'), pl.defIsin, 'Escolhe um')}</div>
          <p class="qn q2n">Se tens vários, escolhe o do teu plano de poupança. Os outros continuam a contar para os alvos.</p>`
        + pick('fase1', 'Como divides cada reforço', [['1', 'Primeiro o defensivo', 'até chegar aos ' + fmt(pf.defensivo.alvo) + '%'], ['0', 'Sempre pelos alvos', `${fmt(pf.acoes.alvo)}, ${fmt(pf.defensivo.alvo)} e ${fmt(pf.liquidez.alvo)}%`]], pl.fase1 === undefined ? undefined : pl.fase1 ? '1' : '0', { nota: w ? `O defensivo está hoje em ${fmt(w.defensivo)}%.` : '' })
        + `<div class="q2">${sel('inicio', 'Primeiro reforço do plano', meses.map((m, i) => [m, mLab(m) + (i === 0 ? ' (o próximo)' : i === 1 ? ' (este mês)' : '')]), pl.inicio)}</div>
          <p class="qn q2n">Se o plano já começou, escolhe o mês em que começou.</p>`,
        ok: !!(pl.mensal > 0 && pl.acoesIsin && pl.defIsin && pl.inicio && pl.fase1 !== undefined) };
    },
    6: () => {
      // Following the ECB needs a rate to keep meanwhile (settings.js bcePossivel): while it is asked, or when the ECB
      // did not answer and no rate is kept, only a rate typed by hand completes the step.
      const b = app.mkt().bce, co = d.conta || {}, pode = bcePossivel(b, co), segue = !!co.bce && pode;
      const bceSub = b ? 'hoje ' + fmt(b.taxa, 2) + '%' : app.demo ? 'não se atualiza na demonstração' : ui.semBce ? 'sem resposta do BCE' : 'a perguntar ao BCE…';
      const bceNota = pode ? '' : ui.semBce ? ' Agora não há resposta do BCE: escreve a taxa em Outro valor. Em Dados passas a seguir o BCE quando uma atualização trouxer a taxa.' : '';
      const iban = ui.iban || (d.sucursal === 'alema' ? 'DE' : d.sucursal ? 'PT' : undefined);
      const nota = iban === 'PT' && hints.sucursal && d.sucursal === hints.sucursal ? `O teu CSV diz que mudou para Portugal a ${dt(hints.sucursal)}. Conta para o IRS dos juros.` : 'Conta para o IRS dos juros.';
      return { titulo: 'Os teus hábitos', corpo: pick('freq', 'De quanto em quanto tempo revês a carteira', [[1, 'Todos os meses'], [3, 'De 3 em 3 meses'], [6, 'De 6 em 6 meses'], [12, 'Uma vez por ano']], (d.revisao || {}).freq)
        + pick('acc', 'Que ETF queres ver nas Recomendações', [['1', 'Só de acumulação', 'reinvestem os dividendos'], ['0', 'Todos', 'também os que pagam dividendos']], d.filtros ? (d.filtros.acumulacao ? '1' : '0') : undefined, { nota: 'Sempre com custo até 0,25% ao ano, mais de 300 milhões e 3 anos de histórico.' })
        + pick('taxa', 'Que taxa te paga a conta', [['bce', 'A taxa do BCE', bceSub, !pode]], segue ? 'bce' : co.bce ? undefined : co.bruta, { outro: '%', nota: 'Uma taxa anual bruta. A Trade Republic segue a taxa de depósito do BCE, que muda quando o BCE a muda: escolhida esta, cada atualização traz a nova.' + bceNota })
        + pick('iban', 'O IBAN da tua conta começa por', [['PT', 'PT'], ['DE', 'DE']], iban, { nota: esc(nota) }),
        ok: !!(d.revisao && d.filtros && d.conta && typeof d.conta.bruta === 'number' && iban) };
    },
  };

  // ---------- drawing ----------
  function draw(foco) {
    const F = feito(), dentro = at > 0 && at < FIM;
    document.querySelector('.app').inert = true;
    document.body.classList.add('su');
    const bar = dentro ? `<ol class="sbar2" aria-label="Passos">${PARTES.map(([nm], i) => `<li><button type="button" data-ir="${i + 1}" class="${F[i] ? 'done' : ''}"${at === i + 1 ? ' aria-current="step"' : ''}><span>${nm}</span></button></li>`).join('')}</ol>` : '';
    let main;
    if (at === 0) {
      main = `<h1 id="suH" tabindex="-1">Vamos preencher o teu perfil</h1>
        <p class="lead">Seis passos, quase tudo a escolher de listas. Das tuas respostas saem o plano, a projeção, o calendário e as recomendações.</p>
        <div class="row"><button type="button" class="btn${ui.locked ? ' ghost' : ''}" data-ir="1">Começar</button><button type="button" class="btn ghost" data-do="copia">Restaurar uma cópia</button><input type="file" data-file="copia" accept=".json,application/json" hidden></div>${ui.locked ? `<div class="frow cif"><label class="fld wide"><span>Frase-passe da cópia</span><input class="in" type="password" data-frase="r" autocomplete="off" autocapitalize="none" spellcheck="false"></label></div>
        <div class="row cif"><button type="button" class="btn" data-do="abrir">Abrir e restaurar</button><button type="button" class="textbtn" data-do="naoAbrir">Cancelar</button></div>` : ''}${msg(ui.msg)}
        <p class="qn ini">Cada passo fica guardado, só neste navegador. Podes parar e voltar. <button type="button" class="textbtn" data-do="fechar">Agora não</button></p>`;
    } else if (at === FIM) {
      const falta = F.filter((x) => x === false).length;
      main = `<h1 id="suH" tabindex="-1">${falta ? (falta === 1 ? 'Falta uma parte' : 'Faltam ' + falta + ' partes') : 'O teu perfil está completo'}</h1>
        <p class="lead">${falta ? 'O Folio já funciona com o que deste. Completa o resto agora ou quando quiseres, em Perfil, no menu.' : 'Revê o que respondeste. Fica guardado só neste navegador, e mudas cada parte em Perfil, no menu.'}</p>
        ${ficha(F, texto(app.S || {}), 'ir')}
        <div class="row fim"><button type="button" class="btn" data-do="plano">${app.M && F[4] && !sozinho ? 'Ver o meu plano' : 'Abrir o Folio'}</button></div>`;
    } else {
      const p = passos[at]();
      main = `<p class="eb">Passo ${at} de ${N}</p><h1 id="suH" tabindex="-1">${esc(p.titulo)}</h1><div class="sb">${p.corpo}</div>
        <div class="foot"><div class="row"><button type="button" class="btn" data-do="seguinte"${p.ok ? '' : ' disabled'}>${at === N ? 'Terminar' : 'Continuar'}</button>${p.ok ? '' : '<button type="button" class="textbtn" data-do="saltar">Saltar por agora</button>'}</div>
        ${p.ok ? '' : `<p class="qn">${PARTES[at - 1][1]} Preenches depois em Perfil, no menu.</p>`}${msg(ui.erro)}</div>`;
    }
    const top = el.scrollTop, abre = el.hidden;
    // A new step fades in (foco === true: go), and so does the setup itself as it opens over the page.
    el.innerHTML = `<header class="sh2"><span class="brand">Folio</span>${bar}${dentro ? '<button type="button" class="textbtn" data-do="fechar">Continuar depois</button>' : ''}</header>
      <div class="sg2${dentro ? '' : ' open'}"><div class="sm${foco === true ? ' novo' : ''}">${main}</div></div>`;
    el.classList.remove('out');
    if (abre) el.classList.add('in');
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
    // The ECB rate, for the account's question: asked alone when no refresh has brought it yet (main.js app.bce).
    if (at === 6 && !app.mkt().bce && !app.demo) app.bce().then((b) => {
      if (at !== 6 || !d) return;
      if (!b) ui.semBce = true;
      else if (d.conta && d.conta.bce) d.conta = { ...d.conta, bruta: b.taxa };
      draw();
    });
  }
  function go(n) { at = n; ui = {}; load(); draw(true); }
  // Returns true when the first visit opens (see sozinho). Before it does, the setup waits for today's prices (the
  // button pressed says so), then fades onto the page, whose total counts up as it shows.
  function close(b) {
    const visita = sozinho && !!app.firstVisit;
    sozinho = false;
    fechando = true;
    if (!app.demo) try { localStorage.setItem(SEEN, '1'); } catch { /* opens again on the next visit */ }
    fade(visita, b);
    return visita;
  }
  async function fade(visita, b) {
    if (visita && precos) {
      if (b) { b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'A atualizar os preços…'; }
      await Promise.race([precos.catch(() => null), sleep(ESPERA)]);
    }
    precos = null;
    document.querySelector('.app').inert = false;
    document.body.classList.remove('su');
    app.contar();
    el.classList.add('out');
    await sleep(still() ? 0 : FADE);
    el.hidden = true;
    el.classList.remove('in', 'out');
    at = 0; d = null; fechando = false;
    changed();
    if (visita) app.firstVisit();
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
    else if (k === 'taxa' && v === 'bce') {
      // Following the ECB: its rate when known, else the one kept until a refresh brings it.
      const b = app.mkt().bce, old = d.conta && typeof d.conta.bruta === 'number' ? d.conta.bruta : undefined;
      d.conta = { bruta: b ? b.taxa : old, desde: null, bce: true };
    } else if (k === 'taxa') { const { bce, ...co } = d.conta || {}; d.conta = { ...co, bruta: num }; }
    else if (k === 'iban') {
      // An account with a PT IBAN and no move in the CSV was opened at the Portuguese branch: since its first movement.
      ui.iban = v;
      if (v === 'DE') d.sucursal = 'alema';
      else if (d.sucursal === 'alema' || !d.sucursal) { if (hints.sucursal || hints.inicio) d.sucursal = hints.sucursal || hints.inicio; else delete d.sucursal; }
    }
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || fechando || ocupado(b)) return;
    const D = b.dataset;
    if (D.ir) { go(Number(D.ir)); return; }
    if (D.k) { delete ui['o:' + D.k]; set(D.k, D.v); draw(`[data-k="${D.k}"][data-v="${CSS.escape(D.v)}"]`); return; }
    if (D.outro) { ui['o:' + D.outro] = true; draw(`[data-own="${D.outro}"]`); return; }
    if (D.nivel) { d.perfil = perfilDe(NIVEIS[Number(D.nivel)], d.perfil); aplica(); draw(`[data-nivel="${D.nivel}"]`); return; }
    if (D.do === 'csv' || D.do === 'copia') el.querySelector(`[data-file="${D.do}"]`).click();
    else if (D.do === 'abrir') abre(b);
    else if (D.do === 'naoAbrir') { ui.locked = null; ui.msg = null; draw('[data-do="copia"]'); }
    else if (D.do === 'aplicar') { const u = ui; processa(b, 'A aplicar…', () => { if (ui !== u || !ui.imp || fechando) return; usa(ui.imp.M); go(1); }); }
    else if (D.do === 'seguinte') {
      const p = at > 1 ? app.setSettings(d) : [];
      if (p.length) { ui.erro = { t: p[0], tone: 'bad' }; draw('[data-do="seguinte"]'); return; }
      go(at + 1);
    } else if (D.do === 'saltar') go(at + 1);
    else if (D.do === 'fechar') close(b);
    else if (D.do === 'plano') { const to = app.M && feito()[4] ? '#plano' : '#resumo'; if (!close(b)) location.hash = to; }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.frase) { e.preventDefault(); el.querySelector('[data-do="abrir"]').click(); } });
  // A backup, restored at once: a new browser has nothing to lose. An encrypted one asks for its passphrase first.
  function restaura(txt) {
    const r = readBackup(txt);
    ui.locked = null;
    if (!r.ok) { ui.msg = r.msgs[0]; draw(); return; }
    if (applyBackup(r, localStorage)) { try { localStorage.setItem(SEEN, '1'); } catch { /* asks again */ } reload(); return; }
    ui.msg = { t: 'Este navegador não deixou guardar a cópia: ficou tudo como estava.', tone: 'bad' }; draw();
  }
  async function abre(b) {
    const u = ui, f = el.querySelector('[data-frase]');
    if (b.getAttribute('aria-busy')) return;
    b.setAttribute('aria-busy', 'true'); b.textContent = 'A abrir…';
    const txt = await decrypt(u.locked, f.value);
    // Left meanwhile (another step, "Agora não", Cancelar, another file): nothing is restored.
    if (ui !== u || !b.isConnected || fechando || el.hidden) return;
    if (txt === null) { ui.msg = { t: NAO_ABRE, tone: 'bad' }; draw('[data-frase]'); return; }
    restaura(txt);
  }
  // A file is applied at once only when it has nothing to read first (no error, no warning beyond the notes on new
  // products); otherwise its messages show, with the button to use it as it is.
  function le(src, conta) {
    ui.src = src;
    const r = preview(src.text, src.nome, app.sample ? null : app.M, inst(), isoToday(), { enc: src.enc, ...(conta !== undefined ? { conta } : {}) });
    if (r.ok && !r.block && !r.aviso) { usa(r.M); go(1); return; }
    // The messages of preview speak of the Dados page; here the file's messages show below, with the button to use it.
    ui.imp = r.ok ? r : null;
    ui.msg = !r.ok ? r.msgs[0] : r.block ? { t: 'O ficheiro tem erros, explicados abaixo, e não pode ser usado assim.', tone: 'bad' } : { t: 'Ficheiro lido, com avisos: lê-os abaixo e, se estiver tudo certo, carrega em Usar o ficheiro assim.', tone: 'warn' };
    draw();
  }
  el.addEventListener('change', async (e) => {
    if (fechando) return;
    const t = e.target;
    if (t.dataset.sel) { set(t.dataset.sel, t.value); draw(`[data-sel="${t.dataset.sel}"]`); return; }
    if (t.dataset.own) {
      const v = typedNum(t.value);
      if (v !== null && v > 0) { set(t.dataset.own, v); delete ui['o:' + t.dataset.own]; }
      draw('[data-do="seguinte"]');
      return;
    }
    // Another account of the same file: read it again.
    if (t.dataset.conta !== undefined && ui.src) { le(ui.src, t.value); return; }
    if (!t.dataset.file || !t.files.length) return;
    const f = t.files[0];
    t.value = '';
    if (t.dataset.file === 'csv') {
      if (f.size > MAX_CSV) { ui.imp = null; ui.msg = { t: TOO_BIG, tone: 'bad' }; draw(); return; }
      const u = ui;
      processa(el.querySelector('[data-do="csv"]'), 'A ler o ficheiro…', (buf) => {
        if (ui !== u || fechando) return; // left meanwhile, as in abre
        if (!buf) { ui.imp = null; ui.msg = { t: 'Não consegui ler o ficheiro. Escolhe-o outra vez.', tone: 'bad' }; draw(); return; }
        const { text, enc } = decodeCsv(buf);
        le({ text, enc, nome: f.name });
      }, f.arrayBuffer().catch(() => null));
    } else {
      const txt = await f.text(), box = readLocked(txt);
      if (!box) { restaura(txt); return; }
      ui.locked = box.ok ? box : null; ui.msg = box.ok ? null : box.msgs[0];
      draw('[data-frase]');
    }
  });

  // ---------- the Perfil page and the count in the menu ----------
  function changed() {
    const F = feito(), { feitas, total } = contagem(F), L = texto(app.S || {});
    document.querySelector('.nl[href="#perfil"]').innerHTML = 'Perfil' + (feitas < total ? ` <span class="cnt" aria-label="${feitas} de ${total} partes preenchidas">${feitas} de ${total}</span>` : '');
    const falta = PARTES.filter((p, i) => F[i] === false).map((p) => p[0].toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1');
    pane.innerHTML = `${feitas < total ? `<div class="prog"><p><b>${feitas} de ${total} partes preenchidas.</b> ${total - feitas > 1 ? 'Faltam' : 'Falta'}: ${esc(falta)}.</p><button type="button" class="btn" data-abre="${F.indexOf(false) + 1}">Completar o perfil</button></div>` : ''}
      ${ficha(F, L, 'abre')}`;
  }
  pane.addEventListener('click', (e) => { const b = e.target.closest('[data-abre]'); if (b) go(Number(b.dataset.abre)); });
  changed();
  // The first login, with nothing kept in this browser, opens on the setup at once, under the splash (app.css): the
  // splash then fades onto the setup, and the page behind never shows in between. Not over a portfolio kept that the
  // page cannot use: Resumo and Dados say what happened to it.
  let visto = false;
  try { visto = !!localStorage.getItem(SEEN); } catch { /* opens on every visit */ }
  if (!app.demo && !app.M && !app.broken && !app.hasSettings && !visto) { sozinho = true; go(0); }
  return { changed, go };
}
