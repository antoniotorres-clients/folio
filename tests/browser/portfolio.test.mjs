// From the login to the figures: a first visit, a CSV with fictional transactions, the refresh and the hidden amounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, PAGES, USER, PASS } from './chrome.mjs';
import { demoModel } from '../../site/js/demo.js';

const CSV = `datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id
2026-10-01T10:00:00Z,2026-10-01,DEFAULT,CASH,TRANSFER_INBOUND,,,,,,500.00,,,EUR,a1
2026-10-02T10:00:00Z,2026-10-02,DEFAULT,TRADING,BUY,FUND,VWCE,IE00BK5BQT80,2,100,-200.00,-1.00,,EUR,a2`;
const TOTAL = /^499,00\s?€$/; // 2 units at 100 €, and 299 € in the account

test('a login, the setup, an import in Dados, and the portfolio still there on the next visit', async (t) => {
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.start({}, false);
  await p.type('#gateUser', USER);
  await p.type('#gatePass', 'errada');
  await p.click('#gateBtn');
  await p.until(`!document.querySelector('#gateError').hidden`);
  assert.equal(await p.ev(`document.body.classList.contains('locked')`), true, 'a wrong password does not open the page');
  await p.type('#gatePass', PASS);
  await p.click('#gateBtn');
  await p.until(`!document.body.classList.contains('locked')`);

  await p.until(`!document.querySelector('#setup').hidden`);
  await p.click('#setup [data-do="fechar"]');
  await p.until(`document.querySelector('#setup').hidden`);
  if (await p.ev(`!!document.querySelector('#visitSkip')`)) await p.click('#visitSkip');

  await p.go('dados');
  await p.ev(`(() => { const f = document.querySelector('#dados input[type="file"][accept*="csv"]'), d = new DataTransfer();
    d.items.add(new File([${JSON.stringify(CSV)}], 'export.csv', { type: 'text/csv' })); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await p.click('#dados [data-act="apply"]:not([disabled])');
  await p.until(`${TOTAL}.test(document.querySelector('#total').textContent)`);
  for (const id of PAGES) await p.go(id);
  assert.deepEqual(p.problems(), []);

  await p.load();
  await p.until(`${TOTAL}.test(document.querySelector('#total').textContent)`);
  assert.match(await p.text('#posicoes .pb') + await p.ev(`document.querySelector('#posicoes').textContent`), /VWCE/);
});

test('with the amounts hidden no page shows one, and the eye brings them back', async (t) => {
  const { model, settings } = demoModel();
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  // What can be read of a page, without the fields, which keep their values, and the parts that are nobody's amounts.
  const amounts = (id) => p.ev(`(() => { const c = document.getElementById('${id}').cloneNode(true);
    for (const x of c.querySelectorAll('textarea, script, style, [data-nomask]')) x.remove();
    return c.textContent.match(/[\\d.,]*\\d\\s?€/g) || []; })()`);
  await p.go('resumo');
  assert.equal(await p.ev(`!!document.querySelector('#resumo .notes')`), true); // without closes, the note of the month is absent and the page whole
  assert.doesNotMatch(await p.text('#resumo .notes'), /O que mudou/);
  await p.go('plano');
  await p.click('#plano-pontual summary');
  await p.type('#rpAmt', '10.000');
  await p.click('#rpBtn');
  await p.until(`document.querySelectorAll('#pPontual tbody tr').length === 3`);
  assert.match(await p.text('#rpFrase'), /^Compra .* de VWCE e .* de XEON/);
  await p.click('#rpReg');
  await p.until(`!!document.querySelector('#rpFeito')`);
  const pontuais = () => p.ev(`(JSON.parse(localStorage.getItem('money.settings.v1')).pontuais || []).map((x) => x.v).join()`);
  assert.equal(await pontuais(), '10000');
  await p.go('dados');
  await p.ev(`location.hash = 'dados/reserva'`);
  await p.until(`document.querySelector('#dados-reserva').open`);
  await p.type('[name="po.mensal"]', '1300');
  await p.click('#dados form [type="submit"]');
  await p.until(`JSON.parse(localStorage.getItem('money.settings.v1')).poupanca === 1300`);
  assert.equal(await pontuais(), '10000', 'saving Dados keeps the recorded reinforcement');
  await p.go('projecao');
  assert.equal(await p.ev(`document.querySelector('#pjN20').getAttribute('aria-pressed') + document.querySelector('#pjAno').max`), 'true20', 'the horizon of the profile');
  await p.ev(`document.querySelector('#pjN30').focus()`);
  await p.click('#pjN30');
  await p.until(`document.querySelector('#pjAno').max === '30' && document.activeElement.id === 'pjN30'`);
  await p.click('#pjReal');
  await p.until(`/em euros de hoje/.test(document.querySelector('#projecao .lede').textContent)`);
  // The goal: a message for a year too far, then saved, hidden with the amounts, kept by Dados, and removed.
  const meta = () => p.ev(`JSON.stringify(JSON.parse(localStorage.getItem('money.settings.v1')).meta || null)`);
  const ano = new Date().getFullYear() + 20;
  await p.type('#pjMv', '300.000');
  await p.type('#pjMa', '2999');
  await p.click('#pjMok');
  await p.until(`!!document.querySelector('#pjMerr') && document.querySelector('#pjMv').value === '300.000'`);
  await p.type('#pjMa', String(ano));
  await p.click('#pjMok');
  await p.until(`document.querySelectorAll('#pjMeta tbody tr').length === 3 && document.activeElement.id === 'pjMt'`);
  assert.equal(await meta(), JSON.stringify({ v: 300000, ano }));
  await p.click('.rail .eye');
  assert.doesNotMatch(await p.text('#pjMeta'), /\d\s?€/);
  await p.click('.rail .eye');
  await p.go('dados');
  await p.ev(`location.hash = 'dados/reserva'`);
  await p.until(`document.querySelector('#dados-reserva').open`);
  await p.type('[name="po.mensal"]', '1400');
  await p.click('#dados form [type="submit"]');
  await p.until(`JSON.parse(localStorage.getItem('money.settings.v1')).poupanca === 1400`);
  assert.equal(await meta(), JSON.stringify({ v: 300000, ano }), 'saving Dados keeps the goal');
  await p.go('projecao');
  await p.click('#pjMd');
  await p.until(`!!document.querySelector('#pjMv')`);
  assert.equal(await meta(), 'null');
  await p.go('fiscalidade');
  await p.type('#fvAmt', '5.000');
  await p.click('#fvBtn');
  await p.until(`document.querySelectorAll('#fVenda tbody tr').length >= 4`);
  assert.match(await p.text('#fvFrase'), /Para ficares com 5\.000,00 €/);
  await p.go('resumo');
  assert.ok((await amounts('resumo')).length > 3, 'the amounts are there before');
  await p.click('.rail .eye');
  for (const id of PAGES) { await p.go(id); assert.deepEqual(await amounts(id), [], id); }
  assert.equal(await p.ev(`[...document.querySelectorAll('#fVenda [data-mask]')].every((x) => x.textContent === '•••')`), true, 'nor the units of the sale');
  assert.equal(await p.ev(`[...document.querySelectorAll('#pPontual [data-mask]')].every((x) => x.textContent === '•••')`), true, 'nor the units of the reinforcement');
  assert.doesNotMatch(await p.text('#total'), /\d/);
  await p.click('.rail .eye');
  await p.go('resumo');
  assert.ok((await amounts('resumo')).length > 3);
  assert.deepEqual(p.problems(), []);
});

test('the sales of a year as the lines of the IRS: the year, the copy, the file, and nothing shown when hidden', async (t) => {
  const { model, settings } = demoModel(), venda = (d, un) => ({ d, t: 'S', isin: 'IE00B5BMR087', un, amt: un * 630, fee: 1, tax: 0 });
  const ref = +model.ref.slice(0, 4), tx = model.tx.concat(venda((ref - 1) + '-12-30', 1), venda(model.ref, 6));
  const p = await open();
  t.after(p.stop);
  await p.size(1366, 900);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, tx, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, sucursal: 'alema', v: 1 }) });
  await p.go('fiscalidade');
  await p.until(`document.querySelectorAll('#fIrs tbody tr').length === 3`); // two lots and the sum
  await p.ev(`(() => { window.saved = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (x) => { window.copied = x; return Promise.resolve(); } } });
    const c = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((x) => window.saved.push(x)); return c.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { window.savedAs = this.download; }; })()`);
  await p.click('#fIrs [data-irscopy="J"]');
  await p.until(`/copiadas/.test(document.querySelector('#fIrs [role="status"]').textContent)`);
  assert.equal((await p.ev('window.copied')).split('\n').length, 3);
  await p.click('#fIrs [data-irscsv="J"]');
  await p.until('window.saved.length === 1');
  assert.equal(await p.ev('window.savedAs'), `folio-irs-${ref}-anexo-J.csv`);
  assert.match(await p.ev('window.saved[0]'), /SXR8;IE00B5BMR087;372;G20;/);
  await p.ev(`document.querySelector('#fIrs [data-irsano="${ref - 1}"]').focus()`);
  await p.click(`#fIrs [data-irsano="${ref - 1}"]`);
  await p.until(`document.querySelectorAll('#fIrs tbody tr').length === 2`);
  assert.equal(await p.ev(`document.activeElement.dataset.irsano`), String(ref - 1), 'the focus stays on the year');
  await p.click('.rail .eye');
  assert.doesNotMatch(await p.text('#fIrs table'), /\d\s?€/);
  assert.deepEqual(p.problems(), []);
});

