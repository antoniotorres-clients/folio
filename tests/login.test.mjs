// The login check (site/js/login.js): the same input gives the same hash, the user name ignores case and outer
// spaces as phones add both, and the password does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digest } from '../site/js/login.js';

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
