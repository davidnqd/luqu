// The autocomplete over liqe's syntax: the word at the cursor, the fields and values that fit
// there, and the text after choosing one. Pure: no DOM. The word-at-the-cursor logic grows out of
// releasing.games' tag expressions, adapted to liqe: a value is written with its field
// (choosing Indie writes genre:Indie), so casual readers never type a prefix.

import { matchSorter, rankings } from "match-sorter";
import { quoteValue, tokenize } from "./syntax.js";

/**
 * What is being typed at the caret: the run of plain words, or the inside of an unfinished quote.
 * `field` and `operator` are set when a field and its operator have been typed already.
 *
 * @typedef {object} Fragment
 * @property {number} start - where the fragment begins in the text.
 * @property {number} end - where it ends (the caret when the value is being typed).
 * @property {string} text - the text being completed.
 * @property {boolean} quoted - whether it is the inside of an unfinished quote.
 * @property {(object|null)} [prev] - the token before it, if any.
 * @property {number} run - how many plain words the run holds.
 * @property {(string|null)} [field] - the field typed before the value, if any.
 * @property {string} [operator] - the operator typed before the value, if any.
 */

/**
 * One completion: what the item shows, the text choosing it writes, and what kind of thing it is
 * (Field, Value or Operator).
 *
 * @typedef {object} Completion
 * @property {string} label - the word the item shows.
 * @property {string} insert - the text choosing the item writes.
 * @property {string} kind - "Field", "Value" or "Operator".
 */

/**
 * The completions at the caret: what is being typed, and the ranked items that fit it.
 *
 * @typedef {object} CompletionList
 * @property {Fragment} fragment - what is being typed at the caret.
 * @property {Completion[]} items - the ranked items that fit, at most `limit`.
 */

/** A term is something a value or an operator can follow: a word, a quote, a parenthesis close or a regex. */
const isTerm = (token) => token != null && ["word", "quoted", "rparen", "regex"].includes(token.type);

/**
 * What is being typed at the caret: the run of plain words, or the inside of an unfinished quote.
 * `text` runs from the start of the current run of plain words to the caret. `field` and `operator`
 * are set when a field and its operator have been typed already.
 *
 * @param {string} text - the query text.
 * @param {number} caret - where the cursor is.
 * @returns {Fragment} what is being typed at the caret.
 */
export function fragmentAt(text, caret) {
  const tokens = tokenize(text.slice(0, caret));
  const last = tokens.at(-1);
  if (last?.type === "quoted" && last.unterminated) {
    const prev = tokens.at(-2) ?? null;
    const fragment = { start: last.start, end: caret, text: last.text, quoted: true, prev, run: 1 };
    if (prev?.type === "operator" && isTerm(tokens.at(-3))) {
      fragment.field = tokens.at(-3).text;
      fragment.operator = prev.text;
    }
    return fragment;
  }
  if (last?.type === "operator" && last.end === caret) {
    // A field and its operator are typed; the value is being typed.
    const prev = tokens.at(-2) ?? null;
    return { start: caret, end: caret, text: "", quoted: false, prev, run: 0, field: isTerm(prev) ? prev.text : null, operator: last.text };
  }
  if (last?.type === "not" && last.end === caret) {
    return { start: caret, end: caret, text: "", quoted: false, prev: last, run: 0 };
  }
  if (last && last.type === "word" && last.end === caret) {
    let k = tokens.length - 1;
    while (k > 0 && tokens[k - 1].type === "word") k--;
    const first = tokens[k];
    const prev = tokens[k - 1] ?? null;
    const fragment = {
      start: first.start,
      end: caret,
      text: text.slice(first.start, caret),
      quoted: false,
      prev,
      run: tokens.length - k,
    };
    if (prev?.type === "operator" && isTerm(tokens[k - 2])) {
      fragment.field = tokens[k - 2].text;
      fragment.operator = prev.text;
    }
    return fragment;
  }
  return { start: caret, end: caret, text: "", quoted: false, prev: last ?? null, run: 0 };
}

