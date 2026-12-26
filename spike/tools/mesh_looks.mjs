// Cyberspace spike: shared helpers for giving a mesh a set of looks, one local material per look and
// one appearance each, so the app chooses a look with world.spawn's meshAppearance.
// Works on meshes whose local materials sit in localMaterialBuffer (an imported mesh, the game's
// emissive sphere); both copies are written: the list and the raw buffer (headers rebuilt on save).

const cname = (v) => ({ $type: 'CName', $storage: 'string', $value: v });
const ref = (path) => ({ DepotPath: { $type: 'ResourcePath', $storage: 'string', $value: path }, Flags: 'Default' });
const instance = (base, values) => ({
  $type: 'CMaterialInstance',
  audioTag: cname('None'),
  baseMaterial: ref(base),
  cookingPlatform: 'PLATFORM_None',
  enableMask: 0,
  metadata: null,
  resourceVersion: 4,
  values,
});
const color = ([r, g, b], a = 255) => ({ $type: 'Color', Alpha: a, Blue: b, Green: g, Red: r });

// A plain glow: metal_base, black base colour, a white Emissive texture, a colour and an EV.
export const glow = (rgb, ev) =>
  instance('engine\\materials\\metal_base.remt', [
    { $type: 'Vector4', BaseColorScale: { $type: 'Vector4', W: 0, X: 0, Y: 0, Z: 0 } },
    { $type: 'Color', EmissiveColor: color(rgb) },
    { $type: 'Float', EmissiveEV: ev },
    { $type: 'rRef:ITexture', Emissive: ref('engine\\textures\\editor\\white.xbm') },
  ]);

// An additive see-through glow (the game's hud_markers_transparent.mt, as the template mesh's
// scanline looks use it): for the sun's haze shells. How its numbers behave is for the test to say.
export const additive = (rgb, mult) =>
  instance('base\\fx\\shaders\\hud_markers_transparent.mt', [
    { $type: 'Float', AdditiveAlphaBlend: 1 },
    { $type: 'rRef:ITexture', Diffuse: ref('engine\\textures\\small_white.xbm') },
    { $type: 'Color', Color: color(rgb) },
    { $type: 'Color', Second_Color: color(rgb) },
    { $type: 'Float', ColorMultiplier: mult },
  ]);

// looks: [[name, material], ...]; the first is also "default".
export function setLooks(mesh, looks) {
  const root = mesh.Data.RootChunk;
  const buf = root.localMaterialBuffer;
  buf.materials = looks.map(([, m]) => m);
  if (buf.rawData?.Data?.Files) buf.rawData.Data.Files = looks.map(([, m]) => ({ Version: 195, BuildVersion: 0, RootChunk: m, EmbeddedFiles: [] }));
  root.materialEntries = looks.map(([n], i) => ({ $type: 'CMeshMaterialEntry', index: i, isLocalInstance: 1, name: cname(n) }));
  // Handle ids must be unique in the file (the render blob and others carry small ones), so the
  // appearances take ids from 1000 up.
  const appearance = (id, name, mat) => ({ HandleId: String(1000 + id), Data: { $type: 'meshMeshAppearance', chunkMaterials: [cname(mat)], name: cname(name), tags: [] } });
  root.appearances = [appearance(0, 'default', looks[0][0]), ...looks.map(([n], i) => appearance(i + 1, n, n))];
  root.preloadLocalMaterialInstances = [];
  root.localMaterialInstances = [];
  root.forceLoadAllAppearances = 0;
  return mesh;
}

// The colours the app offers for the grid and the sun, by name (0 to 255).
export const COLOURS = {
  cyan: [40, 200, 255],
  magenta: [255, 40, 200],
  purple: [150, 60, 255],
  orange: [255, 130, 30],
  yellow: [255, 220, 90],
  red: [255, 40, 40],
  green: [40, 255, 120],
  white: [235, 240, 255],
};
