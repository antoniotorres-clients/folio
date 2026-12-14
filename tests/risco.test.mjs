// The Risco tab (site/js/risco.js), on the invented demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { riscoVM } from '../site/js/risco.js';
import { check } from '../site/js/settings.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const C = calc(M, makeInst({}));

test('a fall of the shares: the loss, what is left, and the state against the accepted drop', () => {
  const v = riscoVM(C, S, 20); // shares 24.801 €: a 20% fall loses 4.960 €, 12,4% of 39.867 €
  assert.equal(v.lossEur, '-4.960');
  assert.equal(v.lossPct, '-12,4%');
  assert.equal(v.depois, '34.907');
  assert.equal(v.tag, 'Dentro do perfil');
  assert.equal(riscoVM(C, S, 30).tag, 'No limite do perfil'); // 18,7%, inside 15 to 22%
  assert.equal(riscoVM(C, S, 40).tone, 'bad');
});

test('without the accepted drop nothing is judged, and the cover sentence names no fund', () => {
  const v = riscoVM(C, {}, 50);
  assert.equal(v.tag, 'Sem limite definido');
  assert.equal(v.zone, null);
  assert.equal(v.cover, 'Defensivo e liquidez (15.066 €) chegam para esta perda: não é preciso vender ações.');
  assert.doesNotMatch(v.cover, /fundo/);
});

test('the ruler grows when the accepted drop needs it', () => {
  assert.equal(riscoVM(C, S, 10).max, 40);
  assert.equal(riscoVM(C, { risco: { min: 30, max: 45 } }, 10).max, 60);
});

test('the accepted drop is checked', () => {
  assert.deepEqual(check({ risco: { min: 20, max: 25, ano: 15 } }), []);
  assert.equal(check({ risco: { min: 30, max: 20 } }).length, 1);
  assert.equal(check({ risco: { min: 20 } }).length, 1);
});
