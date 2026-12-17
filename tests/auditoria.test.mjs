// The findings of the second calculations audit (2026-12-16), A3 to A23, each on an invented portfolio: what the page
// said wrong, and what it says now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { DEMO } from '../site/js/settings.js';
import { csvParse, isoDate } from '../site/js/csv.js';
import { fiscVM, renderFisc } from '../site/js/fiscalidade.js';
import { calVM } from '../site/js/calendario.js';
import { posVM } from '../site/js/posicoes.js';
import { resumoVM } from '../site/js/resumo.js';
import { riscoVM } from '../site/js/risco.js';
import { evoVM } from '../site/js/evolucao.js';
import { projVM } from '../site/js/projecao.js';
import { planoVM } from '../site/js/plano.js';
import { patrimonioVM } from '../site/js/fora.js';
import { NIVEIS, porExtenso } from '../site/js/sugestao.js';

const inst = makeInst({});
const V = 'IE00BK5BQT80', X = 'IE00B5BMR087', D = 'LU0290358497';
const { model: DM, settings: DS } = demoModel(new Date('2026-12-14T12:00:00Z'));
const DC = calc(DM, inst);
const model = (ref, tx, mov, precos) => ({ v: 1, ref, nomes: {}, precos: Object.fromEntries(Object.entries(precos).map(([i, p]) => [i, { p, d: ref, src: 'teste' }])), tx, mov });
const F = (C, M, S) => fiscVM(C, M, S, { tax: 0 });

test('A3: the exclusion bars keep the ratio 280 : 252 : 224 : 196, with room for the label', () => {
  const html = (() => { const el = { innerHTML: '' }; renderFisc(el, F(DC, DM, DS)); return el.innerHTML; })();
  assert.deepEqual([...html.matchAll(/style="--h:([\d.]+)"/g)].map((m) => m[1]), ['1.00', '0.90', '0.80', '0.70']);
});

test('A4: an emergency fund held outside Trade Republic counts in Posições and Calendário too', () => {
  const S = { ...DS, fundo: { despesas: 900, meses: 6 }, fora: [{ nome: 'Banco X', tipo: 'conta', v: 6000, d: '2026-12-01', fundo: true }] };
  const C = { ...DC, CASH: 2000 };
  const conta = posVM(C, DM, S, inst).conta.tip.lines;
  assert.deepEqual(conta.find((l) => /Fundo/.test(l[0])), ['Fundo de emergência', 'fora da Trade Republic (Banco X)', 'ok']);
  assert.ok(!calVM(C, DM, S, inst).cal.some((c) => /repor o fundo/.test(c.texto)));
  const part = { ...S, fora: [{ ...S.fora[0], v: 2000 }] }; // 5.400 € of fund, 2.000 € outside: 3.400 € here
  assert.deepEqual(posVM(C, DM, part, inst).conta.tip.lines.find((l) => /fundo/i.test(l[0])), ['Falta para o fundo de emergência', '1.400,00 €, além do que está fora', 'warn']);
  assert.ok(calVM(C, DM, part, inst).cal.some((c) => /repor o fundo de emergência \(a conta tem 2\.000,00 €, faltam 1\.400,00 €\)/.test(c.texto)));
});

test('A5: the German account is declared in every year it existed, with or without movements', () => {
  const M = model('2026-03-02', [{ d: '2021-05-03', t: 'B', isin: V, un: 10, amt: 1001, fee: 1 }], [{ d: '2021-05-02', t: 'DEP', v: 2000 }, { d: '2024-02-01', t: 'DEP', v: 100 }, { d: '2026-03-02', t: 'JUR', v: 1 }], { [V]: 120 });
  const S = { sucursal: '2025-06-01' }, C = calc(M, inst);
  assert.match(F(C, M, S).obrig, /quadro 11, em cada ano em que existiu \(pelo CSV: 2021, 2022, 2023, 2024 e 2025\)/);
  const cal = (ref) => calVM(calc({ ...M, ref }, inst), { ...M, ref }, S, inst).cal.find((c) => /Fim do prazo do IRS/.test(c.texto)).texto;
  assert.match(cal('2023-03-01'), /^Fim do prazo do IRS 2022 \(abr\. a jun\.\): conta no quadro 11\.$/);
});

