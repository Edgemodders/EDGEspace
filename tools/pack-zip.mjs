// Builds an app pack's zip for Nexus Mods and GitHub from packs/<pack>, after REDnode's
// tools/release/pack-zip.mjs. The pack installs into an existing REDnode.
//
//   node tools/pack-zip.mjs [pack] [--draft]     the pack is edgespace unless named
//
// Output: dist/packs/<Pack-Name>-<version>.zip, laid out like the game folder, so Vortex, EDGEdeck or
// a player extracting it by hand puts it in the same place:
//   red4ext/plugins/REDnode/apps/<id>/    each app, off until the player switches it on, with LICENSE.txt
//
// A release needs the pack's changelog released too: a section for its version, and nothing left
// under Unreleased, and no "unreleased" in pack.json. --draft makes a test build without that, with
// -draft in its name.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), draft = args.includes("--draft"), id = args.find((a) => !a.startsWith("--")) ?? "edgespace";
const packDir = path.join(root, "packs", id);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
if (!fs.existsSync(path.join(packDir, "pack.json"))) throw new Error(`No pack at packs/${id}`);
const pack = readJson(path.join(packDir, "pack.json"));
if (!pack.apps.length) throw new Error(`${pack.name} has no app yet`);

for (const app of pack.apps) {
  const m = readJson(path.join(packDir, "apps", app, "rednode-app.json"));
  if (m.id !== app || m.version !== pack.version || m.requires?.rednode !== pack.rednode) throw new Error(`${app}'s rednode-app.json must have the id ${app}, the version ${pack.version} and "rednode": "${pack.rednode}", as pack.json does`);
}
const extra = fs.readdirSync(path.join(packDir, "apps")).filter((d) => !pack.apps.includes(d));
if (extra.length) throw new Error(`Apps not listed in pack.json: ${extra.join(", ")}`);

if (!draft) {
  const [, unreleased = "", ...sections] = fs.readFileSync(path.join(packDir, "changelog.md"), "utf8").split(/^## /m);
  if (pack.unreleased) throw new Error('pack.json says "unreleased": true. Take it out for a release, or pass --draft for a test build');
  if (unreleased.replace(/^Unreleased\s*/, "").trim() || !sections.some((s) => s.startsWith(`${pack.version} (`))) throw new Error(`packs/${id}/changelog.md needs a "## ${pack.version} (<date>)" section and an empty Unreleased. Or pass --draft for a test build`);
}

const out = path.join(root, "dist", "packs"), zip = path.join(out, `${pack.name.replace(/\s+/g, "-")}-${pack.version}${draft ? "-draft" : ""}.zip`);
fs.mkdirSync(out, { recursive: true });
fs.rmSync(zip, { force: true });
// A new folder of this run's own, the only one it ever removes.
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "edgespace-pack-"));
try {
  for (const app of pack.apps) {
    const to = path.join(stage, "red4ext", "plugins", "REDnode", "apps", app);
    fs.cpSync(path.join(packDir, "apps", app), to, { recursive: true });
    fs.writeFileSync(path.join(to, "rednode-app.json"), `${JSON.stringify({ ...readJson(path.join(to, "rednode-app.json")), open: false }, null, 2)}\n`);
    fs.copyFileSync(path.join(root, "LICENSE"), path.join(to, "LICENSE.txt"));
  }
  // Windows' own tar writes zip files (-a picks the format from the name); Git's tar does not.
  const tar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  if (spawnSync(tar, ["-a", "-c", "-f", zip, "red4ext"], { cwd: stage, stdio: "inherit" }).status !== 0) throw new Error("Zipping failed");
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
console.log(`${zip}: ${(fs.statSync(zip).size / 1024).toFixed(0)} KB; ${pack.apps.join(", ")}; needs REDnode ${pack.rednode}`);
