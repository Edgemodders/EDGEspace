// Checks Bake Level inside a real VS Code, with a scratch profile and the real game's files read
// through REDbridge: a level in a scratch project is baked by the command, baked again while its
// editor is open, and taken out of the project. A stand-in for REDcode (stub/redcode/) hands out
// the REDbridge. Never the installed VS Code. A window opens for the time it runs (under a minute).
//
//   npm run build
//   node tools/bake/check-command.mjs --code <Code.exe> --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// --code is a VS Code that is not the one in use, such as one a test downloaded into a
// .vscode-test folder. The out folder must not exist: this makes it, and leaves it for a look.
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { root, setUp } from "./bridge.mjs";

const { exe, game, out } = setUp();
const at = process.argv.indexOf("--code"), code = at > 0 ? process.argv[at + 1] : undefined;
if (!code || !fs.existsSync(code)) throw new Error("--code is missing or is no file (the usage is at the top of this file)");
const here = path.join(root, "tools", "bake");
const project = path.join(out, "project"), levels = path.join(project, "source", "raw", "edgespace");
fs.mkdirSync(path.join(project, "source", "archive"), { recursive: true });
fs.mkdirSync(path.join(levels, "ring", "models"), { recursive: true });
fs.copyFileSync(path.join(root, "test", "fixtures", "models", "ring.glb"), path.join(levels, "ring", "models", "ring.glb"));
fs.writeFileSync(path.join(levels, "ring", "ring.edgespace.json"), JSON.stringify({
  format: 1, id: "ring", name: "Ring", ground: { size: [1000, 1000] },
  objects: [{ id: "obj_ring", name: "Ring", model: "models/ring.glb", position: [0, 20, 3], show: "points" }],
  markers: [{ id: "mk_1", kind: "arrival", name: "Arrival" }],
}, null, 2));
const user = path.join(out, "user", "User");
fs.mkdirSync(user, { recursive: true });
fs.writeFileSync(path.join(user, "settings.json"), JSON.stringify({
  "security.workspace.trust.enabled": false, "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false, "extensions.autoCheckUpdates": false, "git.enabled": false,
}));

// A VS Code started from another folder makes itself Windows' handler of vscode:// links: the one
// before is put back at the end, as EDGEfx's smoke test does.
const KEY = "HKCU\\Software\\Classes\\vscode\\shell\\open\\command";
const handler = () => {
  try {
    return /REG_(?:EXPAND_)?SZ\s+(.*)$/m.exec(execFileSync("reg", ["query", KEY, "/ve"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))?.[1].trim();
  } catch {
    return undefined;
  }
};
const before = handler();
process.on("exit", () => {
  if (!before || /[\\/]\.vscode-test[\\/]/.test(before) || handler() === before) return;
  execFileSync("reg", ["add", KEY, "/ve", "/t", "REG_SZ", "/d", before, "/f"], { stdio: "ignore" });
  console.log("the vscode:// link handler was put back");
});

// Started from a VS Code terminal, these would attach it to that VS Code, or run it as Node.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_)/.test(k)));
Object.assign(env, { ES_BRIDGE: exe, ES_GAME: game, ES_PROJECT: project, ES_RESULT: path.join(out, "result.json"), EDGESPACE_DESK: path.join(out, "desk"), EDGE_LIBRARY_CONFIG: path.join(out, "library.json") });
const child = spawn(code, [
  project, "--user-data-dir", path.join(out, "user"), "--extensions-dir", path.join(out, "extensions"), "--disable-workspace-trust", "--skip-welcome", "--skip-release-notes",
  `--extensionDevelopmentPath=${root}`, `--extensionDevelopmentPath=${path.join(here, "stub", "redcode")}`, `--extensionTestsPath=${path.join(here, "stub", "run.cjs")}`,
], { env, stdio: "ignore" });
const stop = setTimeout(() => child.kill(), 120000);
const ended = await new Promise((r) => child.on("exit", r));
clearTimeout(stop);
if (!fs.existsSync(env.ES_RESULT)) throw new Error(`VS Code ended (${ended}) with no result`);
const { problems, did } = JSON.parse(fs.readFileSync(env.ES_RESULT, "utf8"));
for (const d of did) console.log(d);
if (problems.length) {
  console.error(`FAILED:\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
} else console.log("PASSED: Bake Level works in VS Code");
