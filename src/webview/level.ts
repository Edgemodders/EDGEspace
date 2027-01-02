// The level editor's page. It draws the level (the ground's grid, the boundary, the sky and the
// sun, each object as points, as a solid or both, the markers and the zip lines) and sends every
// change to the extension, which writes it into the document. The page keeps no level of its own:
// what it shows is the last `doc` message. Laid out as EDGEmap's map.ts.
//
// The scene uses the game's axes: x east, y north, z up, in metres. A level is kilometres across,
// so the depth buffer is logarithmic, the camera sees 150 km, and the sky follows the camera.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LevelFile, LevelObject, MARKER_KINDS, MARKER_NAMES, Marker, MarkerKind, REACH, Selection, Vec3, Zip, ZipEnd, newLevel, zipLength } from "../model";
import { allSides, drawnWidth, WALL_HEIGHT, wallPoints } from "../wall";
import { FRAMES, GLYPH_STYLE, glyphPanes, glyphPicture, styleGlyphs } from "../glyphs";
import { EVEN_LIGHT, sunLight } from "../light";
import { WARN_CHUNKS, chunkCount, countText, distanceText, drawnPoints, hashText, pointCount, rgb, sunDiameter, sunDirection } from "../points";
import { FARTHEST, NEAREST } from "../viewState";
import { glyphMaterial, groundMaterial, pointsMaterial, skyMaterial, sunMaterial } from "./shaders";
import { canMakeOut } from "../placing";
import { readGlb } from "../glb";
import { PointMaker, SurfacePart, loadPictures } from "../surface";
import { SampleJob, decodePicture, makePoints } from "./sampling";
import { LEVEL_CSS } from "./style";
import { BUTTONS_CSS, wireButtons } from "./buttons";

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): any; setState(s: unknown): void };
const vscode = acquireVsCodeApi();
const send = (m: unknown) => vscode.postMessage(m);

type Mode = "select" | "translate" | "rotate" | "scale";

const HUD = { background: 0x08090d, yellow: 0xfcee0a, cyan: 0x19f3ff, line: 0x262c3d, plain: 0x23262d };
const MARKER_COLORS: Record<MarkerKind, number> = { arrival: 0xfcee0a, exit: 0xff6b6b, waypoint: 0x19f3ff, link: 0xc792ea };
const ZIP_COLOR = 0x7dffb0;
/** The sky and the sun are drawn this far from the camera, whatever the level's own dome radius. */
const SKY_DISTANCE = 100000;
const MARKER_HINTS: Record<MarkerKind, string> = {
  arrival: "where V appears",
  exit: "where V may jack out",
  waypoint: "a named spot",
  link: "to another level",
};

// ---- page

const style = document.createElement("style");
// The level's page is dark whatever the theme, so the shared button states get the bright accent
// and this page's own dark to mix their fills with, in light themes too (there the accent would turn
// dark olive and the pointed-at fill near white, on the dark tool bar).
const LEVEL_BUTTONS = "\nbody.level, body.level.vscode-light, body.level.vscode-high-contrast-light { --edge-accent: #fcee0a; --edge-focus: #19f3ff; --vscode-editor-background: #08090d; }\n";
style.textContent = LEVEL_CSS + BUTTONS_CSS + LEVEL_BUTTONS;
wireButtons();
document.head.appendChild(style);
document.body.innerHTML = `
<canvas id="view" tabindex="0"></canvas>
<div id="overlay"></div>
<div id="toolbar">
  <div class="set">
    <button data-mode="select" title="Select: click an object, a marker or a zip line (Q)">Select<kbd>Q</kbd></button>
    <button data-mode="translate" title="Move the selection with a handle (W)">Move<kbd>W</kbd></button>
    <button data-mode="rotate" title="Turn the selection about the up axis (E)">Rotate<kbd>E</kbd></button>
    <button data-mode="scale" title="Size the selected object (R)">Scale<kbd>R</kbd></button>
    <button id="snap" title="On: a moved object rests on the ground, and a moved marker or zip line end drops onto the ground or the top of an object under it">Snap to ground</button>
  </div>
  <div class="set">
    <button data-command="edgespace.addModel" title="Add a GLB model: it is copied into the level's models folder and placed at the middle of the view">Add a Model</button>
    <button id="addMarker" title="Add a marker at the middle of the view: pick its kind">Add a Marker</button>
    <button data-command="edgespace.addZip" title="Add a zip line from the middle of the view to 200 m ahead">Add a Zip Line</button>
    <div id="kinds" hidden></div>
  </div>
  <div class="set">
    <button id="look" title="On: close to the game's look, dark with glowing points. Off: plain colours">Cyberspace look</button>
    <button id="motion" title="Play or pause what moves: the objects' motion and the Blackwall's glyphs">Motion</button>
  </div>
  <div class="set">
    <button id="frame" title="Show the whole level. F frames the selection">Frame all</button>
  </div>
</div>
<div id="error" hidden></div>
<div id="notes"></div>
<div id="status">
  <span id="count" class="count"></span>
  <span id="picked"></span>
  <span id="work" class="work"></span>
  <span class="grow"></span>
  <span id="place"></span>
  <span id="scale" title="The distance from the camera to the point it looks at"></span>
</div>`;
const canvas = document.getElementById("view") as HTMLCanvasElement;
const overlay = document.getElementById("overlay")!;
const errorBox = document.getElementById("error")!;
const notes = document.getElementById("notes")!;
const kindsMenu = document.getElementById("kinds")!;
const byId = (id: string) => document.getElementById(id)!;

for (const b of document.querySelectorAll<HTMLButtonElement>("#toolbar button[data-command]")) {
  b.addEventListener("click", () => send({ type: "command", command: b.dataset.command }));
}
for (const kind of MARKER_KINDS) {
  const b = document.createElement("button");
  b.innerHTML = `${MARKER_NAMES[kind]}<span>${MARKER_HINTS[kind]}</span>`;
  b.addEventListener("click", () => {
    kindsMenu.hidden = true;
    send({ type: "addMarker", kind });
  });
  kindsMenu.appendChild(b);
}
byId("addMarker").addEventListener("click", () => (kindsMenu.hidden = !kindsMenu.hidden));

// ---- what the page remembers of itself (a tab hidden and shown again keeps it)

const saved = vscode.getState() ?? {};
const ui = {
  mode: (saved.mode ?? "select") as Mode,
  cyber: saved.cyber !== false,
  motion: saved.motion !== false,
  snap: saved.snap !== false,
};
const keep = (): void => vscode.setState({ ...ui, view: currentView() });

// ---- scene

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 150000);
camera.up.set(0, 0, 1);
camera.position.set(-900, -1500, 900);

const skyRoot = new THREE.Group();
const groundRoot = new THREE.Group();
const objectsRoot = new THREE.Group();
const markersRoot = new THREE.Group();
const zipsRoot = new THREE.Group();
scene.add(skyRoot, groundRoot, objectsRoot, zipsRoot, markersRoot);

// The bake paints this light into a solid (light.ts).
const hemi = new THREE.HemisphereLight(EVEN_LIGHT.above, EVEN_LIGHT.below, 1.0);
hemi.position.set(0, 0, 1);
const sunLamp = new THREE.DirectionalLight(0xffffff, 2.0);
scene.add(hemi, sunLamp, sunLamp.target);

