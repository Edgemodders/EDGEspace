// Checks what V walks on (docs/design.md, B4) on the real game files. First the reader
// (test/fixtures/cooked.ts) is run on shapes of the game's own, so it knows what the game's are
// like; then the test models are made into shapes, written into meshes through REDbridge, and read
// back with it. Passes when every byte of ours comes back and follows the same rules. The game
// folder is only read; nothing is installed.
//
//   node tools/bake/check-walkable.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// The out folder must not exist: this makes it, and leaves it for a look (files made from the
// game's are in it, so keep it outside the repo).
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, checker, readJson, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/write", "bake/collider", "bake/ground", "bake/look", "bake/cloud", "glb", "../test/fixtures/cooked"]);
const { check, end } = checker();
const archive = path.join(out, "archive"), work = path.join(out, "work");
fs.mkdirSync(archive);
fs.mkdirSync(work);
const shapesOf = (json) => (json.Data.RootChunk.parameters.find((p) => p.Data.$type === "meshMeshParamPhysics")?.Data.physicsData?.Data.bodies ?? []).flatMap((b) => b.Data.collisionShapes.map((s) => s.Data));
const bridge = startBridge(exe, game);
try {
  const writer = new bake.BakeWriter(bridge.call, archive, work);
  let theirs = 0;
  const found = (await bridge.call("archive.search", { query: "street_a_ramp", limit: 60 })).items.map((i) => i.name).filter((n) => n?.endsWith(".mesh"));
  for (const name of found.slice(0, 12)) {
    for (const s of shapesOf(await writer.read(name)).filter((x) => x.$type === "physicsColliderMesh")) {
      theirs++;
      try {
        bake.readCooked(Buffer.from(s.compiledGeometryBuffer.Bytes, "base64"));
      } catch (e) {
        check(false, `the game's ${name}: ${e.message}`);
      }
    }
  }
  check(theirs > 0, "none of the game's ramps has such a shape, so the reader was not tried");
  console.log(`${theirs} shapes of the game's own read`);
  for (const [name, scale] of [["box", 1], ["pyramid", 25], ["ring", 12], ["ramp", 1], ["stairs", 1.5]]) {
    const form = bake.formOf(bake.readGlb(new Uint8Array(fs.readFileSync(path.join(root, "test", "fixtures", "models", `${name}.glb`))), true), scale), cooked = bake.cookedForm(form);
    const mesh = `mod\\check\\${name}.mesh`;
    await writer.write({ path: mesh, from: bake.LOOK_SOURCES.plane, finish: (json) => bake.solidMesh(json, { cooked }) });
    await bridge.call("cr2w.fileToJson", { file: bake.onDisk(archive, mesh), outFile: path.join(out, "mesh.json") });
    const shapes = shapesOf(readJson(path.join(out, "mesh.json"))), bytes = Buffer.from(shapes[0]?.compiledGeometryBuffer?.Bytes ?? "", "base64");
    check(shapes.length === 1 && shapes[0].$type === "physicsColliderMesh", `${name} has ${shapes.length} shapes`);
    if (!check(bytes.equals(Buffer.from(cooked)), `${name}'s shape came back changed: ${bytes.length} bytes for ${cooked.length}`)) continue;
    const back = bake.readCooked(bytes);
    console.log(`${name} at ${scale}: ${back.corners.length} corners, ${back.triangles.length} triangles, ${back.ends} ends ${back.deep} deep, ${bytes.length} bytes`);
  }
} finally {
  bridge.stop();
}
end("what V walks on is written as the game keeps it");
