import test from "node:test";
import assert from "node:assert/strict";
import { defaultText, matchesPhrase, searchNorm, searchWords, textReader } from "../src/text.js";

test("searchNorm lower cases, drops accents, and pads with spaces", () => {
  assert.equal(searchNorm("Zombie  Army"), " zombie army ");
  assert.equal(searchNorm("Café Science"), " cafe science ");
  assert.equal(searchNorm(""), "  ");
  assert.equal(searchNorm(null), "  ");
  assert.equal(searchNorm("  "), "  ");
});

test("searchWords splits the normalized text", () => {
  assert.deepEqual(searchWords("Zombie, Army 4!"), ["zombie", "army", "4"]);
  assert.deepEqual(searchWords(""), []);
});

test("matchesPhrase finds the words in order, the last a prefix", () => {
  const text = searchNorm("Zombie Army 4");
  assert.ok(matchesPhrase(text, ["zombie", "army"]));
  assert.ok(matchesPhrase(text, ["zomb"]));
  assert.ok(!matchesPhrase(text, ["zombie", "arm", "4"]), "a middle word must be whole");
  assert.ok(!matchesPhrase(text, ["army", "zombie"]), "out of order");
  assert.ok(!matchesPhrase(text, ["zombie", "army", "5"]));
  assert.ok(matchesPhrase(text, []), "no words matches everything");
});

test("defaultText gathers every string, number and list of strings", () => {
  assert.equal(defaultText({ title: "Zombie", tags: ["army", 4], n: 4, skip: null, obj: {} }), "Zombie army 4 4");
  assert.equal(defaultText(null), "");
  assert.equal(defaultText({}), "");
});

test("textReader caches the normalized text per entry", () => {
  let calls = 0;
  const textOf = (entry) => {
    calls++;
    return entry.title;
  };
  const read = textReader(textOf);
  const entry = { title: "Zombie" };
  assert.equal(read(entry), " zombie ");
  assert.equal(read(entry), " zombie ");
  assert.equal(calls, 1);
  const other = textReader();
  assert.equal(other(entry), " zombie ");
});
