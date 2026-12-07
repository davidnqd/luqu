// The rewrite's own tests, as the plan requires: it depends on liqe's tree shape, so liqe stays
// pinned and these guard the shape and the semantics.

import test from "node:test";
import assert from "node:assert/strict";
import liqe from "liqe";
import { compile, normalizeQuery } from "../src/query.js";
import { rewrite, TEXT } from "../src/rewrite.js";

const { parse } = liqe;

const entries = [
  { title: "Ai-generated artwork", keyword: "art", genre: "Indie", hypes: 15, free: true, date: "2026-11-30" },
  { title: "Zombie Army 4", genre: "Science Fiction", hypes: 2, date: "2026-12-05" },
  { title: "Cloud game", genre: "Indie", hypes: 0, date: "2026-12" },
  { title: "Artisan", keyword: "artificial", genre: "Art", hypes: 5 },
];
const titles = (q, options) =>
  compile(q, options)
    .filter(entries)
    .map((e) => e.title);

test("exact values: a string value matches the whole value, in any case", () => {
  // liqe on its own matches substrings: keyword:art would match both art words.
  assert.deepEqual(titles("keyword:art"), ["Ai-generated artwork"]);
  assert.deepEqual(titles("keyword:Art"), ["Ai-generated artwork"]);
  assert.deepEqual(titles("keyword:ART"), ["Ai-generated artwork"]);
  // A quoted value is case-sensitive.
  assert.deepEqual(titles('keyword:"art"'), ["Ai-generated artwork"]);
  assert.deepEqual(titles('keyword:"Art"'), []);
  // The whole value, not a substring: "art" does not match "artificial".
  assert.ok(!titles("keyword:art").includes("Artisan"));
});

test("exact values keep wildcards, anchored", () => {
  assert.deepEqual(titles("genre:Ind*"), ["Ai-generated artwork", "Cloud game"]);
  assert.deepEqual(titles("genre:?ndie"), ["Ai-generated artwork", "Cloud game"], "? matches exactly one character");
  assert.deepEqual(titles("genre:Indie?"), [], "the anchor leaves no room for one more");
  assert.deepEqual(titles("genre:??die"), ["Ai-generated artwork", "Cloud game"]);
  assert.deepEqual(titles("genre:Art*"), ["Artisan"]);
  // A quoted value takes no wildcards.
  assert.deepEqual(titles('genre:"Ind*"'), []);
});

test("bare words are full text: a word must start a word of the entry's text", () => {
  assert.deepEqual(titles("zombie"), ["Zombie Army 4"]);
  assert.deepEqual(titles("ZOMBIE"), ["Zombie Army 4"]);
  assert.deepEqual(titles("zomb"), ["Zombie Army 4"], "the last word may be a prefix");
  assert.deepEqual(titles("army"), ["Zombie Army 4"]);
  assert.deepEqual(titles("art"), ["Ai-generated artwork", "Artisan"], "art is a prefix of artwork and artificial");
  assert.deepEqual(titles("artificial"), ["Artisan"]);
  // Side by side words mean AND, each on its own.
  assert.deepEqual(titles("zombie army"), ["Zombie Army 4"]);
  assert.deepEqual(titles("army zombie"), ["Zombie Army 4"]);
  // A quoted phrase matches in order.
  assert.deepEqual(titles('"zombie army"'), ["Zombie Army 4"]);
  assert.deepEqual(titles('"army zombie"'), []);
  // Accents are dropped, as in the text.
  const cafe = [{ title: "Café Society" }];
  assert.deepEqual(
    compile("cafe")
      .filter(cafe)
      .map((e) => e.title),
    ["Café Society"],
  );
  // Wildcards in a bare word.
  assert.deepEqual(titles("zomb*"), ["Zombie Army 4"]);
});

test("bare words read the text of every field, and NOT works on them", () => {
  assert.deepEqual(titles("NOT zombie"), ["Ai-generated artwork", "Cloud game", "Artisan"]);
  assert.deepEqual(titles("-zombie"), ["Ai-generated artwork", "Cloud game", "Artisan"]);
  // The text is attached under TEXT, so the tag becomes one on TEXT.
  const ast = parse(normalizeQuery("zombie"));
  const { needsText } = rewrite(ast, {});
  assert.ok(needsText);
  assert.equal(ast.field.type, "Field");
  assert.equal(ast.field.name, TEXT);
  assert.equal(typeof ast.test, "function");
});

test("relative dates resolve when the query is evaluated", () => {
  const options = { today: "2026-12-06" };
  assert.deepEqual(titles("date:<=+60d", options), ["Ai-generated artwork", "Zombie Army 4", "Cloud game"]);
  assert.deepEqual(titles("date:<=60d", options), ["Ai-generated artwork", "Zombie Army 4", "Cloud game"]);
  assert.deepEqual(titles("date:>=+60d", options), []);
  assert.deepEqual(titles("date:<=today", options), ["Ai-generated artwork", "Zombie Army 4", "Cloud game"]);
  // Every stored date is before today, so nothing releases today or later.
  assert.deepEqual(titles("date:>=today", options), []);
  // The relative form survives in the query: links keep it and never go stale.
  assert.equal(normalizeQuery("date:<=+60d"), "date:<=60d");
  assert.equal(compile("date:<=+60d", options).query, "date:<=60d");
});

