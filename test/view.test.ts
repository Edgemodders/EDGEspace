import { test } from "node:test";
import * as assert from "node:assert/strict";
import { FARTHEST, cleanView, forgetView, readViews, rememberView, viewKey, viewOf } from "../src/viewState";

const view = { px: -900, py: -1500, pz: 900, tx: 0, ty: 0, tz: 0 };

test("a view with every number is kept as it is", () => {
  assert.deepEqual(cleanView(view), view);
});

test("a view that is not one is refused", () => {
  assert.equal(cleanView(undefined), undefined);
  assert.equal(cleanView("x"), undefined);
  assert.equal(cleanView({ ...view, pz: "high" }), undefined);
  assert.equal(cleanView({ ...view, tx: NaN }), undefined);
  assert.equal(cleanView({ px: 1, py: 2 }), undefined);
});

test("the camera is held to the editor's zoom limits, along its line of sight", () => {
  const far = cleanView({ px: 0, py: 0, pz: 90000, tx: 0, ty: 0, tz: 0 })!;
  assert.equal(far.pz, FARTHEST);
  const near = cleanView({ px: 0, py: 0.1, pz: 0, tx: 0, ty: 0, tz: 0 })!;
  assert.ok(Math.abs(near.py - 0.5) < 1e-9);
  const same = cleanView({ px: 5, py: 5, pz: 5, tx: 5, ty: 5, tz: 5 })!;
  assert.ok(same.pz > same.tz);
});

test("a level's view is found whatever the case and slashes of its path", () => {
  const store = rememberView({}, "E:\\Levels\\Vault.edgespace.json", view);
  assert.deepEqual(viewOf(store, "e:/levels/vault.edgespace.json"), view);
  assert.equal(viewKey("E:\\A\\b.JSON"), "e:/a/b.json");
  assert.equal(viewOf(store, "e:/levels/other.edgespace.json"), undefined);
});

test("the newest view goes last, the oldest is dropped past the most, and a view can be forgotten", () => {
  let store: unknown = {};
  for (const name of ["a", "b", "c"]) store = rememberView(store, name, view, 2);
  assert.deepEqual(Object.keys(readViews(store)), ["b", "c"]);
  store = rememberView(store, "b", { ...view, pz: 100 }, 2);
  assert.deepEqual(Object.keys(readViews(store)), ["c", "b"]);
  assert.equal(viewOf(store, "b")!.pz, 100);
  // A view that is not one changes nothing.
  assert.deepEqual(rememberView(store, "d", { px: "x" }, 2), readViews(store));
  assert.deepEqual(Object.keys(forgetView(store, "C")), ["b"]);
  assert.deepEqual(readViews([1, 2]), {});
  assert.deepEqual(readViews({ a: view, b: "junk" }), { a: view });
});