const orbit = new OrbitControls(camera, canvas);
orbit.minDistance = NEAREST;
orbit.maxDistance = FARTHEST;
orbit.zoomSpeed = 1.4;
orbit.maxPolarAngle = Math.PI * 0.499;
orbit.target.set(0, 0, 0);

const gizmo = new TransformControls(camera, canvas);
gizmo.setSpace("world");
const gizmoHelper = gizmo.getHelper();
scene.add(gizmoHelper);

let needsRender = true;
const lineMaterials = new Set<LineMaterial>();
const pointsCyber = pointsMaterial(true);
const pointsPlain = pointsMaterial(false);
/** The Blackwall's materials: one for each size of its points, in each look. */
const wallMaterials = new Map<string, THREE.ShaderMaterial>();
function wallMaterial(size: number): THREE.ShaderMaterial {
  const key = `${ui.cyber} ${size}`;
  let m = wallMaterials.get(key);
  if (!m) {
    wallMaterials.set(key, (m = pointsMaterial(ui.cyber, true)));
    m.uniforms.size.value = drawnWidth(size);
    m.uniforms.pxScale.value = pointsCyber.uniforms.pxScale.value;
  }
  return m;
}

let level: LevelFile = newLevel("", () => 0);
let levelArrived = false;
let selection: Selection | null = null;
let linkNames: Record<string, string> = {};
let problems: string[] = [];

function currentView(): Record<string, number> {
  return { px: camera.position.x, py: camera.position.y, pz: camera.position.z, tx: orbit.target.x, ty: orbit.target.y, tz: orbit.target.z };
}

function applyView(v: Record<string, number>): void {
  camera.position.set(v.px, v.py, v.pz);
  orbit.target.set(v.tx, v.ty, v.tz);
  orbit.update();
  needsRender = true;
}

function resize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  for (const m of lineMaterials) m.resolution.set(w, h);
  const pxScale = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  pointsCyber.uniforms.pxScale.value = pxScale;
  pointsPlain.uniforms.pxScale.value = pxScale;
  for (const m of wallMaterials.values()) m.uniforms.pxScale.value = pxScale;
  needsRender = true;
}
window.addEventListener("resize", resize);

// ---- the sky and the sun: drawn round the camera, behind everything

const skyMat = skyMaterial();
const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24).rotateX(Math.PI / 2), skyMat);
sky.scale.setScalar(SKY_DISTANCE);
sky.frustumCulled = false;
sky.renderOrder = -10;
const sunMat = sunMaterial();
const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sunMat);
sun.frustumCulled = false;
sun.renderOrder = -9;
skyRoot.add(sky, sun);
let skyTexture: THREE.Texture | undefined;
let skyImageUrl = "";

function syncSky(image: string | null): void {
  (skyMat.uniforms.top.value as THREE.Color).set(level.sky.top);
  (skyMat.uniforms.horizon.value as THREE.Color).set(level.sky.horizon);
  if ((image ?? "") !== skyImageUrl) {
    skyImageUrl = image ?? "";
    skyTexture?.dispose();
    skyTexture = undefined;
    skyMat.uniforms.map.value = null;
    skyMat.uniforms.useMap.value = 0;
    if (image) {
      skyTexture = new THREE.TextureLoader().load(image, () => {
        skyMat.uniforms.map.value = skyTexture!;
        skyMat.uniforms.useMap.value = 1;
        needsRender = true;
      });
      skyTexture.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const s = level.sun;
  sun.visible = s.shown;
  (sunMat.uniforms.color.value as THREE.Color).set(s.color);
  sunMat.uniforms.strength.value = s.strength;
  const dir = sunDirection(s);
  // The disc is the card's inner quarter; the rest is its halo.
  sun.scale.setScalar(sunDiameter(s.size, SKY_DISTANCE * 0.9) * 4);
  sun.userData.dir = new THREE.Vector3(dir[0], dir[1], dir[2]);
  const light = sunLight(s);
  sunLamp.color.setRGB(...light.color, THREE.LinearSRGBColorSpace);
  sunLamp.position.set(...light.to).multiplyScalar(1000);
  sunLamp.intensity = light.strength;
}

// ---- the ground and the boundary

const groundMat = groundMaterial();
let groundKey = "";
/** The Blackwall's points: what the bake puts in the game (../wall.ts). */
let wall: { points: THREE.Points; count: number; size: number }[] = [];
/** The material of its glyphs, made when a level first has them. */
let glyphMat: THREE.ShaderMaterial | undefined;
function wallGlyphs(): THREE.ShaderMaterial {
  if (glyphMat) return glyphMat;
  const { data, width, height } = glyphPicture(), map = new THREE.DataTexture(new Uint8Array(data), width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return (glyphMat = glyphMaterial(map, FRAMES, GLYPH_STYLE.cut ?? 0));
}

function lineMaterial(color: THREE.ColorRepresentation, width: number, opacity = 1): LineMaterial {
  const m = new LineMaterial({ color, linewidth: width, transparent: true, opacity });
  m.resolution.set(window.innerWidth, window.innerHeight);
  lineMaterials.add(m);
  return m;
}

function loopLine(points: number[], material: LineMaterial): Line2 {
  const g = new LineGeometry();
  g.setPositions(points);
  const line = new Line2(g, material);
  line.computeLineDistances();
  return line;
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.userData.shared) m.geometry.dispose();
    const mat = m.material as THREE.Material | undefined;
    if (mat instanceof LineMaterial) {
      lineMaterials.delete(mat);
      mat.dispose();
    }
  });
}

function syncGround(): void {
  const g = level.ground;
  const key = JSON.stringify([g, level.boundary]);
  groundMat.uniforms.spacing.value = g.spacing;
  if (key === groundKey) return;
  groundKey = key;
  disposeTree(groundRoot);
  groundRoot.clear();
  wall = [];
  const [sx, sy] = g.size;
  const hx = sx / 2, hy = sy / 2;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), groundMat);
  // A little under 0, so what stands on the ground is not cut by it.
  sheet.position.z = -0.03;
  sheet.renderOrder = -5;
  sheet.visible = g.show !== "none";
  groundRoot.add(sheet);
  (groundMat.uniforms.lineColor.value as THREE.Color).set(g.color);
  groundMat.uniforms.lines.value = g.show === "none" ? 0 : 1;
  const corners = [-hx, -hy, 0, hx, -hy, 0, hx, hy, 0, -hx, hy, 0, -hx, -hy, 0];
  if (level.boundary.kind === "blackwall") {
    wall = wallPoints(g.size, allSides(level.boundary.style)).map(({ size, count, positions, colors }) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const points = new THREE.Points(geo, wallMaterial(size));
      points.raycast = () => {};
      points.renderOrder = 4;
      groundRoot.add(points);
      return { points, count, size };
    });
    styleGlyphs(level.boundary.style).forEach((look, side) => {
      for (const { positions, uvs, index } of look ? glyphPanes(g.size, side, look) : []) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(index);
        const panes = new THREE.Mesh(geo, wallGlyphs());
        panes.raycast = () => {};
        groundRoot.add(panes);
      }
    });
    // Lines along its foot and its top, so it shows from any distance.
    const red = lineMaterial(0xff2a3c, 2, 0.95);
    groundRoot.add(loopLine(corners, red), loopLine(corners.map((v, i) => (i % 3 === 2 ? WALL_HEIGHT : v)), red));
  } else {
    groundRoot.add(loopLine(corners, lineMaterial(g.color, 1.5, g.show === "none" ? 0.35 : 0.8)));
  }
}

