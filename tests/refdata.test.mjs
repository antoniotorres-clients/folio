// Reference data (site/js/refdata.js): the JSON file imported in Dados, on invented numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRef, saveRef, loadRef, clearRef, TIPO } from '../site/js/refdata.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const HIST = { m0: 23987, recolha: '2026-12-03', hicpAte: '10/2026', r: { sp: [100, -200, 300], ca: [10, 10, 10] }, h: [10000, 10010, 10020, 10030], longo: [['AAA', 'Índice', '01/2000', '7%', '15%', '-50%', '2008: -40%', '']] };
const RECO = { base: { fonte: 'justETF', data: '2026-12-01', etfs: [{ isin: 'IE0000000AA1', ticker: 'REF1', categoria: 'ref', ter: 0.07 }] }, fonte: 'Fonte inventada.' };
const file = (o) => JSON.stringify({ v: 1, tipo: TIPO, ...o });

test('a valid file gives its parts, and each part is optional', () => {
  const r = readRef(file({ historico: HIST, reco: RECO }));
  assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.data), ['historico', 'reco']);
  assert.deepEqual(Object.keys(readRef(file({ reco: RECO })).data), ['reco']);
});

test('anything else is refused with a reason, and nothing is run', () => {
  assert.match(readRef('export const m0 = 1;').msgs[0].t, /não é JSON válido/);
  assert.match(readRef('{"v":1,"tipo":"outro"}').msgs[0].t, /Não é um ficheiro de dados de referência/);
  assert.match(readRef(file({})).msgs[0].t, /nem das Recomendações/);
  assert.match(readRef(file({ historico: { ...HIST, r: { sp: [1, 2], ca: [1] } } })).msgs[0].t, /mesmo tamanho/);
  assert.match(readRef(file({ historico: { ...HIST, h: ['x'] } })).msgs[0].t, /inflação/);
  assert.match(readRef(file({ reco: { base: { etfs: [] } } })).msgs[0].t, /base de ETF não é válida/);
});

test('kept in the browser: a later import adds to what was kept, and it can be deleted', () => {
  assert.equal(loadRef(), null);
  assert.ok(saveRef({ historico: HIST }));
  assert.ok(saveRef({ reco: RECO }));
  assert.deepEqual(Object.keys(loadRef()).sort(), ['historico', 'reco']);
  clearRef();
  assert.equal(loadRef(), null);
});

test('what came from the server keeps its version and day, part by part, so that only what is newer comes again', () => {
  clearRef();
  assert.ok(saveRef({ historico: HIST, versoes: { hist: '2026-12-17T05:17:00.000Z' }, recebido: { hist: '2026-12-17' } }));
  assert.ok(saveRef({ reco: RECO, versoes: { etf: '2026-12-17T10:00:00.000Z' }, recebido: { etf: '2026-12-18' } }));
  const k = loadRef();
  assert.deepEqual(k.versoes, { hist: '2026-12-17T05:17:00.000Z', etf: '2026-12-17T10:00:00.000Z' });
  assert.deepEqual(k.recebido, { hist: '2026-12-17', etf: '2026-12-18' });
  // A malformed version or day is dropped, the data stay.
  const r = readRef(JSON.stringify({ v: 1, tipo: TIPO, historico: HIST, versoes: { hist: 7, etf: 'x'.repeat(41) }, recebido: { hist: 'ontem' } }));
  assert.ok(r.ok);
  assert.equal(r.data.versoes, undefined);
  assert.equal(r.data.recebido, undefined);
  clearRef();
});
