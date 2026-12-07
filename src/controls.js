// Controls from the data: every typed date, number or boolean field gets one, from its type, so a
// category needs no configuration to be filterable. Each control owns terms in q, read and written
// with termValue and setTerm. String and list fields are left to autocomplete. Pure: no DOM.

/** The terms each kind of control owns: a date or number field a lower and an upper bound, a
 *  boolean field a plain match. */
const TERMS = {
  date: (field) => [
    { field, operator: ">=", bound: "min" },
    { field, operator: "<=", bound: "max" },
  ],
  number: (field) => [
    { field, operator: ">=", bound: "min" },
    { field, operator: "<=", bound: "max" },
  ],
  boolean: (field) => [{ field, operator: "" }],
};

/**
 * A control a field offers: the terms it owns in q, and its range when it has one. `kind` is the
 * field's type: date, number or boolean.
 *
 * @typedef {object} Control
 * @property {string} field - the property's name.
 * @property {string} kind - the field's type: "date", "number" or "boolean".
 * @property {import("./terms.js").Term[]} terms - the terms the control owns in q.
 * @property {import("./discover.js").FieldRange} [range] - of a date or number field.
 * @property {boolean} pinned - whether the control shows by default.
 */

/**
 * The controls `fields` (from discoverFields) offer, in the fields' order. `options` are a
 * category's hints: `pinned` (field names whose controls show by default), `hidden` (field names
 * that get none) and `sliders` (a field with a slider gets no second control).
 *
 * @param {import("./discover.js").Field[]} [fields] - what discovery found.
 * @param {object} [options] - a category's hints.
 * @param {string[]} [options.pinned] - field names whose controls show by default.
 * @param {string[]} [options.hidden] - field names that get no control.
 * @param {import("./sliders.js").Slider[]} [options.sliders] - fields that already have a slider.
 * @returns {Control[]} the controls, in the fields' order.
 */
export function controlsFor(fields, { pinned = [], hidden = [], sliders = [] } = {}) {
  const skip = new Set([...hidden, ...sliders.map((slider) => slider.field)]);
  return (fields ?? [])
    .filter((field) => TERMS[field.type] && !skip.has(field.name))
    .map((field) => ({
      field: field.name,
      kind: field.type,
      terms: TERMS[field.type](field.name),
      ...(field.range ? { range: field.range } : {}),
      pinned: pinned.includes(field.name),
    }));
}
