// The materials a level's own meshes wear, and giving them to a mesh. Two are the game's plain metal (`metal_base`): black all over, and black with a glow. Its glow takes its colour from
// EmissiveColor only (a picture there gives brightness and no colour: the spike, 2026-12-21), so
// every colour is a material of its own. The third, a solid's, glows with its picture's own colours.
import type { Vec3 } from "../model";
import { cname, copy, resourcePath, unlike, type GameJson } from "./files";

/**
 * The game's television adverts' material: it glows in its picture's own colours, evenly from dark
 * to bright (test B3, 2026-12-31). At EV 0 and below it gives no light at all.
 * Tried beside it: `proxy_ad` stays black, `parallaxscreen` darkens the dark sides, `signages` is
 * white all over.
 */
const TELEVISION = "base\\fx\\shaders\\television_ad.mt";
/** A television without what makes it one: the whole picture, still, without lines or shine. */
const PLAIN_TELEVISION = { TilesWidth: 1, TilesHeight: 1, PlaySpeed: 0, InterlaceLines: 0, BlackLinesIntensity: 0, Roughness: 1 };
const METAL = "engine\\materials\\metal_base.remt";
const WHITE = "engine\\textures\\editor\\white.xbm";
const ref = (path: string): GameJson => ({ DepotPath: resourcePath(path), Flags: "Default" });
const instance = (values: GameJson[], base = METAL): GameJson => ({
  $type: "CMaterialInstance", audioTag: cname("None"), baseMaterial: ref(base), cookingPlatform: "PLATFORM_None", enableMask: 0, metadata: null, resourceVersion: 4, values,
});
const BLACK: GameJson = { $type: "Vector4", BaseColorScale: { $type: "Vector4", W: 0, X: 0, Y: 0, Z: 0 } };

/** Black, without shine. */
export const black = (): GameJson => instance([copy(BLACK)]);

/** A glow in a colour (the screen's bytes, 0 to 255) at a brightness in EV: each step doubles it. */
export const glow = ([Red, Green, Blue]: Vec3, ev: number): GameJson =>
  instance([copy(BLACK), { $type: "Color", EmissiveColor: { $type: "Color", Alpha: 255, Blue, Green, Red } }, { $type: "Float", EmissiveEV: ev }, { $type: "rRef:ITexture", Emissive: ref(WHITE) }]);

/**
 * A picture (`.xbm`) that glows in its own colours at a brightness in EV. `more`: other numbers of the
 * material. With an `AlphaThreshold` what is fainter than it is see-through, which needs the
 * material's mask on: without it the game draws the whole pane (test B7).
 */
export const picture = (path: string, ev: number, more: Record<string, number> = {}): GameJson => ({
  ...instance([{ $type: "rRef:ITexture", AdTexture: ref(path) }, ...Object.entries({ EmissiveEV: ev, ...PLAIN_TELEVISION, ...more }).map(([name, value]) => ({ $type: "Float", [name]: value }))], TELEVISION),
  enableMask: more.AlphaThreshold ? 1 : 0,
});

/**
 * A mesh with these materials and one look, "default": material i on the mesh's piece i. All the
 * looks and materials it had are taken out.
 */
export function wear(mesh: GameJson, materials: GameJson[]): GameJson {
  const out = copy(mesh);
  const root = out?.Data?.RootChunk;
  if (root?.$type !== "CMesh") throw unlike("mesh", "not a mesh");
  const buffer = root.localMaterialBuffer;
  if (!Array.isArray(buffer?.materials)) throw unlike("mesh", "no materials of its own");
  const pieces = root.renderResourceBlob?.Data?.header?.renderChunkInfos?.length;
  if (pieces !== materials.length) throw new Error(`The mesh has ${pieces} pieces for ${materials.length} materials`);
  const names = materials.map((_, i) => `m${i}`);
  // The JSON holds each material twice, in the list and in the raw buffer: both are written.
  buffer.materials = materials;
  if (buffer.rawData?.Data?.Files) buffer.rawData.Data.Files = materials.map((m) => ({ Version: 195, BuildVersion: 0, RootChunk: copy(m), EmbeddedFiles: [] }));
  root.materialEntries = names.map((n, index) => ({ $type: "CMeshMaterialEntry", index, isLocalInstance: 1, name: cname(n) }));
  // The file's other parts carry small handle ids: the look's is clear of them.
  root.appearances = [{ HandleId: "1000", Data: { $type: "meshMeshAppearance", chunkMaterials: names.map(cname), name: cname("default"), tags: [] } }];
  root.preloadLocalMaterialInstances = [];
  root.localMaterialInstances = [];
  root.externalMaterials = [];
  root.preloadExternalMaterials = [];
  return out;
}