// ---- models: each GLB file the level names, read once, shared by the objects that use it

interface Model {
  stamp: string;
  /** The file's content, turned to stand Z up. */
  scene: THREE.Group;
  parts: SurfacePart[];
  /** Its whole surface in its own space, square metres. */
  area: number;
  box: THREE.Box3;
}
const models = new Map<string, Model>();
const modelErrors = new Map<string, string>();
const gltf = new GLTFLoader();

/** The newest version of each model asked for: an older one that is still being read is dropped. */
const modelStamps = new Map<string, string>();

async function onModel(key: string, stamp: string, name: string, data: Uint8Array): Promise<void> {
  modelStamps.set(key, stamp);
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  try {
    // three draws the solid look; the points' surface is read apart, as the bake reads it.
    const result = await gltf.parseAsync(buffer, "");
    const parts = readGlb(new Uint8Array(buffer));
    for (const problem of await loadPictures(parts, decodePicture)) console.warn(`${name}: ${problem}`);
    if (modelStamps.get(key) !== stamp) return;
    const root = new THREE.Group();
    // glTF stands Y up; the game, and this scene, Z up.
    result.scene.rotation.x = Math.PI / 2;
    root.add(result.scene);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, 0), new THREE.Vector3(1, 1, 2));
    models.set(key, { stamp, scene: root, parts, area: parts.reduce((s, p) => s + p.area, 0), box });
    modelErrors.delete(key);
    syncObjects();
    if (wantFrame) frameFirst();
  } catch (err) {
    if (modelStamps.get(key) !== stamp) return;
    models.delete(key);
    modelErrors.set(key, `${name} could not be read as a GLB (${(err as { message?: string })?.message ?? err})`);
    syncObjects();
  }
}

// ---- objects

interface Obj {
  id: string;
  /** Carries the object's place, turn and size, as the file has them. The move handle holds it. */
  root: THREE.Group;
  /** Inside the root: carries the motion's preview, so the root stays what the file says. */
  mover: THREE.Group;
  /** What was built: the model's key and stamp, or "box" for the stand-in. */
  built: string;
  solid?: THREE.Object3D;
  points?: THREE.Points;
  outline?: THREE.Box3Helper;
  label?: HTMLElement;
  box: THREE.Box3;
  /** What the points were sampled for; a change starts the sampling again. */
  sampleKey: string;
  job?: SampleJob;
  count: number;
  capped: boolean;
  sampled: number;
}
const objs = new Map<string, Obj>();
const standInBox = new THREE.Box3(new THREE.Vector3(-1, -1, 0), new THREE.Vector3(1, 1, 2));
const standInGeo = new THREE.BoxGeometry(2, 2, 2).translate(0, 0, 1);
const standInEdges = new THREE.EdgesGeometry(standInGeo);

function makeObj(id: string): Obj {
  const root = new THREE.Group();
  const mover = new THREE.Group();
  root.add(mover);
  root.userData.sel = { kind: "object", id } satisfies Selection;
  objectsRoot.add(root);
  const o: Obj = { id, root, mover, built: "", box: standInBox.clone(), sampleKey: "", count: 0, capped: false, sampled: 0 };
  objs.set(id, o);
  return o;
}

function dropObj(o: Obj): void {
  if (o.job) o.job.cancelled = true;
  if (gizmo.object === o.root) gizmo.detach();
  objectsRoot.remove(o.root);
  o.points?.geometry.dispose();
  o.label?.remove();
  objs.delete(o.id);
}

function clearBuilt(o: Obj): void {
  if (o.job) o.job.cancelled = true;
  o.job = undefined;
  if (o.solid) o.mover.remove(o.solid);
  if (o.points) {
    o.mover.remove(o.points);
    o.points.geometry.dispose();
  }
  if (o.outline) o.mover.remove(o.outline);
  o.solid = o.points = o.outline = undefined;
  o.sampleKey = "";
  o.count = o.sampled = 0;
  o.capped = false;
}

function buildObj(o: Obj, data: LevelObject): void {
  const model = data.model ? models.get(data.model) : undefined;
  const want = model ? `${data.model}|${model.stamp}` : "box";
  if (o.built !== want) {
    clearBuilt(o);
    o.built = want;
    if (model) {
      o.solid = model.scene.clone(true);
      o.box = model.box.clone();
    } else {
      // No model that can be read: a box stands in, so the level still opens.
      const box = new THREE.Group();
      const faces = new THREE.Mesh(standInGeo, new THREE.MeshBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.18, depthWrite: false }));
      faces.userData.shared = true;
      const edges = new THREE.LineSegments(standInEdges, new THREE.LineBasicMaterial({ color: 0xff6b6b }));
      edges.userData.shared = true;
      box.add(faces, edges);
      o.solid = box;
      o.box = standInBox.clone();
    }
    o.mover.add(o.solid);
    o.outline = new THREE.Box3Helper(o.box, HUD.yellow);
    o.outline.visible = false;
    o.mover.add(o.outline);
  }
  o.root.position.set(...data.position);
  o.root.rotation.set(0, 0, THREE.MathUtils.degToRad(data.yaw));
  o.root.scale.setScalar(data.scale);

  // The stand-in's label says what is missing.
  const missing = !model;
  if (missing) {
    if (!o.label) {
      o.label = document.createElement("div");
      o.label.className = "label missing";
      o.label.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        pick({ kind: "object", id: o.id });
      });
      overlay.appendChild(o.label);
    }
    const why = !data.model ? "no model" : modelErrors.get(data.model) ?? "loading its model...";
    o.label.textContent = `${data.name || data.id}: ${why}`;
  } else if (o.label) {
    o.label.remove();
    o.label = undefined;
  }

  // Solid, points or both. A hidden mesh still answers a click.
  const showSolid = missing || data.show !== "points";
  o.solid!.traverse((n) => {
    if ((n as THREE.Mesh).isMesh || (n as THREE.LineSegments).isLineSegments) n.visible = showSolid;
  });
  const wantsPoints = !!model && data.show !== "solid";
  if (!wantsPoints || !model) {
    if (o.job) o.job.cancelled = true;
    if (o.points) {
      o.mover.remove(o.points);
      o.points.geometry.dispose();
      o.points = undefined;
    }
    o.sampleKey = "";
    o.count = o.sampled = 0;
    o.capped = false;
    return;
  }
  const density = data.density ?? level.look.density;
  const own = data.color ?? level.look.tint;
  const { count, capped } = pointCount(model.area * data.scale * data.scale, density);
  const key = `${want}|${count}|${own}`;
  o.count = count;
  o.capped = capped;
  if (key === o.sampleKey) return;
  o.sampleKey = key;
  if (o.job) o.job.cancelled = true;
  if (o.points) {
    o.mover.remove(o.points);
    o.points.geometry.dispose();
  }
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3), colAttr = new THREE.BufferAttribute(colors, 3);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("color", colAttr);
  geo.setDrawRange(0, 0);
  // The points lie inside the model's own box: no need to measure a million of them.
  geo.boundingBox = model.box.clone();
  geo.boundingSphere = model.box.getBoundingSphere(new THREE.Sphere());
  const points = new THREE.Points(geo, ui.cyber ? pointsCyber : pointsPlain);
  points.raycast = () => {};
  o.points = points;
  o.sampled = 0;
  o.mover.add(points);
  const job: SampleJob = { cancelled: false };
  o.job = job;
  working++;
  void makePoints(new PointMaker(model.parts, count, hashText(o.id), rgb(own), positions, colors), job, (done) => {
    if (job.cancelled) return;
    o.sampled = done;
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    needsRender = true;
  }).finally(() => {
    working--;
    if (o.job === job) o.job = undefined;
    showStatus();
    needsRender = true;
  });
}

