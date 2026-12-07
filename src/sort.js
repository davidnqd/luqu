// Sorting entries by a field. Missing and empty values sort last, in either direction, because an
// empty property means unknown, never "no". Pure: no DOM.

const missing = (value) => value === undefined || value === null || value === "";

/**
 * Compares two entries.
 *
 * @callback Comparator
 * @param {object} a - one entry.
 * @param {object} b - the other entry.
 * @returns {number} negative, zero or positive.
 */

/**
 * A comparator over entries by `field`, in `direction` ("asc" or "desc"). Numbers compare as
 * numbers, everything else as text; lists compare as their text. Missing and empty values are
 * last in both directions, because an empty property means unknown, never "no".
 *
 * @param {string} field - the property to sort by.
 * @param {("asc"|"desc")} [direction="asc"] - the sort direction.
 * @returns {Comparator} a comparator: negative, zero or positive.
 */
export function comparator(field, direction = "asc") {
  const sign = direction === "desc" ? -1 : 1;
  return (a, b) => {
    const left = a?.[field];
    const right = b?.[field];
    const leftMissing = missing(left);
    const rightMissing = missing(right);
    if (leftMissing || rightMissing) return leftMissing && rightMissing ? 0 : leftMissing ? 1 : -1;
    const ordered = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
    return ordered * sign;
  };
}
