// The login check (site/js/login.js): the same input gives the same hash, the user name ignores case and outer
// spaces as phones add both, and the password does not; any of the logins' hashes lets in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digest, stillIn } from '../site/js/login.js';

const SALT = '00112233445566778899aabbccddeeff';

test('the same user and password give the same 64-hex hash', async () => {
  const a = await digest('ana', 'segredo', SALT);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(await digest('ana', 'segredo', SALT), a);
});

test('the user name ignores case and outer spaces', async () => {
  assert.equal(await digest('  Ana ', 'segredo', SALT), await digest('ana', 'segredo', SALT));
});

test('the password is taken as typed', async () => {
  assert.notEqual(await digest('ana', 'Segredo', SALT), await digest('ana', 'segredo', SALT));
  assert.notEqual(await digest('ana', ' segredo', SALT), await digest('ana', 'segredo', SALT));
});

test('another salt gives another hash', async () => {
  assert.notEqual(await digest('ana', 'segredo', SALT), await digest('ana', 'segredo', 'ffeeddccbbaa99887766554433221100'));
});

test('still in, by the mode chosen in Definições', () => {
  const now = Date.UTC(2026, 11, 14, 12), min = 60000;
  assert.equal(stillIn('sempre', 15, 'h', ['h'], 0, now), true);
  assert.equal(stillIn('visita', 15, 'h', ['h'], 0, now), true);
  assert.equal(stillIn('sempre', 15, 'outro', ['h'], 0, now), false, 'an old hash: new credentials ask again');
  assert.equal(stillIn('sempre', 15, null, ['h'], 0, now), false);
  assert.equal(stillIn('tempo', 15, 'h', ['h'], now - 14 * min, now), true);
  assert.equal(stillIn('tempo', 15, 'h', ['h'], now - 16 * min, now), false);
  assert.equal(stillIn('tempo', 5, 'h', ['h'], now - 6 * min, now), false);
  assert.equal(stillIn('tempo', 15, 'h', ['h'], 0, now), false, 'no last use written: asks');
  assert.equal(stillIn('tempo', 15, 'h', ['h'], NaN, now), false);
  assert.equal(stillIn('sempre', 15, 'j', ['h', 'j'], 0, now), true, 'any of the logins');
  assert.equal(stillIn('sempre', 15, 'x', ['h', 'j'], 0, now), false);
});

test('the key to the server: 64 hexadecimal characters, the same for the same login, other for another', async () => {
  const { accessKey, keyOk } = await import('../site/js/login.js');
  const a = await accessKey('  Ana ', 'segredo'), b = await accessKey('ana', 'segredo'), c = await accessKey('ana', 'Segredo');
  assert.ok(keyOk(a));
  assert.equal(a, b, 'the user ignores case and outer spaces, as the login does');
  assert.notEqual(a, c);
  const { createHash } = await import('node:crypto');
  assert.equal(a, createHash('sha256').update('folio-acesso\nana\nsegredo').digest('hex'));
  assert.ok(!keyOk('A'.repeat(64)) && !keyOk('ab'));
});
