// Field discovery: what fields a category's entries carry, their types, values and ranges, for
// autocomplete and for the controls. There is no schema: the entries are the source, and they may
// carry gaps and bad data, so a field's type is the one nearly all of its known values share.

import { isDate } from "./dates.js";

/** The type of a value: number, boolean, date, string or list (of strings), or null when it is none of them. */
const typeOf = (value) => {
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "string") return isDate(value) ? "date" : "string";
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) return "list";
  return null;
};

/** Whether a value says nothing: null, missing, an empty string or an empty list mean unknown. */
const unknown = (value) => value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

const MAX_EXAMPLES = 3;

/**
 * A distinct string of a string, list or untyped field, with how often it appears.
 *
 * @typedef {object} FieldValue
 * @property {string} value - the string.
 * @property {number} count - how many entries carry it.
 */

/**
 * The lowest and highest value of a number or date field.
 *
 * @typedef {object} FieldRange
 * @property {(number|string)} min - a number, or an ISO date for a date field.
 * @property {(number|string)} max - a number, or an ISO date for a date field.
 */

/**
 * Known values of a field that are not of its type, so bad data shows without losing the field.
 *
 * @typedef {object} FieldOutliers
 * @property {number} count - how many known values are not of the field's type.
 * @property {string[]} examples - up to a few of them, as text.
 */

/**
 * A field discovered from the entries. `type` is the type at least `dominance` of the field's known
 * values share, or null when none does. `values`, `range` and `outliers` are present per the type.
 *
 * @typedef {object} Field
 * @property {string} name - the property's own name.
 * @property {("number"|"boolean"|"date"|"string"|"list"|null)} type - the dominant type, or null.
 * @property {FieldValue[]} [values] - distinct strings with counts, most used first, for autocomplete.
 * @property {FieldRange} [range] - of a number or date field.
 * @property {FieldOutliers} [outliers] - known values not of the field's type (`TBA` in a date field).
 */

/**
 * A field with no type that `dominance` of its values share. A consumer may refuse to build on one;
 * query-facets only reports.
 *
 * @typedef {object} MixedField
 * @property {string} name - the property's own name.
 * @property {string[]} types - the types its known values carry.
 */

/**
 * The result of discovering the fields of a set of entries.
 *
 * @typedef {object} Discovery
 * @property {Field[]} fields - in the order the fields are first seen.
 * @property {MixedField[]} mixed - fields with no dominant type.
 */

/**
 * Discovers the fields of `entries`: what fields they carry, their types, values and ranges, for
 * autocomplete and for the controls. There is no schema: the entries are the source, and they may
 * carry gaps and bad data, so a field's type is the one nearly all of its known values share.
 * Unknown values (null, empty) are not counted.
 *
 * @param {object[]} [entries] - the entries to discover; anything not an object is skipped.
 * @param {object} [options] - discovery options.
 * @param {number} [options.dominance=0.9] - the share of a field's known values a type must reach.
 * @returns {Discovery} the fields and the mixed fields.
 */
export function discoverFields(entries, { dominance = 0.9 } = {}) {
  const fields = new Map();
  for (const entry of entries ?? []) {
    if (entry === null || typeof entry !== "object") continue;
    for (const [name, value] of Object.entries(entry)) {
      let field = fields.get(name);
      if (!field) fields.set(name, (field = { name, known: [], counts: new Map(), strings: new Map() }));
      if (unknown(value)) continue;
      const type = typeOf(value);
      if (!type) continue;
      field.known.push({ value, type });
      field.counts.set(type, (field.counts.get(type) ?? 0) + 1);
      for (const s of type === "list" ? value : [value]) {
        if (typeof s === "string" && s !== "") field.strings.set(s, (field.strings.get(s) ?? 0) + 1);
      }
    }
  }

  const out = [];
  const mixed = [];
  for (const field of fields.values()) {
    const total = field.known.length;
    const [top, topCount] = [...field.counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    const type = total > 0 && topCount / total >= dominance ? top : null;
    if (type === null && field.counts.size > 1) mixed.push({ name: field.name, types: [...field.counts.keys()] });

    const found = { name: field.name, type };
    if (type === "string" || type === "list" || (type === null && field.strings.size > 0)) {
      found.values = [...field.strings].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
    }
    if (type === "number" || type === "date") {
      const typed = field.known.filter((k) => k.type === type).map((k) => k.value);
      const order = type === "number" ? (a, b) => a - b : (a, b) => (a < b ? -1 : a > b ? 1 : 0);
      typed.sort(order);
      found.range = { min: typed[0], max: typed.at(-1) };
    }
    if (type !== null && topCount < total) {
      const others = field.known.filter((k) => k.type !== type).map((k) => k.value);
      found.outliers = { count: others.length, examples: [...new Set(others.map(String))].slice(0, MAX_EXAMPLES) };
    }
    out.push(found);
  }
  return { fields: out, mixed };
}
