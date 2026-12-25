// Draws the level editor's page outside VS Code and saves pictures of it, to check the look
// without a hand test. It opens the built page (dist/webview/level.js) in headless Chrome or Edge,
// in a plain HTML page that stands in for VS Code: it answers the page's `ready` with a level (the
// sample in test/fixtures by default) and its models, as the extension would.
//
//   npm run build
//   node tools/preview/preview.mjs [a level file]
//   node tools/preview/preview.mjs --check     a few clicks and keys on the sample, and what the page sent for each
//
// Pictures, in tools/preview/out/ (not committed):
//   cyber.png   the cyberspace look, from near the middle
//   plain.png   the same view with the look off
//   high.png    the whole level from high up
import * as fs from "node:fs";
import * as path from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const out = path.join(here, "out");
const levelFile = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? path.join(repo, "test", "fixtures", "sample.edgespace.json"));
const script = path.join(repo, "dist", "webview", "level.js");
if (!fs.existsSync(script)) throw new Error("dist/webview/level.js is missing: run npm run build first.");

// Playwright's headless shell when it is on this PC (the newest), since Chrome and Edge can take 20 s to start; else
// Chrome, else Edge, as tools/brand/render.ps1 finds them.
const env = process.env;
const shells = env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, "ms-playwright") : "";
const shell = (shells && fs.existsSync(shells) ? fs.readdirSync(shells) : [])
  .filter((d) => /^chromium_headless_shell-\d+$/.test(d))
  .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
  .map((d) => path.join(shells, d, "chrome-headless-shell-win64", "chrome-headless-shell.exe"));
const browser = [
  ...shell,
  env.ProgramFiles && path.join(env.ProgramFiles, "Google", "Chrome", "Application", "chrome.exe"),
  env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Google", "Chrome", "Application", "chrome.exe"),
  env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
  env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
  env.ProgramFiles && path.join(env.ProgramFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
].find((p) => p && fs.existsSync(p));
if (!browser) throw new Error("Chrome or Edge not found.");

const level = JSON.parse(fs.readFileSync(levelFile, "utf8"));
const models = {};
for (const o of level.objects ?? []) {
  if (!o.model || models[o.model]) continue;
  const full = path.join(path.dirname(levelFile), o.model);
  if (fs.existsSync(full)) models[o.model] = fs.readFileSync(full).toString("base64");
}

// The views: where the camera is and what it looks at, metres.
const size = Math.max(...(level.ground?.size ?? [2000, 2000]));
const shots = {
  cyber: { cyber: true, view: { px: -330, py: -620, pz: 190, tx: 60, ty: 120, tz: 60 } },
  plain: { cyber: false, view: { px: -330, py: -620, pz: 190, tx: 60, ty: 120, tz: 60 } },
  high: { cyber: true, view: { px: -size * 0.5, py: -size * 1.15, pz: size * 1.05, tx: 0, ty: -size * 0.05, tz: 0 } },
};

const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>EDGEspace preview</title></head>
<body class="level">
<script>
  // What VS Code gives a webview, as far as the page uses it.
  const shots = ${JSON.stringify(shots)};
  const shot = shots[new URLSearchParams(location.search).get("shot")] ?? shots.cyber;
  const level = ${JSON.stringify(level)};
  const models = ${JSON.stringify(models)};
  const post = (m) => window.dispatchEvent(new MessageEvent("message", { data: m }));
  window.previewLog = [];
  window.acquireVsCodeApi = () => ({
    getState: () => undefined,
    setState: () => {},
    postMessage(m) {
      window.previewLog.push(m);
      // As the extension does: a pick comes back as the state.
      if (m.type === "select") post({ type: "state", selection: m.selection });
      if (m.type !== "ready") return;
      post({ type: "view", force: true, view: shot.view });
      post({ type: "look", cyber: shot.cyber, motion: true });
      const missing = (level.objects ?? []).map((o) => o.model).filter((k) => k && !models[k]);
      post({ type: "doc", level, error: null, problems: [], linkNames: Object.fromEntries((level.markers ?? []).filter((k) => k.kind === "link").map((k) => [k.id, k.to?.level || "no target"])), skyImage: null });
      post({ type: "state", selection: null });
      for (const key of new Set(missing)) post({ type: "modelError", key, message: "File not found: " + key });
      for (const [key, b64] of Object.entries(models)) {
        const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        post({ type: "model", key, stamp: key, name: key.split("/").pop(), data });
      }
    },
  });
  window.pageErrors = [];
  window.addEventListener("error", (e) => window.pageErrors.push(e.message));
</script>
<script src="${pathToFileURL(script).href}"></script>
<script>
  // --check: a few clicks and keys, as a modder would make them, and what the page sent for each.
  if (new URLSearchParams(location.search).has("check")) {
    const canvas = document.getElementById("view");
    const sent = (from) => window.previewLog.slice(from).filter((m) => m.type !== "view" && m.type !== "counts");
    const click = (x, y) => {
      for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }));
    };
    const key = (k, ctrl = false) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, ctrlKey: ctrl, bubbles: true }));
    const steps = [
      ["click the citadel", () => click(800, 490)],
      ["W, then Delete", () => { key("w"); key("Delete"); }],
      ["Ctrl+D", () => key("d", true)],
      // The marker stands a little under its label.
      ["click the landing marker", () => { const r = document.querySelector(".label.arrival").getBoundingClientRect(); click(r.left + r.width / 2, r.bottom + 14); }],
      ["click the sky", () => click(300, 150)],
      ["Add a Zip Line", () => document.querySelector('[data-command="edgespace.addZip"]').click()],
      ["Add a Marker, then Exit", () => { document.getElementById("addMarker").click(); document.querySelectorAll("#kinds button")[1].click(); }],
    ];
    const results = {};
    // Starts once every model's points are made and have been still for half a second (12 s at most).
    let still = 0;
    let waited = 0;
    const ready = setInterval(() => {
      const busy = !window.previewLog.some((m) => m.type === "counts") || document.getElementById("work").innerText.trim() !== "";
      still = busy ? 0 : still + 100;
      waited += 100;
      if (still < 500 && waited < 12000) return;
      clearInterval(ready);
      // Synthetic pointer events cannot be captured, which the camera controls complain about: not the page's fault.
      window.pageErrors.length = 0;
      for (const [name, run] of steps) {
        const from = window.previewLog.length;
        run();
        results[name] = sent(from);
      }
      // The wheel over a label zooms the view as it does beside one.
      const scale = document.getElementById("scale");
      const before = scale.innerText;
      const label = document.querySelector(".label.arrival");
      const at = label.getBoundingClientRect();
      label.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, clientX: at.left + 4, clientY: at.top + 4, bubbles: true, cancelable: true }));
      setTimeout(() => {
      results.waited = waited;
      results.wheel = { before, after: scale.innerText, zoomed: before !== scale.innerText };
      results.size = [innerWidth, innerHeight];
      results.status = document.getElementById("status").innerText.replace(/\\s+/g, " ");
      results.tools = [...document.querySelectorAll("#toolbar button.on")].map((b) => b.textContent);
      results.errors = window.pageErrors.filter((e) => !/pointer/i.test(e));
      const pre = document.createElement("pre");
      pre.id = "check";
      pre.textContent = JSON.stringify(results);
      document.body.appendChild(pre);
      }, 300);
    }, 100);
  }
