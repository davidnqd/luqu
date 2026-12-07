// The demo page: two categories of unrelated fields, every control a view of one query. Plain DOM,
// no framework. startDemo(win) builds the page into #app and returns a small handle; the jsdom test
// drives it through the same events a browser would.

import {
  applyCompletion,
  comparator,
  completions,
  compile,
  controlsFor,
  createCategories,
  createSavedFilters,
  discoverFields,
  monthOf,
  setSlider,
  setTerm,
  sliderStop,
  termValue,
} from "../src/index.js";
import { CATEGORIES, ENTRIES } from "./data.js";

const el = (doc, tag, attrs = {}, ...children) => {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (name === "class") node.className = value;
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value);
  }
  for (const child of children) node.append(child);
  return node;
};

export function startDemo(win) {
  const doc = win.document;
  const root = doc.getElementById("app");
  if (!root) return null;

  const categories = createCategories(CATEGORIES);
  const saved = createSavedFilters(win, { key: "query-facets:demo" });
  const bySlug = new Map(CATEGORIES.map((category) => [category.slug, category]));

  // Fields are discovered per category, from its own entries: no schema, the entries are the source.
  const fieldsBySlug = new Map();
  for (const category of CATEGORIES) {
    fieldsBySlug.set(category.slug, discoverFields(ENTRIES.filter((e) => e.category === category.slug)).fields);
  }
  // The field names whose discovered type is date, per category: a date sort gets month headings.
  const dateFieldsBySlug = new Map();
  for (const [slug, fields] of fieldsBySlug) dateFieldsBySlug.set(slug, new Set(fields.filter((f) => f.type === "date").map((f) => f.name)));

  let slug = CATEGORIES[0].slug;
  // The page keeps q in its URL; the sort rides in q as a `sort:` term, and an old ?sort= link is
  // ignored. query-facets itself only takes the one string.
  const params = new URLSearchParams(win.location.search);
  let q = (params.get("q") ?? "").trim();

  const config = () => bySlug.get(slug);
  const fields = () => fieldsBySlug.get(slug);
  const options = () => ({ aliases: config().aliases ?? null });

  // --- the box and its autocomplete -----------------------------------------------------------
  const box = el(doc, "input", { id: "q", type: "text", placeholder: "Filter, e.g. genre:Indie AND hypes:>=1", autocomplete: "off" });
  const listBox = el(doc, "ul", { id: "ac", class: "ac", hidden: "hidden" });
  const hint = el(doc, "div", { id: "hint", class: "hint", hidden: "hidden" });
  let acItems = [];
  let acFragment = null;

  const closeAc = () => {
    acItems = [];
    acFragment = null;
    listBox.hidden = true;
    listBox.replaceChildren();
  };

  const showAc = () => {
    const caret = box.selectionStart ?? box.value.length;
    const { fragment, items } = completions(box.value, caret, fields());
    acFragment = fragment;
    acItems = items;
    if (!items.length) return closeAc();
    listBox.replaceChildren(
      ...items.map((item, i) =>
        el(
          doc,
          "li",
          {
            onmousedown: (event) => {
              event.preventDefault();
              pick(i);
            },
          },
          item.label,
        ),
      ),
    );
    listBox.hidden = false;
  };

  const pick = (i) => {
    const item = acItems[i];
    if (!item) return;
    const out = applyCompletion(box.value, acFragment, item);
    box.value = out.text;
    box.setSelectionRange(out.caret, out.caret);
    closeAc();
    setQuery(out.text, { fromBox: true });
  };

  box.addEventListener("input", () => {
    showAc();
    // The box shows all of q; the sliders follow whatever it says.
    setQuery(box.value, { fromBox: true });
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && acItems.length) {
      event.preventDefault();
      pick(0);
    } else if (event.key === "Escape") closeAc();
  });
  box.addEventListener("blur", () => win.setTimeout(closeAc, 120));

  // --- the sliders ----------------------------------------------------------------------------
  const sliderBox = el(doc, "div", { id: "sliders", class: "sliders" });

  const activeIndex = (slider) => {
    const stop = sliderStop(q, slider);
    if (stop) return slider.stops.indexOf(stop);
    const any = slider.stops.findIndex((s) => s.value === null || s.value === undefined);
    return any < 0 ? 0 : any;
  };

  const buildSliders = () => {
    sliderBox.replaceChildren(
      ...config().sliders.map((slider) => {
        const range = el(doc, "input", { type: "range", min: "0", max: String(slider.stops.length - 1), step: "1", value: String(activeIndex(slider)) });
        range.addEventListener("input", () => setQuery(setSlider(q, slider, slider.stops[Number(range.value)])));
        return el(doc, "label", { class: "slider" }, el(doc, "span", {}, `${slider.field}: `), range, el(doc, "output", {}, slider.stops[activeIndex(slider)]?.label ?? ""));
      }),
    );
  };

  const syncSliders = () => {
    const labels = [...sliderBox.querySelectorAll(".slider")];
    config().sliders.forEach((slider, i) => {
      const index = activeIndex(slider);
      const range = labels[i]?.querySelector("input");
      const out = labels[i]?.querySelector("output");
      if (range) range.value = String(index);
      if (out) out.value = slider.stops[index]?.label ?? "";
    });
  };

  // --- controls from the data -----------------------------------------------------------------
  // Every typed date, number or boolean field without a slider gets a control from its type. The
  // category's pinned ones show by default; the rest wait under "Add filter", and any whose term
  // is already in q shows too, so a link restores it.
  const controlBox = el(doc, "div", { id: "controls", class: "controls" });
  const addSelect = el(doc, "select", { id: "add-filter", "aria-label": "Add filter" });
  let added = new Set();
  let bound = [];
  let shownKey = null;

  const controls = () => controlsFor(fields(), { pinned: config().pinned ?? [], sliders: config().sliders });
  const inQuery = (control) => control.terms.some((term) => termValue(q, term) !== null);
  const visible = (control) => control.pinned || added.has(control.field) || inQuery(control);

  /** A term's value as its input shows it: a date input takes only a whole day. */
  const shownValue = (term, kind) => {
    const value = termValue(q, term);
    if (value === null) return "";
    if (kind === "date") return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value) : "";
    return String(value);
  };

  /** The value an input writes into q: empty clears the term. */
  const written = (input, kind) => {
    if (input.value === "") return null;
    if (kind === "number") return Number(input.value);
    if (kind === "boolean") return input.value === "true";
    return input.value;
  };

  const boundInput = (control, term, attrs) => {
    const tag = control.kind === "boolean" ? "select" : "input";
    const input = el(doc, tag, { "data-field": control.field, ...attrs });
    if (control.kind === "boolean") {
      input.append(el(doc, "option", { value: "" }, "any"), el(doc, "option", { value: "true" }, "yes"), el(doc, "option", { value: "false" }, "no"));
    }
    input.addEventListener("change", () => setQuery(setTerm(q, term, written(input, control.kind))));
    bound.push({ input, term, kind: control.kind });
    return input;
  };

  const buildControls = (list) => {
    bound = [];
    controlBox.replaceChildren(
      ...list.map((control) => {
        const label = el(doc, "span", {}, `${control.field}: `);
        if (control.kind === "boolean") return el(doc, "label", { class: "control" }, label, boundInput(control, control.terms[0], {}));
        const type = control.kind === "date" ? "date" : "number";
        const [min, max] = control.terms.map((term) =>
          boundInput(control, term, {
            type,
            "aria-label": `${control.field} ${term.bound === "min" ? "from" : "to"}`,
            placeholder: String(control.range?.[term.bound] ?? ""),
          }),
        );
        return el(doc, "div", { class: "control" }, label, min, el(doc, "span", {}, " to "), max);
      }),
    );
    const rest = controls().filter((control) => !visible(control));
    addSelect.replaceChildren(el(doc, "option", { value: "" }, "Add filter…"), ...rest.map((control) => el(doc, "option", { value: control.field }, control.field)));
    addSelect.hidden = rest.length === 0;
  };

  const syncControls = () => {
    const list = controls().filter(visible);
    const key = `${slug}#${list.map((control) => control.field).join("|")}`;
    if (key !== shownKey) {
      shownKey = key;
      buildControls(list);
    }
    for (const { input, term, kind } of bound) {
      if (input !== doc.activeElement) input.value = shownValue(term, kind);
    }
  };

  addSelect.addEventListener("change", () => {
    if (addSelect.value) added.add(addSelect.value);
    syncControls();
  });

  // --- sort -----------------------------------------------------------------------------------
  const sortSelect = el(doc, "select", { id: "sort" });
  const sortField = el(doc, "label", { class: "field" }, el(doc, "span", {}, "Sort: "), sortSelect);
  // The sort select is a view of q, like the sliders: the option's value is the field name, and
  // choosing one writes a `sort:` term with the field's default direction.
  const SORT_TERM = { field: "sort", operator: "" };
  /** q without its sort: terms, so the one written next is the only one. */
  const withoutSort = (text) => {
    for (let next = setTerm(text, SORT_TERM, null); next !== text; next = setTerm(text, SORT_TERM, null)) text = next;
    return text;
  };
  const buildSort = () => {
    sortSelect.replaceChildren(...config().sorts.map((s) => el(doc, "option", { value: s.value }, s.value)));
  };
  // The select shows the sort compile reads from q (the category's default with none). A field the
  // category doesn't list gets an option of its own while q sorts by it.
  const syncSort = (sort) => {
    const field = sort?.field ?? config().defaultSort;
    for (const option of [...sortSelect.options]) if (option.hasAttribute("data-extra") && option.value !== field) option.remove();
    if (![...sortSelect.options].some((option) => option.value === field)) {
      sortSelect.append(el(doc, "option", { value: field, "data-extra": "" }, field));
    }
    for (const option of sortSelect.options) option.selected = option.value === field;
  };
  sortSelect.addEventListener("change", () => {
    const field = sortSelect.value;
    const s = config().sorts.find((s) => s.value === field);
    // The default sort writes no term.
    const value = field === config().defaultSort ? null : s?.dir === "desc" ? `${field}-desc` : field;
    setQuery(setTerm(withoutSort(q), SORT_TERM, value));
  });

  // --- saved filters --------------------------------------------------------------------------
  const savedSelect = el(doc, "select", { id: "saved-select", "aria-label": "Saved filters" });
  const savedName = el(doc, "input", { id: "saved-name", type: "text", placeholder: "Name this filter" });
  const saveButton = el(doc, "button", { id: "save-filter", type: "button" }, "Save");
  const deleteButton = el(doc, "button", { id: "delete-filter", type: "button" }, "Delete");
  const savedNote = el(doc, "div", { id: "saved-note", class: "hint", hidden: "hidden" });

  const refreshSaved = () => {
    savedSelect.replaceChildren(el(doc, "option", { value: "" }, "Saved filters…"));
    for (const entry of saved.read()) savedSelect.append(el(doc, "option", { value: entry.name }, entry.name));
  };
  savedSelect.addEventListener("change", () => {
    const entry = saved.read().find((f) => f.name === savedSelect.value);
    if (!entry) return;
    q = entry.q;
    box.value = q;
    render();
  });
  saveButton.addEventListener("click", () => {
    const result = saved.save(savedName.value, { q });
    savedNote.hidden = false;
    savedNote.textContent = result.ok ? `Saved “${result.name}”.` : result.error;
    if (result.ok) {
      savedName.value = "";
      refreshSaved();
    }
  });
  deleteButton.addEventListener("click", () => {
    const result = saved.remove(savedSelect.value);
    savedNote.hidden = false;
    savedNote.textContent = result.ok ? "Deleted." : result.error;
    refreshSaved();
  });

  // --- the tabs -------------------------------------------------------------------------------
  const tabs = el(doc, "div", { id: "tabs", class: "tabs" });
  const buildTabs = () => {
    tabs.replaceChildren(
      ...CATEGORIES.map((category) =>
        el(
          doc,
          "button",
          {
            class: category.slug === slug ? "tab on" : "tab",
            onclick: () => {
              if (category.slug === slug) return;
              slug = category.slug;
              // A sort that names no field of the new category is dropped, q keeping the rest.
              const field = compile(q, options()).sort?.field;
              if (field && !config().sorts.some((s) => s.value === field) && !fields().some((f) => f.name === field)) {
                q = withoutSort(q);
                box.value = q;
              }
              added = new Set();
              buildTabs();
              buildSliders();
              buildSort();
              render();
            },
          },
          category.title,
        ),
      ),
    );
  };

  // --- results, count and timing --------------------------------------------------------------
  const countEl = el(doc, "div", { id: "count", class: "count" });
  const timingEl = el(doc, "span", { id: "timing", class: "timing" });
  const listEl = el(doc, "ul", { id: "results", class: "results" });
  const now = () => (win.performance?.now ? win.performance.now() : Date.now());

  const render = () => {
    const started = now();
    const scoped = categories.entriesFor(slug, ENTRIES, options()).entries;
    const compiled = compile(q, options());
    const matched = compiled.filter(scoped);
    // The sort is a `sort:` term in q; with none, the category's default sort, and nothing written
    // into q.
    const sort = compiled.sort ?? { field: config().defaultSort, direction: config().sorts.find((s) => s.value === config().defaultSort)?.dir ?? "asc" };
    const isDateSort = dateFieldsBySlug.get(slug)?.has(sort.field);
    const byField = comparator(sort.field, sort.direction);
    // A date sort keeps every entry without a usable date in one `No date` group, last.
    const undated = (entry) => (heading(entry[sort.field]) === NO_DATE ? 1 : 0);
    const sorted = [...matched].sort(isDateSort ? (a, b) => undated(a) - undated(b) || byField(a, b) : byField);
    const ms = now() - started;

    hint.hidden = !compiled.hint;
    if (compiled.hint) hint.textContent = compiled.hint.message;
    countEl.textContent = `${sorted.length} of ${scoped.length}`;
    // A date sort gets month headings: one before each run of entries with the same group.
    const items = [];
    let last = undefined;
    for (const entry of sorted) {
      const group = isDateSort ? heading(entry[sort.field]) : null;
      if (isDateSort && group !== last) {
        items.push(el(doc, "li", { class: "heading" }, group));
        last = group;
      }
      items.push(el(doc, "li", {}, summary(entry)));
    }
    listEl.replaceChildren(...items);
    syncSliders();
    syncControls();
    syncSort(compiled.sort);
    const query = new URLSearchParams({ q }).toString();
    win.history.replaceState(null, "", `${win.location.pathname}${query ? `?${query}` : ""}`);
    timingEl.textContent = `${ms.toFixed(1)} ms`;
  };

  const setQuery = (next, { fromBox = false } = {}) => {
    q = next.trim();
    if (!fromBox) box.value = q;
    render();
  };

  buildTabs();
  buildSliders();
  buildSort();
  refreshSaved();
  box.value = q;
  // The query takes the full width; below it the search filters sit on the left and the results on
  // the right, in one column on a narrow screen.
  const queryRow = el(doc, "div", { id: "query", class: "query" }, box, listBox, hint);
  // Sort and view sit under the query on the right. The view is presentation only, so it stays
  // out of the URL, which keeps just q: the sort rides in q as a `sort:` term.
  const views = { list: ["≡", "List"], grid: ["⊞", "Grid"] };
  const viewButtons = Object.entries(views).map(([name, [icon, label]]) => {
    const button = el(doc, "button", { type: "button", class: "view", "data-view": name, "aria-label": label, title: label, "aria-pressed": String(name === "list") }, icon);
    button.addEventListener("click", () => {
      for (const other of viewButtons) other.setAttribute("aria-pressed", String(other === button));
      listEl.classList.toggle("grid", name === "grid");
    });
    return button;
  });
  const toolbar = el(doc, "div", { id: "toolbar", class: "toolbar" }, sortField, el(doc, "div", { class: "views", role: "group", "aria-label": "View" }, ...viewButtons));
  const savedGroup = el(doc, "div", { class: "saved" }, savedSelect, savedName, saveButton, deleteButton, savedNote);
  const filters = el(doc, "aside", { id: "filters", class: "filters" }, sliderBox, controlBox, addSelect, savedGroup);
  const resultsPane = el(doc, "section", { class: "results-pane" }, countEl, timingEl, listEl);
  root.append(tabs, queryRow, toolbar, el(doc, "div", { class: "layout" }, filters, resultsPane));
  render();

  return {
    get slug() {
      return slug;
    },
    get q() {
      return q;
    },
    box,
  };
}

/** One line per result: the title, then its non-empty scalar fields. */
function summary(entry) {
  const parts = [entry.title];
  for (const [name, value] of Object.entries(entry)) {
    if (name === "category" || name === "title" || value === null || value === undefined || value === "") continue;
    parts.push(`${name}: ${Array.isArray(value) ? value.join(", ") : value}`);
  }
  return parts.join(" · ");
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const NO_DATE = "No date";

/** A date value's heading: the month for a month or full date, the year for a year-only date, and
 *  `No date` for anything else, missing or not a date. The render puts `No date` last in both
 *  directions. */
function heading(value) {
  const month = monthOf(value);
  if (month) return `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
  if (typeof value === "string" && /^\d{4}$/.test(value)) return value;
  return NO_DATE;
}
