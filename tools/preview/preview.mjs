// Draws the level editor's page outside VS Code and saves pictures of it, to check the look
// without a hand test. It opens the built page (dist/webview/level.js) in headless Chrome or Edge,
// in a plain HTML page that stands in for VS Code: it answers the page's `ready` with a level (the
// sample in test/fixtures by default) and its models, as the extension would.
//
//   npm run build
//   node tools/preview/preview.mjs [a level file] [--look x,y,z,tx,ty,tz]     look: one more picture, from a place to a place
//   ... --only look,cyber     only these pictures: each is a browser of its own, slow on a busy PC
//   node tools/preview/preview.mjs --check     a few clicks and keys on the sample, and what the page sent for each
//
// Pictures, in tools/preview/out/ (not committed):
//   cyber.png   the cyberspace look, from near the middle
//   plain.png   the same view with the look off
//   high.png    the whole level from high up
//   first.png   the view a level opens in the first time
import * as fs from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const out = path.join(here, "out");
const levelFile = path.resolve(process.argv.slice(2).find((a, i, all) => !a.startsWith("--") && !["--look", "--only"].includes(all[i - 1])) ?? path.join(repo, "test", "fixtures", "sample.edgespace.json"));
const lookAt = process.argv.indexOf("--look"), look = lookAt < 0 ? undefined : process.argv[lookAt + 1].split(",").map(Number);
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
// What the extension fills in when it reads a level (parseLevel in src/model.ts).
level.boundary = { kind: "blackwall", style: "columns", ...level.boundary };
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
  ...(look ? { look: { cyber: true, view: { px: look[0], py: look[1], pz: look[2], tx: look[3], ty: look[4], tz: look[5] } } } : {}),
  // A level nobody has looked at yet: the page chooses the view.
  first: { cyber: true },
};
// For --check: a box at the middle, seen from the south, to turn by its ring: from 45 degrees up, and from as low as F leaves the camera.
const ringShot = (up) => ({ cyber: true, up, view: { px: 0, py: -42 * Math.sqrt(1 - up * up), pz: 42 * up, tx: 0, ty: 0, tz: 0 } });
const ringShots = { ring: ringShot(Math.SQRT1_2), low: ringShot(0.17) };

const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>EDGEspace preview</title></head>
<body class="level">
<script>
  // What VS Code gives a webview, as far as the page uses it.
  const shots = ${JSON.stringify({ ...shots, ...ringShots })};
  const shot = shots[new URLSearchParams(location.search).get("shot")] ?? shots.cyber;
  const level = ${JSON.stringify(level)};
  if (shot.up) Object.assign(level, { objects: [{ ...level.objects[0], id: "obj_ring", position: [0, 0, 0], yaw: 0 }], markers: level.markers.map((m) => ({ ...m, position: [500, 500, 0] })), zips: [] });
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
      if (shot.view) post({ type: "view", force: true, view: shot.view });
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
  // Printed as text, the browser draws hardly any frames, and a handle needs one after each step.
  if (new URLSearchParams(location.search).has("turn")) window.requestAnimationFrame = (draw) => setTimeout(() => draw(performance.now()), 16);
  window.pageErrors = [];
  window.addEventListener("error", (e) => window.pageErrors.push(e.message));
