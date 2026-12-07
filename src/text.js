// Full-text matching: bare words in a query must start words of an entry's text.

/** Text as a search compares it: lower case, accents dropped, padded with spaces. A hyphen between
 *  letters or digits joins one word (`sci-fi`); anything else but letters and digits is a space. */
export const searchNorm = (text) =>
  ` ${String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\-‐‑]+/gu, " ")
    .replace(/[-‐‑]+/gu, "-")
    .replace(/(?<![\p{L}\p{N}])-|-(?![\p{L}\p{N}])/gu, " ")
    .replace(/ +/g, " ")
    .trim()} `;

/** The words of a search, as searchNorm makes them. */
export const searchWords = (text) => searchNorm(text).split(" ").filter(Boolean);

/** Whether the words, in order, start at a word of the normalized text; the last may be a prefix: "zomb" finds "Zombie Army". */
export const matchesPhrase = (normText, words) => words.length === 0 || normText.includes(` ${words.join(" ")}`);

/** The default text of an entry: every string, number and list of strings in it, one level deep. */
export function defaultText(entry) {
  const parts = [];
  for (const value of Object.values(entry ?? {})) {
    if (typeof value === "string" || typeof value === "number") parts.push(value);
    else if (Array.isArray(value)) parts.push(...value.filter((v) => typeof v === "string" || typeof v === "number"));
  }
  return parts.join(" ");
}

const caches = new WeakMap();

/** A function that returns an entry's normalized text, cached per entry for this text function. */
export function textReader(textOf = defaultText) {
  let cache = caches.get(textOf);
  if (!cache) caches.set(textOf, (cache = new WeakMap()));
  return (entry) => {
    let norm = cache.get(entry);
    if (norm === undefined) cache.set(entry, (norm = searchNorm(textOf(entry))));
    return norm;
  };
}
