// Packages EDGEspace with the book in EDGEkit's side bar header put in: the copy for Open VSX, where EDGEkit gets its
// extensions, and for trying that book in EDGEkit (npm run package:edgekit).
//   node tools/package-edgekit.mjs [more arguments for vsce package]     writes dist/open-vsx/edgespace-<version>.vsix
// That header's menu, viewContainer/title, is a proposed one that only EDGEkit offers. VS Code shows it as an error of
// the extension at every F5, so it is not in package.json: it is written there for the packaging alone, and the file is
// put back byte for byte, also when vsce fails. If the run is killed, look at git status. The Marketplace, GitHub and
// Nexus get the plain copy (npm run package, and the release workflow's Package step). After REDcode's
// tools/package-extension.mjs.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const manifest = path.join(root, "package.json");
const source = fs.readFileSync(manifest);
const command = "edgespace.openWiki";

let args = process.argv.slice(2);
if (!args.includes("--out")) {
  const { name, version } = JSON.parse(source.toString("utf8"));
  const dir = path.join(root, "dist", "open-vsx");
  fs.mkdirSync(dir, { recursive: true });
  args = [...args, "--out", path.join(dir, `${name}-${version}.vsix`)];
}

// Ctrl+C ends vsce; this script goes on to put package.json back.
process.on("SIGINT", () => {});

let status = 1;
try {
  const pkg = JSON.parse(source.toString("utf8"));
  const c = pkg.contributes;
  if (!c.commands.some((x) => x.command === command)) throw new Error(`package.json has no command ${command}`);
  if (c.menus["viewContainer/title"]) throw new Error("package.json already has viewContainer/title: was an earlier run killed? See git diff package.json");
  const container = c.viewsContainers.activitybar[0].id;
  c.menus = { "viewContainer/title": [{ command, when: `viewContainer == workbench.view.extension.${container}`, group: "navigation" }], ...c.menus };
  fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
  const vsce = path.join(root, "node_modules", "@vscode", "vsce", "vsce");
  status = spawnSync(process.execPath, [vsce, "package", "--no-dependencies", "--readme-path", "README.marketplace.md", ...args], { cwd: root, stdio: "inherit" }).status ?? 1;
} finally {
  fs.writeFileSync(manifest, source);
}
process.exit(status);
