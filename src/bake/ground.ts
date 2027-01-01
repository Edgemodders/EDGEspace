// What is solid and unseen: the ground V stands on, boxes with their tops at the level's 0, under
// its lines, and the surface of each walkable object (collider.ts). A mesh that holds the shape and
// an entity that carries it, as the spike's ground did: V stood on that one, alone and in a sector
// of our own (2026-12-14 and 12-18). The game's plain collision node would need no files, and is not
// used: a box written that way did nothing in EDGEbuilder's test in the game.
import type { LevelFile, Vec2, Vec3 } from "../model";
import { CLOUD_SOURCES } from "./cloud";
import { cname, copy, levelFolder, resourcePath, unlike, type GameJson, type MadeFrom } from "./files";
import { LOOK_SOURCES } from "./look";
import { black, wear } from "./materials";

/** The largest box that has held V in the game, metres a side. A larger ground is several. */
export const MOST = 4000;
const THICK = 4;
/** How far the solid runs past the level's ground on each side, metres. */
const PAST = 100;

/** The solid's size, metres. */
export const solidSize = (level: Pick<LevelFile, "ground">): Vec2 => [level.ground.size[0] + 2 * PAST, level.ground.size[1] + 2 * PAST];

export interface LevelGround {
  files: MadeFrom[];
  entity: string;
  /** Where each box stands: its top's middle. */
  places: Vec3[];
  /** One box, metres. */
  box: Vec3;
}

export function levelGround(level: LevelFile): LevelGround {
  const folder = levelFolder(level.id), mesh = `${folder}\\ground.mesh`, entity = `${folder}\\ground.ent`;
  const size = solidSize(level), n = size.map((s) => Math.ceil(s / MOST));
  const box: Vec3 = [size[0] / n[0], size[1] / n[1], THICK];
  const places: Vec3[] = [];
  for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) places.push([(x + 0.5) * box[0] - size[0] / 2, (y + 0.5) * box[1] - size[1] / 2, 0]);
  return {
    files: [
      { path: mesh, from: LOOK_SOURCES.plane, finish: (json) => solidMesh(json, { box }) },
      { path: entity, from: CLOUD_SOURCES.entity, finish: (json) => solidEntity(json, mesh) },
    ],
    entity,
    places,
    box,
  };
}

const vector3 = (X: number, Y: number, Z: number): GameJson => ({ $type: "Vector3", X, Y, Z });
const transform = (Z = 0): GameJson => ({ $type: "Transform", orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 }, position: { $type: "Vector4", W: 0, X: 0, Y: 0, Z } });
const filter = (preset: string, query: [string, string], simulation: [string, string]): GameJson => ({
  $type: "physicsFilterData",
  customFilterData: null,
  preset: cname(preset),
  queryFilter: { $type: "physicsQueryFilter", mask1: query[0], mask2: query[1] },
  simulationFilter: { $type: "physicsSimulationFilter", mask1: simulation[0], mask2: simulation[1] },
});

/** A box with its top at 0, metres; or a shape made ready for the game's physics (`cookedForm`). */
export type SolidForm = { box: Vec3 } | { cooked: Uint8Array };

/** A mesh with one solid shape as its physics. What the mesh shows is never drawn: the entity hides it. */
export function solidMesh(template: GameJson, form: SolidForm): GameJson {
  const out = wear(template, [black()]);
  // Handle ids clear of the file's own and of the look's (materials.ts), and the buffer's too; its flags are those the game's own have.
  let id = 1001;
  const handle = (Data: GameJson): GameJson => ({ HandleId: String(id++), Data });
  const common = {
    filterData: handle(filter("World Static", ["0", "143769604"], ["376836", "5070"])),
    isImported: 0,
    isQueryShapeOnly: 0,
    localToBody: transform("box" in form ? -form.box[2] / 2 : 0),
    material: cname("metal.physmat"),
    materialApperanceOverrides: [],
    tag: cname("None"),
    volumeModifier: 1,
  };
  const shape =
    "box" in form
      ? { $type: "physicsColliderBox", ...common, halfExtents: vector3(form.box[0] / 2, form.box[1] / 2, form.box[2] / 2), isObstacle: 0 }
      : { $type: "physicsColliderMesh", ...common, compiledGeometryBuffer: { BufferId: "1000", Flags: 7471104, Bytes: Buffer.from(form.cooked).toString("base64") }, faceMaterials: [], unk1: 0, unk2: [] };
  const body = {
    $type: "physicsSystemBody",
    collisionShapes: [handle(shape)],
    isQueryBodyOnly: 0,
    localToModel: transform(),
    mappedBoneName: cname("None"),
    mappedBoneToBody: transform(),
    name: cname("ground"),
    params: {
      $type: "physicsSystemBodyParams", angularDamping: 0.25, comOffset: transform(), inertia: vector3(1, 1, 1), linearDamping: 0.75, mass: 100,
      maxAngularVelocity: -1, maxContactImpulse: -1, maxDepenetrationVelocity: -1, simulationType: "Static", solverIterationsCountPosition: 4, solverIterationsCountVelocity: 1,
    },
  };
  out.Data.RootChunk.parameters = [
    handle({ $type: "meshMeshParamPhysics", physicsData: handle({ $type: "physicsSystemResource", bodies: [handle(body)], cookingPlatform: "PLATFORM_None", joints: [] }) }),
  ];
  return out;
}

