// Type smoke test: import query-facets as a site would and call the exports, checked by `tsc --noEmit`.
// It is never run; it only proves the emitted declarations are usable.
import { compile, discoverFields, controlsFor, setTerm, monthOf, createSavedFilters } from "query-facets";

const entries = [
  { title: "Dune", hypes: 120, released: "2027-03-31", genre: "Sci-Fi" },
  { title: "Hyperion", hypes: 80, released: "2028-05-15", genre: "Space" },
];

const compiled = compile("genre:Sci-Fi hypes:>50 sort:released-desc", { today: "2026-12-06" });
const matching = compiled.filter(entries);
const one = compiled.test(entries[0]);
const sort = compiled.sort;

const discovery = discoverFields(entries, { dominance: 0.9 });
const controls = controlsFor(discovery.fields, { pinned: ["title"] });

const q = setTerm("genre:Sci-Fi", { field: "hypes", operator: ">=" }, 100);
const month = monthOf("2027-03-31");

const saved = createSavedFilters({} as any);

export const smoke = { matching, one, sort, controls, q, month, saved };