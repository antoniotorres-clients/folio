// What the user changed in a form and has not saved, field by field, so that the form can be drawn again from newer
// settings without losing it (dados.js). A table with lines the user adds and removes counts as one field.
const val = (x) => (x.type === 'checkbox' ? x.checked : x.value);
const lines = (tbody) => [...tbody.rows].map((tr) => [...tr.querySelectorAll('input,select')])
  .filter((xs) => xs.some((x) => x.matches('input:not([type="checkbox"])') && x.value.trim() !== '')) // an empty line does not count
  .map((xs) => xs.map(val));

// { field: value } of the form; tables: the ids of its tables of lines.
export function readForm(form, tables) {
  const out = {};
  for (const x of form.elements) {
    if (!x.name || (x.type === 'radio' && !x.checked)) continue;
    out[x.name] = val(x);
  }
  for (const id of tables) out['#' + id] = JSON.stringify(lines(form.querySelector('#' + id)));
  return out;
}

// The fields of now that differ from before.
export function changedFields(before, now) {
  return Object.keys(now).filter((k) => now[k] !== before[k]);
}

// Puts the changed fields of the old form on the new one; a field the new form no longer has is left out.
export function carryOver(old, form, now, fields) {
  for (const k of fields) {
    if (k[0] === '#') { form.querySelector(k).replaceWith(old.querySelector(k)); continue; }
    const x = form.elements[k];
    if (!x) continue;
    if (typeof now[k] === 'boolean') x.checked = now[k]; else x.value = now[k];
  }
}
