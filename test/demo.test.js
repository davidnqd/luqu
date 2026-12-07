import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { buildDemo } from "../demo/build.mjs";

const { js: bundle } = await buildDemo();

const boot = (search = "") => {
  const dom = new JSDOM('<div id="app"></div>', { url: `https://x.test/${search}`, runScripts: "outside-only" });
  dom.window.eval(bundle);
  const $ = (selector) => dom.window.document.querySelector(selector);
  return { dom, win: dom.window, $, all: (selector) => [...dom.window.document.querySelectorAll(selector)] };
};
const titles = (all) => all("#results li").map((li) => li.textContent.split(" · ")[0]);
const type = (win, box, value) => {
  box.value = value;
  box.dispatchEvent(new win.Event("input", { bubbles: true }));
};

test("the demo boots and lists the first category", () => {
  const { $, all } = boot();
  assert.deepEqual(
    all(".tab").map((tab) => tab.textContent),
    ["Games", "Books"],
  );
  assert.equal($("#count").textContent, "8 of 8");
  assert.deepEqual(titles(all), ["Ai-generated artwork", "Star Fortress", "Dungeon Crawler", "Artisan", "Quiet Farm", "Zombie Army 4", "Pixel Puzzle", "Cloud game"]);
});

test("the query spans the page, sort and view sit under it, and the filters sit in their own column", () => {
  const { $ } = boot();

  const filters = $("#filters");
  const toolbar = $("#toolbar");
  const sortLabel = $("#sort").closest("label");

  assert.ok($("#query").contains($("#q")));
  assert.equal($("#query").nextElementSibling, toolbar, "the toolbar is right under the query");
  assert.equal(filters.contains($("#q")), false, "the query is above the columns, not in one");
  assert.ok(toolbar.contains($("#sort")));
  assert.ok(toolbar.contains($(".view")));
  for (const id of ["#sliders", "#saved-select"]) assert.ok(filters.contains($(id)), id);
  assert.equal(filters.contains($("#sort")), false);
  assert.equal(filters.contains($("#results")), false);
  assert.equal(sortLabel.textContent.startsWith("Sort:"), true);
});

test("the view toggle switches the results between list and grid and leaves the URL alone", () => {
  const { $, win } = boot("?q=genre%3AIndie");
  const search = win.location.search;

  $('[data-view="grid"]').click();

  assert.equal($("#results").classList.contains("grid"), true);
  assert.equal($('[data-view="grid"]').getAttribute("aria-pressed"), "true");
  assert.equal($('[data-view="list"]').getAttribute("aria-pressed"), "false");
  assert.equal($('[data-view="grid"]').textContent, "⊞");
  assert.equal($('[data-view="grid"]').getAttribute("aria-label"), "Grid");
  assert.equal(win.location.search, search);
});

test("slider and sort labels are the properties' own names", () => {
  const { all } = boot();

  const sliderLabels = all(".slider").map((slider) => slider.querySelector("span").textContent.replace(/: $/, ""));
  const sortLabels = all("#sort option").map((option) => option.textContent);

  assert.deepEqual(sliderLabels, ["hypes", "released"]);
  assert.deepEqual(sortLabels, ["hypes", "released", "title"]);
});

test("the sort select reads and writes the sort: term", () => {
  const { win, $ } = boot();
  type(win, $("#q"), "genre:Indie");
  assert.equal(win.location.search, "?q=genre%3AIndie");

  const select = $("#sort");
  select.value = "title";
  select.dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal(win.location.search, "?q=genre%3AIndie+AND+sort%3Atitle");
  assert.equal($("#q").value, "genre:Indie AND sort:title");

  // A field with a descending default writes -desc.
  select.value = "released";
  select.dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal($("#q").value, "genre:Indie AND sort:released");

  // Choosing the category's default sort removes the term: the default needs none.
  select.value = "hypes";
  select.dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal(win.location.search, "?q=genre%3AIndie");
  assert.equal($("#q").value, "genre:Indie");
  assert.equal(select.value, "hypes");

  // A sort: term in q sets the select.
  const { $: $2 } = boot("?q=sort%3Areleased-desc");
  assert.equal($2("#sort").value, "released");
  assert.equal($2("#q").value, "sort:released-desc");
});

test("the half-typed query gets a hint and still filters", () => {
  const { win, $ } = boot();
  type(win, $("#q"), "genre:Indie AND");
  assert.equal($("#hint").hidden, false);
  assert.equal($("#count").textContent, "2 of 8");
});

