// Checks solid objects on the real game files (docs/design.md, B3): bakes the test models as solids
// and reads the files back. Passes when every triangle stands where the model has it, looks the
// same way and shows the same colours, and the materials name the pictures. The game folder is only
// read; nothing is installed.
//
//   node tools/bake/check-solid.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// The out folder must not exist: this makes it, and leaves it for a look (files made from the
// game's are in it, so keep it outside the repo).
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, checker, readJson, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/write", "bake/shape", "bake/solid", "bake/materials", "bake/look", "bake/pictures", "glb", "surface", "model"]);
const { check, end } = checker();
const archive = path.join(out, "archive"), work = path.join(out, "work");
fs.mkdirSync(archive);
fs.mkdirSync(work);
const bridge = startBridge(exe, game);
try {
  const writer = new bake.BakeWriter(bridge.call, archive, work), sun = { ...bake.newLevel("Any").sun, azimuth: 80 };
  for (const [name, under] of [["box", 0], ["ring", 0.02], ["crate", 0], ["tiles", 0]]) {
    const parts = bake.readGlb(new Uint8Array(fs.readFileSync(path.join(root, "test", "fixtures", "models", `${name}.glb`))), true);
    await bake.loadPictures(parts, bake.decodePicture);
    const solid = bake.solidOf(parts, sun, 0, under);
    const pictures = solid.pictures.map((p, i) => ({ path: `mod\\check\\${name}_${i}.xbm`, exact: p.exact, png: () => bake.encodePng(p.pixels) }));
    for (const p of pictures) await writer.writePicture(p);
    const mesh = `mod\\check\\${name}.mesh`;
    await writer.write({ path: mesh, from: bake.LOOK_SOURCES.plane, glb: () => bake.shapeGlb(solid.shapes), finish: (json) => bake.wear(json, solid.shapes.map((s) => bake.picture(pictures[s.picture].path, bake.GLOW_EV.solid))) });

    // The pictures, as REDbridge reads them back.
    for (const [i, p] of pictures.entries()) {
      const file = bake.onDisk(archive, p.path), png = path.join(out, `${name}_${i}.png`);
      await bridge.call("texture.fileToPng", { file, outFile: png });
      const got = await bake.decodePicture({ bytes: new Uint8Array(fs.readFileSync(png)), mime: "" }), want = solid.pictures[i].pixels;
      let worst = 0, sum = 0;
      if (check(got.width === want.width && got.height === want.height, `${name}'s picture is ${got.width} x ${got.height}`))
        want.data.forEach((v, k) => { if (k % 4 < 3) { const d = Math.abs(v - got.data[k]); worst = Math.max(worst, d); sum += d; } });
      // Packed as the game's colour pictures are, a pixel may be a little off.
      check(p.exact ? worst === 0 : sum / (want.data.length * 0.75) < 2, `${name}'s picture is off by ${worst} at most, ${(sum / (want.data.length * 0.75)).toFixed(2)} in the mean`);
      await bridge.call("cr2w.fileToJson", { file, outFile: path.join(out, "xbm.json") });
      const x = readJson(path.join(out, "xbm.json")).Data.RootChunk, info = x.renderTextureResource.renderResourceBlobPC.Data.header.textureInfo;
      check(x.setup.isGamma === 1 && (info.mipCount === 1) === p.exact, `${name}'s picture has gamma ${x.setup.isGamma} and ${info.mipCount} sizes`);
      console.log(`${name}: a picture of ${got.width} x ${got.height}, ${x.setup.compression}, ${info.mipCount} sizes, off by ${worst} at most`);
    }

    // The mesh, exported again: every triangle in its place, facing the same way, with the same places on the picture.
    const file = bake.onDisk(archive, mesh), raw = path.join(out, "raw");
    const done = await bridge.call("project.export", { file, archiveDir: archive, rawDir: raw, options: { meshBinary: true, meshMaterials: false } });
    const glb = path.join(raw, (done.written ?? done.Written).find((f) => f.endsWith(".glb")));
    const back = bake.readGlb(new Uint8Array(fs.readFileSync(glb)), true);
    check(back.length === solid.shapes.length, `${name} has ${back.length} pieces`);
    let off = 0, turned = 1;
    back.forEach((p, i) => {
      const s = solid.shapes[i];
      check((p.index?.length ?? 0) === s.index.length, `${name}'s piece ${i} has ${p.index?.length} corners`);
      for (let k = 0; k < s.index.length; k++) {
        const a = p.index[k] * 3, b = s.index[k] * 3;
        for (let j = 0; j < 3; j++) off = Math.max(off, Math.abs(p.positions[a + j] - s.positions[b + j]));
        turned = Math.min(turned, [0, 1, 2].reduce((sum, j) => sum + p.normals[a + j] * s.normals[b + j], 0));
      }
    });
    check(off < 0.0005 && turned > 0.99, `${name}'s corners are off by ${off} m and turned to ${turned}`);
    await bridge.call("cr2w.fileToJson", { file, outFile: path.join(out, "mesh.json") });
    const m = readJson(path.join(out, "mesh.json")).Data.RootChunk;
    m.localMaterialBuffer.materials.forEach((x, i) => {
      const values = Object.assign({}, ...x.values);
      check(x.baseMaterial.DepotPath.$value === "base\\fx\\shaders\\television_ad.mt" && values.AdTexture.DepotPath.$value === pictures[solid.shapes[i].picture].path && values.EmissiveEV === bake.GLOW_EV.solid && values.TilesWidth === 1 && values.TilesHeight === 1 && values.PlaySpeed === 0 && values.InterlaceLines === 0 && values.BlackLinesIntensity === 0, `${name}'s material ${i} is another`);
    });
    // The places on the picture, straight from the glTF: the reader above keeps them only with a picture.
    const uvs = uvsOf(glb);
    const wrong = solid.shapes.reduce((n, s, i) => n + s.uvs.filter((v, k) => Math.abs(v - uvs[i][k]) > 1 / 4096).length, 0);
    check(!wrong, `${name} has ${wrong} places on its picture that moved`);
    console.log(`${name}: ${solid.triangles} triangles, off by ${(off * 1000).toFixed(3)} mm at most`);
  }
} finally {
  bridge.stop();
}
end("solids keep their shape, their facings and their colours");

/** Each piece's TEXCOORD_0, floats. */
function uvsOf(file) {
  const b = fs.readFileSync(file), length = b.readUInt32LE(12), gltf = JSON.parse(b.subarray(20, 20 + length)), bin = b.subarray(28 + length);
  return gltf.nodes.filter((n) => n.mesh !== undefined).map((n) => {
    const a = gltf.accessors[gltf.meshes[n.mesh].primitives[0].attributes.TEXCOORD_0], v = gltf.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? 8;
    return Array.from({ length: a.count * 2 }, (_, i) => bin.readFloatLE(at + (i >> 1) * step + (i & 1) * 4));
  });
}
