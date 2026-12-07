import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { buildDemo } from "../demo/build.mjs";
import { controlsFor } from "../src/controls.js";
import { discoverFields } from "../src/discover.js";
import { compile } from "../src/query.js";
import { setTerm, termValue } from "../src/terms.js";

const mostlyDates = [
  { d: "2026-12-01" },
  { d: "2027-01-15" },
  { d: "2027-03" },
  { d: "2026-12-20" },
  { d: "2026-11-02" },
  { d: "2027-02-14" },
  { d: "2027-05-30" },
  { d: "2026-10-09" },
  { d: "2027-04" },
  { d: "TBA" },
  { d: null },
  { d: "" },
];

test("a field nearly all of whose known values are dates is a date field, with its outliers reported", () => {
  const { fields, mixed } = discoverFields(mostlyDates);

  const d = fields.find((field) => field.name === "d");

  assert.equal(d.type, "date");
  assert.deepEqual(d.range, { min: "2026-10-09", max: "2027-05-30" });
  assert.deepEqual(d.outliers, { count: 1, examples: ["TBA"] });
  assert.deepEqual(mixed, []);
});

test("below the dominance share a field is mixed, and the share can be set", () => {
  const entries = [{ x: 1 }, { x: 2 }, { x: 3 }, { x: "three" }];

  const strict = discoverFields(entries);
  const loose = discoverFields(entries, { dominance: 0.75 });

  assert.equal(strict.fields[0].type, null);
  assert.deepEqual(strict.mixed, [{ name: "x", types: ["number", "string"] }]);
  assert.equal(loose.fields[0].type, "number");
  assert.deepEqual(loose.fields[0].range, { min: 1, max: 3 });
});

test("every string is counted, whichever type came first", () => {
  const { fields } = discoverFields([{ g: 1 }, { g: "a" }, { g: "b" }, { g: "a" }]);

  assert.deepEqual(fields[0].values, [
    { value: "a", count: 2 },
    { value: "b", count: 1 },
  ]);
});

test("termValue and setTerm read and write a control's terms", () => {
  const from = { field: "d", operator: ">=" };
  const to = { field: "d", operator: "<=" };
  const free = { field: "free", operator: "" };

  const q = setTerm(setTerm(setTerm("genre:Indie", from, "2026-12-01"), to, "2027-03-31"), free, true);

  assert.equal(q, "genre:Indie AND d:>=2026-12-01 AND d:<=2027-03-31 AND free:true");
  assert.equal(termValue(q, to), "2027-03-31");
  assert.equal(termValue(q, free), true);
  assert.equal(setTerm(q, from, ""), "genre:Indie AND d:<=2027-03-31 AND free:true", "an empty value clears the term");
  assert.equal(termValue("a OR free:true", free), null, "a term under OR is the reader's");
});

test("a date range from the controls skips the bad data and the gaps", () => {
  const q = setTerm(setTerm("", { field: "d", operator: ">=" }, "2027-01-01"), { field: "d", operator: "<=" }, "2027-03-31");

  const matched = compile(q)
    .filter(mostlyDates)
    .map((entry) => entry.d);

  assert.deepEqual(matched, ["2027-01-15", "2027-03", "2027-02-14"]);
});

test("controlsFor gives typed fields a control, pins some, and leaves out hidden, slider and text fields", () => {
  const { fields } = discoverFields([{ d: "2026-12-01", n: 3, b: true, s: "x", tags: ["a"], h: 1, slid: 2 }]);

  const controls = controlsFor(fields, { pinned: ["b"], hidden: ["h"], sliders: [{ field: "slid" }] });

  assert.deepEqual(
    controls.map((control) => [control.field, control.kind, control.pinned]),
    [
      ["d", "date", false],
      ["n", "number", false],
      ["b", "boolean", true],
    ],
  );
  assert.deepEqual(
    controls[0].terms.map((term) => term.operator),
    [">=", "<="],
  );
  assert.deepEqual(controls[2].terms, [{ field: "b", operator: "" }]);
});

test("the demo shows pinned controls, offers the rest, and restores one from a link", async () => {
  const { js } = await buildDemo();
  const boot = (search = "") => {
    const dom = new JSDOM('<div id="app"></div>', { url: `https://x.test/${search}`, runScripts: "outside-only" });
    dom.window.eval(js);
    return { win: dom.window, $: (s) => dom.window.document.querySelector(s), all: (s) => [...dom.window.document.querySelectorAll(s)] };
  };
  const change = (win, node, value) => {
    node.value = value;
    node.dispatchEvent(new win.Event("change", { bubbles: true }));
  };
  const shown = (all) => all("#controls [data-field]").map((input) => input.dataset.field);

  const games = boot();
  assert.deepEqual([...new Set(shown(games.all))], ["free"], "games pin free");
  change(games.win, games.$('#controls select[data-field="free"]'), "true");
  assert.equal(games.$("#q").value, "free:true");
  assert.equal(games.$("#count").textContent, "3 of 8");

  const books = boot();
  books
    .all(".tab")
    .find((tab) => tab.textContent === "Books")
    .click();
  assert.deepEqual([...new Set(shown(books.all))], ["finished"], "books pin finished");
  assert.deepEqual(
    books.all("#add-filter option").map((option) => option.value),
    ["", "read"],
  );
  change(books.win, books.$('#controls input[aria-label="finished from"]'), "2025-01-01");
  assert.equal(books.$("#q").value, "finished:>=2025-01-01");
  assert.equal(books.$("#count").textContent, "5 of 11", "someday and the gap never match");
  change(books.win, books.$("#add-filter"), "read");
  assert.deepEqual([...new Set(shown(books.all))], ["read", "finished"]);

  const linked = boot("?q=free%3Afalse");
  assert.equal(linked.$('#controls select[data-field="free"]').value, "false", "a link sets the control");
});