let working = 0;

function syncObjects(): void {
  const live = new Set(level.objects.map((o) => o.id));
  for (const o of [...objs.values()]) if (!live.has(o.id)) dropObj(o);
  for (const data of level.objects) buildObj(objs.get(data.id) ?? makeObj(data.id), data);
  tellCounts();
  syncSelection();
  showStatus();
  showNotes();
  needsRender = true;
}

let countsTimer: ReturnType<typeof setTimeout> | undefined;
function totalPoints(): number {
  let total = 0;
  for (const o of objs.values()) total += o.count;
  return total + wall.reduce((n, w) => n + w.count, 0);
}
/** The game's chunks they fill: the objects share theirs, and the wall's points, of another size, have their own. */
function totalChunks(): number {
  return chunkCount([...objs.values()].reduce((n, o) => n + o.count, 0)) + wall.reduce((n, w) => n + chunkCount(w.count), 0);
}
function tellCounts(): void {
  if (countsTimer) clearTimeout(countsTimer);
  countsTimer = setTimeout(() => {
    const objects: Record<string, { count: number; capped: boolean }> = {};
    for (const o of objs.values()) objects[o.id] = { count: o.count, capped: o.capped };
    send({ type: "counts", counts: { total: totalPoints(), chunks: totalChunks(), objects } });
  }, 150);
}

// ---- markers: small shapes that keep a readable size on screen

interface MarkerView {
  group: THREE.Group;
  label: HTMLElement;
  material: THREE.MeshBasicMaterial;
  kind: MarkerKind;
}
const markerViews = new Map<string, MarkerView>();

// Each kind's shape, about a metre across, standing on z 0. Shared by every marker of the kind.
const up = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
const MARKER_SHAPES: Record<MarkerKind, THREE.BufferGeometry[]> = {
  // A pin: a cone on its tip, over a ring on the ground.
  arrival: [new THREE.ConeGeometry(0.45, 1.3, 4).rotateX(-Math.PI / 2).translate(0, 0, 0.65), new THREE.TorusGeometry(0.75, 0.06, 6, 24)],
  // A door frame.
  exit: [new THREE.BoxGeometry(0.14, 0.14, 1.7).translate(-0.5, 0, 0.85), new THREE.BoxGeometry(0.14, 0.14, 1.7).translate(0.5, 0, 0.85), new THREE.BoxGeometry(1.14, 0.14, 0.14).translate(0, 0, 1.7)],
  // A gem on a stalk.
  waypoint: [new THREE.OctahedronGeometry(0.45).translate(0, 0, 1.1), new THREE.BoxGeometry(0.06, 0.06, 0.65).translate(0, 0, 0.33)],
  // An upright ring to step through.
  link: [up(new THREE.TorusGeometry(0.7, 0.1, 8, 28)).translate(0, 0, 0.85)],
};
// The way it faces: a small arrow on the ground, pointing along +Y.
const FACING = new THREE.ConeGeometry(0.16, 0.5, 3).translate(0, 1.25, 0);

function makeLabel(cls: string, onPick: () => void): HTMLElement {
  const el = document.createElement("div");
  el.className = `label ${cls}`;
  el.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    onPick();
  });
  overlay.appendChild(el);
  return el;
}

function syncMarkers(): void {
  const live = new Set(level.markers.map((m) => m.id));
  for (const [id, v] of markerViews) {
    if (live.has(id) && level.markers.find((m) => m.id === id)!.kind === v.kind) continue;
    if (gizmo.object === v.group) gizmo.detach();
    markersRoot.remove(v.group);
    v.label.remove();
    markerViews.delete(id);
  }
  for (const m of level.markers) {
    let v = markerViews.get(m.id);
    if (!v) {
      const material = new THREE.MeshBasicMaterial({ color: MARKER_COLORS[m.kind] });
      const group = new THREE.Group();
      for (const g of [...MARKER_SHAPES[m.kind], FACING]) {
        const mesh = new THREE.Mesh(g, material);
        mesh.userData.shared = true;
        group.add(mesh);
      }
      group.userData.sel = { kind: "marker", id: m.id } satisfies Selection;
      markersRoot.add(group);
      v = { group, material, kind: m.kind, label: makeLabel(m.kind, () => pick({ kind: "marker", id: m.id })) };
      markerViews.set(m.id, v);
    }
    v.group.position.set(...m.position);
    v.group.rotation.set(0, 0, THREE.MathUtils.degToRad(m.yaw));
    markerLabel(v, m);
  }
}

function markerLabel(v: MarkerView, m: Marker): void {
  v.label.textContent = m.name || MARKER_NAMES[m.kind];
  if (m.kind === "link") {
    const to = document.createElement("small");
    to.textContent = `to ${linkNames[m.id] ?? "no target"}`;
    v.label.appendChild(to);
  }
}

// ---- zip lines: a glowing line with a handle at each end

interface ZipView {
  line: Line2;
  material: LineMaterial;
  ends: Record<ZipEnd, THREE.Mesh>;
  label: HTMLElement;
}
const zipViews = new Map<string, ZipView>();
const END_GEO = new THREE.SphereGeometry(0.55, 16, 10);

function syncZips(): void {
  const live = new Set(level.zips.map((z) => z.id));
  for (const [id, v] of zipViews) {
    if (live.has(id)) continue;
    if (gizmo.object === v.ends.from || gizmo.object === v.ends.to) gizmo.detach();
    zipsRoot.remove(v.line, v.ends.from, v.ends.to);
    v.line.geometry.dispose();
    lineMaterials.delete(v.material);
    v.material.dispose();
    v.label.remove();
    zipViews.delete(id);
  }
  for (const z of level.zips) {
    let v = zipViews.get(z.id);
    if (!v) {
      const material = lineMaterial(ZIP_COLOR, 3, 1);
      const line = new Line2(new LineGeometry(), material);
      line.userData.sel = { kind: "zip", id: z.id } satisfies Selection;
      line.frustumCulled = false;
      const end = (which: ZipEnd): THREE.Mesh => {
        const mesh = new THREE.Mesh(END_GEO, new THREE.MeshBasicMaterial({ color: ZIP_COLOR }));
        mesh.userData.shared = true;
        mesh.userData.sel = { kind: "zip", id: z.id, end: which } satisfies Selection;
        return mesh;
      };
      v = { line, material, ends: { from: end("from"), to: end("to") }, label: makeLabel("zip", () => pick({ kind: "zip", id: z.id })) };
      zipsRoot.add(line, v.ends.from, v.ends.to);
      zipViews.set(z.id, v);
    }
    v.ends.from.position.set(...z.from);
    v.ends.to.position.set(...z.to);
    drawZip(v, z);
  }
}

