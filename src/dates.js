// Dates in queries. Values are ISO dates at any precision: 2026, 2026-12, 2026-12-31.
// Relative values are resolved when the query is compiled, so links keep them relative:
// `today`, and a count of days, weeks, months or years from today, with an optional `+`
// (`60d`, `+60d`, `2w`, `6m`, `1y`).

import { add, formatISO } from "date-fns";
import { UTCDate } from "@date-fns/utc";

const ISO = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const RELATIVE = /^\+?(\d+)([dwmy])$/;
const UNITS = { d: "days", w: "weeks", m: "months", y: "years" };
const MONTH = /^\d{4}-\d{2}/;

/** Whether a stored value is a date at any precision: `2026`, `2026-12`, `2026-12-31`, optionally followed by a time. */
export const isDate = (value) => typeof value === "string" && /^\d{4}(-\d{2}(-\d{2}([T ].*)?)?)?$/.test(value);

/** A stored date's month as `YYYY-MM`, or null: year-only, missing or not a date. A string slice, never a Date. */
export const monthOf = (value) => (isDate(value) && MONTH.test(value) ? value.slice(0, 7) : null);

/** Today as `YYYY-MM-DD`, in the reader's own time zone: in the evening west of UTC it is still today. */
export const todayIso = (now = new Date()) => formatISO(now, { representation: "date" });

/** A query value as an ISO date (`YYYY-MM-DD`, `YYYY-MM` or `YYYY`), or null if it isn't one.
 *  `today` is `YYYY-MM-DD`. A month or year from the 31st or 29 February lands on the month's last day. */
export function resolveDate(value, today) {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v === "today") return today;
  if (ISO.test(v)) return v;
  const m = RELATIVE.exec(v);
  if (!m) return null;
  return add(new UTCDate(`${today}T00:00:00Z`), { [UNITS[m[2]]]: Number(m[1]) })
    .toISOString()
    .slice(0, 10);
}

/**
 * Compares a stored date with a query date at the query date's precision, so `date:<=2026-12`
 * includes all of December. A stored date at lower precision compares as its first day: a
 * month-only `2026-12` as `2026-12-01`, a year-only `2026` as `2026-01-01`.
 */
export const compareDate = (stored, query) => {
  let a = String(stored);
  if (a.length === 4) a += "-01-01";
  else if (a.length === 7) a += "-01";
  const b = a.slice(0, query.length);
  return b < query ? -1 : b > query ? 1 : 0;
};
