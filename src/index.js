// luqu: one-query filtering with liqe. A single Lucene-style query, q, filters a set of entries;
// every control (autocomplete, sliders, categories, saved filters) reads and writes that one
// query. luqu takes q as a string and knows nothing of URLs: the sort rides in the query as a
// `sort:` term. There is no universal schema: luqu discovers the fields, their types and values
// from the entries.

export { compile } from "./query.js";
export { comparator } from "./sort.js";
export { discoverFields } from "./discover.js";
export { createCategories } from "./categories.js";
export { completions, applyCompletion } from "./autocomplete.js";
export { sliderStop, setSlider } from "./sliders.js";
export { termValue, setTerm } from "./terms.js";
export { controlsFor } from "./controls.js";
export { createSavedFilters } from "./saved-filters.js";
export { monthOf } from "./dates.js";