/** The line and the label, from where the ends are now (a dragged end moves them before the file changes). */
function drawZip(v: ZipView, z: Zip): void {
  const a = v.ends.from.position, b = v.ends.to.position;
  v.line.geometry.dispose();
  const g = new LineGeometry();
  g.setPositions([a.x, a.y, a.z, b.x, b.y, b.z]);
  v.line.geometry = g;
  v.line.computeLineDistances();
  v.label.textContent = z.name || "Zip line";
  const len = document.createElement("small");
  len.textContent = `${distanceText(zipLength({ from: [a.x, a.y, a.z], to: [b.x, b.y, b.z] }))}${z.twoWay ? "" : ", one way"}`;
  v.label.appendChild(len);
}

// ---- pointing at the level

const raycaster = new THREE.Raycaster();
(raycaster.params as { Line2?: { threshold: number } }).Line2 = { threshold: 6 };
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const pointer = new THREE.Vector2();

function setRay(clientX: number, clientY: number): void {
  const r = canvas.getBoundingClientRect();
  pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}

/** What a click meets first: a marker or a zip line's end before the things behind them. */
function selectionAt(clientX: number, clientY: number): Selection | null {
  setRay(clientX, clientY);
  const hits = raycaster.intersectObjects([markersRoot, zipsRoot, objectsRoot], true);
  let best: { sel: Selection; rank: number; distance: number } | undefined;
  for (const hit of hits) {
    let o: THREE.Object3D | null = hit.object;
    while (o && !o.userData.sel) o = o.parent;
    if (!o) continue;
    const sel = o.userData.sel as Selection;
    const rank = sel.kind === "object" ? 1 : 0;
    if (!best || rank < best.rank || (rank === best.rank && hit.distance < best.distance)) best = { sel, rank, distance: hit.distance };
  }
  if (best?.rank === 0) return best.sel;
  // Markers and zip line ends are small: a click within a few pixels of one takes it.
  const r = canvas.getBoundingClientRect();
  let near: { sel: Selection; d: number } | undefined;
  const tryAt = (p: THREE.Vector3, sel: Selection): void => {
    const s = toScreen(p);
    const d = Math.hypot(s.x - (clientX - r.left), s.y - (clientY - r.top));
    if (s.shown && d < 18 && (!near || d < near.d)) near = { sel, d };
  };
  for (const [id, v] of markerViews) tryAt(_pick.copy(v.group.position).setZ(v.group.position.z + 0.7 * v.group.scale.x), { kind: "marker", id });
  for (const [id, v] of zipViews) for (const end of ["from", "to"] as ZipEnd[]) tryAt(v.ends[end].position, { kind: "zip", id, end });
  return near?.sel ?? best?.sel ?? null;
}

const _pick = new THREE.Vector3();
const down = new THREE.Vector3(0, 0, -1);
/** The height of what lies under a spot: the top of an object there, else the ground. */
function surfaceZ(x: number, y: number): number {
  raycaster.set(new THREE.Vector3(x, y, 20000), down);
  const hits = raycaster.intersectObject(objectsRoot, true).filter((h) => (h.object as THREE.Mesh).isMesh);
  return hits.length ? Math.max(0, hits[0].point.z) : 0;
}

function toScreen(p: THREE.Vector3): { x: number; y: number; shown: boolean } {
  const v = p.clone().project(camera);
  const r = canvas.getBoundingClientRect();
  return { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height, shown: v.z > -1 && v.z < 1 };
}

function place(el: HTMLElement, p: THREE.Vector3): void {
  const s = toScreen(p);
  el.style.display = s.shown ? "" : "none";
  el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
}

// ---- selection and the handles

function sameSelection(a: Selection | null, b: Selection | null): boolean {
  return a?.kind === b?.kind && a?.id === b?.id && a?.end === b?.end;
}

function pick(sel: Selection | null): void {
  if (sameSelection(sel, selection)) return;
  selection = sel;
  syncSelection();
  send({ type: "select", selection: sel });
}

/** The thing the handle holds for the selection, in the mode in use; nothing when the mode does not fit it. */
function handleTarget(): THREE.Object3D | undefined {
  if (!selection || ui.mode === "select") return undefined;
  if (selection.kind === "object") return objs.get(selection.id)?.root;
  if (selection.kind === "marker") return ui.mode === "scale" ? undefined : markerViews.get(selection.id)?.group;
  if (selection.kind === "zip" && ui.mode === "translate") return zipViews.get(selection.id)?.ends[selection.end ?? "from"];
  return undefined;
}

function syncSelection(): void {
  for (const o of objs.values()) if (o.outline) o.outline.visible = selection?.kind === "object" && selection.id === o.id;
  for (const [id, v] of markerViews) {
    const on = selection?.kind === "marker" && selection.id === id;
    v.material.color.set(on ? 0xffffff : MARKER_COLORS[v.kind]);
    v.label.classList.toggle("selected", on);
  }
  for (const [id, v] of zipViews) {
    const on = selection?.kind === "zip" && selection.id === id;
    v.material.color.set(on ? HUD.yellow : ZIP_COLOR);
    v.material.linewidth = on ? 4 : 3;
    for (const which of ["from", "to"] as ZipEnd[]) {
      (v.ends[which].material as THREE.MeshBasicMaterial).color.set(on && (selection!.end ?? "from") === which ? 0xffffff : on ? HUD.yellow : ZIP_COLOR);
    }
    v.label.classList.toggle("selected", on);
  }
  const target = handleTarget();
  if (target) {
    if (gizmo.object !== target) gizmo.attach(target);
    gizmo.setMode(ui.mode === "select" ? "translate" : ui.mode);
    const flat = ui.mode === "rotate";
    // Turning is about the up axis only; with the snap on, a move is along the ground.
    gizmo.showX = !flat;
    gizmo.showY = !flat;
    gizmo.showZ = ui.mode === "translate" ? !ui.snap : true;
  } else if (gizmo.object) {
    gizmo.detach();
  }
  showStatus();
  needsRender = true;
}

const round = (v: number, places = 3): number => Math.round(v * 10 ** places) / 10 ** places;
const hold = (v: number): number => Math.min(REACH, Math.max(-REACH, v));

// The turn follows the pointer round the ring. three's own turn goes by how far the pointer moved in a
// straight line, and is about twice as much as the pull.
const mouse = { x: 0, y: 0 };
for (const type of ["pointerdown", "pointermove"] as const) window.addEventListener(type, (e) => ((mouse.x = e.clientX), (mouse.y = e.clientY)), { capture: true });
let turn: { yaw: number; from: number | undefined } | undefined;
const turnPlane = new THREE.Plane();

/** The pointer's bearing round a point, on the level plane through it, in radians; none past the horizon. */
function bearingRound(at: THREE.Vector3): number | undefined {
  setRay(mouse.x, mouse.y);
  turnPlane.set(camera.up, -at.z);
  const hit = raycaster.ray.intersectPlane(turnPlane, new THREE.Vector3());
  return hit ? Math.atan2(hit.y - at.y, hit.x - at.x) : undefined;
}

