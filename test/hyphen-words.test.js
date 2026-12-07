import test from "node:test";
import assert from "node:assert/strict";
import { completions } from "../src/autocomplete.js";
import { compile } from "../src/query.js";
import { searchNorm, searchWords } from "../src/text.js";

test("searchNorm keeps a hyphen between letters or digits and spaces other punctuation", () => {
  assert.equal(searchNorm("Pokémon Legends: Z-A | Role-playing (RPG)"), " pokemon legends z-a role-playing rpg ");
  assert.equal(searchNorm("a -b c- d--e x – y"), " a b c d-e x y ");
  assert.equal(searchNorm("Half‐Life 2-1"), " half-life 2-1 ");
  assert.deepEqual(searchWords("co-op zombie"), ["co-op", "zombie"]);
});

test("a hyphenated word is one word in full-text search", () => {
  const entries = [{ title: "Sci-fi shooter" }, { title: "Half-Life" }, { title: "Science fiction epic" }, { title: "Wifi hunt" }];
  const titles = (q) =>
    compile(q)
      .filter(entries)
      .map((e) => e.title);
  assert.deepEqual(titles("sci"), ["Sci-fi shooter", "Science fiction epic"]);
  assert.deepEqual(titles("fi"), ["Science fiction epic"]);
  assert.deepEqual(titles("life"), []);
  assert.deepEqual(titles("half-l"), ["Half-Life"]);
  assert.deepEqual(titles("sci-fi"), ["Sci-fi shooter"]);
  assert.deepEqual(titles("sci-*"), ["Sci-fi shooter"], "a hyphen before a wildcard stays in the word");
});

test("autocomplete ranks by the same words and ignores accents", () => {
  const values = ["Sci-fi", "Science fiction", "Fighting", "Café Racer", "Wifi"].map((value) => ({ value, count: 1 }));
  const fields = [{ name: "g", type: "string", values }];
  const labels = (text) => completions(text, text.length, fields).items.map((item) => item.label);
  assert.deepEqual(labels("fi").slice(0, 2), ["Fighting", "Science fiction"], "word starts before matches inside a hyphenated word");
  assert.deepEqual(labels("cafe"), ["Café Racer"]);
  assert.deepEqual(labels("sf"), [], "no acronym or fuzzy matches");
});
