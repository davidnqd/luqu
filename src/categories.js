// Categories are named queries: a slug, a title, a description, a query and an optional parent.
// A category's entries are those matching its parent's query and its own. The category's query is
// the page's fixed scope; a reader's query narrows it and never carries the category's own terms.

import { compile } from "./query.js";

/**
 * A category: a named query with a slug, a title, an optional description and an optional parent.
 * A category's entries are those matching its parent's query and its own.
 *
 * @typedef {object} Category
 * @property {string} slug - the category's identifier.
 * @property {string} title - the category's title.
 * @property {string} [description] - what the category is.
 * @property {string} query - the category's fixed-scope query.
 * @property {string} [parent] - the slug of the parent category.
 */

/**
 * Looks a category up by its slug.
 *
 * @callback GetCategory
 * @param {string} slug - the category's slug.
 * @returns {?Category} the category, or null.
 */

/**
 * The entries matching a category's parent chain, or the error that stopped the search.
 *
 * @typedef {object} CategoryEntries
 * @property {object[]} entries - the entries that match, in their order.
 * @property {string} [error] - why the category has no entries.
 */

/**
 * The entries of one category.
 *
 * @callback EntriesFor
 * @param {string} slug - the category's slug.
 * @param {object[]} entries - the entries to filter.
 * @param {object} options - compile options for the category's queries.
 * @returns {CategoryEntries} the matching entries, or an error.
 */

/**
 * A category index: get(slug) and entriesFor(slug, entries, options).
 *
 * @typedef {object} CategoryIndex
 * @property {GetCategory} get - the category, or null.
 * @property {EntriesFor} entriesFor - the entries matching the category's parent chain.
 */

/**
 * Builds a category index from a list of categories. A missing category, a parent that is not in
 * the list, a parent cycle or a query that cannot be read is an error returned, not a throw.
 *
 * @param {Category[]} [list] - the categories.
 * @returns {CategoryIndex} an index: get(slug) and entriesFor(slug, entries, options).
 */
export function createCategories(list) {
  const bySlug = new Map((list ?? []).map((category) => [category.slug, category]));
  return {
    get: (slug) => bySlug.get(slug) ?? null,
    entriesFor(slug, entries, options = {}) {
      const chain = [];
      const seen = new Set();
      let category = bySlug.get(slug);
      if (!category) return { entries: [], error: `There is no category "${slug}".` };
      for (;;) {
        if (seen.has(category.slug)) {
          return { entries: [], error: `The category "${slug}" has a parent cycle.` };
        }
        seen.add(category.slug);
        chain.unshift(category);
        if (category.parent === undefined || category.parent === null) break;
        const parent = bySlug.get(category.parent);
        if (!parent) return { entries: [], error: `The category "${category.slug}" has no parent "${category.parent}".` };
        category = parent;
      }
      let out = entries;
      for (const each of chain) {
        const compiled = compile(each.query ?? "", options);
        // A category's query is authored config: one that needs repair is an error, never evaluated.
        if (!compiled.ok) {
          return { entries: [], error: `The category "${each.slug}" has a query that cannot be read: ${compiled.hint?.message ?? "unknown error"}` };
        }
        out = compiled.filter(out);
      }
      return { entries: out };
    },
  };
}