</script>
<script src="${pathToFileURL(script).href}"></script>
<script>
  // --check, the ring: a pull along it turns the object by the angle pulled, however far it is.
  if (new URLSearchParams(location.search).has("turn")) {
    const canvas = document.getElementById("view");
    // A made-up pointer cannot be captured.
    canvas.setPointerCapture = canvas.releasePointerCapture = () => {};
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fire = (type, [x, y]) => canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: type === "pointermove" ? -1 : 0, pointerType: "mouse", bubbles: true }));
    // Where a point of the ring is on the page: the ring is a fixed share of the camera's distance.
    const ring = (deg) => {
      const r = canvas.getBoundingClientRect(), half = r.height / 2 / Math.tan((25 * Math.PI) / 180), size = (0.5 * 1.9 * Math.tan((25 * Math.PI) / 180)) / 4;
      const x = size * Math.cos((deg * Math.PI) / 180), y = size * Math.sin((deg * Math.PI) / 180), away = 1 + y * Math.sqrt(1 - shot.up * shot.up);
      return [r.left + r.width / 2 + (x / away) * half, r.top + r.height / 2 - ((y * shot.up) / away) * half];
    };
    setTimeout(async () => {
      const turned = {};
      for (const [from, to] of [[0, -45], [0, -90], [-90, -45], [-45, -170]]) {
        post({ type: "doc", level, error: null, problems: [], linkNames: {}, skyImage: null });
        post({ type: "state", selection: { kind: "object", id: "obj_ring" } });
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", bubbles: true }));
        await wait(100);
        const at = window.previewLog.length;
        // A frame between them, as with a real mouse: the handle is ready one frame after it is pointed at.
        fire("pointermove", ring(from));
        await wait(50);
        fire("pointerdown", ring(from));
        for (let i = 1; i <= 5; i++) {
          await wait(20);
          fire("pointermove", ring(from + ((to - from) * i) / 5));
        }
        fire("pointerup", ring(to));
        turned[from + " to " + to] = { pulled: to - from, turned: window.previewLog.slice(at).find((m) => m.type === "patch")?.patch.yaw ?? null };
      }
      // A slide with the right button, up the page: the view goes down, and stops at the ground.
      const slide = (type, y, button) => canvas.dispatchEvent(new PointerEvent(type, { clientX: 300, clientY: y, button, pointerType: "mouse", bubbles: true }));
      slide("pointerdown", 800, 2);
      for (let y = 700; y >= 100; y -= 100) {
        await wait(20);
        slide("pointermove", y, -1);
      }
      slide("pointerup", 100, 2);
      await wait(600);
      const view = window.previewLog.filter((m) => m.type === "view").pop()?.view;
      // A model added where it can be seen leaves the view alone; one too small to make out is looked at.
      const added = {}, far = [300, 250, 0];
      for (const [name, x, y, r] of [["near", view.tx, view.ty, 2], ["far", ...far.slice(0, 2), 1]]) {
        const from = window.previewLog.length;
        post({ type: "added", box: { min: [x - r, y - r, 0], max: [x + r, y + r, 2 * r] } });
        await wait(600);
        const v = window.previewLog.slice(from).filter((m) => m.type === "view").pop()?.view;
        added[name] = v ? { at: [v.tx, v.ty, v.tz].map(Math.round), next: window.previewLog.slice(from).filter((m) => m.type === "view").pop().centre.map(Math.round), from: Math.round(Math.hypot(v.px - v.tx, v.py - v.ty, v.pz - v.tz)) } : null;
      }
      const pre = document.createElement("pre");
      pre.id = "check";
      pre.textContent = JSON.stringify({ view, turned, added, errors: window.pageErrors });
      document.body.appendChild(pre);
    }, 1000);
  }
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
  "--allow-file-access-from-files", `--user-data-dir=${profile}`, "--window-size=1600,900", "--force-device-scale-factor=1",
];

// In real time, over the browser's own debugging port (this PC only, a port of its own choice): with simulated time
// (--virtual-time-budget) the sample level's page never ended on 2026-12-31, with the game running beside it.
// The pages side by side, each browser with a profile of its own. `read(page)` gives the answer, or nothing while there is none.
async function inBrowser(query, name, what, read) {
  const own = flags.map((f) => (f.startsWith("--user-data-dir=") ? `${f}-${name}` : f));
  const child = spawn(browser, [...own, "--remote-debugging-port=0", `${pathToFileURL(page).href}?${query}`], { stdio: ["ignore", "ignore", "pipe"] });
  const end = Date.now() + 60000, late = () => new Error(`The page did not finish ${what} (${name}) in a minute.`);
  const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
  try {
    let said = "";
    child.stderr.on("data", (d) => (said += d));
    let host;
    while (!(host = /ws:\/\/([^/\s]+)\//.exec(said)?.[1])) {
      if (Date.now() > end || child.exitCode !== null) throw late();
      await wait();
    }
    let target;
    while (!(target = (await (await fetch(`http://${host}/json`)).json()).find((t) => t.type === "page"))) {
      if (Date.now() > end) throw late();
      await wait();
    }
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, failed) => ((socket.onopen = done), (socket.onerror = () => failed(late()))));
    const answers = new Map();
    let next = 1;
    socket.onmessage = (m) => {
      const { id, result } = JSON.parse(m.data);
      answers.get(id)?.(result);
      answers.delete(id);
    };
    const send = (method, params) => new Promise((done) => {
      answers.set(next, done);
      socket.send(JSON.stringify({ id: next++, method, params }));
      setTimeout(done, 20000);
    });
    const value = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;
    for (;;) {
      const found = await read({ send, value, wait });
      if (found) return found;
      if (Date.now() > end) throw late();
      await wait();
    }
  } finally {
    child.kill();
  }
}

