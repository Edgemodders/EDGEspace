import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { DOCS_URL } from "../src/links";

const root = path.resolve(__dirname, "..");

test("the docs link is the site package.json names", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(DOCS_URL, pkg.homepage);
});

test("every pack has a pack.json that names its own folder", () => {
  const packs = path.join(root, "packs");
  for (const id of fs.readdirSync(packs)) {
    if (!fs.statSync(path.join(packs, id)).isDirectory()) continue;
    const pack = JSON.parse(fs.readFileSync(path.join(packs, id, "pack.json"), "utf8"));
    assert.equal(pack.id, id);
    assert.match(pack.version, /^\d+\.\d+\.\d+$/);
  }
});
