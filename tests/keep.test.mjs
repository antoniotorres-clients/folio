// The reminder of the backup and the request to the browser (site/js/keep.js, resumo.js copiaNote).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupDue, isKept, askToKeep, COPIA_DIAS } from '../site/js/keep.js';
import { copiaNote } from '../site/js/resumo.js';

test('the reminder comes with no backup, or with one older than 30 days', () => {
  assert.equal(COPIA_DIAS, 30);
  assert.equal(backupDue(null, '2026-12-21'), -1);
  assert.equal(backupDue('2026-12-21', '2026-12-21'), null);
  assert.equal(backupDue('2026-11-21', '2026-12-21'), null, '30 days');
  assert.equal(backupDue('2026-11-20', '2026-12-21'), 31);
  assert.match(copiaNote(null, -1)[1], /^Ainda não guardaste nenhuma\./);
  assert.match(copiaNote('2026-11-20', 31)[1], /^A última é de 20\/11\/2026, há 31 dias\./);
  assert.equal(copiaNote(null, -1)[4][0], '#definicoes');
});

test('the browser is asked only when it has not promised yet, and one without the question is no error', async () => {
  const nav = (storage) => Object.defineProperty(globalThis, 'navigator', { value: { storage }, configurable: true });
  let asked = 0;
  nav({ persisted: async () => true, persist: async () => { asked++; return true; } });
  assert.equal(await askToKeep(), true);
  assert.equal(asked, 0);
  nav({ persisted: async () => false, persist: async () => { asked++; return false; } });
  assert.equal(await isKept(), false);
  assert.equal(await askToKeep(), false);
  assert.equal(asked, 1);
  nav(undefined);
  assert.equal(await isKept(), null);
  assert.equal(await askToKeep(), null);
});
