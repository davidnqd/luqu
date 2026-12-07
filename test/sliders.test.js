import test from "node:test";
import assert from "node:assert/strict";
import { setSlider, sliderStop } from "../src/sliders.js";
import { termText } from "../src/terms.js";

const hypes = {
  field: "hypes",
  operator: ">=",
  stops: [
    { label: "Any", value: null },
    { label: "Followed", value: 1 },
    { label: "Popular", value: 3 },
  ],
};
const date = {
  field: "date",
  operator: "<=",
  stops: [
    { label: "60 days", value: "+60d" },
    { label: "All", value: null },
  ],
};

test("termText spells the term a slider owns", () => {
  assert.equal(termText(hypes, 1), "hypes:>=1");
  assert.equal(termText(date, "+60d"), "date:<=+60d");
});

test("sliderStop finds the stop q is on", () => {
  assert.equal(sliderStop("genre:Indie AND hypes:>=1", hypes).label, "Followed");
  assert.equal(sliderStop("hypes:>=3", hypes).label, "Popular");
  assert.equal(sliderStop("genre:Indie", hypes), null);
  assert.equal(sliderStop("hypes:>=99", hypes), null);
  // The valueless stop is the absence of the term, never the stop q is on.
  assert.equal(sliderStop("hypes:null", hypes), null);
});

test("setSlider adds, replaces and removes its term", () => {
  assert.equal(setSlider("genre:Indie", hypes, hypes.stops[2]), "genre:Indie AND hypes:>=3");
  assert.equal(setSlider("genre:Indie AND hypes:>=1", hypes, hypes.stops[2]), "genre:Indie AND hypes:>=3");
  assert.equal(setSlider("genre:Indie AND hypes:>=1", hypes, hypes.stops[0]), "genre:Indie");
  assert.equal(setSlider("", hypes, hypes.stops[1]), "hypes:>=1");
});

test("setSlider wraps a top-level OR", () => {
  assert.equal(setSlider("genre:Indie OR genre:Art", hypes, hypes.stops[1]), "(genre:Indie OR genre:Art) AND hypes:>=1");
});

test("setSlider repairs a half-typed query first", () => {
  assert.equal(setSlider("genre:Indie AND", hypes, hypes.stops[1]), "genre:Indie AND hypes:>=1");
});

test("setSlider keeps a tidy query when it removes its term", () => {
  assert.equal(setSlider("hypes:>=1 AND genre:Indie", hypes, hypes.stops[0]), "genre:Indie");
  assert.equal(setSlider("genre:Indie AND hypes:>=1 AND free:true", hypes, hypes.stops[0]), "genre:Indie AND free:true");
});

test("the date slider reads and writes the relative form", () => {
  const q = setSlider("", date, date.stops[0]);
  assert.equal(q, "date:<=+60d");
  assert.equal(sliderStop("date:<=60d", date).label, "60 days");
  assert.equal(sliderStop(q, date).label, "60 days");
});

test("clearing sliders takes only their terms out of q", () => {
  const any = (slider) => slider.stops.find((stop) => stop.value === null);

  const one = setSlider("genre:Indie AND hypes:>=1", hypes, any(hypes));
  const both = setSlider(setSlider("hypes:>=1 AND date:<=+60d", hypes, any(hypes)), date, any(date));

  assert.equal(one, "genre:Indie");
  assert.equal(both, "");
});