test('A6: dividends in the CSV change the tile and enter the obligations and the deadline', () => {
  const M = model('2026-03-02', [{ d: '2025-01-06', t: 'B', isin: V, un: 10, amt: 1001, fee: 1 }], [{ d: '2025-01-02', t: 'DEP', v: 2000 }, { d: '2025-06-20', t: 'DIV', v: 12.3 }, { d: '2026-03-02', t: 'JUR', v: 1 }], { [V]: 120 });
  const v = F(calc(M, inst), M, { sucursal: 'alema' });
  assert.equal(v.dividendos, true);
  assert.match(v.obrig, /Dividendos no CSV, líquidos de imposto: 2025, 12,30 €\. Os pagos pela entidade alemã declaram-se no Anexo J, quadro 8A \(código E11\)/);
  const el = { innerHTML: '' }; renderFisc(el, v);
  assert.match(el.innerHTML, /Dividendos no ano em que chegam/);
  assert.ok(!/Não há rendimento a declarar/.test(el.innerHTML));
  assert.match(calVM(calc(M, inst), M, { sucursal: 'alema' }, inst).cal.find((c) => /Fim do prazo do IRS 2025/.test(c.texto)).texto, /dividendos no Anexo J, quadro 8A; conta no quadro 11/);
  assert.equal(F(DC, DM, DS).dividendos, false); // the demo has none
});

test('A7 and A18: rows that move units are flagged, and impossible dates refused', () => {
  const H = 'datetime,date,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id,counterparty_iban';
  const P = csvParse([H,
    '2025-01-03T10:00Z,2025-01-03,CASH,CUSTOMER_INBOUND,,,,,,5000.00,,,EUR,a1,PT50000000000000000000000',
    '2025-01-06T10:00Z,2025-01-06,TRADING,BUY,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,120.50,-2410.00,-1.00,,EUR,a2,',
    '2025-03-03T10:00Z,2025-03-03,TRADING,SPLIT,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,,,,,EUR,a3,',
    '2025-04-01T10:00Z,2025-04-01,TRADING,MIGRATION,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,120,,,,EUR,a4,',
    '2026-13-45T10:00Z,2026-13-45,CASH,CUSTOMER_INBOUND,,,,,,10.00,,,EUR,a5,'].join('\n'));
  assert.equal(P.warn.filter((w) => /não entra nas posições/.test(w)).length, 1);
  assert.match(P.warn.find((w) => /SPLIT/.test(w)), /^Linha 4: SPLIT com 20 unidades de IE00BK5BQT80 não entra nas posições/);
  assert.match(P.bad.join(' '), /Linha 6: data inválida \(2026-13-45\)/);
  assert.equal(isoDate('31/02/2026'), null);
  assert.equal(isoDate('29/02/2028'), '2028-02-29');
  assert.equal(isoDate('2026-12-16T10:00Z'), '2026-12-16');
});

test('A8: the bands scale to the widest limit in use', () => {
  const pf = { acoes: { alvo: 80, min: 70, max: 90 }, defensivo: { alvo: 12, min: 5, max: 20 }, liquidez: { alvo: 8, min: 3, max: 13 } };
  const v = resumoVM(DC, DM, { ...DS, perfil: pf }, inst, '2026-12-14');
  assert.equal(v.escala, 90);
  v.bands.forEach((b) => assert.ok(b.bandL + b.bandW <= 100 + 1e-9, b.key));
  assert.equal(resumoVM(DC, DM, DS, inst, '2026-12-14').escala, 80); // the demo's profile: as before
});

test('A9: the tax of a sale today counts what the year already realised', () => {
  const M = model('2026-12-16', [
    { d: '2025-01-06', t: 'B', isin: X, un: 10, amt: 6001, fee: 1 }, { d: '2026-05-04', t: 'S', isin: X, un: 10, amt: 5001, fee: 1 }, // 1.001 € of loss in 2026
    { d: '2025-06-02', t: 'B', isin: V, un: 20, amt: 2401, fee: 1 }], [{ d: '2025-01-02', t: 'DEP', v: 9000 }], { [V]: 171.95 }); // 1.038 € latent
  const v = F(calc(M, inst), M, {});
  assert.equal(v.sim.irs, '10'); // 28% of 37 €, not 291 €
  assert.match(v.fiscNota, /somada ao saldo tributável das vendas já feitas em 2026 \(-1\.001,00 €\)/);
  assert.equal(F(DC, DM, DS).sim.irs, fiscVM(DC, DM, { ...DS, plano: undefined }, { tax: 0 }).sim.irs); // no sale this year: as before
});

test('A15: Plano says that the model goes back to phase 1 in a month under the target', () => {
  assert.match(planoVM(DC, DM, DS, inst, '2026-12-14', 0).fases.f2Txt, /Num mês em que o defensivo volte a ficar abaixo de 30%, o reforço vai todo para ele, como na Projeção\./);
  assert.ok(!/volte a ficar/.test(planoVM(DC, DM, { ...DS, plano: { ...DS.plano, fase1: false } }, inst, '2026-12-14', 0).fases.f2Txt));
});