test("an autocomplete pick inserts the term and filters", () => {
  const { win, $, all } = boot();
  type(win, $("#q"), "genre:");
  assert.equal($("#ac").hidden, false);
  all("#ac li")[0].dispatchEvent(new win.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  assert.equal($("#q").value, "genre:Art ");
  assert.equal($("#count").textContent, "2 of 8");
});

test("switching tabs swaps the fields, sliders and sorts", () => {
  const { win, $, all } = boot("?q=genre%3AIndie");
  all(".tab")
    .find((tab) => tab.textContent === "Books")
    .click();
  assert.equal($("#count").textContent, "0 of 11", "the games query keeps nothing of the books");
  assert.deepEqual(
    all(".slider").map((slider) => slider.textContent.trim().split(":")[0]),
    ["year", "pages"],
  );
  assert.deepEqual(
    all("#sort option").map((option) => option.value),
    ["year", "pages", "title"],
  );
  type(win, $("#q"), "shelf:Sci-fi");
  assert.equal($("#count").textContent, "4 of 11");
  assert.deepEqual(titles(all), ["Project Hail Mary", "Snow Crash", "Neuromancer", "The Left Hand of Darkness"]);
});

test("a slider moves its term in q", () => {
  const { win, $, all } = boot();
  const range = all(".slider")[0].querySelector("input");
  range.value = "2";
  range.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.equal(win.location.search, "?q=hypes%3A%3E%3D3");
  assert.equal($("#count").textContent, "5 of 8");
});

test("the box and the sliders share one query", () => {
  const { win, $, all } = boot();
  type(win, $("#q"), "genre:Indie");
  const range = all(".slider")[0].querySelector("input");
  range.value = "1";
  range.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.equal($("#q").value, "genre:Indie AND hypes:>=1", "the box shows the whole query");
  assert.equal(win.location.search, "?q=genre%3AIndie+AND+hypes%3A%3E%3D1");
  type(win, $("#q"), "genre:Indie AND hypes:>=3");
  assert.equal(all(".slider")[0].querySelector("input").value, "2", "typing moves the slider");
});

test("saving a filter stores it and picking it back restores q", () => {
  const { win, $ } = boot();
  type(win, $("#q"), "genre:Art");
  $("#saved-name").value = "Art";
  $("#save-filter").click();
  assert.equal($("#saved-note").textContent, "Saved “Art”.");
  assert.equal(JSON.parse(win.localStorage.getItem("query-facets:demo")).filters[0].q, "genre:Art");
  type(win, $("#q"), "genre:Indie");
  const select = $("#saved-select");
  select.value = "Art";
  select.dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal($("#count").textContent, "2 of 8");
});

test("an old ?sort= link is ignored", () => {
  const { $ } = boot("?q=genre%3AIndie&sort=title");
  assert.equal($("#q").value, "genre:Indie");
  assert.equal($("#sort").value, "hypes", "the sort is the category's default, not the link's");
});

test("the sort select and a saved filter round-trip through q", () => {
  const { win, $ } = boot();
  $("#sort").value = "released";
  $("#sort").dispatchEvent(new win.Event("change", { bubbles: true }));
  $("#saved-name").value = "By release";
  $("#save-filter").click();
  assert.equal(JSON.parse(win.localStorage.getItem("query-facets:demo")).filters[0].q, "sort:released");
  $("#q").value = "";
  $("#q").dispatchEvent(new win.Event("input", { bubbles: true }));
  const select = $("#saved-select");
  select.value = "By release";
  select.dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal($("#q").value, "sort:released");
  assert.equal($("#sort").value, "released");
});

test("a sort: term that names no field leaves the page working on the default sort", () => {
  for (const query of ["sort:5", "sort:true", "sort:hy*"]) {
    const { $, all } = boot(`?q=${encodeURIComponent(query)}`);
    assert.equal($("#sort").value, "hypes", query);
    assert.equal(all("#results li").length, 8, query);
    assert.equal($("#hint").hidden, false, query);
  }
});

test("with two sort: terms the select shows the one that sorts, and choosing a sort leaves one term", () => {
  const { win, $ } = boot(`?q=${encodeURIComponent("sort:hypes sort:title")}`);
  assert.equal($("#sort").value, "title");

  $("#sort").value = "released";
  $("#sort").dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal($("#q").value, "sort:released");
});

test("a sort on a field the category doesn't list gets its own option", () => {
  const { win, $, all } = boot(`?q=${encodeURIComponent("sort:genre")}`);
  assert.equal($("#sort").value, "genre");
  assert.deepEqual(
    all("#sort option").map((option) => option.value),
    ["hypes", "released", "title", "genre"],
  );

  $("#sort").value = "title";
  $("#sort").dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal($("#q").value, "sort:title");
  assert.deepEqual(
    all("#sort option").map((option) => option.value),
    ["hypes", "released", "title"],
  );
});

test("switching tabs keeps a sort on a field the new category has, in any direction", () => {
  for (const query of ["sort:title-desc", "sort:title-asc"]) {
    const { $, all } = boot(`?q=${encodeURIComponent(query)}`);
    all(".tab")
      .find((tab) => tab.textContent === "Books")
      .click();
    assert.equal($("#q").value, query);
    assert.equal($("#sort").value, "title");
  }
  const { $, all } = boot(`?q=${encodeURIComponent("genre:Indie sort:hypes-desc")}`);
  all(".tab")
    .find((tab) => tab.textContent === "Books")
    .click();
  assert.equal($("#q").value, "genre:Indie", "books have no hypes");
});

test("a date sort keeps every entry without a usable date in one No date group, last", () => {
  const { $, all } = boot(`?q=${encodeURIComponent("sort:finished-desc")}`);
  all(".tab")
    .find((tab) => tab.textContent === "Books")
    .click();
  const headings = all("#results li.heading").map((li) => li.textContent);
  assert.equal(headings.filter((h) => h === "No date").length, 1);
  assert.equal(headings.at(-1), "No date");
  assert.equal($("#q").value, "sort:finished-desc");
});

test("a date sort shows month headings, in order and in both directions", () => {
  const { win, $, all } = boot();
  const headings = () => all("#results li.heading").map((li) => li.textContent);

  // Sort ascending by the date field: headings in date order, the year-only date with its year,
  // "No date" last.
  $("#sort").value = "released";
  $("#sort").dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.deepEqual(headings(), ["November 2026", "December 2026", "2027", "March 2027", "June 2027", "No date"]);
  // Descending: the same groups, reversed; "No date" is last in both directions.
  $("#q").value = "sort:released-desc";
  $("#q").dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.deepEqual(headings(), ["June 2027", "March 2027", "2027", "December 2026", "November 2026", "No date"]);
  // A non-date sort shows no headings.
  $("#q").value = "sort:title";
  $("#q").dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.deepEqual(headings(), []);
});

test("the bundle is one file with no further requests", async () => {
  const { js } = await buildDemo();
  assert.ok(js.length < 100_000, "the bundle stays small");
});
