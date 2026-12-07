import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { buildDemo } from "../demo/build.mjs";
import { completions } from "../src/autocomplete.js";
import { resolveDate } from "../src/dates.js";
import { compile, normalizeQuery } from "../src/query.js";
import { repairs } from "../src/repair.js";
import { setSlider, sliderStop } from "../src/sliders.js";
import { needsQuote, quoteValue } from "../src/syntax.js";

const hypes = {
  field: "hypes",
  operator: ">=",
  stops: [
    { label: "Any", value: null },
    { label: "Followed", value: 1 },
  ],
};
const any = hypes.stops[0];

test("an autocomplete pick keeps the sliders' terms", async () => {
  const { js } = await buildDemo();
  const dom = new JSDOM('<div id="app"></div>', { url: "https://x.test/?q=hypes%3A%3E%3D1", runScripts: "outside-only" });
  dom.window.eval(js);
  const box = dom.window.document.querySelector("#q");
  assert.equal(box.value, "hypes:>=1", "the box shows the slider's term");
  box.value = `${box.value} genre:`;
  box.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  dom.window.document.querySelector("#ac li").dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  assert.match(new URLSearchParams(dom.window.location.search).get("q"), /hypes:>=1/);
});

test("normalizeQuery leaves quoted values and words alone", () => {
  assert.equal(normalizeQuery('t:"Hello!"'), 't:"Hello!"');
  assert.equal(normalizeQuery('t:"a:+5d"'), 't:"a:+5d"');
  assert.equal(normalizeQuery("Wow! !a date:<=+60d"), "Wow! -a date:<=60d");
  assert.equal(compile('t:"Hello!"').filter([{ t: "Hello!" }]).length, 1);
});

test("a slider leaves the rest of a valid query as written", () => {
  assert.equal(setSlider('title:"f()"', hypes, { value: 1 }), 'title:"f()" AND hypes:>=1');
  assert.equal(repairs('t:"()" AND (').at(-1), 't:"()"');
});

test("clearing a slider leaves a query that parses", () => {
  assert.equal(setSlider("(hypes:>=1) AND b", hypes, any), "b");
  assert.equal(setSlider("a AND (hypes:>=1 AND b)", hypes, any), "a AND (b)");
});

test("a slider owns only a term the whole query requires, so moving it never changes the reader's terms", () => {
  for (const q of ["a OR hypes:>=1", "(a OR hypes:>=1)", "a -hypes:>=1", "a AND NOT hypes:>=1 AND b"]) {
    assert.equal(sliderStop(q, hypes), null, `${q}: the slider is on no stop`);
    assert.equal(setSlider(q, hypes, any), q, `${q}: clearing the slider leaves the reader's term`);
  }
  assert.equal(setSlider("a OR hypes:>=1", hypes, hypes.stops[1]), "(a OR hypes:>=1) AND hypes:>=1");
});

test("clearing a slider keeps the spacing inside quotes", () => {
  assert.equal(setSlider('title:"a  b" hypes:>=1', hypes, any), 'title:"a  b"');
});

test("values liqe would read as numbers, booleans, null or regexes are quoted", () => {
  for (const value of ["2024", "1.0", "true", "NULL", "/x/"]) assert.equal(needsQuote(value), true, value);
  assert.equal(quoteValue(1), "1", "a number stays a number");
  const fields = [{ name: "v", type: "string", values: [{ value: "2024", count: 1 }] }];
  const insert = completions("v:", 2, fields).items[0].insert;
  assert.equal(insert, '"2024"');
  assert.equal(compile(`v:${insert}`).filter([{ v: "2024" }]).length, 1);
});

test("OR results keep the entries' order", () => {
  const entries = [
    { n: 1, g: "b" },
    { n: 2, g: "a" },
    { n: 3, g: "b" },
  ];
  assert.deepEqual(
    compile("g:a OR g:b")
      .filter(entries)
      .map((e) => e.n),
    [1, 2, 3],
  );
  assert.deepEqual(
    compile("g:a OR b")
      .filter(entries)
      .map((e) => e.n),
    [1, 2, 3],
  );
});

test("a year compares with dates at year precision and with numbers as numbers", () => {
  const entries = [{ d: "2025-12-31" }, { d: "2026-05-01" }, { d: 2027 }];
  assert.equal(compile("d:>=2026").filter(entries).length, 2);
  assert.equal(compile("d:<2026").filter(entries).length, 1);
  assert.equal(resolveDate("2026", "2026-12-06"), "2026");
});

test("a month or year from a month's end lands on the last day of the target month", () => {
  assert.equal(resolveDate("1m", "2026-01-31"), "2026-02-28");
  assert.equal(resolveDate("+1y", "2028-02-29"), "2029-02-28");
  assert.equal(resolveDate("60d", "2026-12-06"), "2027-02-04");
});
