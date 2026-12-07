import test from "node:test";
import assert from "node:assert/strict";
import { discoverFields } from "../src/discover.js";

test("fields are typed and discovered in the order first seen", () => {
  const { fields, mixed } = discoverFields([{ b: 1, a: "x" }, { c: true }]);
  assert.deepEqual(mixed, []);
  assert.deepEqual(
    fields.map((f) => f.name),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    fields.map((f) => f.type),
    ["number", "string", "boolean"],
  );
});

test("dates are typed date, and a list of strings is list", () => {
  const { fields } = discoverFields([{ when: "2026-12-31", tags: ["a", "b"], year: "2026" }]);
  assert.deepEqual(fields.find((f) => f.name === "when").type, "date");
  assert.deepEqual(fields.find((f) => f.name === "tags").type, "list");
  assert.deepEqual(fields.find((f) => f.name === "year").type, "date");
});

test("values carry counts, most used first, and skip empty strings", () => {
  const entries = [{ g: "Indie" }, { g: "Indie" }, { g: "Art" }, { g: "" }, { g: "Indie" }];
  const { fields } = discoverFields(entries);
  assert.deepEqual(fields[0].values, [
    { value: "Indie", count: 3 },
    { value: "Art", count: 1 },
  ]);
});

test("list values count each item", () => {
  const { fields } = discoverFields([{ tags: ["a", "b"] }, { tags: ["a"] }]);
  assert.deepEqual(fields[0].values, [
    { value: "a", count: 2 },
    { value: "b", count: 1 },
  ]);
});

test("a field whose entries disagree on the type is reported mixed, and still offered untyped", () => {
  const { fields, mixed } = discoverFields([{ x: 1 }, { x: "one" }]);
  assert.deepEqual(fields, [{ name: "x", type: null, values: [{ value: "one", count: 1 }] }]);
  assert.equal(mixed.length, 1);
  assert.equal(mixed[0].name, "x");
  assert.deepEqual(mixed[0].types, ["number", "string"]);
});

test("null values are skipped and a field with no typed value has no type", () => {
  const { fields } = discoverFields([{ x: null }, { y: {} }, null, "str", 42]);
  assert.deepEqual(
    fields.map((f) => f.name),
    ["x", "y"],
  );
  assert.deepEqual(
    fields.map((f) => f.type),
    [null, null],
  );
  assert.ok(fields.every((f) => !("values" in f)));
});
