// Half-typed queries. liqe throws "Found no parsings." with no position for an incomplete query,
// so these find what is missing for the hint, and make a repaired copy to evaluate meanwhile.

import liqe from "liqe";
import { tokenize } from "./syntax.js";

const { parse } = liqe;

const TRAILING = /(?:\s+(?:AND|OR|NOT)|^(?:AND|OR|NOT)|[-!(]|(?:"(?:[^"\\]|\\.)*"|[^\s():"]+):(?:[<>]=?|=)?)\s*$/;

/** Unclosed quote and parenthesis state: `{ quoteAt, open: [indexes of unclosed "("], strayAt }`. */
function scan(text) {
  let quoteAt = -1;
  let strayAt = -1;
  const open = [];
  for (const token of tokenize(text)) {
    if (token.type === "quoted" && token.unterminated) quoteAt = token.start;
    else if (token.type === "lparen") open.push(token.start);
    else if (token.type === "rparen") {
      if (open.length) open.pop();
      else if (strayAt < 0) strayAt = token.start;
    }
  }
  return { quoteAt, open, strayAt };
}

/** `text` parsed as it stands, else its first repair that parses: `{ ast, query }`, where `query`
 *  is the text that parsed. `ast` is null, and `query` is `text`, when nothing parses. */
export function parseOrRepair(text) {
  for (const query of [text, ...repairs(text)]) {
    try {
      return { ast: parse(query), query };
    } catch {
      // The next repair.
    }
  }
  return { ast: null, query: text };
}

/** What is wrong with an incomplete query, for the hint: `{ message, at }`. */
export function diagnose(text) {
  const { quoteAt, open, strayAt } = scan(text);
  if (quoteAt >= 0) return { message: "Close the quote", at: quoteAt };
  if (strayAt >= 0) return { message: "This parenthesis closes nothing", at: strayAt };
  const trailing = TRAILING.exec(text);
  if (trailing) {
    const what = trailing[0].trim();
    return what.endsWith(":") || /:[<>=]+$/.test(what) ? { message: `Add a value after ${what}`, at: text.length } : { message: `Add a term after ${what}`, at: text.length };
  }
  if (open.length) return { message: "Missing closing parenthesis", at: open.at(-1) };
  return { message: "Check the query near here", at: text.length };
}

/** `text` without empty groups, `()`, which don't parse. Quoted values and regexes are left alone. */
function dropEmptyGroups(text) {
  for (let t = text; ;) {
    const tokens = tokenize(t);
    let next = t;
    for (let k = tokens.length - 1; k > 0; k--) {
      if (tokens[k].type === "rparen" && tokens[k - 1].type === "lparen") next = next.slice(0, tokens[k - 1].start) + next.slice(tokens[k].end);
    }
    if (next === t) return t;
    t = next;
  }
}

/** Repaired copies of an incomplete query, most faithful first. */
export function repairs(text) {
  const out = [];
  let t = text;
  let { quoteAt, strayAt } = scan(t);
  if (quoteAt >= 0) out.push((t = `${t}"`));
  if (strayAt >= 0) out.push((t = t.slice(0, strayAt) + t.slice(strayAt + 1)));
  for (let i = 0; i < 8; i++) {
    const trailing = TRAILING.exec(t);
    if (trailing) t = t.slice(0, trailing.index);
    const { open } = scan(t);
    out.push(dropEmptyGroups(t + ")".repeat(open.length)));
    if (!trailing) break;
  }
  return out;
}
