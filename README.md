# query-facets

query-facets is a human-friendly, Lucene-style filtering library built on [liqe](https://github.com/gajus/liqe).

One query string, `q`, holds the whole filter. Readers can type it loosely or set it with facets, controls such as autocomplete, sliders and date pickers, and every control reads and writes that same string, including the sort, which rides in `q` as a `sort:` term. query-facets takes `q` as a string and knows nothing about URLs, so a site keeps it wherever it likes. There is no schema to declare: query-facets discovers the fields, their types and their values from the entries.

## Install

```sh
npm install query-facets
```

It needs Node 24 or later. In the browser, the floor is Chrome and Edge 136, Firefox 134 and Safari 18.2, set by `RegExp.escape` (used for wildcard queries).

## Use from a CDN

query-facets' source imports its dependencies by package name, so load jsDelivr's bundled ESM build (`/+esm`), not the files under `src/`:

```html
<script type="module">
  import { compile, comparator } from "https://cdn.jsdelivr.net/npm/query-facets@0.1.0/+esm";

  const compiled = compile("genre:indie sort:hypes-desc");
  const shown = compiled.filter(games).sort(comparator(compiled.sort.field, compiled.sort.direction));
</script>
```

## Example

```js
import { compile, comparator } from "query-facets";

const games = [
  { title: "Star Fortress", genre: "Strategy", hypes: 4, released: "2027-01-15", free: false },
  { title: "Quiet Farm", genre: "Indie", hypes: 1, released: "2026-12-20", free: true },
  { title: "Pixel Puzzle", genre: "Indie", hypes: 0, released: "TBA" },
];

const compiled = compile("genre:indie AND hypes>=1 sort:hypes-desc");
compiled.filter(games).sort(comparator(compiled.sort.field, compiled.sort.direction));
// [{ title: "Quiet Farm", ... }]
```

`compile(q)` returns `{ ok, query, hint, ast, sort, filter, test }`. `sort` is the sort the `sort:` term asks for, `{ field, direction }` or null; `filter(entries)` returns the matching entries in their original order and skips anything that is not an object; `test(entry)` checks one entry.

Entries are read as unchanging. The text bare words search is cached per entry object, so typing stays fast. To change an entry, replace the object, or pass a new `textOf` function, which starts a fresh cache.

## The query

The syntax is liqe's, which follows Lucene: `field:value`, `AND`, `OR`, `NOT` (upper case) or `-`, parentheses, quotes, comparisons (`hypes:>=1`), ranges (`hypes:[5 TO 20]`), `*` and `?` wildcards, and `/regex/`. query-facets changes what a query means in a few places so it matches what a reader expects:

- **Exact values in any case.** `genre:indie` matches `Indie`, but not `Indie RPG`. liqe on its own matches substrings, and quoted values case-sensitively.
- **Bare words are full-text search.** A word with no field must start a word of the entry's text, ignoring case and accents. A hyphenated word is one word (`sci-fi`, `co-op`), and other punctuation separates words.
- **Relative dates.** `released:<=60d` means "on or before 60 days from today", counted from the reader's local date when the query runs, so a saved or shared query never goes stale. Units are `d`, `w`, `m` and `y`.
- **Aliases.** `compile(q, { aliases: { "sci-fi": "science fiction" } })` lets a short word stand for a longer value.
- **Missing fields.** A term on a field an entry doesn't have is false, so its `NOT` is true. An empty value means unknown, never "no".
- **Casual forms.** `!` works as `NOT`, a comparison can drop the colon (`hypes>1`, `hypes>=1`), `genre=Indie` is an exact match, and a relative date can start with `+` (`+60d`).
- **Half-typed queries.** While a reader is typing `genre:indie AND (`, results stay live: query-facets repairs a trailing operator, an unclosed parenthesis or an unclosed quote, evaluates the repaired copy, and returns a `hint` (`{ message, at }`) saying what is unfinished.
- **The sort.** `sort:<field>` sorts ascending and `sort:<field>-desc` descending; `sort:<field>-asc` is accepted too. `sort` is a reserved field name, and a `sort:` term is never a filter: the query is evaluated as if it weren't there. It counts only where the whole query requires it (ANDed at the top level); anywhere else it is ignored and the hint says why. With several, the last one wins. A value that names no field (`sort:5`, `sort:hy*`, `sort:>hypes`) gives no sort and a hint; quote a field name with spaces (`sort:"release date-desc"`).

`compile` options: `aliases`, `today` (`YYYY-MM-DD`, the reader's local date by default) and `textOf` (an entry's text for bare words; every string value by default).

## Fields without a schema

`discoverFields(entries)` returns `{ fields, mixed }`. Each field has a `name`, a `type` (number, boolean, date, string or list of strings), its `values` with counts for autocomplete, and the `range` of a number or date field.

A field's type is the one at least 90% of its known values share. `null`, `""` and `[]` are unknown and not counted. The rest are reported as `outliers` with a count and examples, so `released: "TBA"` in a date field shows up as bad data without losing the field. A field with no type that 90% share is listed in `mixed`.

`controlsFor(fields, { pinned, hidden, sliders })` turns the discovered fields into controls:

- A date field gets a from-and-to pair (`released:>=2026-12-01`, `released:<=2027-03-31`).
- A number field gets a minimum and a maximum, bounded by its range.
- A boolean field gets any, yes or no (`free:true`).
- String and list fields are left to autocomplete.

`pinned` names the controls a page shows by default, `hidden` names fields that get none, and a field listed in `sliders` gets no second control.

## Controls are views of the query

Every control owns one or two terms in `q` and nothing else. It reads its value from `q` and writes it back there, so the query box always shows the whole filter and a link restores every control.

A control owns a term only when the whole query requires it: the term is ANDed at the top level, never inside an `OR` or a `NOT`. A term on the same field anywhere else belongs to the reader and is left alone.

```js
import { setTerm, termValue } from "query-facets";

const minHypes = { field: "hypes", operator: ">=" };
let q = "genre:indie";
q = setTerm(q, minHypes, 3); // "genre:indie AND hypes:>=3"
termValue(q, minHypes); // 3
q = setTerm(q, minHypes, null); // "genre:indie"
```

A slider is a term with named stops:

```js
const hypes = {
  field: "hypes",
  operator: ">=",
  stops: [
    { label: "Any", value: null },
    { label: "Followed", value: 1 },
    { label: "Popular", value: 3 },
  ],
};
```

`sliderStop(q, hypes)` returns the stop `q` is on, and `setSlider(q, hypes, stop)` writes it.

## API

| Export                                        | What it does                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `compile(q, options)`                         | Parses and rewrites `q`; returns `{ ok, query, hint, ast, sort, filter, test }`.                            |
| `comparator(field, direction)`                | A sort comparator: numbers as numbers, the rest as text, missing values last in both directions.            |
| `discoverFields(entries, { dominance })`      | The fields of `entries`, with types, values, ranges and outliers; `mixed` for fields with no dominant type. |
| `createCategories(list)`                      | Categories as named queries with optional parents: `get(slug)` and `entriesFor(slug, entries, options)`.    |
| `completions(text, caret, fields, { limit })` | Autocomplete at the caret: `{ fragment, items }`, ranked by match-sorter.                                   |
| `applyCompletion(text, fragment, item)`       | The text and caret after choosing an item: `{ text, caret }`.                                               |
| `sliderStop(q, slider)`                       | The stop `q` puts a slider on, or null.                                                                     |
| `setSlider(q, slider, stop)`                  | `q` with the slider's term set to a stop, or removed for a stop with no value.                              |
| `termValue(q, term)`                          | The value of the term `{ field, operator }` owns in `q`, or null.                                           |
| `setTerm(q, term, value)`                     | `q` with the term set to `value`, or removed when `value` is null or `""`.                                  |
| `controlsFor(fields, options)`                | Date, number and boolean controls for the discovered fields.                                                |
| `createSavedFilters(window, { key, max })`    | Saved filters (a name and `q`) in `localStorage`: `read`, `save` and `remove`.                              |
| `monthOf(value)`                              | A stored date's month as `YYYY-MM`, or null for a year-only, missing or non-date value.                     |

Categories are named queries (`category:games`, or a parent plus `free_storage_gb:>0`). A page shows a category's entries and the reader's `q` narrows them; the category's own terms never appear in `q`.

## Demo

The live demo is at [davidnqd.github.io/query-facets](https://davidnqd.github.io/query-facets/).

The demo has two categories with unrelated fields (games and books) and shows every control writing the one query.

```sh
npm install
npm run demo
npx serve demo
```

`npm run demo` writes `demo/bundle.js`; any static file server works in place of `serve`.

## Development

```sh
npm test
```

## License

MIT. Third-party notices for the runtime dependencies (liqe and moo are BSD-3-Clause; the rest are MIT or CC0) are in [LICENSES](LICENSES).
