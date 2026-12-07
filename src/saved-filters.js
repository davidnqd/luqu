// Saved filters: a name plus q, kept in the browser's localStorage. The sort rides in the query as
// a `sort:` term, so a saved filter is a view of the URL: loading one is reading a link.
// Everything read back is checked: the storage can be empty, full, switched off or hold anything.
// Grows out of releasing.games' saved filters.

export const MAX_SAVED = 20;
export const MAX_NAME = 40;
export const MAX_QUERY = 2000;

/** A name as it is stored: trimmed, spaces collapsed, at most MAX_NAME characters. */
export const cleanName = (name) =>
  String(name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME);

/**
 * A saved filter: a name plus the query it stores. The sort, when there is one, is a `sort:` term
 * in the query.
 *
 * @typedef {object} SavedFilter
 * @property {string} name - the filter's name, as stored.
 * @property {string} q - the query it stores.
 */

/**
 * The result of saving or removing a filter: `ok` with the name and whether it replaced an
 * existing one, or `ok: false` with the error that stopped it.
 *
 * @typedef {object} FilterResult
 * @property {boolean} ok - whether the save or remove worked.
 * @property {string} [name] - the filter's name, when a save worked.
 * @property {boolean} [replaced] - whether a save replaced an existing filter, when it worked.
 * @property {string} [error] - why it did not work, when `ok` is false.
 */

/**
 * Reads the saved filters, in the order saved. Anything unreadable is ignored.
 *
 * @callback ReadFilters
 * @returns {SavedFilter[]} the saved filters.
 */

/**
 * Saves a filter under `name`, replacing one of the same name.
 *
 * @callback SaveFilter
 * @param {string} name - the filter's name.
 * @param {object} [options] - what to store.
 * @param {string} [options.q] - the query to store.
 * @returns {FilterResult} the result.
 */

/**
 * Removes the filter named `name`.
 *
 * @callback RemoveFilter
 * @param {string} name - the filter's name.
 * @returns {FilterResult} the result.
 */

/**
 * Saved filters in a window's localStorage: read, save and remove.
 *
 * @typedef {object} SavedFilters
 * @property {ReadFilters} read - the saved filters, in the order saved.
 * @property {SaveFilter} save - save a filter under a name.
 * @property {RemoveFilter} remove - remove a filter by name.
 */

const valid = (entry) =>
  entry && typeof entry.name === "string" && cleanName(entry.name) === entry.name && entry.name !== "" && typeof entry.q === "string" && entry.q.length <= MAX_QUERY;

/**
 * Saved filters in `win`'s localStorage, under `key` (default "query-facets:filters"), at most `max`.
 * Everything read back is checked: the storage can be empty, full, switched off or hold anything.
 *
 * @param {any} win - the window whose localStorage holds the filters.
 * @param {object} [options] - storage options.
 * @param {string} [options.key="query-facets:filters"] - the localStorage key.
 * @param {number} [options.max] - at most this many filters.
 * @returns {SavedFilters} read, save and remove.
 */
export function createSavedFilters(win, { key = "query-facets:filters", max = MAX_SAVED } = {}) {
  let storage = null;
  try {
    storage = win.localStorage;
    storage.getItem(key);
  } catch {
    storage = null;
  }

  const read = () => {
    if (!storage) return [];
    try {
      const data = JSON.parse(storage.getItem(key) ?? "null");
      const seen = new Set();
      return (
        (Array.isArray(data?.filters) ? data.filters : [])
          .filter(valid)
          .filter((e) => !seen.has(e.name) && seen.add(e.name))
          .slice(0, max)
          // An older entry stored a sort too; it is dropped, the sort being a `sort:` term in q.
          .map(({ name, q }) => ({ name, q }))
      );
    } catch {
      return [];
    }
  };

  const write = (filters) => {
    try {
      storage.setItem(key, JSON.stringify({ v: 1, filters }));
      return { ok: true };
    } catch {
      return { ok: false, error: "The browser would not store it." };
    }
  };

  const save = (name, { q = "" } = {}) => {
    if (!storage) return { ok: false, error: "The browser would not store it." };
    const clean = cleanName(name);
    if (!clean) return { ok: false, error: "Give it a name." };
    if (typeof q !== "string") return { ok: false, error: "That filter cannot be saved." };
    if (!q.trim()) return { ok: false, error: "Nothing to save: the filters are at their defaults." };
    if (q.length > MAX_QUERY) return { ok: false, error: "That filter is too long to save." };
    const entry = { name: clean, q };
    // The same check read() applies, so nothing saved is dropped on the next read.
    if (!valid(entry)) return { ok: false, error: "That filter cannot be saved." };
    const filters = read();
    const at = filters.findIndex((f) => f.name === clean);
    if (at >= 0) filters[at] = entry;
    else if (filters.length >= max) return { ok: false, error: `Only ${max} filters can be saved. Delete one first.` };
    else filters.push(entry);
    const result = write(filters);
    return result.ok ? { ok: true, name: clean, replaced: at >= 0 } : result;
  };

  const remove = (name) => {
    if (!storage) return { ok: false, error: "The browser would not store it." };
    const filters = read();
    if (!filters.some((f) => f.name === name)) return { ok: false, error: "There is no saved filter by that name." };
    return write(filters.filter((f) => f.name !== name));
  };

  return { read, save, remove };
}
