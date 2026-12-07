// Compiling a query: parse it with liqe, rewrite the tree, and filter entries with liqe's own
// filter. A half-typed query is diagnosed and a repaired copy is evaluated, so the results stay
// live while typing.

import liqe from "liqe";
import { diagnose, parseOrRepair } from "./repair.js";
import { rewrite, TEXT } from "./rewrite.js";
import { tokenize } from "./syntax.js";
import { todayIso } from "./dates.js";
import { textReader } from "./text.js";
import { isSortTerm, requiredTags, walk, withoutSortTerms } from "./tree.js";

const { filter } = liqe;

// liqe's grammar stops at a `+`, so the relative form `date:<=+60d` is quoted out before parsing:
// `date:<=60d`. A `!` for NOT becomes `-`, which liqe reads. Both keep old and casual forms alive.
// A comparison without the colon gets one: `hypes>1` is `hypes:>1`, and `genre=Indie` is the exact
// match `genre:Indie`. All of it works on tokens, so quoted values and regexes are left as written.
const RELATIVE = /^\+\d+[dwmy]$/;
const BARE_COMPARE = new Map([
  ["<", ":<"],
  [">", ":>"],
  ["<=", ":<="],
  [">=", ":>="],
  ["=", ":"],
]);

export function normalizeQuery(query) {
  const text = String(query ?? "");
  const tokens = tokenize(text);
  let out = "";
  let at = 0;
  tokens.forEach((token, i) => {
    const prev = tokens[i - 1];
    let replacement = null;
    if (token.type === "not" && token.text === "!" && /\S/.test(text[token.end] ?? "")) replacement = "-";
    else if (token.type === "operator" && BARE_COMPARE.has(token.text)) replacement = BARE_COMPARE.get(token.text);
    else if (token.type === "word" && RELATIVE.test(token.text) && prev?.type === "operator" && prev.end === token.start) {
      replacement = token.text.slice(1);
    }
    if (replacement === null) return;
    out += text.slice(at, token.start) + replacement;
    at = token.end;
  });
  return out + text.slice(at);
}

/**
 * What the reader should be told about the query, for the hint: a half-typed query's problem, or a
 * `sort:` term that isn't required.
 *
 * @typedef {object} Hint
 * @property {string} message - what to tell the reader.
 * @property {number} at - where in the query it is.
 */

/**
 * The sort a query asks for: the property to sort by and the direction.
 *
 * @typedef {object} Sort
 * @property {string} field - the property to sort by.
 * @property {("asc"|"desc")} direction - the sort direction.
 */

/**
 * Filters entries with a compiled query.
 *
 * @callback Filter
 * @param {object[]} entries - the entries to filter; anything not an object is skipped.
 * @returns {object[]} the entries that match, in their order.
 */

/**
 * Tests one entry against a compiled query.
 *
 * @callback Test
 * @param {object} entry - the entry to test.
 * @returns {boolean} whether the entry matches.
 */

/**
 * An entry's text for bare words.
 *
 * @callback TextOf
 * @param {object} entry - the entry.
 * @returns {string} the entry's text.
 */

/**
 * A compiled query: the parse tree that was evaluated, the query string it came from, and the
 * functions that filter entries with it.
 *
 * @typedef {object} CompiledQuery
 * @property {boolean} ok - the query parsed as typed.
 * @property {string} query - the string that was evaluated, repaired when `ok` is false.
 * @property {?Hint} hint - what to tell the reader, when there is something to say.
 * @property {object} ast - the parse tree that was evaluated, for editing and for the sliders.
 * @property {?Sort} sort - the sort the `sort:` term asks for, or null.
 * @property {Filter} filter - the entries that match, in their order; anything not an object is skipped.
 * @property {Test} test - whether one entry matches.
 * @property {string} [error] - why the query cannot be read, when there is no parse tree.
 */

const SORT_DIRECTION = /-(asc|desc)$/i;

/**
 * The sort a `sort:` term asks for: `{ field, direction }`, or null when its value is not a field.
 *
 * @param {{ expression?: unknown }} tag - the `sort:` term.
 * @returns {?Sort} the sort.
 */
