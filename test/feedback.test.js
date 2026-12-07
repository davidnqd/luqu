import test from "node:test";
import assert from "node:assert/strict";
import { applyCompletion, completions } from "../src/autocomplete.js";
import { createCategories } from "../src/categories.js";
import { compile } from "../src/query.js";
import { createSavedFilters } from "../src/saved-filters.js";
import { quoteValue } from "../src/syntax.js";

const memoryWindow = () => {
  const store = new Map();
  return { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
};

test("no comparison throws at filter time, whatever the value", () => {
  const operators = [":", ":=", ":<", ":>", ":<=", ":>="];
  const values = ["true", "null", "1", "x", '"x"', "/x/", "2026", "1.5", "-3", "60d", "today"];
  const stored = [true, null, 1, "x", ["x"], "2026-05-01", undefined];

  for (const op of operators) {
    for (const value of values) {
      const compiled = compile(`f${op}${value}`);
      for (const s of stored) assert.doesNotThrow(() => compiled.filter([{ f: s }]), `f${op}${value} on ${JSON.stringify(s)}`);
    }
  }
});

test("a comparison with a boolean, null or regex: := is equality, an order is never true", () => {
  const entries = [{ f: true }, { f: null }, { f: "x" }];

  assert.equal(compile("f:=true").filter(entries).length, 1);
  assert.equal(compile("f:=null").filter(entries).length, 1);
  assert.equal(compile("f:>true").filter(entries).length, 0);
  assert.equal(compile("f:>/x/").filter(entries).length, 0);
});

test("quoteValue quotes anything but plain words, so every discovered value round-trips", () => {
  const values = ["C++", "R&B", "Sci-Fi/Fantasy", "a,b", "x;y", "a[b]", "a=b", "a~", "it's", "50%", "a\\b", "{x}", "a|b", "<x>", "", "-x"];

  for (const value of values) {
    const compiled = compile(`g:${quoteValue(value)}`);

    assert.equal(compiled.ok, true, value);
    assert.equal(compiled.filter([{ g: value }]).length, 1, value);
  }
  assert.equal(quoteValue("Sci-fi"), "Sci-fi");
  assert.equal(quoteValue("user@x.org"), "user@x.org");
  assert.equal(quoteValue(-3), "-3", "a number stays a number");
  assert.equal(quoteValue(true), "true", "a boolean stays a boolean");
  assert.equal(quoteValue("+60d"), "+60d", "a relative date stays readable");
});

test("picking a value inside an open quote writes the field once", () => {
  const fields = [{ name: "genre", type: "string", values: [{ value: "Science Fiction", count: 1 }] }];
  const text = 'genre:"Sci';

  const { fragment, items } = completions(text, text.length, fields);
  const out = applyCompletion(text, fragment, items[0]);

  assert.equal(out.text, 'genre:"Science Fiction" ');
});

test("after a run of words that fits nothing, the last word is completed on its own", () => {
  const fields = [
    {
      name: "genre",
      type: "string",
      values: [
        { value: "Arcade", count: 2 },
        { value: "Indie", count: 1 },
        { value: "Open world", count: 1 },
      ],
    },
  ];
  const labels = (text) => completions(text, text.length, fields).items.map((item) => item.label);

  assert.deepEqual(labels("zombie ar"), ["Arcade"]);
  assert.deepEqual(labels("genre:Indie ar"), ["Arcade"]);
  assert.deepEqual(labels("open wor"), ["Open world"], "a multi-word value still completes as one");
  const text = "genre:Indie ar";
  const { fragment, items } = completions(text, text.length, fields);
  assert.equal(applyCompletion(text, fragment, items[0]).text, "genre:Indie genre:Arcade ");
});

test("entries are read as unchanging: a replaced entry or a new textOf is read afresh", () => {
  const entry = { title: "Alpha" };
  compile("Alpha").filter([entry]);

  const replaced = { ...entry, title: "Beta" };
  const textOf = (e) => e.title;
  entry.title = "Beta";

  assert.equal(compile("Beta").filter([replaced]).length, 1, "a new object");
  assert.equal(compile("Beta", { textOf }).filter([entry]).length, 1, "a new textOf");
});

test("anything that is not an object is skipped, never thrown on", () => {
  const entries = [null, 3, "x", { a: "y", title: "a" }];

  assert.deepEqual(compile("a:y").filter(entries), [entries[3]]);
  assert.deepEqual(compile("a").filter(entries), [entries[3]]);
  assert.deepEqual(compile("").filter(entries), [entries[3]]);
});

test("remove refuses a name that is not saved", () => {
  const saved = createSavedFilters(memoryWindow());

  const missing = saved.remove("");

  assert.equal(missing.ok, false);
});

test("a category query that needs repair is an error, never evaluated", () => {
  const categories = createCategories([{ slug: "g", title: "G", query: "category:games AND" }]);

  const result = categories.entriesFor("g", [{ category: "games" }, { category: "x" }]);

  assert.deepEqual(result.entries, []);
  assert.match(result.error, /cannot be read: Add a term after AND/);
});
