// Checks the bake's clouds on the real game files (docs/design.md, step B1.1): reads the game's
// cloud texture, mesh and entity through REDbridge, packs three objects from the test models into
// shared chunks, and reads every file back. Passes when every point comes back where its object
// stands, bit for bit, and the files name each other. The game folder is only read; nothing is packed or installed.
//
//   node tools/bake/check-cloud.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// The out folder must not exist: this makes it, and leaves it for a look (about 60 MB, with files
// made from the game's in it, so keep it outside the repo).
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, checker, readJson, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/cloud", "bake/pictures", "bake/write", "points"]);
const model = (name) => new Uint8Array(fs.readFileSync(path.join(root, "test", "fixtures", "models", name)));
const { check, end } = checker();
const bridge = startBridge(exe, game);
try {
  const started = Date.now();
  const source = path.join(out, "archive"), work = path.join(out, "work");
  fs.mkdirSync(work);
  const writer = new bake.BakeWriter(bridge.call, source, work);
  const templates = {};
  for (const [kind, from] of Object.entries(bake.CLOUD_SOURCES)) templates[kind] = await writer.read(from);
  console.log(`read from the game: ${Object.keys(templates).join(", ")}`);

  const look = { density: 40, tint: "#19f3ff" };
  // The most one object may have, 4 chunks, then two that share the fifth: so there is a second entity.
  const objects = [
    { id: "obj_large", scale: 60, density: 100, file: "box.glb", position: [0, 0, 0], yaw: 0 },
    { id: "obj_small", scale: 3, density: 200, file: "ring.glb", position: [-700, 250, 12], yaw: 30 },
    { id: "obj_tiny", scale: 0.5, density: 200, file: "pyramid.glb", position: [3, -40, 0], yaw: -90 },
  ];
  const packer = new bake.CloudPacker("check", templates);
  const back = new Map();
  const put = async (f) => {
    await writer.write(f);
    const outFile = path.join(out, "json", `${path.basename(bake.onDisk(source, f.path))}.json`);
    await bridge.call("cr2w.fileToJson", { file: bake.onDisk(source, f.path), outFile });
    back.set(f.path, readJson(outFile).Data.RootChunk);
  };
  // What must come back: each object's points turned and placed, in this order.
  const places = [], colors = [];
  for (const object of objects) {
    const points = bake.objectPoints(await bake.modelSurface(model(object.file), bake.decodePicture), object, look);
    const turn = (object.yaw * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn), [px, py, pz] = object.position;
    const placed = new Float32Array(points.count * 3);
    for (let i = 0; i < placed.length; i += 3) placed.set([points.positions[i] * cos - points.positions[i + 1] * sin + px, points.positions[i] * sin + points.positions[i + 1] * cos + py, points.positions[i + 2] + pz], i);
    places.push(placed);
    colors.push(points.colors);
    for (const f of packer.add(points, object)) await put(f);
    console.log(`${object.id}: ${points.count.toLocaleString("en-US")} points${points.capped ? " (the most one object gets)" : ""}`);
  }
  for (const f of packer.end()) await put(f);
  const joined = (list) => {
    const all = new Float32Array(list.reduce((n, a) => n + a.length, 0));
    let at = 0;
    for (const a of list) all.set(a, (at += a.length) - a.length);
    return all;
  };
  const wanted = { WorldPosTex: joined(places), WorldColorTex: joined(colors) }, total = wanted.WorldPosTex.length / 3;
  check(packer.points === total && packer.chunks === bake.chunkCount(total), `${packer.points} points in ${packer.chunks} chunks for ${total}`);

  // From the entities down, as the game goes: their meshes, their textures, the points in them.
  let k = 0, same = 0;
  for (const cloud of packer.clouds) {
    const entity = back.get(cloud.path), parts = entity.components.filter((c) => c.$type === "entMeshComponent");
    check(entity.components.length === parts.length + 1, `${cloud.path} has ${entity.components.length} parts`);
    for (const c of parts) {
      const first = k * bake.CHUNK_POINTS, n = Math.min(bake.CHUNK_POINTS, total - first);
      check(c.numInstances === Math.ceil(n / 64), `chunk ${k} is drawn ${c.numInstances} times for ${n} points`);
      const mesh = back.get(c.mesh.DepotPath.$value);
      if (!check(mesh, `no mesh ${c.mesh.DepotPath.$value}`)) continue;
      const appearance = mesh.appearances.map((a) => a.Data).find((a) => a.name.$value === c.meshAppearance.$value);
      const entry = mesh.materialEntries.find((m) => m.name.$value === appearance.chunkMaterials[0].$value);
      const named = Object.assign({}, ...mesh.localMaterialBuffer.materials[entry.index].values);
      check(named.WorldSize > 0 && named.WorldSize === bake.worldSize(templates.mesh), `chunk ${k}'s material has WorldSize ${named.WorldSize}`);
      check(named.UnRevealTime === bake.REVEALED, `chunk ${k}'s material has UnRevealTime ${named.UnRevealTime}, so far points rise`);
      // The material multiplies every place by its WorldSize, so the places are kept divided by it.
      for (const [key, per] of [["WorldPosTex", named.WorldSize], ["WorldColorTex", 1]]) {
        const texture = back.get(named[key].DepotPath.$value);
        if (!check(texture, `no texture ${named[key].DepotPath.$value}`)) continue;
        const got = bake.textureNumbers({ Data: { RootChunk: texture } });
        let wrong = got.length === bake.CHUNK_POINTS * 4 ? 0 : 1;
        for (let i = 0; i < bake.CHUNK_POINTS && !wrong; i++) {
          const at = (first + (i % n)) * 3;
          for (let j = 0; j < 3; j++) if (!Object.is(got[i * 4 + j], Math.fround(wanted[key][at + j] / per))) wrong++;
          if (got[i * 4 + 3] !== 1) wrong++;
        }
        check(!wrong, `chunk ${k}'s ${key} does not come back as it went in`);
        if (!wrong && key === "WorldPosTex") same += n;
      }
      k++;
    }
  }
  check(same === total, `${same} of ${total} points came back`);
  console.log(`${total.toLocaleString("en-US")} points in ${packer.chunks} chunks and ${packer.clouds.length} entities, ${back.size} files, ${same.toLocaleString("en-US")} the same`);
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} s, files in ${out}`);
} finally {
  bridge.stop();
}
end("every point reads back as it was baked");
