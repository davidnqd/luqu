// The parse-tree rewrite. liqe's filter honours a node's preset `test` instead of building its
// own (internalFilter.js:101), so the rewrite presets tests on the nodes liqe gets wrong and
// hands the tree back for liqe to filter with. It depends on the tree's shape, which is why
// liqe stays pinned.
//
// - Exact values: a string value matches the whole value, in any case unquoted and case-sensitively
//   quoted; liqe on its own matches substrings.
// - Bare words are full-text search: a word with no field must start a word of the entry's text.
//   The entry's text is attached under the TEXT key, so the tag becomes one on TEXT and the filter
//   enriches each entry with its text first.
// - Relative dates (`60d`, `+60d`, `today`) resolve against `today` and compare at the query
//   date's precision, so `date:<=2026-12` includes all of December.
// - Aliases: `sci-fi` means `"science fiction"`.
// - Missing fields are liqe's own: a term on a field an entry doesn't have is false, so its NOT
//   is true. An empty property means unknown, never "no".
// - A `sort:` term is never a filter: it is left as written, and compile reads it as the sort and
//   evaluates the query without it.

import { compareDate, isDate, resolveDate } from "./dates.js";
import { matchesPhrase, searchNorm, searchWords } from "./text.js";
import { isSortTerm, walk } from "./tree.js";

/**
 * The key an entry's full text is attached under when a query has bare words. A NUL-prefixed
 * string, not a symbol: liqe puts matched field names through `path.join`, which a symbol breaks.
 * It is attached non-enumerably, so discovery, `Object.keys` and `JSON.stringify` never see it.
 */
export const TEXT = "\u0000text";

/** A whole-value test for an unquoted or quoted literal, with `*` and `?` wildcards when unquoted. */
function exactTest(value, quoted) {
  if (!quoted && /[*?]/.test(value)) {
    const pattern = value
      .split(/([*?])/)
      .map((part, i) => (i % 2 === 0 ? RegExp.escape(part) : part === "?" ? "." : ".*"))
      .join("");
    const rule = new RegExp(`^${pattern}$`, "ui");
    return (v) => rule.test(String(v));
  }
  if (quoted) return (v) => String(v) === value;
  const lower = value.toLowerCase();
  return (v) => String(v).toLowerCase() === lower;
}

/** A full-text test for a bare word: the word, as searchNorm makes it, must start a word of the text. */
function wordTest(value) {
  if (/[*?]/.test(value)) {
    const pattern = value
      .split(/([*?])/)
      // A hyphen just before a wildcard is kept, so `sci-*` stays inside the word `sci-fi`.
      .map((part, i) => (i % 2 === 0 ? RegExp.escape(searchNorm(part).trim() + (/[\p{L}\p{N}][-‐‑]$/u.test(part) ? "-" : "")) : part === "?" ? "." : ".*"))
      .join("");
    const rule = new RegExp(`(^| )${pattern}`, "u");
    return (text) => rule.test(text);
  }
  const word = searchNorm(value).trim();
  return word ? (text) => text.includes(` ${word}`) : null;
}

const COMPARE = {
  ":<": (c) => c < 0,
  ":<=": (c) => c <= 0,
  ":>": (c) => c > 0,
  ":>=": (c) => c >= 0,
  ":=": (c) => c === 0,
};

/** The alias a string value stands for, or null. Keys are lower case. */
const aliasOf = (value, aliases) => {
  if (!aliases || typeof value !== "string") return null;
  const hit = aliases[value.trim().toLowerCase()];
  return typeof hit === "string" && hit !== "" ? hit : null;
};

/**
 * Rewrites a parsed query in place. `options`: `aliases` (lower-case name to the value it means)
 * and `today` (`YYYY-MM-DD` for relative dates). Returns `{ needsText }`: whether the query has
 * bare words, so the filter must attach each entry's text under TEXT before filtering.
 *
 * @param {object} ast - liqe's parse tree, rewritten in place.
 * @param {object} [options] - rewrite options.
 * @param {(Object<string, string>|null)} [options.aliases] - lower-case name to the value it means.
 * @param {string} [options.today] - `YYYY-MM-DD`, the date relative dates resolve against.
 * @returns {{ needsText: boolean }} whether the query has bare words, so the filter must attach
 * each entry's text under TEXT before filtering.
 */
export function rewrite(ast, { aliases = null, today } = {}) {
  let needsText = false;

  const tag = (node) => {
    const { expression, field, operator } = node;
    // A sort: term is never a filter: compile reads its value as written and evaluates the query
    // without it, so it is left as it is.
    if (isSortTerm(node)) return;
    if (COMPARE[operator?.operator] && field.type !== "ImplicitField") {
      // liqe throws on a comparison with a boolean, null or regex: `:=` is equality, an order is never true.
      const literal = expression.type === "LiteralExpression" ? expression.value : undefined;
      if (expression.type === "RegexExpression" || typeof literal === "boolean" || literal === null) {
        node.test = operator.operator === ":=" && expression.type === "LiteralExpression" ? (v) => v === literal : () => false;
        return;
      }
    }
    if (expression.type !== "LiteralExpression") return;
    // A quoted value is literal: no aliases, no case folding.
    const value = expression.quoted === true ? expression.value : (aliasOf(expression.value, aliases) ?? expression.value);

    if (field.type === "ImplicitField") {
      // A bare word or quoted phrase: full text, attached under TEXT.
      const s = String(value);
      let test;
      if (expression.quoted === true || /\s/.test(s)) {
        const words = searchWords(s);
        test = words.length ? (text) => matchesPhrase(text, words) : null;
      } else {
        test = wordTest(s);
      }
      if (!test) return;
      node.field = { type: "Field", name: TEXT };
      node.test = test;
      needsText = true;
      return;
    }

    if (operator.operator === ":" && typeof value === "string") {
      node.test = exactTest(value, expression.quoted === true);
    } else if (operator.operator === ":" && typeof value === "number") {
      node.test = (v) => v === value;
    } else if (COMPARE[operator.operator] && typeof value === "string") {
      const compare = COMPARE[operator.operator];
      const resolved = resolveDate(value, today);
      if (resolved) {
        node.test = (v) => isDate(v) && compare(compareDate(v, resolved));
      } else {
        // Not a date: compare as text, which liqe refuses to do on its own.
        node.test = (v) => {
          const s = String(v);
          return compare(s < value ? -1 : s > value ? 1 : 0);
        };
      }
    } else if (COMPARE[operator.operator] && Number.isInteger(value) && value >= 1000 && value <= 9999) {
      // liqe reads a year (`date:>=2026`) as a number: compare it with a stored date at year
      // precision, and with a stored number as a number.
      const compare = COMPARE[operator.operator];
      const year = String(value);
      node.test = (v) => (typeof v === "number" ? compare(v - value) : isDate(v) && compare(compareDate(v, year)));
    }
    // Ranges, booleans, nulls, other numbers with a comparison and regular expressions are liqe's own.
  };

  walk(ast, (node) => {
    if (node.type === "Tag") tag(node);
  });
  return { needsText };
}
