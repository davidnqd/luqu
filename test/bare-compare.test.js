import test from "node:test";
import assert from "node:assert/strict";
import { completions } from "../src/autocomplete.js";
import { compile, normalizeQuery } from "../src/query.js";
import { sliderStop } from "../src/sliders.js";

test("a comparison without the colon gets one, and = is an exact match", () => {
  assert.equal(normalizeQuery("hypes>1"), "hypes:>1");
  assert.equal(normalizeQuery("hypes>=2 genre=Indie"), "hypes:>=2 genre:Indie");
  assert.equal(normalizeQuery("date<=+60d"), "date:<=60d");
  assert.equal(normalizeQuery("-hypes<3"), "-hypes:<3");
});

test("text that is not a field's comparison is left as written", () => {
  assert.equal(normalizeQuery('"x>1"'), '"x>1"', "quoted");
  assert.equal(normalizeQuery("title:a=b"), "title:a=b", "a value after an operator keeps its =");
  assert.equal(normalizeQuery("hypes=>1"), "hypes=>1", "not an operator, so still a hint");
});

test("the bare form filters as the colon form does", () => {
  const entries = [
    { title: "A", hypes: 0, genre: "Indie" },
    { title: "B", hypes: 2, genre: "RPG" },
    { title: "C", hypes: 5, genre: "indie" },
  ];
  const titles = (q) =>
    compile(q)
      .filter(entries)
      .map((e) => e.title);

  assert.deepEqual(titles("hypes>1"), titles("hypes:>1"));
  assert.deepEqual(titles("genre=Indie"), ["A", "C"]);
  assert.deepEqual(titles("hypes>1 genre=indie"), ["C"]);
});

test("autocomplete and sliders read the bare form", () => {
  const fields = [{ name: "genre", type: "string", values: [{ value: "Indie", count: 1 }] }];
  const hypes = {
    field: "hypes",
    operator: ">=",
    stops: [
      { label: "Any", value: null },
      { label: "Followed", value: 1 },
    ],
  };

  const items = completions("genre=In", 8, fields).items;

  assert.deepEqual(
    items.map((item) => item.insert),
    ["Indie"],
  );
  assert.equal(sliderStop("hypes>=1", hypes)?.label, "Followed");
});
