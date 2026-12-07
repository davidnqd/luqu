// Terms a control owns in q: one field with one operator (hypes:>=1, released:<=2027-03-31,
// free:true). Sliders and the controls built from the data read and write q through these. A
// control owns only a term the whole query requires (ANDed, never under OR or NOT), so taking it
// out and putting it back never changes what q means; any other term on its field stays the
// reader's. Pure: no DOM.

import liqe from "liqe";
import { normalizeQuery } from "./query.js";
import { parseOrRepair } from "./repair.js";
import { quoteValue, tokenize } from "./syntax.js";
import { requiredTags, walk } from "./tree.js";

const { parse } = liqe;

/**
 * A term a control owns in q: one field with one operator. `bound` is on the terms of the controls
 * built from the data.
 *
 * @typedef {object} Term
 * @property {string} field - the property's name.
 * @property {string} operator - the operator without its colon (`>=`, `<=`, or `""` for a plain match).
 * @property {("min"|"max")} [bound] - on the terms of a control built from the data.
 */

/** The text of a term: `hypes:>=1`. `term` is `{ field, operator }`, the operator without its colon
 *  (`>=`, `<=`, or `""` for a plain match). */
export const termText = (term, value) => `${term.field}:${term.operator}${quoteValue(value)}`;

/** The term `term` owns in `q`, as `{ node, start, end }`, or null. The first one wins. */
function findTerm(q, term) {
  let ast;
  try {
    ast = parse(normalizeQuery(q));
  } catch {
    return null;
  }
  const operator = `:${term.operator}`;
  const node = requiredTags(ast).find((tag) => tag.field.type === "Field" && tag.field.name === term.field && tag.operator?.operator === operator);
  return node ? { node, start: node.location.start, end: node.location.end } : null;
}

/** Whether the query has an OR at its top level, outside any parentheses. */
export function hasTopLevelOr(ast) {
  let or = false;
  walk(ast, (node, { depth }) => {
    if (depth === 0 && node.type === "LogicalExpression" && node.operator?.operator === "OR") or = true;
  });
  return or;
}

const isBinary = (token) => token?.type === "and" || token?.type === "or";

/** The text left after a term is removed, tidied on its tokens so quoted values keep their spacing:
 *  a run of AND/OR keeps its last, an AND/OR at an end or beside a parenthesis goes, a NOT with
 *  nothing after it goes, and so does an empty group. Gaps between tokens become one space, and
 *  none inside a parenthesis. */
const tidy = (text) => {
  let tokens = tokenize(text);
  for (let changed = true; changed;) {
    const kept = tokens.filter((token, i) => {
      const prev = tokens[i - 1];
      const next = tokens[i + 1];
      if (isBinary(token)) return prev && prev.type !== "lparen" && prev.type !== "not" && next && next.type !== "rparen" && !isBinary(next);
      if (token.type === "not") return next && next.type !== "rparen" && !isBinary(next);
      if (token.type === "lparen") return next?.type !== "rparen";
      if (token.type === "rparen") return prev?.type !== "lparen";
      return true;
    });
    changed = kept.length !== tokens.length;
    tokens = kept;
  }
  let out = "";
  tokens.forEach((token, i) => {
    const prev = tokens[i - 1];
    if (prev && token.start > prev.end && prev.type !== "lparen" && token.type !== "rparen") out += " ";
    out += text.slice(token.start, token.end);
  });
  return out;
};

/**
 * The value of the term `term` owns in `q` (`1`, `"2027-03-31"`, `true`), or null when q holds no
 * such term or its value is not a plain value (a range or a regex).
 *
 * @param {string} q - the query.
 * @param {Term} term - the term to read.
 * @returns {*} the term's value, or null.
 */
export function termValue(q, term) {
  const found = findTerm(q, term);
  if (!found || found.node.expression.type !== "LiteralExpression") return null;
  return found.node.expression.value;
}

/**
 * `q` with the term `term` owns set to `value`, or removed when `value` is null, undefined or "".
 * A half-typed q is repaired first, so the term lands on readable text; a query that cannot be
 * repaired at all keeps its text and gains the term as it stands.
 *
 * @param {string} q - the query.
 * @param {Term} term - the term to set.
 * @param {*} value - the value to set, or null, undefined or "" to remove the term.
 * @returns {string} q with the term set to `value`, or removed.
 */
export function setTerm(q, term, value) {
  const normalized = normalizeQuery(q);
  let text = normalized;
  let found = findTerm(text, term);
  if (!found) {
    text = parseOrRepair(normalized).query;
    found = findTerm(text, term);
  }
  if (value === undefined || value === null || value === "") {
    return found ? tidy(text.slice(0, found.start) + text.slice(found.end)) : text;
  }
  const inserted = termText(term, value);
  if (!found) {
    if (!text.trim()) return inserted;
    let prefix = `${text} AND `;
    try {
      if (hasTopLevelOr(parse(text))) prefix = `(${text}) AND `;
    } catch {
      // A query that cannot be parsed takes the term as it stands.
    }
    return `${prefix}${inserted}`;
  }
  return tidy(text.slice(0, found.start) + inserted + text.slice(found.end));
}
