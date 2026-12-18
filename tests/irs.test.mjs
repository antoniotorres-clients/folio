// The tax check (data-gaps): the Trade Republic tax report against the CSV, the mandatory aggregation rule decided
// with the year's taxable income, and the points to confirm in Calendário. On the fictional demo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check } from '../site/js/settings.js';
import { fiscVM } from '../site/js/fiscalidade.js';
import { calVM } from '../site/js/calendario.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});
const C = calc(M, inst);
const F = (S2, M2 = M, C2 = C) => fiscVM(C2, M2, S2, { tax: 0 });

test('the demo settings pass the check', () => {
  assert.deepEqual(check(S), []);
});

test('the tax report against the CSV: within 5 cents it matches, otherwise the difference and what to look at', () => {
  const v = F(S).rel;
  assert.deepEqual(v.rows.map((r) => [r.ano, r.rel, r.csv, r.dif, r.st]), [['2025', '159,60 €', '159,60 €', '0,00 €', 'confere'], ['2026', '152,90 €', '154,40 €', '-1,50 €', 'difere']]);
  assert.equal(v.chip, '1 valor difere');
  assert.match(v.nota, /prevalece o Relatório Fiscal\. Nos juros, vê se a data da mudança/);
  assert.match(v.nota, /Sem vendas nesses anos/);
  const near = F({ ...S, relatorio: [{ ano: 2026, juros: 154.45 }] }).rel;
  assert.equal(near.rows[0].st, 'confere');
  assert.equal(near.chip, 'tudo confere');
  assert.equal(F({ ...S, relatorio: undefined }).rel, null);
  assert.equal(F({ ...S, relatorio: [{ ano: 2024 }] }).rel, null); // a year with no figure shows nothing
});

test('without the date of the move, the interest cannot be compared', () => {
  const v = F({ ...S, sucursal: undefined }, { ...M, mig: [] }).rel;
  assert.equal(v.rows[0].csv, 'n/d');
  assert.equal(v.rows[0].st, 'sem data da mudança');
  assert.match(v.nota, /indica-a em Dados, em Conta/);
});

test('sales: realisation and acquisition with costs, by year, against the CSV', () => {
  const m = { v: 1, ref: '2026-06-01', nomes: {}, precos: { IE00BK5BQT80: { p: 130, d: '2026-06-01', src: 'teste' } },
    tx: [{ d: '2025-01-06', t: 'B', isin: 'IE00BK5BQT80', un: 20, amt: 2411, fee: 1, tax: 0 }, { d: '2026-03-02', t: 'S', isin: 'IE00BK5BQT80', un: 10, amt: 1300, fee: 1, tax: 0 }],
    mov: [{ d: '2025-01-06', t: 'DEP', v: 3000 }] };
  const c = calc(m, inst);
  const csv = F({}, m, c).vendas[0];
  const rea = Number(csv.rea.replace(/\./g, '').replace(',', '.')), aq = Number(csv.aq.replace(/\./g, '').replace(',', '.'));
  const v = F({ relatorio: [{ ano: 2026, rea, aq: aq + 1 }] }, m, c).rel;
  assert.deepEqual(v.rows.map((r) => r.st), ['confere', 'difere']);
  assert.match(v.nota, /Nas vendas, vê se o CSV tem todas as vendas/);
  assert.match(F({ relatorio: [{ ano: 2026, juros: 0 }], sucursal: 'alema' }, m, c).rel.nota, /O CSV tem vendas em 2026/);
});

test('the aggregation rule, decided with the year\'s taxable income', () => {
  assert.equal(F(S).engl.txt, 'Com o rendimento coletável de 2026 que indicaste (32.000 €), vender hoje os lotes com menos de 365 dias (mais-valia de 137,37 €) não obriga ao englobamento: ficas 54.497 € abaixo do último escalão (86.634 €).');
  const high = F({ ...S, rendimento: { ano: 2026, v: 86600 } }).engl;
  assert.equal(high.tone, 'bad');
  assert.match(high.txt, /obriga ao englobamento: com a mais-valia, chegas ao último escalão \(86\.634 €\)\. Esperar/);
  assert.equal(F({ ...S, rendimento: { ano: 2025, v: 1 } }).engl.chip, 'rendimento de outro ano');
  assert.equal(F({ ...S, rendimento: undefined }).engl, null);
});

