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
