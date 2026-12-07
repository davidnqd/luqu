import test from "node:test";
import assert from "node:assert/strict";
import { comparator } from "../src/sort.js";

const entries = [{ title: "b", n: 2 }, { title: "a", n: 10 }, { title: "c" }, { title: "d", n: null }];

test("numbers compare as numbers, missing last in either direction", () => {
  assert.deepEqual(
    [...entries].sort(comparator("n")).map((e) => e.title),
    ["b", "a", "c", "d"],
  );
  assert.deepEqual(
    [...entries].sort(comparator("n", "desc")).map((e) => e.title),
    ["a", "b", "c", "d"],
  );
});

test("text compares as text", () => {
  assert.deepEqual(
    [...entries].sort(comparator("title")).map((e) => e.title),
    ["a", "b", "c", "d"],
  );
});

test("empty strings are missing too", () => {
  const rows = [{ x: 1 }, { x: "" }, { x: 2 }, { x: null }];
  assert.deepEqual(
    [...rows].sort(comparator("x")).map((e) => e.x),
    [1, 2, "", null],
  );
  assert.deepEqual(
    [...rows].sort(comparator("x", "desc")).map((e) => e.x),
    [2, 1, "", null],
  );
});

test("lists compare as their text", () => {
  const rows = [{ t: ["z"] }, { t: ["a"] }];
  assert.deepEqual(
    [...rows].sort(comparator("t")).map((e) => e.t[0]),
    ["a", "z"],
  );
});
