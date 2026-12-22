// The backup with a passphrase (site/js/cifra.js): it opens with the right one only, shows nothing without it, and what
// opens is the same backup. Fictional data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIPO_CIFRADA, MIN_FRASE, checkFrase, encrypt, readLocked, decrypt } from '../site/js/cifra.js';
import { makeBackup, readBackup, MAX_FILE } from '../site/js/backup.js';
import { demoModel } from '../site/js/demo.js';

const { model, settings } = demoModel();
const KEPT = { 'money.data.v1': JSON.stringify({ ...model, v: 1 }), 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) };
const TEXT = JSON.stringify(makeBackup((k) => KEPT[k] ?? null, '2026-12-22T10:00:00.000Z'));
const FRASE = 'três maçãs fictícias';
const FILE = await encrypt(TEXT, FRASE);

test('what is encrypted opens with the passphrase, whole, and is the same backup', async () => {
  const box = readLocked(FILE);
  assert.ok(box.ok);
  const text = await decrypt(box, FRASE);
  assert.equal(text, TEXT);
  assert.equal(readBackup(text).criado, '22/12/2026');
  // Accents as another system types them, and the space a phone adds.
  assert.equal(await decrypt(box, FRASE.normalize('NFD') + ' '), TEXT);
});

test('the file shows only what is needed to derive the key, new in each file', async () => {
  const o = JSON.parse(FILE), again = JSON.parse(await encrypt(TEXT, FRASE));
  assert.deepEqual(Object.keys(o), ['v', 'tipo', 'voltas', 'sal', 'iv', 'dados']);
  assert.equal(o.tipo, TIPO_CIFRADA);
  assert.ok(o.voltas >= 1_000_000);
  for (const k of ['sal', 'iv', 'dados']) assert.notEqual(o[k], again[k], k);
  for (const x of [model.tx[0].isin, 'carteira', '2026-12-22', FRASE]) assert.ok(x && !FILE.includes(x) && !atob(o.dados).includes(x), x);
});

test('a wrong passphrase or a changed file does not open', async () => {
  const box = readLocked(FILE);
  assert.equal(await decrypt(box, 'três maçãs fictícia'), null);
  assert.equal(await decrypt(box, ''), null);
  const dados = box.dados.slice();
  dados[20] ^= 1;
  assert.equal(await decrypt({ ...box, dados }, FRASE), null);
  assert.equal(await decrypt({ ...box, dados: box.dados.slice(0, -5) }, FRASE), null);
});

test('a damaged file is refused before asking for the passphrase, and one that is not encrypted is left to readBackup', () => {
  const o = JSON.parse(FILE);
  for (const x of [{ v: 2 }, { voltas: 1 }, { voltas: 1e12 }, { voltas: '1000000' }, { sal: 'AAAA' }, { iv: undefined }, { dados: '***' }]) {
    const r = readLocked(JSON.stringify({ ...o, ...x }));
    assert.equal(r.ok, false, JSON.stringify(x));
    assert.match(r.msgs[0].t, /estragada/);
  }
  for (const x of [TEXT, 'nada', '', 'null', '{"tipo":"outra"}']) assert.equal(readLocked(x), null);
  assert.ok(readBackup(TEXT).ok, 'a backup without a passphrase is read as before');
});

test('a large backup fits, encrypted, within the limit of the file', async () => {
  const text = 'x'.repeat(MAX_FILE), box = readLocked(await encrypt(text, FRASE));
  assert.ok(box && box.ok);
  assert.equal(await decrypt(box, FRASE), text);
});

test('a new passphrase: long enough, and typed twice the same', () => {
  assert.equal(checkFrase('a'.repeat(MIN_FRASE), 'a'.repeat(MIN_FRASE) + ' '), null);
  assert.equal(checkFrase('a'.repeat(MIN_FRASE - 1) + ' ', 'a'.repeat(MIN_FRASE - 1) + ' ').campo, 'a', 'outer spaces do not count');
  assert.equal(checkFrase(undefined, undefined).campo, 'a');
  assert.equal(checkFrase(FRASE, FRASE + 'x').campo, 'b');
});

// A file saved by the first version with passphrases (2026-12-22): if this fails, files already saved no longer open.
test('a file of the first version still opens', async () => {
  const box = readLocked(readFileSync(new URL('./fixtures/copia-cifrada-v1.json', import.meta.url), 'utf8'));
  assert.ok(box.ok);
  const r = readBackup(await decrypt(box, FRASE));
  assert.ok(r.ok);
  assert.equal(r.resumo[0][0], 'Preferências');
});
