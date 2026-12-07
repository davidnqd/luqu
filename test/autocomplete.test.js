import test from "node:test";
import assert from "node:assert/strict";
import { applyCompletion, completions, fragmentAt } from "../src/autocomplete.js";
import { needsQuote, quoteValue, tokenize } from "../src/syntax.js";

const fields = [
  {
    name: "genre",
    type: "string",
    values: [
      { value: "Indie", count: 2 },
      { value: "Science Fiction", count: 1 },
    ],
  },
  { name: "hypes", type: "number" },
  { name: "free", type: "boolean" },
];

test("needsQuote reads what must be quoted", () => {
  assert.equal(needsQuote("Indie"), false);
  assert.equal(needsQuote("Science Fiction"), true);
  assert.equal(needsQuote("and"), true);
  assert.equal(needsQuote("a:b"), true);
  assert.equal(needsQuote("(x)"), true);
  assert.equal(quoteValue("Indie"), "Indie");
  assert.equal(quoteValue("Science Fiction"), '"Science Fiction"');
  assert.equal(quoteValue('say "hi"'), '"say \\"hi\\""');
});

test("tokenize reads words, quotes, parens, operators and keywords", () => {
  const tokens = tokenize('genre:Indie AND -zomb "sci fi" (a:b)');
  assert.deepEqual(
    tokens.map((t) => t.type),
    ["word", "operator", "word", "and", "not", "word", "quoted", "lparen", "word", "operator", "word", "rparen"],
  );
  assert.equal(tokens[6].text, "sci fi");
  assert.deepEqual(
    tokenize("title:/^Z/").map((t) => t.type),
    ["word", "operator", "regex"],
  );
});

test("fragmentAt reads the word being typed and its field", () => {
  const f = fragmentAt("genre:Ind", 9);
  assert.equal(f.start, 6);
  assert.equal(f.text, "Ind");
  assert.equal(f.field, "genre");
  assert.equal(f.operator, ":");
});

test("fragmentAt reads an unfinished quote", () => {
  const f = fragmentAt('title:"unc', 10);
  assert.equal(f.quoted, true);
  assert.equal(f.text, "unc");
  assert.equal(f.start, 6);
});

test("fragmentAt reads the caret after an operator as a fresh value", () => {
  const f = fragmentAt("genre:", 6);
  assert.equal(f.field, "genre");
  assert.equal(f.operator, ":");
  assert.equal(f.text, "");
  assert.equal(f.start, 6);
});

test("fragmentAt reads the caret after a term as a new term", () => {
  const f = fragmentAt("genre:Indie ", 12);
  assert.equal(f.text, "");
  assert.equal(f.prev.type, "word");
  assert.equal(f.field, undefined);
});

test("completions after a field offer its values alone", () => {
  const { items } = completions("genre:", 6, fields);
  assert.deepEqual(
    items.map((i) => i.insert),
    ["Indie", '"Science Fiction"'],
  );
  assert.ok(items.every((i) => i.kind === "Value"));
});

test("completions match fields and values", () => {
  const { items } = completions("ind", 3, fields);
  assert.deepEqual(
    items.map((i) => i.insert),
    ["genre:Indie"],
  );
});

test("completions after a term offer operators, then fields, then values", () => {
  const { items } = completions("genre:Indie ", 12, fields);
  assert.deepEqual(
    items.map((i) => i.kind),
    ["Operator", "Operator", "Field", "Field", "Field", "Value", "Value"],
  );
  assert.equal(items[0].insert, "AND");
});

test("completions respect the limit", () => {
  const { items } = completions("", 0, fields, { limit: 2 });
  assert.equal(items.length, 2);
});

test("applyCompletion inserts a value after the typed field", () => {
  const text = "genre:";
  const { fragment } = completions(text, 6, fields);
  assert.deepEqual(applyCompletion(text, fragment, { insert: "Indie" }), { text: "genre:Indie ", caret: 12 });
});

test("applyCompletion replaces the typed word", () => {
  const text = "ind";
  const { fragment } = completions(text, 3, fields);
  assert.deepEqual(applyCompletion(text, fragment, { insert: "genre:Indie" }), { text: "genre:Indie ", caret: 12 });
});

test("applyCompletion closes an unfinished quote", () => {
  const text = 'title:"unc';
  const { fragment } = completions(text, text.length, fields);
  assert.deepEqual(applyCompletion(text, fragment, { insert: '"unclosed"' }), { text: 'title:"unclosed" ', caret: 17 });
});