</script>
</body>
</html>
`;

fs.mkdirSync(out, { recursive: true });
const page = path.join(out, "preview.html");
fs.writeFileSync(page, html);
const profile = path.join(env.TEMP ?? out, "edgespace-preview-chrome");

const flags = [
  "--headless=new", "--hide-scrollbars", "--no-first-run", "--disable-gpu", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
  "--allow-file-access-from-files", `--user-data-dir=${profile}`, "--window-size=1600,900", "--force-device-scale-factor=1", "--virtual-time-budget=20000",
];

if (process.argv.includes("--check")) {
  // The page after its clicks and keys, as text; the answers are in its <pre id="check">.
  // Every simulated second is drawn in software, about 60 frames of it, so the budget is a short one.
  const quick = flags.map((f) => (f.startsWith("--virtual-time-budget") ? "--virtual-time-budget=4000" : f));
  const dom = execFileSync(browser, [...quick, "--dump-dom", `${pathToFileURL(page).href}?shot=cyber&check`], { encoding: "utf8", timeout: 180000, stdio: ["ignore", "pipe", "ignore"] });
  const found = /<pre id="check">([\s\S]*?)<\/pre>/.exec(dom);
  if (!found) throw new Error("The page did not finish its checks in the time given (--virtual-time-budget).");
  const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const results = JSON.parse(unescape(found[1]));
  const expected = {
    "click the citadel": [{ type: "select", selection: { kind: "object", id: "obj_citadel" } }],
    "W, then Delete": [{ type: "remove", selection: { kind: "object", id: "obj_citadel" } }],
    "Ctrl+D": [{ type: "duplicate", selection: { kind: "object", id: "obj_citadel" } }],
    "click the landing marker": [{ type: "select", selection: { kind: "marker", id: "mk_arrive" } }],
    "click the sky": [{ type: "select", selection: null }],
    "Add a Zip Line": [{ type: "command", command: "edgespace.addZip" }],
    "Add a Marker, then Exit": [{ type: "addMarker", kind: "exit" }],
    errors: [],
  };
  let failed = 0;
  for (const [name, want] of Object.entries(expected)) {
    const ok = JSON.stringify(results[name]) === JSON.stringify(want);
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: sent ${JSON.stringify(results[name])}`}`);
  }
  if (!results.wheel.zoomed) failed++;
  console.log(`${results.wheel.zoomed ? "ok  " : "FAIL"} the wheel over a label zooms: ${results.wheel.before} to ${results.wheel.after}`);
  console.log(`points made after: ${results.waited - 500} ms of the page's time`);
  console.log(`page size: ${results.size.join(" x ")}`);
  console.log(`status strip: ${results.status}`);
  console.log(`switched on: ${results.tools.join(", ")}`);
  process.exit(failed ? 1 : 0);
}

// The pictures are drawn side by side, each browser with a profile of its own.
await Promise.all(Object.keys(shots).map(async (name) => {
  const target = path.join(out, `${name}.png`);
  fs.rmSync(target, { force: true });
  try {
    // Software WebGL, so it draws the same on any PC; the time budget lets the models load and
    // their points be made before the picture is taken.
    const own = flags.map((f) => (f.startsWith("--user-data-dir=") ? `${f}-${name}` : f));
    await new Promise((done, failed) => execFile(browser, [...own, `--screenshot=${target}`, `${pathToFileURL(page).href}?shot=${name}`], { timeout: 180000 }, (e) => (e ? failed(e) : done())));
  } catch (e) {
    // Chrome may answer with an error code and still have written the picture.
    if (!fs.existsSync(target)) throw e;
  }
  if (!fs.existsSync(target)) throw new Error(`No picture was written: ${target}`);
  console.log(`Wrote ${target}`);
}));