function startTurn(): void {
  turn = undefined;
  const target = gizmo.object;
  if (!target || ui.mode !== "rotate") return;
  const at = target.getWorldPosition(new THREE.Vector3());
  // Seen from the side, the ring is a line: then the pull along it counts, not a bearing. Lower than
  // where F leaves the camera (LOWEST), so that a turn after F goes by the bearing.
  const flat = Math.abs(camera.position.z - at.z) < camera.position.distanceTo(at) * 0.1;
  turn = { yaw: target.rotation.z, from: flat ? undefined : bearingRound(at) };
}

function followTurn(target: THREE.Object3D): void {
  if (!turn) return;
  let by: number;
  if (turn.from === undefined) {
    // three's angle, at the ring's own size: 20 to a radius of 0.5 times 1.9 tan(fov / 2) / 4.
    by = (gizmo as unknown as { rotationAngle: number }).rotationAngle / (20 * 0.5 * 1.9 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.25);
  } else {
    const now = bearingRound(target.getWorldPosition(new THREE.Vector3()));
    if (now === undefined) return;
    by = now - turn.from;
  }
  const yaw = turn.yaw + by;
  target.rotation.set(0, 0, Math.atan2(Math.sin(yaw), Math.cos(yaw)));
}

let dragging = false;
gizmo.addEventListener("dragging-changed", (e) => {
  dragging = !!(e as unknown as { value: boolean }).value;
  orbit.enabled = !dragging;
  if (dragging) startTurn();
  if (!dragging) dropped();
});
gizmo.addEventListener("change", () => (needsRender = true));
gizmo.addEventListener("objectChange", () => {
  const target = gizmo.object;
  if (!target || !selection) return;
  target.position.x = hold(target.position.x);
  target.position.y = hold(target.position.y);
  if (ui.mode === "rotate") followTurn(target);
  if (selection.kind === "object" && ui.mode === "scale") {
    // One size for all three axes: the one that was pulled sets it.
    const data = level.objects.find((o) => o.id === selection!.id);
    const was = data?.scale ?? 1;
    const s = target.scale;
    const pulled = [s.x, s.y, s.z].reduce((a, b) => (Math.abs(b - was) > Math.abs(a - was) ? b : a), was);
    target.scale.setScalar(Math.max(0.001, pulled));
  }
  if (selection.kind === "zip") {
    const v = zipViews.get(selection.id), z = level.zips.find((x) => x.id === selection!.id);
    if (v && z) drawZip(v, z);
  }
});

/** The handle was let go: the change goes into the file, as one step of undo. */
function dropped(): void {
  const target = gizmo.object;
  if (!target || !selection) return;
  const sel = { kind: selection.kind, id: selection.id };
  if (selection.kind === "object") {
    const o = objs.get(selection.id);
    if (!o) return;
    const scale = round(target.scale.x, 4);
    // On the ground: the model's lowest point at height 0.
    if (ui.snap && ui.mode !== "rotate") target.position.z = -o.box.min.z * scale;
    const yaw = round(THREE.MathUtils.radToDeg(target.rotation.z), 2);
    send({ type: "patch", selection: sel, patch: { position: target.position.toArray().map((v) => round(v)), yaw, scale } });
  } else if (selection.kind === "marker") {
    if (ui.snap && ui.mode === "translate") target.position.z = surfaceZ(target.position.x, target.position.y);
    send({ type: "patch", selection: sel, patch: { position: target.position.toArray().map((v) => round(v)), yaw: round(THREE.MathUtils.radToDeg(target.rotation.z), 2) } });
  } else if (selection.kind === "zip") {
    if (ui.snap) target.position.z = surfaceZ(target.position.x, target.position.y);
    send({ type: "patch", selection: sel, patch: { [selection.end ?? "from"]: target.position.toArray().map((v) => round(v)) } });
  }
  needsRender = true;
}

// ---- framing

/** How high the camera is when it frames something, as a share of its distance: low enough to have the horizon in view. */
const LOWEST = 0.17;

const allBox = new THREE.Box3();
function levelBox(): THREE.Box3 {
  const [sx, sy] = level.ground.size;
  allBox.set(new THREE.Vector3(-sx / 2, -sy / 2, 0), new THREE.Vector3(sx / 2, sy / 2, level.boundary.kind === "blackwall" ? WALL_HEIGHT : 1));
  for (const o of objs.values()) allBox.union(new THREE.Box3().copy(o.box).applyMatrix4(o.root.matrixWorld));
  return allBox;
}

/** Looks at a box from the side the camera is on now, far enough to see all of it. */
function frameBox(box: THREE.Box3, least = 8): void {
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(least, sphere.radius);
  const dist = Math.min(FARTHEST, (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2)) * 1.05);
  const dir = camera.position.clone().sub(orbit.target);
  if (dir.lengthSq() < 1e-9) dir.set(-0.5, -0.8, 0.5);
  // Never from flat along the ground: at least a little above it.
  dir.normalize();
  if (dir.z < LOWEST) dir.setZ(LOWEST).normalize();
  orbit.target.copy(sphere.center);
  camera.position.copy(sphere.center).addScaledVector(dir, dist);
  orbit.update();
  needsRender = true;
}

let wantFrame = false;
function frameAll(): void {
  scene.updateMatrixWorld(true);
  frameBox(levelBox());
}

/** Nothing opens nearer than this, metres from the middle to the edge of the view: a model of a few metres can be made out. */
const FIRST_LEAST = 30;
/** A model just added is looked at from no nearer than this, so what stands round it is in view too. */
const ADDED_LEAST = 6;
/** The view a level opens in when none is kept: what stands in it and where V comes in, not the whole ground. */
function frameFirst(): void {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const o of objs.values()) box.union(new THREE.Box3().copy(o.box).applyMatrix4(o.root.matrixWorld));
  const arrival = level.markers.find((m) => m.kind === "arrival");
  if (arrival) box.expandByPoint(new THREE.Vector3(...arrival.position));
  if (box.isEmpty()) box.expandByPoint(new THREE.Vector3());
  frameBox(box, FIRST_LEAST);
}

function boxOf(sel: Selection): { box: THREE.Box3; least: number } | undefined {
  scene.updateMatrixWorld(true);
  if (sel.kind === "object") {
    const o = objs.get(sel.id);
    return o ? { box: new THREE.Box3().copy(o.box).applyMatrix4(o.root.matrixWorld), least: 2 } : undefined;
  }
  if (sel.kind === "marker") {
    const v = markerViews.get(sel.id);
    return v ? { box: new THREE.Box3().setFromCenterAndSize(v.group.position, new THREE.Vector3(1, 1, 1)), least: 12 } : undefined;
  }
  if (sel.kind === "zip") {
    const v = zipViews.get(sel.id);
    if (!v) return undefined;
    if (sel.end) return { box: new THREE.Box3().setFromCenterAndSize(v.ends[sel.end].position, new THREE.Vector3(1, 1, 1)), least: 12 };
    return { box: new THREE.Box3().setFromPoints([v.ends.from.position, v.ends.to.position]), least: 12 };
  }
  return undefined;
}

function frameSelection(): void {
  const b = selection ? boxOf(selection) : undefined;
  if (b) frameBox(b.box, b.least);
  else frameAll();
}

// ---- the tool bar's switches, and the look

