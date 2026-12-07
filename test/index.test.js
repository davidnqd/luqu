import test from "node:test";
import assert from "node:assert/strict";
import * as luqu from "../src/index.js";

test("the public surface is what a site needs, and no more", () => {
  const expected = [
    "applyCompletion",
    "comparator",
    "compile",
    "completions",
    "controlsFor",
    "createCategories",
    "createSavedFilters",
    "discoverFields",
    "monthOf",
    "setSlider",
    "setTerm",
    "sliderStop",
    "termValue",
  ];

  const actual = Object.keys(luqu).sort();

  assert.deepEqual(actual, expected);
});
