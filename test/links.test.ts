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

test("EDGEkit's side bar header: its proposed menu is put in when packaging, never in the source, where VS Code shows an error for it", () => {
  const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
  const pkg = JSON.parse(read("package.json"));
  assert.ok(!("viewContainer/title" in pkg.contributes.menus), "take viewContainer/title out of package.json");
  assert.ok(!("enabledApiProposals" in pkg), "the Marketplace refuses enabledApiProposals");
  assert.ok(pkg.contributes.commands.some((c: { command: string }) => c.command === "edgespace.openWiki"));
  const flow = read(".github/workflows/release.yml");
  assert.match(flow, /vsce publish --packagePath "\$\{VSIX\}"/, "the Marketplace gets the plain copy");
  assert.match(flow, /ovsx publish "\$\{OPENVSX:-\$\{VSIX\}\}"/, "Open VSX gets EDGEkit's");
});

test("every pack has a pack.json that names its own folder", () => {
  const packs = path.join(root, "packs");
  for (const id of fs.readdirSync(packs)) {
    if (!fs.statSync(path.join(packs, id)).isDirectory()) continue;
    const pack = JSON.parse(fs.readFileSync(path.join(packs, id, "pack.json"), "utf8"));
    assert.equal(pack.id, id);
    assert.match(pack.version, /^\d+\.\d+\.\d+$/);
    // Each app is there, has the pack's version, and asks for the pack's REDnode.
    for (const app of pack.apps) {
      const m = JSON.parse(fs.readFileSync(path.join(packs, id, "apps", app, "rednode-app.json"), "utf8"));
      assert.deepEqual([m.id, m.version, m.requires.rednode], [app, pack.version, pack.rednode]);
      assert.ok(fs.existsSync(path.join(packs, id, "apps", app, m.main)));
    }
  }
});