function showTools(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("#toolbar button[data-mode]")) b.classList.toggle("on", b.dataset.mode === ui.mode);
  byId("snap").classList.toggle("on", ui.snap);
  byId("look").classList.toggle("on", ui.cyber);
  byId("motion").classList.toggle("on", ui.motion);
}

function setMode(mode: Mode): void {
  ui.mode = mode;
  showTools();
  syncSelection();
  keep();
}

function applyLook(): void {
  const cyber = ui.cyber;
  renderer.setClearColor(cyber ? HUD.background : HUD.plain);
  skyMat.uniforms.opacity.value = cyber ? 1 : 0.3;
  sunMat.uniforms.glow.value = cyber ? 1 : 0.35;
  (groundMat.uniforms.fill.value as THREE.Color).set(cyber ? 0x04060a : 0x2d3139);
  groundMat.uniforms.fillAlpha.value = cyber ? 0.72 : 0.94;
  groundMat.uniforms.glow.value = cyber ? 1 : 0;
  hemi.intensity = cyber ? EVEN_LIGHT.strength : 1.25;
  for (const m of [pointsCyber, pointsPlain]) {
    (m.uniforms.tint.value as THREE.Color).set(level.look.tint);
    m.uniforms.size.value = level.look.pointSize;
  }
  for (const o of objs.values()) if (o.points) o.points.material = cyber ? pointsCyber : pointsPlain;
  for (const w of wall) w.points.material = wallMaterial(w.size);
  showTools();
  needsRender = true;
}

for (const b of document.querySelectorAll<HTMLButtonElement>("#toolbar button[data-mode]")) b.addEventListener("click", () => setMode(b.dataset.mode as Mode));
byId("snap").addEventListener("click", () => {
  ui.snap = !ui.snap;
  showTools();
  syncSelection();
  keep();
});
byId("look").addEventListener("click", () => {
  ui.cyber = !ui.cyber;
  applyLook();
  keep();
});
byId("motion").addEventListener("click", () => {
  ui.motion = !ui.motion;
  showTools();
  needsRender = true;
  keep();
});
byId("frame").addEventListener("click", () => frameAll());

// ---- the status strip and the notes

function showStatus(): void {
  const total = totalPoints();
  const count = byId("count");
  const chunks = totalChunks();
  count.textContent = countText(total, chunks);
  const over = chunks > WARN_CHUNKS;
  count.classList.toggle("warn", over);
  count.title = over ? `Past ${WARN_CHUNKS} chunks: a lot for one level. Lower the density, or show far structures as solids.` : "The level's points, and the game's chunks they fill";
  const picked = byId("picked");
  const o = selection?.kind === "object" ? objs.get(selection.id) : undefined;
  const data = o ? level.objects.find((x) => x.id === o.id) : undefined;
  if (o && data) picked.textContent = `${data.name || data.id}: ${o.count ? `${countText(o.count)}${o.capped ? " (the most one object gets)" : ""}` : "no points"}`;
  else if (selection?.kind === "zip") {
    const z = level.zips.find((x) => x.id === selection!.id);
    picked.textContent = z ? `${z.name || "Zip line"}: ${distanceText(zipLength(z))}` : "";
  } else picked.textContent = "";
  byId("work").textContent = working > 0 ? "Making points..." : "";
}

function showNotes(): void {
  notes.replaceChildren();
  const add = (text: string, cls: string) => {
    const row = document.createElement("div");
    row.className = cls;
    row.textContent = text;
    notes.appendChild(row);
  };
  for (const [key, message] of modelErrors) if (level.objects.some((o) => o.model === key)) add(message, "bad");
  for (const p of problems) add(p, "warn");
}

// ---- pointer and keys

let downAt: { x: number; y: number } | undefined;
// A label lies over the view and takes the pointer: its wheel goes on to the view, so the zoom works there too.
overlay.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    canvas.dispatchEvent(new WheelEvent("wheel", e));
  },
  { passive: false },
);
// The right button pans: no menu when it is let go, whatever lies under the pointer then. The
// page has no text to cut or paste, so VS Code's own menu for a page is off too.
window.addEventListener("contextmenu", (e) => e.preventDefault(), true);
document.body.dataset.vscodeContext = JSON.stringify({ preventDefaultContextMenuItems: true });
canvas.addEventListener("pointerdown", (e) => {
  kindsMenu.hidden = true;
  canvas.focus();
  downAt = e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined;
});
canvas.addEventListener("pointerup", (e) => {
  const start = downAt;
  downAt = undefined;
  // A click, not a drag of the view or of a handle.
  if (!start || dragging || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) return;
  if ((gizmo as unknown as { axis: string | null }).axis) return;
  pick(selectionAt(e.clientX, e.clientY));
});
canvas.addEventListener("pointermove", (e) => {
  setRay(e.clientX, e.clientY);
  const p = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
  byId("place").textContent = p && Math.abs(p.x) < 1e5 && Math.abs(p.y) < 1e5 ? `${p.x.toFixed(1)}, ${p.y.toFixed(1)}` : "";
});

