import test from "node:test";
import assert from "node:assert/strict";
import { compile, normalizeQuery } from "../src/query.js";

const entries = [
  { title: "Ai-generated artwork", genre: "Indie", hypes: 15, free: true, date: "2026-11-30" },
  { title: "Zombie Army 4", genre: "Science Fiction", hypes: 2, date: "2026-12-05" },
  { title: "Cloud game", genre: "Indie", hypes: 0, date: "2026-12" },
  { title: "Artisan", keyword: "artificial", genre: "Art", hypes: 5 },
];
const titles = (list) => list.map((e) => e.title);

test("an empty query matches everything", () => {
  const compiled = compile("");
  assert.equal(compiled.ok, true);
  assert.deepEqual(titles(compiled.filter(entries)), titles(entries));
  assert.equal(compiled.test(entries[0]), true);
});

test("normalizeQuery keeps the casual forms readable", () => {
  assert.equal(normalizeQuery("!genre:Indie"), "-genre:Indie");
  assert.equal(normalizeQuery("a !b"), "a -b");
  assert.equal(normalizeQuery("date:<=+60d"), "date:<=60d");
  assert.equal(normalizeQuery("date:>=+2w"), "date:>=2w");
  assert.equal(normalizeQuery("date:<=60d"), "date:<=60d");
  assert.equal(normalizeQuery(null), "");
});

test("a valid query is ok and evaluates itself", () => {
  const compiled = compile("genre:Indie");
  assert.equal(compiled.ok, true);
  assert.equal(compiled.query, "genre:Indie");
  assert.equal(compiled.hint, null);
  assert.deepEqual(titles(compiled.filter(entries)), ["Ai-generated artwork", "Cloud game"]);
});

test("a half-typed query is repaired and evaluated, with a hint", () => {
  const compiled = compile("genre:Indie AND");
  assert.equal(compiled.ok, false);
  assert.equal(compiled.query, "genre:Indie");
  assert.deepEqual(compiled.hint, { message: "Add a term after AND", at: 15 });
  assert.deepEqual(titles(compiled.filter(entries)), ["Ai-generated artwork", "Cloud game"]);
});

test("an unclosed quote is closed for the evaluation", () => {
  const compiled = compile('title:"unclosed');
  assert.equal(compiled.ok, false);
  assert.equal(compiled.hint.message, "Close the quote");
  assert.equal(compiled.hint.at, 6);
  assert.equal(compiled.query, 'title:"unclosed"');
  assert.deepEqual(titles(compiled.filter(entries)), []);
});

test("an unclosed parenthesis is closed for the evaluation", () => {
  const compiled = compile("(genre:Indie");
  assert.equal(compiled.ok, false);
  assert.deepEqual(compiled.hint, { message: "Missing closing parenthesis", at: 0 });
  assert.equal(compiled.query, "(genre:Indie)");
  assert.deepEqual(titles(compiled.filter(entries)), ["Ai-generated artwork", "Cloud game"]);
});

test("a query that cannot be read says so and matches nothing", () => {
  const compiled = compile("title:/^Z");
  assert.equal(compiled.ok, false);
  assert.equal(compiled.ast, null);
  assert.equal(typeof compiled.error, "string");
  assert.deepEqual(compiled.filter(entries), []);
  assert.equal(compiled.test(entries[0]), false);
});

test("filter returns the original entries, not enriched copies", () => {
  const matched = compile("zombie").filter(entries);
  assert.equal(matched.length, 1);
  assert.ok(matched.every((e) => entries.includes(e)));
});

test("test says whether one entry matches", () => {
  const compiled = compile("genre:Indie");
  assert.equal(compiled.test(entries[0]), true);
  assert.equal(compiled.test(entries[1]), false);
});

test("textOf narrows what bare words read", () => {
  assert.deepEqual(titles(compile("artificial", { textOf: (e) => e.title }).filter(entries)), [], "the keyword is not the title");
  assert.deepEqual(titles(compile("artificial").filter(entries)), ["Artisan"]);
});

test("a sort: term is the sort, and never a filter", () => {
  assert.deepEqual(compile("sort:hypes").sort, { field: "hypes", direction: "asc" });
  assert.deepEqual(compile("sort:hypes-desc").sort, { field: "hypes", direction: "desc" });
  assert.deepEqual(compile("sort:hypes-asc").sort, { field: "hypes", direction: "asc" });
  assert.equal(compile("genre:Indie").sort, null);
  // It matches every entry: alone it keeps them all, beside a term it does not narrow.
  assert.deepEqual(titles(compile("sort:hypes").filter(entries)), titles(entries));
  assert.deepEqual(titles(compile("genre:Indie sort:hypes").filter(entries)), ["Ai-generated artwork", "Cloud game"]);
});

test("the last sort: term wins", () => {
  assert.deepEqual(compile("sort:hypes sort:title").sort, { field: "title", direction: "asc" });
});

test("a sort: term that isn't required is ignored, with a hint", () => {
  const under = compile("genre:Indie OR sort:hypes");
  assert.equal(under.sort, null);
  assert.equal(under.hint?.message, "A sort: term counts only where the whole query requires it");
  const negated = compile("NOT sort:hypes");
  assert.equal(negated.sort, null);
  assert.ok(negated.hint);
});

test("an ignored sort: term changes no results, as if it were never written", () => {
  assert.deepEqual(titles(compile("NOT sort:hypes").filter(entries)), titles(entries));
  assert.deepEqual(titles(compile("genre:Indie OR sort:hypes").filter(entries)), titles(compile("genre:Indie").filter(entries)));
  assert.deepEqual(titles(compile("genre:Indie AND NOT (sort:hypes)").filter(entries)), titles(compile("genre:Indie").filter(entries)));
});

test("a sort: term that names no field gets no sort and a hint", () => {
  for (const query of ["sort:5", "sort:true", "sort:2026", "sort:hy*", "sort:/hypes/", "sort:>hypes"]) {
    const compiled = compile(query);
    assert.equal(compiled.sort, null, query);
    assert.equal(compiled.hint?.message, "A sort: term names a field: sort:hypes, or sort:hypes-desc", query);
    assert.deepEqual(titles(compiled.filter(entries)), titles(entries), `${query} filters nothing`);
  }
});

test("a sort: term may use := and quote a field name", () => {
  assert.deepEqual(compile("sort:=hypes").sort, { field: "hypes", direction: "asc" });
  assert.deepEqual(compile('sort:"release date-desc"').sort, { field: "release date", direction: "desc" });
  assert.deepEqual(compile('sort:"hy*"').sort, { field: "hy*", direction: "asc" }, "quoted: a name, not a wildcard");
});

test("a sort: term sits beside bare words and slider terms", () => {
  assert.deepEqual(titles(compile("artificial sort:hypes").filter(entries)), ["Artisan"]);
  assert.deepEqual(compile("artificial sort:hypes").sort, { field: "hypes", direction: "asc" });
  assert.deepEqual(titles(compile("hypes:>=1 sort:title").filter(entries)), ["Ai-generated artwork", "Zombie Army 4", "Artisan"]);
  assert.deepEqual(compile("hypes:>=1 sort:title").sort, { field: "title", direction: "asc" });
});

test("the query keeps the sort: term", () => {
  assert.equal(compile("sort:hypes").query, "sort:hypes");
  assert.equal(compile("genre:Indie sort:hypes").query, "genre:Indie sort:hypes");
});
