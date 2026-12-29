// Checks the bake's clouds on the real game files (docs/design.md, step B1.1): reads the game's
// cloud texture, mesh and entity through REDbridge, bakes two objects from the test models, and
// reads every file back. Passes when every point comes back bit for bit and the files name each
// other. The game folder is only read; nothing is packed or installed.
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
  // One that fills a part of one chunk, and one at the most an object may have, 4 chunks.
  const objects = [
    { id: "obj_small", scale: 3, density: 200, file: "ring.glb" },
    { id: "obj_large", scale: 60, density: 100, file: "box.glb" },
  ];
  for (const object of objects) {
    const points = await bake.objectPoints(model(object.file), object, look, bake.decodePicture);
    const files = bake.cloudFiles("check", object.id, points, templates);
    const back = new Map();
    for (const f of files) {
      await writer.write(f);
      const outFile = path.join(out, "json", `${path.basename(bake.onDisk(source, f.path))}.json`);
      await bridge.call("cr2w.fileToJson", { file: bake.onDisk(source, f.path), outFile });
      back.set(f.path, readJson(outFile).Data.RootChunk);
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
      if (!check(mesh, `${object.id}: no mesh ${c.mesh.DepotPath.$value}`)) return;
      const look = mesh.appearances.map((a) => a.Data).find((a) => a.name.$value === c.meshAppearance.$value);
      const entry = mesh.materialEntries.find((m) => m.name.$value === look.chunkMaterials[0].$value);
      const named = Object.assign({}, ...mesh.localMaterialBuffer.materials[entry.index].values);
      check(named.WorldSize > 0 && named.WorldSize === bake.worldSize(templates.mesh), `${object.id}: chunk ${k}'s material has WorldSize ${named.WorldSize}`);
      // The material multiplies every place by its WorldSize, so the places are kept divided by it.
      for (const [key, values, per] of [["WorldPosTex", points.positions, named.WorldSize], ["WorldColorTex", points.colors, 1]]) {
        const texture = back.get(named[key].DepotPath.$value);
        if (!check(texture, `${object.id}: no texture ${named[key].DepotPath.$value}`)) continue;
        const got = bake.textureNumbers({ Data: { RootChunk: texture } });
        const n = Math.min(bake.CHUNK_POINTS, points.count - k * bake.CHUNK_POINTS);
        let wrong = got.length === bake.CHUNK_POINTS * 4 ? 0 : 1;
        for (let i = 0; i < bake.CHUNK_POINTS && !wrong; i++) {
          const at = ((k * bake.CHUNK_POINTS + i) % points.count) * 3;
          for (let j = 0; j < 3; j++) if (!Object.is(got[i * 4 + j], Math.fround(values[at + j] / per))) wrong++;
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
  bridge.stop();
}
end("every point reads back as it was baked");
