import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { cleanName, createSavedFilters } from "../src/saved-filters.js";

const win = () => new JSDOM("", { url: "https://x.test" }).window;

test("cleanName trims, collapses spaces and caps the length", () => {
  assert.equal(cleanName("  Indie   games  "), "Indie games");
  assert.equal(cleanName("x".repeat(50)), "x".repeat(40));
});

test("saved filters round-trip through storage", () => {
  const saved = createSavedFilters(win());
  assert.deepEqual(saved.read(), []);
  assert.deepEqual(saved.save("Indie", { q: "genre:Indie sort:hypes" }), { ok: true, name: "Indie", replaced: false });
  assert.deepEqual(saved.read(), [{ name: "Indie", q: "genre:Indie sort:hypes" }]);
});

test("saving the same name replaces", () => {
  const saved = createSavedFilters(win());
  saved.save("Indie", { q: "genre:Indie" });
  assert.deepEqual(saved.save("Indie", { q: "genre:Art" }), { ok: true, name: "Indie", replaced: true });
  assert.deepEqual(saved.read(), [{ name: "Indie", q: "genre:Art" }]);
});

test("the cap and the checks refuse what they should", () => {
  const saved = createSavedFilters(win(), { max: 2 });
  saved.save("one", { q: "a:1" });
  saved.save("two", { q: "b:2" });
  assert.deepEqual(saved.save("three", { q: "c:3" }), { ok: false, error: "Only 2 filters can be saved. Delete one first." });
  assert.deepEqual(saved.save("", { q: "a:1" }), { ok: false, error: "Give it a name." });
  assert.deepEqual(saved.save("empty", {}), { ok: false, error: "Nothing to save: the filters are at their defaults." });
  assert.deepEqual(saved.save("long", { q: "x".repeat(2001) }), { ok: false, error: "That filter is too long to save." });
});

test("remove takes a filter out", () => {
  const saved = createSavedFilters(win());
  saved.save("one", { q: "a:1" });
  saved.save("two", { q: "b:2" });
  assert.deepEqual(saved.remove("one"), { ok: true });
  assert.deepEqual(
    saved.read().map((f) => f.name),
    ["two"],
  );
});

test("an older entry that stored a sort loses it", () => {
  const w = win();
  w.localStorage.setItem("query-facets:filters", JSON.stringify({ v: 1, filters: [{ name: "old", q: "genre:Indie", sort: "hypes-desc" }] }));
  assert.deepEqual(createSavedFilters(w).read(), [{ name: "old", q: "genre:Indie" }]);
});

test("storage that is off, full or junk degrades to nothing", () => {
  const off = {
    localStorage: {
      getItem() {
        throw new Error("off");
      },
      setItem() {
        throw new Error("off");
      },
    },
  };
  const saved = createSavedFilters(off);
  assert.deepEqual(saved.read(), []);
  assert.deepEqual(saved.save("a", { q: "x" }), { ok: false, error: "The browser would not store it." });

  const w = win();
  w.localStorage.setItem("query-facets:filters", "{not json");
  assert.deepEqual(createSavedFilters(w).read(), []);
  w.localStorage.setItem("query-facets:filters", JSON.stringify({ v: 1, filters: [{ name: "ok", q: "a" }, { junk: true }, { name: "ok", q: "b" }] }));
  assert.deepEqual(createSavedFilters(w).read(), [{ name: "ok", q: "a" }]);
});