/** Ties in match-sorter's rank: operators, then fields, then values; the most used first; then by label. */
const tieBreak = ({ item: a }, { item: b }) => a.group - b.group || (b.count ?? 0) - (a.count ?? 0) || a.label.localeCompare(b.label);

/**
 * Completions at the caret: the ranked fields, values and operators that fit what is being typed.
 * match-sorter ranks them: whole label, then label start, then word start (a hyphenated word is one
 * word, as in full-text search), then anywhere inside, ignoring case and accents.
 *
 * @param {string} text - the query text.
 * @param {number} caret - where the cursor is.
 * @param {import("./discover.js").Field[]} [fields] - what discovery found.
 * @param {object} [options] - completion options.
 * @param {number} [options.limit=8] - at most this many items.
 * @returns {CompletionList} what is being typed, and the ranked items that fit.
 */
export function completions(text, caret, fields, { limit = 8 } = {}) {
  let fragment = fragmentAt(text, caret);
  let items = suggest(fragment, fields);
  if (items.length === 0 && !fragment.quoted && fragment.run > 1) {
    // A run of words that fits nothing (`zombie ar`, `genre:Indie ar`): the last word is a new term.
    const tokens = tokenize(text.slice(0, caret));
    const last = tokens.at(-1);
    fragment = { start: last.start, end: caret, text: text.slice(last.start, caret), quoted: false, prev: tokens.at(-2), run: 1 };
    items = suggest(fragment, fields);
  }
  return { fragment, items: items.slice(0, limit) };
}

/** The ranked items that fit `fragment`. */
function suggest(fragment, fields) {
  const q = fragment.text.trim().toLowerCase();
  const items = [];
  const addValues = (list, field, prefix = `${field}:`) => {
    for (const { value, count = 0 } of list) items.push({ label: value, insert: `${prefix}${quoteValue(value)}`, kind: "Value", count, group: 2 });
  };
  if (fragment.field !== undefined && fragment.field !== null) {
    // A field is typed: only its values fit, and the insert is the value alone.
    const field = (fields ?? []).find((f) => f.name === fragment.field);
    if (field?.values) addValues(field.values, field.name, "");
  } else if (isTerm(fragment.prev)) {
    // After a term an operator fits, and so does a new term beside it (side by side means AND).
    for (const op of ["AND", "OR"]) {
      if (op.toLowerCase().startsWith(q)) items.push({ label: op, insert: op, kind: "Operator", group: 0 });
    }
    for (const field of fields ?? []) {
      items.push({ label: field.name, insert: `${field.name}:`, kind: "Field", group: 1 });
      if (field.values) addValues(field.values, field.name);
    }
  } else {
    // Fields and values that fit what was typed.
    for (const field of fields ?? []) {
      items.push({ label: field.name, insert: `${field.name}:`, kind: "Field", group: 1 });
      if (field.values) addValues(field.values, field.name);
    }
  }
  return matchSorter(items, q, { keys: ["label"], threshold: rankings.CONTAINS, baseSort: tieBreak });
}

/**
 * The text and caret after choosing `item` for `fragment`: the fragment's text replaced by the
 * item's insert, with a space added around it when the surrounding text needs one.
 *
 * @param {string} text - the query text.
 * @param {Fragment} fragment - what is being typed at the caret.
 * @param {Completion} item - the completion chosen.
 * @returns {{ text: string, caret: number }} the new text and caret.
 */
export function applyCompletion(text, fragment, item) {
  let end = fragment.end;
  if (fragment.quoted && text[end] === '"') end++;
  const lead = fragment.start > 0 && !/[\s(!:-]/.test(text[fragment.start - 1]) ? " " : "";
  const trail = end < text.length && /[\s)]/.test(text[end]) ? "" : " ";
  const inserted = `${lead}${item.insert}${trail}`;
  return { text: text.slice(0, fragment.start) + inserted + text.slice(end), caret: fragment.start + inserted.length };
}