// Lots held under 365 days sold this year count in the year's balance (CIRS art. 72, no. 14), with or without a sale today.
test('the aggregation rule counts the sales already made this year', () => {
  const V = 'IE00BK5BQT80', X = 'IE00B5BMR087';
  const run = (v, { sold = 13000, latent = 1400, bought = '2026-01-05', year = 2026 } = {}) => {
    const m = { v: 1, ref: '2026-12-16', nomes: {}, precos: { [V]: { p: 140, d: '2026-12-16', src: 'teste' } }, mov: [{ d: '2025-01-02', t: 'DEP', v: 30000 }],
      tx: [{ d: bought, t: 'B', isin: X, un: 20, amt: 10001, fee: 1, tax: 0 }, { d: '2026-10-05', t: 'S', isin: X, un: 20, amt: sold, fee: 1 }] };
    if (latent !== null) m.tx.push({ d: '2026-11-02', t: 'B', isin: V, un: 10, amt: 1400 - latent, fee: 1, tax: 0 });
    return F({ ...S, rendimento: { ano: year, v } }, m, calc(m, inst)).engl;
  };
  // 85.000 + 2.998 already made: mandatory whatever is sold today.
  const made = run(85000, { latent: 99 });
  assert.deepEqual([made.chip, made.tone], ['englobamento obrigatório', 'bad']);
  assert.equal(made.txt, 'Com o rendimento coletável de 2026 que indicaste (85.000 €), as vendas já feitas em 2026 de lotes com menos de 365 dias (saldo de +2.998,00 €) já obrigam ao englobamento: com elas chegas ao último escalão (86.634 €). Vender hoje os lotes com menos de 365 dias (mais-valia de 99,00 €) não muda isso.');
  const alone = run(85000, { latent: null });
  assert.equal(alone.chip, 'englobamento obrigatório');
  assert.ok(!/Vender hoje/.test(alone.txt));
  // Only together with a sale today.
  const both = run(83000, { latent: 700 });
  assert.equal(both.chip, 'englobamento obrigatório');
  assert.match(both.txt, /vender hoje os lotes com menos de 365 dias \(mais-valia de 700,00 €\) obriga ao englobamento: com as vendas já feitas em 2026 \(saldo de \+2\.998,00 €\), chegas ao último escalão/);
  // Neither; the distance counts both.
  const none = run(60000, { latent: 99 });
  assert.deepEqual([none.chip, none.tone], ['sem englobamento obrigatório', 'ok']);
  assert.match(none.txt, /ficas 23\.537 € abaixo do último escalão/); // 86.634 - 60.000 - 2.998 - 99
  assert.match(run(60000, { latent: null }).txt, /as vendas já feitas em 2026 .* não obrigam ao englobamento: ficas 23\.636 € abaixo/);
  // A loss today takes the balance back under the bracket.
  const back = run(84000, { latent: -1000 });
  assert.equal(back.chip, 'englobamento obrigatório');
  assert.match(back.txt, /Vender hoje os lotes com menos de 365 dias \(menos-valia de 1\.000,00 €\) baixa o saldo e deixa-te 636 € abaixo do último escalão\./);
  // A year's balance that is not a gain brings nothing to aggregate; a lot sold after 365 days does not count.
  assert.match(run(90000, { sold: 8001, latent: 99 }).txt, /o saldo de 2026 .* não é uma mais-valia/);
  assert.match(run(85000, { bought: '2025-01-06', latent: null }).txt, /^Nenhum lote tem menos de 365 dias/);
  assert.equal(run(85000, { year: 2025 }).chip, 'rendimento de outro ano');
});

test('Calendário: a confirmed point moves to the confirmed list, with its date; Fiscalidade follows', () => {
  const S2 = { ...S, confirmados: { contaDE: '2026-12-15' } };
  const v = calVM(C, M, S2, inst);
  assert.deepEqual(v.conf.map((c) => c.key), ['mig:2026-09-01']);
  assert.deepEqual(v.feitos.map((c) => [c.key, c.d]), [['contaDE', '15/12/2026']]);
  assert.match(F(S2).obrig, /depois da mudança, confirmado por ti a 15\/12\/2026\./);
  assert.match(F(S).obrig, /depois da mudança, a confirmar com a Trade Republic \(ver Calendário\)\./);
});

test('the new settings are checked', () => {
  assert.equal(check({ relatorio: [{ ano: 2026, juros: -1 }, { ano: 2026 }, { ano: null }] }).length, 3);
  assert.equal(check({ relatorio: [{ ano: 2026, rea: 100 }] }).length, 1); // realisation without acquisition
  assert.equal(check({ rendimento: { ano: null, v: 1000 } }).length, 1);
  assert.equal(check({ confirmados: { tax: '2026-02-30' } }).length, 1);
  assert.deepEqual(check({ relatorio: [{ ano: 2026, juros: 0, rea: 10, aq: 5 }], rendimento: { ano: 2026, v: 0 }, confirmados: { tax: '2026-12-15' } }), []);
});
