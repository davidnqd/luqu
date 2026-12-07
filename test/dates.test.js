import test from "node:test";
import assert from "node:assert/strict";
import { compareDate, isDate, monthOf, resolveDate, todayIso } from "../src/dates.js";

test("isDate reads ISO dates at any precision", () => {
  assert.ok(isDate("2026"));
  assert.ok(isDate("2026-12"));
  assert.ok(isDate("2026-12-31"));
  assert.ok(isDate("2026-12-31T10:00:00Z"));
  assert.ok(!isDate("31-12-2026"));
  assert.ok(!isDate("tomorrow"));
  assert.ok(!isDate(20261231));
  assert.ok(!isDate(null));
});

test("monthOf reads a date's month as YYYY-MM", () => {
  assert.equal(monthOf("2026-03-14"), "2026-03");
  assert.equal(monthOf("2026-03"), "2026-03");
  assert.equal(monthOf("2026-03-14T10:00"), "2026-03");
  assert.equal(monthOf("2026-12-31T23:59:59Z"), "2026-12");
  assert.equal(monthOf("2026"), null, "a year has no month");
  assert.equal(monthOf("tomorrow"), null);
  assert.equal(monthOf(""), null);
  assert.equal(monthOf(null), null);
  assert.equal(monthOf(undefined), null);
  assert.equal(monthOf(20260314), null);
});

test("todayIso is the local date as YYYY-MM-DD", () => {
  assert.equal(todayIso(new Date(2026, 11, 6, 23, 30)), "2026-12-06");
  assert.equal(todayIso(new Date(2026, 11, 6, 0, 5)), "2026-12-06");
});

test("resolveDate keeps ISO dates as they are", () => {
  assert.equal(resolveDate("2026-12-31", "2026-12-06"), "2026-12-31");
  assert.equal(resolveDate("2026-12", "2026-12-06"), "2026-12");
  assert.equal(resolveDate(" 2026-12-31 ", "2026-12-06"), "2026-12-31");
});

test("resolveDate reads today", () => {
  assert.equal(resolveDate("today", "2026-12-06"), "2026-12-06");
  assert.equal(resolveDate("TODAY", "2026-12-06"), "2026-12-06");
});

test("resolveDate counts days, weeks, months and years from today", () => {
  assert.equal(resolveDate("60d", "2026-12-06"), "2027-02-04");
  assert.equal(resolveDate("+60d", "2026-12-06"), "2027-02-04");
  assert.equal(resolveDate("2w", "2026-12-06"), "2026-12-20");
  assert.equal(resolveDate("6m", "2026-12-06"), "2027-06-06");
  assert.equal(resolveDate("1y", "2026-12-06"), "2027-12-06");
  assert.equal(resolveDate("0d", "2026-12-06"), "2026-12-06");
});

test("resolveDate refuses what is not a date", () => {
  assert.equal(resolveDate("soon", "2026-12-06"), null);
  assert.equal(resolveDate("60", "2026-12-06"), null);
  assert.equal(resolveDate("d", "2026-12-06"), null);
  assert.equal(resolveDate(60, "2026-12-06"), null);
  assert.equal(resolveDate(null, "2026-12-06"), null);
});

test("compareDate compares at the query date's precision", () => {
  // A month-only query includes all of its month.
  assert.equal(compareDate("2026-12-05", "2026-12"), 0);
  assert.equal(compareDate("2026-12-31", "2026-12"), 0);
  assert.equal(compareDate("2026-11-30", "2026-12"), -1);
  assert.equal(compareDate("2027-01-01", "2026-12"), 1);
  // A stored month compares as its first day.
  assert.equal(compareDate("2026-12", "2026-12-01"), 0);
  assert.equal(compareDate("2026-12", "2026-12-15"), -1);
  // A day-precision query compares whole days.
  assert.equal(compareDate("2026-12-05", "2026-12-05"), 0);
  assert.equal(compareDate("2026-12-06", "2026-12-05"), 1);
});