test('the dates of Calendário as a file for the user\'s own calendar, and the steps to import it', async (t) => {
  const { model, settings } = demoModel(), p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  await p.go('calendario');
  await p.ev(`(() => { window.saved = []; const c = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((x) => window.saved.push(x)); return c.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { window.savedAs = this.download; }; })()`);
  await p.click('#calendario-ficheiro summary');
  await p.click('#calendario [data-ics]');
  await p.until('window.saved.length === 1');
  assert.equal(await p.ev('window.savedAs'), 'folio-calendario.ics');
  const txt = await p.ev('window.saved[0]'), n = txt.split('BEGIN:VEVENT').length - 1;
  assert.ok(n > 10 && /^BEGIN:VCALENDAR\r\n/.test(txt) && !/€/.test(txt));
  assert.match(await p.text('#calendario .ics [role="status"]'), new RegExp('^' + n + ' datas guardadas no ficheiro folio-calendario\\.ics'));
  await p.click('#calendario .ics summary');
  assert.equal(await p.ev(`document.querySelector('#calendario .ics details').open`), true);
  assert.equal(await p.ev('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.deepEqual(p.problems(), []);
});

test('the refresh asks the server, says how it went, and Histórico is drawn from what came', async (t) => {
  const { model, settings, fechos } = demoModel();
  // Fictional series: a flat rise with one bad year, from December 1998 to the last whole month.
  const now = new Date(), last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)), ym = (d) => d.toISOString().slice(0, 7);
  const m0 = 1998 * 12 + 11, N = last.getUTCFullYear() * 12 + last.getUTCMonth() - m0;
  const eq = Array.from({ length: N }, (_, i) => (i >= 108 && i < 120 ? -4170 : 1000)), [ano, mes] = ym(last).split('-');
  const dados = { m0, recolha: ym(now) + '-01', hicpAte: mes + '/' + ano, r: { sp: eq, aw: eq, wd: eq, eu: eq, ca: Array(N).fill(100), ob: eq.map((_, i) => (i % 2 ? 40 : -10)) },
    h: eq.map((_, i) => Math.round(7000 * 1.002 ** i)), longo: [['SXR8', 'S&P 500', '02/1992', '1,00%', '1,00%', '-1,0%', '2002: -1,0%', '2008: -1,0%']] };
  const p = await open({
    atualizar: { ok: true, em: now.toISOString(), tickers: {}, precos: {}, falhas: {}, fechos: {}, fechosFalhas: {}, bce: { taxa: 2, data: '2026-12-15' } },
    referencia: { ok: true, etf: null, hist: { versao: now.toISOString(), ate: ym(last), hicpAte: dados.hicpAte, dados } },
  });
  t.after(p.stop);
  await p.size(1366, 900);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  await p.click('#updBtn');
  await p.until(`JSON.parse(localStorage.getItem('money.mkt.v1') || '{}').bce?.taxa === 2`);
  await p.until(`document.querySelectorAll('#historico .hhead').length > 0`);
  await p.until(`/Séries até/.test(document.body.textContent)`); // the report
  await p.go('evolucao');
  assert.equal(await p.ev(`!!document.querySelector('#eIndice')`), false, 'no comparison with one ETF without the closes');
  // The closes of the last whole months, as an earlier refresh kept them.
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }), 'money.mkt.v1': JSON.stringify({ v: 1, tickers: {}, fechos, pedidos: {}, bce: null, ultima: null }) });
  await p.ev(`location.hash = 'evolucao/mundial'`);
  await p.until(`document.querySelectorAll('#eIndice tbody tr').length === 3`);
  assert.match(await p.text('#eIndice'), /mesmas compras de ações, num só ETF mundial/);
  await p.click('.rail .eye');
  assert.doesNotMatch(await p.text('#eIndice'), /\d\s?€/);
  await p.click('.rail .eye');
  for (const id of PAGES) {
    await p.go(id);
    if (!await p.ev(`!!document.querySelector('#${id} [data-maisall]')`)) continue;
    await p.click(`#${id} [data-maisall]`);
    assert.doesNotMatch(await p.text('#' + id), /\bundefined\b|\bNaN\b|\[object |\bInfinity\b/, id);
  }
  assert.deepEqual(p.problems(), []);
});