// --check: the page after its clicks and keys; the answers are in its <pre id="check">.
if (process.argv.includes("--check")) {
  const answer = (query, name) => inBrowser(query, name, "its checks", async ({ value }) => {
    const text = await value('document.getElementById("check")?.textContent');
    return text && JSON.parse(text);
  });
  const [results, ring, low] = await Promise.all([answer("shot=cyber&check", "check"), answer("shot=ring&turn", "turn"), answer("shot=low&turn", "low")]);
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
  for (const [from, { turned, view, added, errors }] of Object.entries({ "from 45 degrees up": ring, "from low": low })) {
    if (errors.length) failed++, console.log(`FAIL errors while turning ${from}: ${errors.join("; ")}`);
    for (const [name, t] of Object.entries(turned)) {
      const ok = t.turned !== null && Math.abs(t.turned - t.pulled) <= 1;
      if (!ok) failed++;
      console.log(`${ok ? "ok  " : "FAIL"} the ring pulled ${name}, ${from}: ${t.pulled} degrees pulled, ${t.turned} turned`);
    }
    const looked = !added.near && !!added.far && added.far.at.join() === "300,250,0" && added.far.next.join() === "300,250,0" && added.far.from < 30;
    if (!looked) failed++;
    console.log(`${looked ? "ok  " : "FAIL"} the view goes to a model added out of sight, and only then, ${from}: ${JSON.stringify(added)}`);
    const above = !!view && view.tz >= -0.01 && view.tz < 1 && view.pz >= -0.01;
    if (!above) failed++;
    console.log(`${above ? "ok  " : "FAIL"} a long slide down ${from} stops at the ground: ${JSON.stringify(view)}`);
  }
  if (!results.wheel.zoomed) failed++;
  console.log(`${results.wheel.zoomed ? "ok  " : "FAIL"} the wheel over a label zooms: ${results.wheel.before} to ${results.wheel.after}`);
  console.log(`points made after: ${results.waited - 500} ms of the page's time`);
  console.log(`page size: ${results.size.join(" x ")}`);
  console.log(`status strip: ${results.status}`);
  console.log(`switched on: ${results.tools.join(", ")}`);
  process.exit(failed ? 1 : 0);
}

// The pictures, side by side, each taken once the models are read, their points are made and two seconds have passed.
const onlyAt = process.argv.indexOf("--only"), only = onlyAt < 0 ? Object.keys(shots) : process.argv[onlyAt + 1].split(",");
for (const name of only) if (!Object.hasOwn(shots, name)) throw new Error(`--only takes ${Object.keys(shots).join(", ")}`);
await Promise.all(only.map(async (name) => {
  const target = path.join(out, `${name}.png`);
  fs.rmSync(target, { force: true });
  const { data, errors } = await inBrowser(`shot=${name}`, name, "its picture", async ({ send, value, wait }) => {
    const ready = 'window.previewLog?.some((m) => m.type === "counts") && document.getElementById("work").innerText.trim() === ""';
    if (!(await value(ready))) return undefined;
    await wait(2000);
    if (!(await value(ready))) return undefined;
    const shot = await send("Page.captureScreenshot", { format: "png" });
    return shot?.data && { data: shot.data, errors: JSON.parse((await value("JSON.stringify(window.pageErrors)")) ?? "[]") };
  });
  fs.writeFileSync(target, Buffer.from(data, "base64"));
  console.log(`Wrote ${target}`);
  if (errors.length) {
    console.error(`Errors in the page (${name}): ${errors.join("; ")}`);
    process.exitCode = 1;
  }
}));