test("date comparisons compare at the query date's precision", () => {
  const options = { today: "2026-12-06" };
  // A month-only query includes all of December.
  assert.deepEqual(titles("date:<=2026-12", options), ["Ai-generated artwork", "Zombie Army 4", "Cloud game"]);
  assert.deepEqual(titles("date:>=2026-12", options), ["Zombie Army 4", "Cloud game"]);
  // A day-only query compares days; a month-only stored date is its first day, so it is included.
  assert.deepEqual(titles("date:<=2026-12-05", options), ["Ai-generated artwork", "Zombie Army 4", "Cloud game"]);
  assert.deepEqual(titles("date:>=2026-12-05", options), ["Zombie Army 4"]);
  // A month-only stored date compares as its first day.
  assert.deepEqual(titles("date:>=2026-12-01", options), ["Zombie Army 4", "Cloud game"]);
  // Ranges are liqe's own, over ISO dates.
  assert.deepEqual(titles('date:["2026-11-01" TO "2026-12-31"]', options), ["Ai-generated artwork", "Zombie Army 4", "Cloud game"]);
});

test("aliases mean the value they stand for", () => {
  const options = { aliases: { "sci-fi": "Science Fiction", rpg: "Role-playing (RPG)" } };
  assert.deepEqual(titles("genre:sci-fi", options), ["Zombie Army 4"]);
  assert.deepEqual(titles('genre:"sci-fi"', options), []);
  // An alias as a bare word is the phrase it means.
  assert.deepEqual(titles("sci-fi", options), ["Zombie Army 4"]);
  // Without an alias, sci-fi is an ordinary word.
  assert.deepEqual(titles("sci-fi"), []);
});

test("missing fields are false, so their NOT is true; empty means unknown, never no", () => {
  // Cloud game has no free and no date; Artisan has no date.
  assert.deepEqual(titles("free:true"), ["Ai-generated artwork"]);
  assert.deepEqual(titles("free:false"), []);
  assert.deepEqual(titles("NOT free:true"), ["Zombie Army 4", "Cloud game", "Artisan"]);
  // A bare word is full text, not a field: "free" is not in anyone's text, so NOT free keeps all.
  assert.deepEqual(titles("NOT free"), ["Ai-generated artwork", "Zombie Army 4", "Cloud game", "Artisan"]);
  // A term on a field an entry doesn't have is false for that entry.
  const one = [{ a: 1 }];
  assert.deepEqual(compile("b:2").filter(one), []);
  assert.deepEqual(compile("NOT b:2").filter(one), one);
});

test("a number with : is an exact value, not a substring", () => {
  // liqe on its own would match hypes 1, 10 to 19 and 21 as substrings of their text.
  assert.deepEqual(titles("hypes:1"), []);
  assert.deepEqual(titles("hypes:15"), ["Ai-generated artwork"]);
  assert.deepEqual(titles("hypes:>=1"), ["Ai-generated artwork", "Zombie Army 4", "Artisan"]);
  assert.deepEqual(titles("hypes:>=10"), ["Ai-generated artwork"]);
  // A number stored as text does not match a number query.
  const asText = [{ n: "5" }];
  assert.deepEqual(compile("n:5").filter(asText), []);
});

test("comparison of text is bytewise, which liqe refuses to do on its own", () => {
  // liqe throws "Expected a number." on a text comparison; query-facets compares as text.
  const rows = [{ s: "apple" }, { s: "banana" }];
  assert.deepEqual(
    compile("s:>=b")
      .filter(rows)
      .map((e) => e.s),
    ["banana"],
  );
  assert.deepEqual(
    compile('s:<"b"')
      .filter(rows)
      .map((e) => e.s),
    ["apple"],
  );
});

test("booleans, nulls and ranges stay liqe's own", () => {
  const rows = [{ b: true, n: null, x: 5 }];
  assert.deepEqual(
    compile("b:true")
      .filter(rows)
      .map((e) => e.b),
    [true],
  );
  assert.deepEqual(compile("b:false").filter(rows), []);
  assert.deepEqual(
    compile("n:null")
      .filter(rows)
      .map((e) => e.n),
    [null],
  );
  assert.deepEqual(
    compile("x:[1 TO 10]")
      .filter(rows)
      .map((e) => e.x),
    [5],
  );
});

test("a list field matches when any item matches exactly", () => {
  const rows = [{ tags: ["indie", "puzzle"] }, { tags: ["puzzle"] }];
  assert.deepEqual(compile("tags:indie").filter(rows).length, 1);
  assert.deepEqual(compile("tags:Indie").filter(rows).length, 1);
  assert.deepEqual(compile('tags:"indie"').filter(rows).length, 1);
  assert.deepEqual(compile("tags:ind").filter(rows), [], "not a substring");
});

test("! for NOT becomes -, which liqe reads", () => {
  assert.equal(normalizeQuery("!genre:Indie"), "-genre:Indie");
  assert.equal(normalizeQuery("a !b"), "a -b");
  assert.deepEqual(titles("!zombie"), ["Ai-generated artwork", "Cloud game", "Artisan"]);
});
