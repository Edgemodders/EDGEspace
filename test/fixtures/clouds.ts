import type { GameJson } from "../../src/bake/files";

// Stand-ins for the game's files: written here by hand with only what the bake looks at, nothing
// copied from the game. tools/bake/check-cloud.mjs runs the same code on the real ones.
const name = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const ref = (v: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: "Default" });
const file = (root: GameJson): GameJson => ({ Header: {}, Data: { Version: 195, RootChunk: root, EmbeddedFiles: [] } });

export const texture = (): GameJson =>
  file({
    $type: "CBitmapTexture", width: 512, height: 512, setup: { rawFormat: "TRF_HDRFloat", compression: "TCM_None" },
    renderTextureResource: { renderResourceBlobPC: { HandleId: "0", Data: { header: { sizeInfo: { width: 512, height: 512 }, textureInfo: { textureDataSize: 4194304 } }, textureData: { Bytes: "" } } } },
  });
export const material = (n: number) => ({ $type: "CMaterialInstance", values: [{ $type: "rRef:ITexture", WorldPosTex: ref(`their\\pos${n}.xbm`) }, { $type: "Float", ParticleSize: 0.5 }, { $type: "rRef:ITexture", WorldColorTex: ref(`their\\col${n}.xbm`) }, { $type: "Float", WorldSize: 0.25 }] });
export const mesh = (): GameJson =>
  file({
    $type: "CMesh",
    appearances: [{ HandleId: "0", Data: { name: name("other"), chunkMaterials: [name("m0")] } }, { HandleId: "1", Data: { name: name("default"), chunkMaterials: [name("m1")] } }],
    materialEntries: [{ index: 0, isLocalInstance: 1, name: name("m0") }, { index: 1, isLocalInstance: 1, name: name("m1") }],
    localMaterialBuffer: { materials: [material(0), material(1)], rawData: { Data: { Files: [{ RootChunk: material(0) }, { RootChunk: material(1) }] } } },
  });
const part = (n: string): GameJson => ({
  $type: "entMeshComponent", id: `id ${n}`, name: name(n), mesh: ref("their\\soup.mesh"), meshAppearance: name("theirs"), numInstances: 1500, parentTransform: { HandleRefId: "2" },
  localTransform: { Position: { x: { Bits: 5 }, y: { Bits: 6 }, z: { Bits: 7 } }, Orientation: { $type: "Quaternion", i: 0, j: 0, k: 1, r: 0 } }, visualScale: { $type: "Vector3", X: 3, Y: 3, Z: 3 },
});
export const entity = (): GameJson =>
  file({
    $type: "entEntityTemplate",
    components: [part("a wall"), { $type: "entEffectSpawnerComponent", name: name("spawner") }, ...["04", "03", "02", "07", "01"].map((n) => part(`Cyberparticles${n}`))],
    resolvedDependencies: [ref("their\\soup.mesh")],
    // What the ground's entity is made from: the bake takes the same file for both.
    compiledData: { Type: "their package", Data: { Version: 4, Sections: 7, CruidDict: { "0": "9" }, Chunks: [{ $type: "theirs" }] } },
  });