test('the residence for tax: chosen in Dados, used in Fiscalidade, and still there after a reload', async (t) => {
  const { model, settings } = demoModel();
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  const guardada = () => p.ev(`JSON.parse(localStorage.getItem('money.settings.v1')).residencia || ''`);
  await p.go('fiscalidade');
  assert.match(await p.text('#fiscalidade .resid'), /^Taxas de quem reside em Portugal continental\. Se resides nos Açores ou na Madeira/);
  for (const [r, nota, faixa] of [['acores', /^Taxas de quem reside nos Açores\./, '17,64% mais de 2 anos'], ['madeira', /^Taxas de quem reside na Madeira: 28% nas mais-valias, 19,6% com retenção/, '25,2% mais de 2 anos']]) {
    await p.click('#fiscalidade .resid a');
    await p.until(`document.getElementById('dados-impostos').open`); // the link opens the topic of the field
    await p.ev(`(() => { const s = document.querySelector('[name="ir.resid"]'); s.value = '${r}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await p.click('#dados form [type="submit"]');
    await p.until(`JSON.parse(localStorage.getItem('money.settings.v1')).residencia === '${r}'`);
    await p.load();
    await p.go('fiscalidade');
    assert.match(await p.text('#fiscalidade .resid'), nota);
    await p.ev(`location.hash = 'fiscalidade/lotes'`);
    await p.until(`document.querySelector('#fiscalidade-lotes').open`);
    assert.ok((await p.text('#fiscalidade .legend')).includes(faixa), faixa);
    assert.ok(await p.ev('document.documentElement.scrollWidth') <= 390, 'no wider than the phone');
    await p.go('dados');
    assert.equal(await p.ev(`document.querySelector('[name="ir.resid"]').value`), r);
  }
  await p.ev(`location.hash = 'dados/reserva'`);
  await p.until(`document.querySelector('#dados-reserva').open`);
  await p.type('[name="po.mensal"]', '1300');
  await p.click('#dados form [type="submit"]');
  await p.until(`JSON.parse(localStorage.getItem('money.settings.v1')).poupanca === 1300`);
  assert.equal(await guardada(), 'madeira', 'saving another field keeps it');
  await p.ev(`document.querySelector('[name="ir.resid"]').value = ''`);
  await p.click('#dados form [type="submit"]');
  await p.until(`!JSON.parse(localStorage.getItem('money.settings.v1')).residencia`);
  assert.deepEqual(p.problems(), []);
});

test('a product of a class without the exclusion: Fiscalidade says so, and every page opens', async (t) => {
  const { model, settings } = demoModel();
  const p = await open();
  t.after(p.stop);
  await p.size(390, 844);
  await p.start({ 'money.data.v1': JSON.stringify({ ...model, v: 1, classes: { IE00B5BMR087: 'DERIVATIVE' } }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  await p.go('fiscalidade');
  await p.ev(`location.hash = 'fiscalidade/lotes'`);
  await p.until(`document.querySelector('#fiscalidade-lotes').open`);
  assert.match(await p.text('#fiscalidade-lotes .hmsg.warn'), /lotes? de SXR8 \(DERIVATIVE\) não t[eê]m? exclusão.*28% sobre todo o ganho/);
  assert.ok(await p.ev('document.documentElement.scrollWidth') <= 390, 'no wider than the phone');
  for (const id of PAGES) await p.go(id);
  assert.deepEqual(p.problems(), []);
});
