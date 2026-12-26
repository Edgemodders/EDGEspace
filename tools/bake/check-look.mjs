// Checks the bake's floor, sky, sun and darkness on the real game files (docs/design.md, step B1.2):
// bakes a level's surroundings through REDbridge and reads every file back. Passes when each mesh's
// corners stand where they were made, each piece wears its own colour and brightness, and the
// environment is dark. The game folder is only read; nothing is packed or installed.
//
//   node tools/bake/check-look.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// The out folder must not exist: this makes it, and leaves it for a look (files made from the
// game's are in it, so keep it outside the repo).
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, checker, readJson, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/look", "bake/write", "bake/shape", "bake/dome", "glb", "model"]);
const { check, end } = checker();

/** A game mesh's pieces: each one's corners, metres, from its 16-bit numbers. */
function corners(mesh) {
  const { header, renderBuffer } = mesh.renderResourceBlob.Data;
  const bytes = Buffer.from(renderBuffer.Bytes, "base64");
  const by = ["X", "Y", "Z"].map((a) => header.quantizationScale[a]), from = ["X", "Y", "Z"].map((a) => header.quantizationOffset[a]);
  return header.renderChunkInfos.map((c) => {
    const at = c.chunkVertices.byteOffsets.Elements[0], stride = c.chunkVertices.vertexLayout.slotStrides.Elements[0];
    return Array.from({ length: c.numVertices }, (_, i) => by.map((s, a) => (bytes.readInt16LE(at + i * stride + a * 2) / 32767) * s + from[a]));
  });
}

const bridge = startBridge(exe, game);
try {
  const started = Date.now();
  const source = path.join(out, "archive"), work = path.join(out, "work");
  fs.mkdirSync(work);
  const writer = new bake.BakeWriter(bridge.call, source, work);

  // A ground that is no square and no whole number of tiles, so a turned or mirrored mesh shows.
  const level = bake.newLevel("Check look");
  Object.assign(level.ground, { size: [2600, 1700], spacing: 50, color: "#ff8020" });
  Object.assign(level.sky, { top: "#101040", horizon: "#c04020" });
  Object.assign(level.sun, { azimuth: 90, elevation: 20, size: 8, color: "#ffd060", strength: 2 });
  const look = bake.levelLook(level);
  let count = 0, worst = 0;
  for (const f of look.files) {
    const name = f.path.split("\\").pop(), outFile = path.join(out, "json", `${name}.json`);
    await writer.write(f);
    await bridge.call("cr2w.fileToJson", { file: bake.onDisk(source, f.path), outFile });
    const root = readJson(outFile).Data.RootChunk;
    if (f.path === look.environment) {
      const areas = Object.fromEntries(root.renderAreaSettings.areaParameters.map((a) => [a.Data.$type, a.Data]));
      for (const [area, key] of [["AtmosphereAreaSettings", "sunColor"], ["AtmosphereAreaSettings", "skydomeColor"], ["LightAreaSettings", "sunColor"], ["LightAreaSettings", "moonColor"]]) {
        const v = areas[area][key].Elements;
        check(v.length === 1 && !v[0].Value.Red && !v[0].Value.Green && !v[0].Value.Blue && !v[0].Value.Alpha, `${name}: ${area}'s ${key} is not black`);
      }
      check(areas.CameraAreaSettings.automated === 0 && areas.CameraAreaSettings.cameraFarPlane >= 2 * look.radius, `${name}: the camera does not see across the dome`);
      console.log(`${name}: dark, the camera sees ${areas.CameraAreaSettings.cameraFarPlane} m`);
      continue;
    }

    // The corners, against the shape as it was made (the black sheet keeps the game's own).
    const pieces = corners(root);
    if (f.glb) {
      const made = bake.readGlb(f.glb());
      check(made.length === pieces.length, `${name}: ${pieces.length} pieces for ${made.length}`);
      made.forEach((m, i) => {
        const drawn = root.renderResourceBlob.Data.header.renderChunkInfos[i]?.numIndices;
        check(drawn === m.index.length, `${name}: piece ${i} has ${drawn / 3} triangles for ${m.index.length / 3}`);
        const got = pieces[i] ?? [];
        // The importer may put a piece's corners in another order, so each is looked for by place.
        const known = new Set(got.map((p) => p.map((v) => Math.round(v * 20)).join()));
        let missing = 0;
        for (let k = 0; k < m.positions.length; k += 3) {
          const p = [...m.positions.slice(k, k + 3)];
          const straight = got[k / 3];
          let off = straight ? Math.hypot(...p.map((v, a) => v - straight[a])) : Infinity;
          if (off > 0.05) {
            if (!known.has(p.map((v) => Math.round(v * 20)).join())) missing++;
            continue;
          }
          worst = Math.max(worst, off);
          count++;
        }
        check(!missing, `${name}: ${missing} of piece ${i}'s corners are not where they were made`);
      });
    }

    // The look: one, with a material for each piece, as it was made.
    const want = f.finish(readJson(outFile)).Data.RootChunk.localMaterialBuffer.materials;
    check(root.appearances.length === 1 && root.appearances[0].Data.name.$value === "default", `${name}: not one look`);
    root.appearances[0].Data.chunkMaterials.forEach((c, i) => {
      const entry = root.materialEntries.find((m) => m.name.$value === c.$value);
      check(JSON.stringify(root.localMaterialBuffer.materials[entry?.index]?.values) === JSON.stringify(want[i].values), `${name}: piece ${i} does not wear its own material`);
    });
    const glows = root.localMaterialBuffer.materials.map((m) => Object.assign({}, ...m.values)).filter((v) => v.EmissiveColor);
    const box = ["X", "Y", "Z"].map((a) => `${root.boundingBox.Min[a].toFixed(1)}..${root.boundingBox.Max[a].toFixed(1)}`).join(" ");
    console.log(`${name}: ${pieces.length} piece(s), ${pieces.reduce((s, p) => s + p.length, 0)} corners, box ${box}, ${glows.length ? `glow EV ${glows[0].EmissiveEV}, first colour ${["Red", "Green", "Blue"].map((c) => glows[0].EmissiveColor[c])}` : "black"}`);
  }
  for (const p of look.pieces) check(fs.existsSync(bake.onDisk(source, p.mesh)), `no file for ${p.mesh}`);
  console.log(`${look.pieces.length} pieces to place, ${look.files.length} files; ${count.toLocaleString("en-US")} corners in place, the farthest ${(worst * 1000).toFixed(2)} mm off`);
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} s, files in ${out}`);
} finally {
  bridge.stop();
}
end("the floor, the sky, the sun and the darkness read back as they were baked");