test('A16: withdrawals above the deposits, a loss, a sale at a loss and a zero total', () => {
  // 3.000 € in, a sale of 4.000 €, then 4.000 € out: 1.000 € more taken out than put in.
  const M = model('2026-12-16', [{ d: '2025-01-06', t: 'B', isin: V, un: 20, amt: 2401, fee: 1 }, { d: '2025-06-02', t: 'S', isin: V, un: 20, amt: 4000, fee: 1 }], [{ d: '2025-01-02', t: 'DEP', v: 3000 }, { d: '2025-06-03', t: 'LEV', v: -4000 }], {});
  const C = calc(M, inst);
  assert.equal(resumoVM(C, M, {}, inst, '2026-12-16').tiles[1].sub, 'sem percentagem: os levantamentos chegam aos depósitos');
  assert.ok(!/\+-/.test(evoVM(M, C, inst).resumo));
  const loss = model('2026-12-16', [{ d: '2025-01-06', t: 'B', isin: V, un: 20, amt: 2401, fee: 1 }], [{ d: '2025-01-02', t: 'DEP', v: 3000 }], { [V]: 80 });
  const s = F(calc(loss, inst), loss, {}).sim;
  assert.equal(s.perda, true);
  assert.ok(s.bB + s.bL + s.bI <= 100 + 1e-9);
  const S = { ...DS, plano: { ...DS.plano } };
  assert.match(projVM(calc(loss, inst), S, { reforco: null, ano: 10 }, null).projNota, /Não inclui os 801,00 € já perdidos até/);
  const zero = projVM({ ...DC, AC: 0, DV: 0, CASH: 0, T: 0 }, { ...S, plano: { ...S.plano, mensal: 0 } }, { reforco: 0, ano: 10 }, null);
  assert.ok(!JSON.stringify(zero).includes('NaN'));
});

test('A11: the tip rounds the gain as the table does', () => {
  const v = projVM(DC, DS, { reforco: null, ano: 10 }, null), j = JSON.stringify(v.chart);
  for (const m of j.matchAll(/Valorização \(base\)","([+-][\d.]+) €/g)) assert.ok(!/,/.test(m[1]));
  assert.ok(/Valorização \(base\)/.test(j));
});

test('A17: Risco does not say that a fall in the US hits most of the shares when few or none are there', () => {
  const f = (usac) => riscoVM({ ...DC, usac }, DS, 35).fonte;
  assert.match(f(0), /afeta diretamente as ações: nenhuma tem exposição aos EUA\.$/);
  assert.match(f(DC.AC * 0.3), /afeta uma parte das ações \(30,0%\)\.$/);
  assert.match(f(DC.AC * 0.6), /afeta a maior parte das ações\.$/);
});

test('A19: other movements keep their name, and the interest compares with the month it names', () => {
  const M = model('2026-03-02', [{ d: '2025-01-06', t: 'B', isin: V, un: 10, amt: 1001, fee: 1 }], [{ d: '2025-01-02', t: 'DEP', v: 3000 }, { d: '2025-02-10', t: 'OUT', v: -40 }, { d: '2025-02-01', t: 'JUR', v: 5 }, { d: '2025-06-01', t: 'JUR', v: 6 }], { [V]: 120 });
  const v = evoVM(M, calc(M, inst), inst), all = JSON.stringify(v);
  assert.match(all, /Outro movimento da conta","-40,00 €/);
  assert.match(JSON.stringify(v.juros[1].tip), /Face a fev\. 2025","\+1,00 €/);
});

test('A20: a concentration limit already met is no date in Calendário', () => {
  const S = { ...DS, concentracao: { max: 30 } };
  const items = (s) => calVM(DC, DM, s, inst).cal.filter((c) => /desce para cerca de/.test(c.texto));
  assert.ok(!items({ ...S, concentracao: { max: 95 } }).length);
  assert.ok(items(S).every((c) => c.data !== 'Já atingido'));
});

test('A13 and A21: the facts of the model profiles, singular words, empty accounts and the same rounding', () => {
  assert.equal(NIVEIS.find((n) => n.k === 'crescimento').queda, 32);
  const txt = porExtenso({ S: { ...DS, fundo: { despesas: 900, meses: 1 } }, C: DC, inst, code: true }).map((l) => l.map(([t]) => t).join(''));
  assert.match(txt[3], /^Quero de lado 1 mês de despesas/);
  const empty = { ...DS, fundo: { despesas: 900, meses: 6 }, fora: [{ nome: 'Banco X', tipo: 'conta', v: 0, d: '2026-12-01', fundo: true }] };
  assert.ok(!/Parte do fundo de emergência \(0 €\)/.test(riscoVM(DC, empty, 35).cover));
  const rows = patrimonioVM({ fora: [{ nome: 'A', tipo: 'conta', v: 100.4, d: '2026-12-01' }, { nome: 'B', tipo: 'ppr', v: 200.4, d: '2026-12-01' }] }, 1000).rows;
  assert.deepEqual(rows.map((r) => r.v), ['1.000,00 €', '100,40 €', '200,40 €', '1.300,80 €']);
});