window.addEventListener("keydown", (e) => {
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
  const key = e.key.toLowerCase();
  const item = selection && (selection.kind === "object" || selection.kind === "marker" || selection.kind === "zip") ? { kind: selection.kind, id: selection.id } : undefined;
  if ((e.ctrlKey || e.metaKey) && key === "d") {
    e.preventDefault();
    if (item) send({ type: "duplicate", selection: item });
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (key === "delete" || key === "backspace") {
    if (item) send({ type: "remove", selection: item });
  } else if (key === "f") frameSelection();
  else if (key === "q") setMode("select");
  else if (key === "w") setMode("translate");
  else if (key === "e") setMode("rotate");
  else if (key === "r") setMode("scale");
  else if (key === "escape") {
    kindsMenu.hidden = true;
    pick(null);
  } else return;
  e.preventDefault();
});

// ---- telling the extension where the view is

let viewTimer: ReturnType<typeof setTimeout> | undefined;
function tellView(): void {
  if (!levelArrived) return;
  if (viewTimer) clearTimeout(viewTimer);
  viewTimer = setTimeout(() => {
    // The middle of the view on the ground, where new things land; and the way the camera faces.
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const hit = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
    const far = !hit || hit.distanceTo(camera.position) > camera.position.distanceTo(orbit.target) * 4;
    const c = far ? orbit.target : hit;
    const [sx, sy] = level.ground.size;
    const centre: Vec3 = [round(Math.min(sx / 2, Math.max(-sx / 2, c.x)), 1), round(Math.min(sy / 2, Math.max(-sy / 2, c.y)), 1), 0];
    const f = camera.getWorldDirection(new THREE.Vector3()).setZ(0);
    if (f.lengthSq() < 1e-6) f.set(0, 1, 0);
    f.normalize();
    send({ type: "view", view: currentView(), centre, ahead: [round(f.x, 4), round(f.y, 4)] });
    keep();
  }, 400);
}
/** The lowest the view may look at: the ground, or what the level has under it. */
function lowestPoint(): number {
  const box = new THREE.Box3();
  let low = 0;
  for (const o of objs.values()) low = Math.min(low, box.copy(o.box).applyMatrix4(o.root.matrixWorld).min.z);
  for (const m of level.markers) low = Math.min(low, m.position[2]);
  for (const z of level.zips) low = Math.min(low, z.from[2], z.to[2]);
  return low;
}

orbit.addEventListener("change", () => {
  // A slide stops at the ground: the camera is never lower than what it looks at.
  if (orbit.target.z < 0) {
    const up = lowestPoint() - orbit.target.z;
    if (up > 0) {
      orbit.target.z += up;
      camera.position.z += up;
    }
  }
  needsRender = true;
  tellView();
});

// ---- messages

window.addEventListener("message", (e) => {
  const msg = e.data as { type: string; [k: string]: any };
  switch (msg.type) {
    case "view":
      // The view this level was left in. A page that has its own (a tab shown again) keeps that.
      if ((msg.force || !saved.view) && !levelArrived) {
        applyView(msg.view);
        gotView = true;
      }
      break;
    case "doc": {
      const first = !levelArrived;
      levelArrived = true;
      level = msg.level as LevelFile;
      linkNames = msg.linkNames ?? {};
      problems = [...(msg.problems ?? []), ...(msg.skyImageMissing ? ["The sky's picture cannot be read: the two colours are shown."] : [])];
      errorBox.hidden = !msg.error;
      errorBox.textContent = msg.error ? `This level's file has a fault, so the last good version is shown: ${msg.error}` : "";
      syncGround();
      syncSky(msg.skyImage ?? null);
      syncMarkers();
      syncZips();
      syncObjects();
      applyLook();
      if (first && !gotView) {
        // Nothing kept for this level: show what stands in it, towards its sun, and again as its models arrive.
        const [x, y] = sunDirection({ azimuth: level.sun.azimuth, elevation: 0 });
        camera.position.copy(orbit.target).add(new THREE.Vector3(-x, -y, 0));
        frameFirst();
        wantFrame = level.objects.some((o) => o.model && !models.has(o.model));
        setTimeout(() => (wantFrame = false), 4000);
      }
      if (first) tellView();
      break;
    }
    case "state":
      selection = msg.selection ?? null;
      syncSelection();
      break;
    case "model":
      void onModel(msg.key, msg.stamp, msg.name, msg.data as Uint8Array);
      break;
    case "modelError":
      modelStamps.delete(msg.key);
      models.delete(msg.key);
      modelErrors.set(msg.key, msg.message);
      syncObjects();
      break;
    case "focus": {
      const b = boxOf(msg.selection as Selection);
      if (b) frameBox(b.box, b.least);
      break;
    }
    case "added": {
      const b = new THREE.Box3(new THREE.Vector3(...(msg.box.min as Vec3)), new THREE.Vector3(...(msg.box.max as Vec3)));
      const at = b.getBoundingSphere(new THREE.Sphere());
      const seen = at.center.clone().project(camera), inView = Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1 && Math.abs(seen.z) < 1;
      if (!inView || !canMakeOut(at.radius, camera.position.distanceTo(at.center), camera.fov, window.innerHeight)) {
        // A small one by its foot: the middle of the view on the ground is then where it stands, and the next model goes beside it, not behind.
        if (at.radius < ADDED_LEAST) b.translate(new THREE.Vector3(0, 0, b.min.z - at.center.z));
        frameBox(b, ADDED_LEAST);
      }
      break;
    }
    case "frameAll":
      frameAll();
      break;
    case "look":
      // For checks from outside VS Code (tools/preview): the switches, set by a message.
      if (typeof msg.cyber === "boolean") ui.cyber = msg.cyber;
      if (typeof msg.motion === "boolean") ui.motion = msg.motion;
      applyLook();
      break;
  }
});
let gotView = !!saved.view;

// ---- drawing each frame

const clock = new THREE.Clock();
const _v = new THREE.Vector3();
const _centre = new THREE.Vector3();

function tick(): void {
  requestAnimationFrame(tick);
  const moving = ui.motion && level.objects.some((o) => o.motion);
  const t = clock.getElapsedTime();
  // The wall's glyphs change a few times a second: no more frames are drawn for them than that.
  if (glyphMat && ui.motion && level.boundary.kind === "blackwall" && level.boundary.style === "glyphs") {
    const frame = Math.floor(t * GLYPH_STYLE.speed) % (FRAMES[0] * FRAMES[1]);
    if (glyphMat.uniforms.frame.value !== frame) needsRender = true;
    glyphMat.uniforms.frame.value = frame;
  }
  if (!needsRender && !moving && working === 0) return;
  needsRender = false;

  // Labels are placed below, before the frame is drawn, so the camera's matrices must be this
  // frame's own: the renderer only brings them up to date when it draws. Without this a label
  // stayed where the frame before put it after a jump (Frame, F) until the view next moved.
  camera.updateMatrixWorld();

  // The sky and the sun stay round the camera, so they are never cut off.
  sky.position.copy(camera.position);
  const dir = sun.userData.dir as THREE.Vector3 | undefined;
  if (dir) {
    sun.position.copy(camera.position).addScaledVector(dir, SKY_DISTANCE * 0.9);
    sun.quaternion.copy(camera.quaternion);
  }

  for (const data of level.objects) {
    const o = objs.get(data.id);
    if (!o) continue;
    // The motion's preview, on the inner group.
    const m = ui.motion ? data.motion : undefined;
    o.mover.rotation.z = m?.kind === "spin" ? THREE.MathUtils.degToRad((t * m.speed) % 360) : 0;
    o.mover.position.z = m?.kind === "bob" ? (m.amount * Math.sin(t * m.speed * Math.PI * 2)) / Math.max(1e-6, data.scale) : 0;
    o.mover.scale.setScalar(m?.kind === "pulse" ? Math.max(0.01, 1 + m.amount * Math.sin(t * m.speed * Math.PI * 2)) : 1);
    // From afar, fewer of its points are drawn.
    if (o.points) {
      const radius = o.box.getSize(_v).length() * 0.5 * data.scale;
      o.box.getCenter(_centre).multiplyScalar(data.scale).add(o.root.position);
      const n = drawnPoints(o.count, camera.position.distanceTo(_centre), radius);
      o.points.geometry.setDrawRange(0, Math.min(n, o.sampled));
    }
    if (o.label) place(o.label, _v.set(0, 0, o.box.max.z * data.scale + 0.5).add(o.root.position));
  }

  // Markers and zip line ends keep a readable size on screen at any distance.
  const sizeAt = (p: THREE.Vector3): number => Math.max(1, camera.position.distanceTo(p) * 0.02);
  for (const [, v] of markerViews) {
    const s = sizeAt(v.group.position);
    v.group.scale.setScalar(s);
    place(v.label, _v.copy(v.group.position).setZ(v.group.position.z + 2.3 * s));
  }
  for (const [, v] of zipViews) {
    v.ends.from.scale.setScalar(sizeAt(v.ends.from.position));
    v.ends.to.scale.setScalar(sizeAt(v.ends.to.position));
    place(v.label, _v.copy(v.ends.from.position).lerp(v.ends.to.position, 0.5));
  }

  byId("scale").textContent = `view ${distanceText(camera.position.distanceTo(orbit.target))}`;
  renderer.render(scene, camera);
}

showTools();
applyLook();
resize();
if (saved.view) applyView(saved.view);
else orbit.update();
tick();
send({ type: "ready" });
