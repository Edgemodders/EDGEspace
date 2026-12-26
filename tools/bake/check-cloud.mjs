// Checks the bake's clouds on the real game files (docs/design.md, step B1.1): reads the game's
// cloud texture, mesh and entity through REDbridge, bakes two objects from the test models, and
// reads every file back. Passes when every point comes back bit for bit and the files name each
// other. The game folder is only read; nothing is packed or installed.
//
//   node tools/bake/check-cloud.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// The out folder must not exist: this makes it, and leaves it for a look (about 60 MB, with files
// made from the game's in it, so keep it outside the repo).
import * as esbuild from "esbuild";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || !process.argv[i + 1]) throw new Error(`--${name} is missing (the usage is at the top of this file)`);
  return path.resolve(process.argv[i + 1]);
};
const exe = arg("bridge"), game = arg("game"), out = arg("out");
if (fs.existsSync(out)) throw new Error(`${out} is there already; name a new folder`);
if (!path.relative(root, out).startsWith("..") && !path.isAbsolute(path.relative(root, out))) throw new Error("Name a folder outside the repo: files made from the game's never go in it");
fs.mkdirSync(out, { recursive: true });

// The bake's own code, bundled as the extension's is.
const code = path.join(out, "bake.cjs");
await esbuild.build({
  stdin: { contents: 'export * from "./src/bake/cloud"; export * from "./src/bake/pictures"; export * from "./src/points";', resolveDir: root, loader: "ts" },
  bundle: true, platform: "node", format: "cjs", target: "node20", outfile: code, logLevel: "warning",
});
const bake = createRequire(import.meta.url)(code);

/** REDbridge over its stdin and stdout: JSON-RPC with a Content-Length line. */
const dotnet = path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "dotnet");
const child = spawn(exe, ["--game", game], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, env: fs.existsSync(path.join(dotnet, "shared")) ? { ...process.env, DOTNET_ROOT: dotnet } : process.env });
const waiting = new Map();
let buffer = Buffer.alloc(0), next = 1;
const failAll = (why) => {
  for (const w of waiting.values()) w.reject(new Error(why));
  waiting.clear();
};
child.on("error", (e) => failAll(`REDbridge did not start: ${e.message}`));
child.on("exit", (c) => failAll(`REDbridge ended (${c})`));
child.stdout.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const end = buffer.indexOf("\r\n\r\n");
    if (end < 0) return;
    const length = Number(/content-length:\s*(\d+)/i.exec(buffer.subarray(0, end).toString("latin1"))?.[1]);
    if (buffer.length < end + 4 + length) return;
    const msg = JSON.parse(buffer.subarray(end + 4, end + 4 + length).toString("utf8"));
    buffer = buffer.subarray(end + 4 + length);
    const w = waiting.get(msg.id);
    if (!w) continue;
    waiting.delete(msg.id);
    if (msg.error) w.reject(new Error(msg.error.message));
    else w.resolve(msg.result);
  }
});
const call = (method, params) =>
  new Promise((resolve, reject) => {
    const id = next++, body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
    waiting.set(id, { resolve, reject });
    child.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]));
  });

const problems = [];
const check = (ok, what) => {
  if (!ok) problems.push(what);
};
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const model = (name) => new Uint8Array(fs.readFileSync(path.join(root, "test", "fixtures", "models", name)));

try {
  const started = Date.now();
  const templates = {};
  for (const [kind, from] of Object.entries(bake.CLOUD_SOURCES)) {
    const file = path.join(out, "game-json", `${kind}.json`);
    await call("cr2w.toJson", { path: from, outFile: file });
    templates[kind] = readJson(file);
  }
  console.log(`read from the game: ${Object.keys(templates).join(", ")}`);

  const look = { density: 40, tint: "#19f3ff" };
  // One that fills a part of one chunk, and one at the most an object may have, 4 chunks.
  const objects = [
    { id: "obj_small", scale: 3, density: 200, file: "ring.glb" },
    { id: "obj_large", scale: 60, density: 100, file: "box.glb" },
  ];
  const source = path.join(out, "archive");
  for (const object of objects) {
    const points = await bake.objectPoints(model(object.file), object, look, bake.decodePicture);
    const files = bake.cloudFiles("check", object.id, points, templates);
    const back = new Map();
    for (const f of files) {
      const to = path.join(source, f.path), jsonFile = path.join(out, "json", `${path.basename(to)}.json`);
      fs.mkdirSync(path.dirname(jsonFile), { recursive: true });
      fs.writeFileSync(jsonFile, JSON.stringify(f.json()));
      await call("cr2w.fromJson", { outFile: to, jsonFile });
      await call("cr2w.fileToJson", { file: to, outFile: jsonFile });
      back.set(f.path, readJson(jsonFile).Data.RootChunk);
    }

    // From the entity down, as the game goes: its meshes, their textures, the points in them.
    const paths = bake.cloudPaths("check", object.id, points.count);
    const entity = back.get(paths.entity);
    const clouds = entity.components.filter((c) => c.$type === "entMeshComponent");
    check(entity.components.length === clouds.length + 1, `${object.id}: the entity has ${entity.components.length} parts`);
    check(clouds.length === bake.chunkCount(points.count), `${object.id}: ${clouds.length} clouds for ${points.count} points`);
    let same = 0;
    clouds.forEach((c, k) => {
      check(c.numInstances === 4096, `${object.id}: chunk ${k} is drawn ${c.numInstances} times`);
      const mesh = back.get(c.mesh.DepotPath.$value);
      if (!mesh) return check(false, `${object.id}: no mesh ${c.mesh.DepotPath.$value}`);
      const look = mesh.appearances.map((a) => a.Data).find((a) => a.name.$value === c.meshAppearance.$value);
      const entry = mesh.materialEntries.find((m) => m.name.$value === look.chunkMaterials[0].$value);
      const named = Object.assign({}, ...mesh.localMaterialBuffer.materials[entry.index].values);
      for (const [key, values] of [["WorldPosTex", points.positions], ["WorldColorTex", points.colors]]) {
        const texture = back.get(named[key].DepotPath.$value);
        if (!texture) {
          check(false, `${object.id}: no texture ${named[key].DepotPath.$value}`);
          continue;
        }
        const got = bake.textureNumbers({ Data: { RootChunk: texture } });
        const n = Math.min(bake.CHUNK_POINTS, points.count - k * bake.CHUNK_POINTS);
        let wrong = got.length === bake.CHUNK_POINTS * 4 ? 0 : 1;
        for (let i = 0; i < bake.CHUNK_POINTS && !wrong; i++) {
          const at = (k * bake.CHUNK_POINTS + (i % n)) * 3;
          for (let j = 0; j < 3; j++) if (!Object.is(got[i * 4 + j], values[at + j])) wrong++;
          if (got[i * 4 + 3] !== 1) wrong++;
        }
        check(!wrong, `${object.id}: chunk ${k}'s ${key} does not come back as it went in`);
        if (!wrong && key === "WorldPosTex") same += n;
      }
    });
    console.log(`${object.id}: ${points.count.toLocaleString("en-US")} points${points.capped ? " (the most one object gets)" : ""}, ${clouds.length} chunk(s), ${files.length} files, ${same.toLocaleString("en-US")} points the same`);
    check(same === points.count, `${object.id}: ${same} of ${points.count} points came back`);
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} s, files in ${out}`);
} finally {
  child.stdin.end();
  setTimeout(() => child.kill(), 2000).unref();
}
if (problems.length) {
  console.error(`FAILED:\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
} else console.log("PASSED: every point reads back as it was baked");
