// The total in words (site/js/words.js): pt-PT, as on a cheque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inWords } from '../site/js/words.js';

test('amounts in words', () => {
  const cases = [
    [0, 'zero euros'],
    [1, 'um euro'],
    [16, 'dezasseis euros'],
    [21, 'vinte e um euros'],
    [100, 'cem euros'],
    [101, 'cento e um euros'],
    [1000, 'mil euros'],
    [1050, 'mil e cinquenta euros'],
    [1500, 'mil e quinhentos euros'],
    [1234, 'mil duzentos e trinta e quatro euros'],
    [14000, 'catorze mil euros'],
    [39867, 'trinta e nove mil oitocentos e sessenta e sete euros'],
    [100000, 'cem mil euros'],
    [101000, 'cento e um mil euros'],
    [1000000, 'um milhão de euros'],
    [2000000, 'dois milhões de euros'],
    [1200000, 'um milhão e duzentos mil euros'],
    [1250000, 'um milhão duzentos e cinquenta mil euros'],
    [1000001, 'um milhão e um euros'],
    [39867.5, 'trinta e nove mil oitocentos e sessenta e sete euros e cinquenta cêntimos'],
    [0.01, 'um cêntimo'],
    [2.3, 'dois euros e trinta cêntimos'],
    [-12, 'menos doze euros'],
  ];
  for (const [v, said] of cases) assert.equal(inWords(v), said, String(v));
});

test('nothing for what it cannot say', () => {
  assert.equal(inWords(NaN), '');
  assert.equal(inWords(1e9), '');
  assert.equal(inWords(Infinity), '');
});