/** An entity that is that mesh, solid and unseen. Only the file's wrapping is the template's. */
export function solidEntity(template: GameJson, mesh: string): GameJson {
  const out = copy(template);
  const root = out?.Data?.RootChunk;
  if (root?.$type !== "entEntityTemplate" || !Array.isArray(root.compiledData?.Data?.Chunks)) throw unlike("cloud entity", "not an entity");
  const zero = () => ({ $type: "FixedPoint", Bits: 0 });
  const part = (filterData: GameJson): GameJson => ({
    $type: "entPhysicalMeshComponent",
    LODMode: "AlwaysVisible",
    autoHideDistance: 0,
    castLocalShadows: "Never",
    castRayTracedGlobalShadows: "Never",
    castRayTracedLocalShadows: "Default",
    castShadows: "Never",
    // No piece of the mesh is drawn.
    chunkMask: "0",
    filterData,
    filterDataSource: "Parent",
    forceLODLevel: -1,
    forcedLodDistance: "Default",
    id: "1",
    isEnabled: 1,
    isReplicable: 0,
    localTransform: { $type: "WorldTransform", Orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 }, Position: { $type: "WorldPosition", x: zero(), y: zero(), z: zero() } },
    mesh: { DepotPath: resourcePath(mesh), Flags: "Default" },
    meshAppearance: cname("default"),
    motionBlurScale: 1,
    name: cname("ground"),
    navigationImpact: { $type: "NavGenNavigationSetting", navmeshImpact: "Ignored" },
    numInstances: 0,
    objectTypeID: "ROT_Static",
    order: 0,
    overrideMeshNavigationImpact: 1,
    parentTransform: null,
    renderSceneLayerMask: "Default",
    renderingPlane: "RPl_Scene",
    simulationType: "Kinematic",
    startInactive: 0,
    useResourceSimulationType: 0,
    version: 0,
    visibilityAnimationParam: cname("None"),
    visualScale: vector3(1, 1, 1),
  });
  const entity = () => ({ $type: "entEntity", customCameraTarget: "ECCTV_All", renderSceneLayerMask: "Default" });
  // The file holds its parts twice, packed and listed; the listed one names the packed one's filter.
  // The order matters: a handle is written out before it is named.
  out.Data.RootChunk = {
    $type: "entEntityTemplate",
    appearances: [],
    backendDataOverrides: [],
    bindingOverrides: [],
    compiledData: {
      ...root.compiledData,
      Data: {
        ...root.compiledData.Data,
        CruidIndex: 0,
        CruidDict: { "0": "0", "1": "1" },
        Chunks: [entity(), part({ HandleId: "0", Data: filter("Device solid visible", ["0", "70107400"], ["114696", "21579"]) })],
      },
    },
    compiledEntityLODFlags: 0,
    componentResolveSettings: [],
    components: [part({ HandleRefId: "0" })],
    cookingPlatform: "PLATFORM_PC",
    defaultAppearance: cname("None"),
    entity: { HandleId: "1", Data: entity() },
    includeInstanceBuffer: null,
    includes: [],
    inplaceResources: [],
    localData: null,
    resolvedDependencies: [{ DepotPath: resourcePath(mesh), Flags: "Soft" }],
    visualTagsSchema: null,
  };
  return out;
}
