import test from "node:test";
import assert from "node:assert/strict";
import { createCategories } from "../src/categories.js";

const entries = [
  { title: "A", kind: "game", free: true },
  { title: "B", kind: "game", free: false },
  { title: "C", kind: "mod" },
];
const titles = (list) => list.map((e) => e.title);

test("get finds a category by slug", () => {
  const categories = createCategories([
    { slug: "games", title: "Games", query: "kind:game" },
    { slug: "free", title: "Free", query: "free:true", parent: "games" },
  ]);
  assert.equal(categories.get("games").title, "Games");
  assert.equal(categories.get("nope"), null);
  assert.equal(createCategories(null).get("games"), null);
});

test("entriesFor applies the parent chain", () => {
  const categories = createCategories([
    { slug: "games", title: "Games", query: "kind:game" },
    { slug: "free", title: "Free", query: "free:true", parent: "games" },
  ]);
  assert.deepEqual(titles(categories.entriesFor("games", entries).entries), ["A", "B"]);
  assert.deepEqual(titles(categories.entriesFor("free", entries).entries), ["A"]);
  assert.deepEqual(categories.entriesFor("nope", entries), { entries: [], error: 'There is no category "nope".' });
});

test("a missing parent, a cycle and an unreadable query are errors", () => {
  const missing = createCategories([{ slug: "a", query: "", parent: "ghost" }]);
  assert.equal(missing.entriesFor("a", entries).error, 'The category "a" has no parent "ghost".');
  const cycle = createCategories([
    { slug: "a", query: "", parent: "b" },
    { slug: "b", query: "", parent: "a" },
  ]);
  assert.equal(cycle.entriesFor("a", entries).error, 'The category "a" has a parent cycle.');
  const bad = createCategories([{ slug: "a", query: "title:/^" }]);
  assert.ok(bad.entriesFor("a", entries).error.startsWith('The category "a" has a query that cannot be read'));
});

test("a category with no query matches everything", () => {
  const categories = createCategories([{ slug: "all", title: "All", query: "" }]);
  assert.deepEqual(titles(categories.entriesFor("all", entries).entries), ["A", "B", "C"]);
});

test("options reach the category queries", () => {
  const categories = createCategories([{ slug: "soon", query: "date:<=+60d" }]);
  const out = categories.entriesFor("soon", [{ date: "2026-12-01" }, { date: "2099-01-01" }], { today: "2026-12-06" });
  assert.deepEqual(
    out.entries.map((e) => e.date),
    ["2026-12-01"],
  );
});