function sortOf(tag) {
  const operator = /** @type {{ operator?: { operator?: string } }} */ (tag).operator?.operator;
  if (operator !== ":" && operator !== ":=") return null;
  const expression = /** @type {{ type?: string, value?: unknown, quoted?: boolean }} */ (tag.expression);
  if (expression?.type !== "LiteralExpression" || typeof expression.value !== "string") return null;
  const value = expression.value;
  const match = SORT_DIRECTION.exec(value);
  const field = match ? value.slice(0, match.index) : value;
  // A field is named, never matched: no wildcard, unless quoted.
  if (!field || (!expression.quoted && /[*?]/.test(field))) return null;
  /** @type {"asc" | "desc"} */
  const direction = match ? (match[1].toLowerCase() === "desc" ? "desc" : "asc") : "asc";
  return { field, direction };
}

/**
 * Compiles `query`: parse it with liqe, rewrite the tree, and filter entries with liqe's own
 * filter. A half-typed query is diagnosed and a repaired copy is evaluated, so the results stay
 * live while typing.
 *
 * Entries are read as unchanging: each entry's text for bare words is cached by the entry object,
 * across compiles, so typing stays fast. To change an entry, replace the object; or pass a new
 * `textOf` function, which starts a fresh cache.
 *
 * @param {string} query - the query to compile.
 * @param {object} [options] - compile options.
 * @param {Object<string, string>} [options.aliases] - lower-case name to the value it means.
 * @param {string} [options.today] - `YYYY-MM-DD`, for relative dates; the reader's local date by default.
 * @param {TextOf} [options.textOf] - an entry's text for bare words; every string by default.
 * @returns {CompiledQuery} the compiled query.
 */
export function compile(query, options = {}) {
  const text = normalizeQuery(query);
  const today = options.today ?? todayIso();
  const { ast, query: evaluated } = parseOrRepair(text);
  const ok = ast !== null && evaluated === text;
  let hint = ok ? null : diagnose(text);
  if (!ast) {
    return { ok, query: text, hint, ast, sort: null, error: "The query cannot be read.", filter: () => [], test: () => false };
  }

  const { needsText } = rewrite(ast, { aliases: options.aliases, today });
  const readText = textReader(options.textOf);

  // The sort: the last sort: term the whole query requires, or null. A sort: term anywhere else is
  // ignored, and the hint says why.
  const sortTags = [];
  walk(ast, (node) => {
    if (isSortTerm(node)) sortTags.push(node);
  });
  const requiredSorts = requiredTags(ast).filter(isSortTerm);
  const sort = requiredSorts.length ? sortOf(requiredSorts.at(-1)) : null;
  if (ok && requiredSorts.length && !sort) {
    hint = { message: "A sort: term names a field: sort:hypes, or sort:hypes-desc", at: requiredSorts.at(-1).location.start };
  } else if (ok && sortTags.length > requiredSorts.length) {
    const ignored = sortTags.find((tag) => !requiredSorts.includes(tag));
    hint = { message: "A sort: term counts only where the whole query requires it", at: ignored.location.start };
  }
  // The query is evaluated without its sort: terms, so one never filters, wherever it stands.
  const evaluatedAst = sortTags.length ? withoutSortTerms(ast) : ast;

  // liqe returns an OR's left matches before its right ones: keep the entries' own order.
  const inOrder = (entries, matched) => {
    const hits = new Set(matched);
    return entries.filter((entry) => hits.has(entry));
  };

  const filterEntries = (all) => {
    // An entry is an object; anything else is skipped, as field discovery skips it.
    const entries = all.filter((entry) => entry !== null && typeof entry === "object");
    if (evaluatedAst.type === "EmptyExpression") return entries;
    if (!needsText) return inOrder(entries, filter(evaluatedAst, entries));
    // Bare words read the entry's text, which liqe cannot see: attach it under TEXT first.
    const original = new Map();
    const rows = entries.map((entry) => {
      const row = { ...entry };
      Object.defineProperty(row, TEXT, { value: readText(entry) });
      original.set(row, entry);
      return row;
    });
    return inOrder(
      entries,
      filter(evaluatedAst, rows).map((row) => original.get(row)),
    );
  };

  return {
    ok,
    query: evaluated,
    hint,
    ast,
    sort,
    filter: filterEntries,
    test: (entry) => filterEntries([entry]).length === 1,
  };
}
