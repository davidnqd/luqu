// The query's text: its tokens with their places, and how a value is spelled in it. Every module
// that reads or edits query text (normalizing, repair, sliders, autocomplete) goes through these,
// so quoted values and regexes are never mistaken for syntax. Pure: no DOM.

const SAFE = /^[\p{L}\p{N}_@#.][\p{L}\p{N}_@#.-]*$/u;
const RELATIVE_DATE = /^\+\d+[dwmy]$/;

/**
 * Whether a value must be quoted to be read as itself. Only letters, digits and `_ @ # . -` are
 * safe unquoted, and not with a leading `-` (NOT). An operator word, and a string liqe would read
 * as a number, boolean or null, are quoted too. A number or boolean value is never quoted (liqe
 * reads `-3`, `1.5` and `true`), nor is a relative date (`+60d`), which normalizing reads.
 */
export function needsQuote(value) {
  if (typeof value === "number" || typeof value === "boolean") return false;
  const s = String(value);
  if (RELATIVE_DATE.test(s)) return false;
  return !SAFE.test(s) || /^(and|or|not|true|false|null)$/i.test(s) || !Number.isNaN(Number(s));
}

/** The value as the query spells it: quoted when it must be. */
export const quoteValue = (value) => (needsQuote(value) ? `"${String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"` : String(value));

/** Tokens with their place in the text: `{ type, text, start, end }`. Types: word, quoted,
 *  lparen, rparen, not, and, or, operator, regex. Operators and keyword operators are read in any
 *  case while typing, though the query itself spells them upper case. An operator is `:` with any
 *  of `<>=` after it, or `<`, `>`, `<=`, `>=` or `=` written straight after a field (`hypes>1`). */
export function tokenize(text) {
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === "(" || c === ")") {
      tokens.push({ type: c === "(" ? "lparen" : "rparen", text: c, start: i, end: i + 1 });
      i++;
    } else if (c === "!" || (c === "-" && !/[\s)]/.test(text[i + 1] ?? ""))) {
      tokens.push({ type: "not", text: c, start: i, end: i + 1 });
      i++;
    } else if (c === '"') {
      let j = i + 1;
      let value = "";
      while (j < text.length && text[j] !== '"') {
        if (text[j] === "\\" && j + 1 < text.length) {
          value += text[j + 1];
          j += 2;
        } else {
          value += text[j++];
        }
      }
      const closed = j < text.length;
      tokens.push({ type: "quoted", text: value, start: i, end: closed ? j + 1 : j, unterminated: !closed });
      i = closed ? j + 1 : j;
    } else if (c === "/" && /[:\s(]|^$/.test(text[i - 1] ?? " ")) {
      // A regex runs to its closing slash; without one it is an ordinary word.
      const end = text.indexOf("/", i + 1);
      if (end > 0) {
        tokens.push({ type: "regex", text: text.slice(i, end + 1), start: i, end: end + 1 });
        i = end + 1;
      } else {
        tokens.push({ type: "word", text: c, start: i, end: i + 1 });
        i++;
      }
    } else if (c === ":") {
      let j = i + 1;
      while (j < text.length && /[<>=]/.test(text[j])) j++;
      tokens.push({ type: "operator", text: text.slice(i, j), start: i, end: j });
      i = j;
    } else if (/[<>=]/.test(c) && tokens.at(-1)?.type === "word" && tokens.at(-1).end === i) {
      // A comparison without the colon, `hypes>1`: normalizing writes the colon in.
      let j = i;
      while (j < text.length && /[<>=]/.test(text[j])) j++;
      tokens.push({ type: "operator", text: text.slice(i, j), start: i, end: j });
      i = j;
    } else {
      // A word in a field's place stops at `<`, `>` or `=`; a value after an operator keeps them.
      const fieldPlace = tokens.at(-1)?.type !== "operator";
      let j = i;
      while (j < text.length && !/[\s()":]/.test(text[j]) && !(fieldPlace && j > i && /[<>=]/.test(text[j]))) j++;
      const word = text.slice(i, j);
      const upper = word.toUpperCase();
      const type = upper === "AND" ? "and" : upper === "OR" ? "or" : upper === "NOT" ? "not" : "word";
      tokens.push({ type, text: word, start: i, end: j });
      i = j;
    }
  }
  return tokens;
}
