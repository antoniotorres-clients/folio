// What was typed in a form and not saved (site/js/form-edits.js), and when leaving the page asks (site/js/unload.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readForm, changedFields, carryOver } from '../site/js/form-edits.js';

// A form as the browser gives it, with what the module reads: elements in order and by name.
const field = (name, value, type = 'text') => ({ name, type, value, checked: value === true });
const form = (...xs) => { const elements = [...xs]; for (const x of xs) if (x.name && x.type !== 'radio') elements[x.name] = x; return { elements }; };

test('only the fields the user changed go on top of a form drawn from newer settings', () => {
  const old = form(field('f.despesas', '900'), field('pl.mensal', '800'), field('pl.fase1', false, 'checkbox'), field('', 'button'));
  const before = readForm(old, []);
  assert.deepEqual(before, { 'f.despesas': '900', 'pl.mensal': '800', 'pl.fase1': false });
  assert.deepEqual(changedFields(before, readForm(old, [])), []);
  old.elements['f.despesas'].value = '1234';
  old.elements['pl.fase1'].checked = true;
  const now = readForm(old, []), mine = changedFields(before, now);
  assert.deepEqual(mine, ['f.despesas', 'pl.fase1']);
  const next = form(field('f.despesas', '900'), field('pl.mensal', '500'), field('pl.fase1', false, 'checkbox'));
  carryOver(old, next, now, mine);
  assert.deepEqual(readForm(next, []), { 'f.despesas': '1234', 'pl.mensal': '500', 'pl.fase1': true });
});

test('a radio counts by the one chosen, and a field the new form does not have is left out', () => {
  const radio = (value, checked) => ({ name: 'k.modo', type: 'radio', value, checked });
  assert.deepEqual(readForm(form(radio('bce', false), radio('propria', true)), []), { 'k.modo': 'propria' });
  const next = form(field('a', '1'));
  carryOver(null, next, { a: '2', gone: 'x' }, ['a', 'gone']);
  assert.deepEqual(readForm(next, []), { a: '2' });
});

test('leaving asks only with something unsaved, and never on the page\'s own reload', async () => {
  let listen, reloads = 0, unsaved = false;
  globalThis.addEventListener = (type, fn) => { assert.equal(type, 'beforeunload'); listen = fn; };
  globalThis.location = { reload: () => { reloads++; } };
  const { askBeforeLeaving, reload } = await import('../site/js/unload.js');
  const asks = () => { let asked = false; listen({ preventDefault: () => { asked = true; } }); return asked; };
  askBeforeLeaving(() => unsaved);
  assert.equal(asks(), false);
  unsaved = true;
  assert.equal(asks(), true);
  reload();
  assert.equal(reloads, 1);
  assert.equal(asks(), false);
});
