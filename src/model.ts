// A level as EDGEspace keeps it on disk: one JSON file, `<name>.edgespace.json` (format 1; the
// table in docs/design.md, "A level file"). Pure functions only: reading, checking and changing a
// level, with no VS Code in sight, so the tests and a later bake can use them as they are.
//
// Positions are metres, Z up, as the game's. `yaw` is degrees about Z, 0 facing +Y, turning
// counter-clockwise seen from above. The sun's `azimuth` is a compass bearing: 0 at +Y, 90 at +X.

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type GroundShow = "points" | "none";
export const GROUND_SHOWS: GroundShow[] = ["points", "none"];

export type ObjectShow = "points" | "solid" | "both";
export const OBJECT_SHOWS: ObjectShow[] = ["points", "solid", "both"];

export type MotionKind = "spin" | "bob" | "pulse";
export const MOTION_KINDS: MotionKind[] = ["spin", "bob", "pulse"];

export type MarkerKind = "arrival" | "exit" | "waypoint" | "link";
export const MARKER_KINDS: MarkerKind[] = ["arrival", "exit", "waypoint", "link"];

export interface Ground {
  /** Metres along X and Y; the ground is centred on the level's origin. */
  size: Vec2;
  show: GroundShow;
  /** Metres between its grid lines. */
  spacing: number;
  /** #rrggbb */
  color: string;
}

export interface Look {
  /** #rrggbb, the level's tint in the cyberspace look. */
  tint: string;
  /** A point's size in metres. */
  pointSize: number;
  /** Points per square metre of a model's surface: the level's default. */
  density: number;
}

export interface Sky {
  top: string;
  horizon: string;
  /** An equirectangular picture, relative to the level file; left out for the gradient. */
  image?: string;
  /** The dome's radius, metres. */
  radius: number;
}

export interface Sun {
  shown: boolean;
  /** Compass bearing in degrees: 0 at +Y, 90 at +X. */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  /** Degrees across, as seen from the level's centre. */
  size: number;
  color: string;
  strength: number;
}

/**
 * A simple looping motion. `spin`: `speed` degrees a second about Z (`amount` is not used). `bob`:
 * up and down by `amount` metres, `speed` times a second. `pulse`: grows and shrinks by the share
 * `amount` (0.1 is ten per cent), `speed` times a second.
 */
export interface Motion {
  kind: MotionKind;
  speed: number;
  amount: number;
}

export interface LevelObject {
  id: string;
  name: string;
  /** A GLB file, relative to the level file (in `models/`); empty for none yet. */
  model: string;
  position: Vec3;
  yaw: number;
  scale: number;
  show: ObjectShow;
  /** Over the level's `look.density`. */
  density?: number;
  /** Its points' colour where the model gives none. Over the level's tint. */
  color?: string;
  /** Gets colliders in the game. */
  walkable: boolean;
  motion?: Motion;
}

export interface Marker {
  id: string;
  kind: MarkerKind;
  name: string;
  position: Vec3;
  yaw: number;
  /** A link's target: a level's id and an arrival's id in it. Only on a link. */
  to?: { level: string; marker: string };
}

export interface LevelFile {
  format: 1;
  /** Stable: doors, links and quests name the level by it. */
  id: string;
  name: string;
  notes: string;
  ground: Ground;
  boundary: Boundary;
  look: Look;
  sky: Sky;
  sun: Sun;
  objects: LevelObject[];
  markers: Marker[];
  zips: Zip[];
  /** Where the level's middle stands in the game's world, metres. The bake chooses it; none before the first bake. */
  spot?: Vec3;
}

/** A zip line: a line from one point to another that carries V fast. */
export interface Zip {
  id: string;
  name: string;
  from: Vec3;
  to: Vec3;
  /** Metres a second. */
  speed: number;
  /** V may ride it from either end. */
  twoWay: boolean;
}

export type ZipEnd = "from" | "to";

export type BoundaryKind = "blackwall" | "none";
export const BOUNDARY_KINDS: BoundaryKind[] = ["blackwall", "none"];

/**
 * The Blackwall's looks: of points, columns of uneven height or rows of dots (the owner's pick of
 * 2027-01-01, test B6), and columns of small glyphs that scramble (the owner's wish of that day, test B7).
 */
export type WallStyle = "columns" | "dots" | "glyphs";
export const WALL_STYLES: WallStyle[] = ["columns", "dots", "glyphs"];

/** What stands at the ground's four edges. */
export interface Boundary {
  kind: BoundaryKind;
  /** How the Blackwall looks. Kept while there is none. */
  style: WallStyle;
}

export type PartKind = "level" | "ground" | "boundary" | "sky" | "sun" | "object" | "marker" | "zip";
export interface Selection {
  kind: PartKind;
  /** An object's, a marker's or a zip line's id; empty for the other parts. */
  id: string;
  /** One end of a zip line, when that end is picked and not the whole line. */
  end?: ZipEnd;
}

/** The least and the most a side of the ground may be, metres. The game's world bounds a level. */
export const GROUND_MIN = 10;
export const GROUND_MAX = 16000;
/** How far from the origin, along X or along Y, anything in a level may lie, metres. */
export const REACH = 8000;
export const ZIP_SPEED = 60;

/** How far from the world's middle, along each axis, a thing can be placed in the game, metres. */
export const SPOT_REACH = 16000;

/** The file ending of a level. */
export const LEVEL_ENDING = ".edgespace.json";

export const MARKER_NAMES: Record<MarkerKind, string> = { arrival: "Arrival", exit: "Exit", waypoint: "Waypoint", link: "Link" };

export const MOTION_DEFAULTS: Record<MotionKind, Motion> = {
  spin: { kind: "spin", speed: 30, amount: 0 },
  bob: { kind: "bob", speed: 0.25, amount: 0.5 },
  pulse: { kind: "pulse", speed: 0.5, amount: 0.1 },
};

export function slug(text: string): string {
  const s = text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return s || "level";
}

/** A source of numbers from 0 up to 1, as Math.random. */
export type Rand = () => number;

const ID_LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";

/**
 * A new id for an object (`obj_`) or a marker (`mk_`): the prefix and six random letters and
 * digits, and never one the file has now. Random and not counted, so an id that was removed is
 * not given out again (to 1 in 2 thousand million), with nothing kept in the file to remember it.
 */
export function newId(taken: Iterable<string>, prefix: string, rand: Rand = Math.random): string {
  const used = new Set(taken);
  for (;;) {
    let id = `${prefix}_`;
    for (let i = 0; i < 6; i++) id += ID_LETTERS[Math.min(ID_LETTERS.length - 1, Math.floor(rand() * ID_LETTERS.length))];
    if (!used.has(id)) return id;
  }
}

export const DEFAULT_GROUND: Ground = { size: [2000, 2000], show: "points", spacing: 50, color: "#19f3ff" };
export const DEFAULT_BOUNDARY: Boundary = { kind: "blackwall", style: "columns" };
export const DEFAULT_LOOK: Look = { tint: "#19f3ff", pointSize: 0.08, density: 40 };
export const DEFAULT_SKY: Sky = { top: "#02030a", horizon: "#0a2238", radius: 4000 };
export const DEFAULT_SUN: Sun = { shown: true, azimuth: 135, elevation: 8, size: 6, color: "#ff5a3c", strength: 1 };

/** A new level: a 2000 x 2000 m ground, one arrival at the centre, a sun low on the horizon. */
export function newLevel(name = "New Level", rand: Rand = Math.random): LevelFile {
  return {
    format: 1,
    id: slug(name),
    name,
    notes: "",
    ground: { ...DEFAULT_GROUND, size: [...DEFAULT_GROUND.size] },
    boundary: { ...DEFAULT_BOUNDARY },
    look: { ...DEFAULT_LOOK },
    sky: { ...DEFAULT_SKY },
    sun: { ...DEFAULT_SUN },
    objects: [],
    markers: [{ id: newId([], "mk", rand), kind: "arrival", name: "Arrival", position: [0, 0, 0], yaw: 0 }],
    zips: [],
  };
}

export function serialize(level: LevelFile): string {
  return JSON.stringify(level, null, 2) + "\n";
}

// ---- reading

class Bad extends Error {}

function num(v: unknown, what: string, fallback?: number): number {
  if (v === undefined && fallback !== undefined) return fallback;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Bad(`${what} must be a number`);
  return v;
}
function above(v: number, min: number, what: string): number {
  if (!(v > min)) throw new Bad(`${what} must be above ${min}`);
  return v;
}
function atLeast(v: number, min: number, what: string): number {
  if (v < min) throw new Bad(`${what} must be ${min} or more`);
  return v;
}
function str(v: unknown, what: string, fallback?: string): string {
  if (v === undefined && fallback !== undefined) return fallback;
  if (typeof v !== "string") throw new Bad(`${what} must be text`);
  return v;
}
function bool(v: unknown, what: string, fallback: boolean): boolean {
  if (v === undefined) return fallback;
  if (typeof v !== "boolean") throw new Bad(`${what} must be true or false`);
  return v;
}
function vec(v: unknown, n: number, what: string, fallback?: number[]): number[] {
  if (v === undefined && fallback) return [...fallback];
  if (!Array.isArray(v) || v.length !== n) throw new Bad(`${what} must be ${n} numbers`);
  return v.map((x, i) => num(x, `${what}[${i}]`));
}
/** A position: three numbers, within the level's reach along X and Y. */
function place(v: unknown, what: string, fallback?: number[]): Vec3 {
  const p = vec(v, 3, what, fallback) as Vec3;
  if (Math.abs(p[0]) > REACH || Math.abs(p[1]) > REACH) throw new Bad(`${what} must lie within ${REACH} m of the level's centre along X and Y`);
  return p;
}
function list(v: unknown, what: string): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new Bad(`${what} must be a list`);
  return v;
}
function obj(v: unknown, what: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Bad(`${what} must be an object`);
  return v as Record<string, unknown>;
}
function part(v: unknown, what: string): Record<string, unknown> {
  return v === undefined ? {} : obj(v, what);
}
function color(v: unknown, what: string, fallback?: string): string {
  const s = str(v, what, fallback);
  if (!/^#[0-9a-fA-F]{6}$/.test(s)) throw new Bad(`${what} must be a colour like #19f3ff`);
  return s.toLowerCase();
}
function oneOf<T extends string>(v: unknown, choices: readonly T[], what: string, fallback?: T): T {
  const s = str(v, what, fallback);
  if (!choices.includes(s as T)) throw new Bad(`${what} "${s}" is not one of ${choices.join(", ")}`);
  return s as T;
}
function unique(ids: string[], what: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id) throw new Bad(`${what}: an id is empty`);
    if (seen.has(id)) throw new Bad(`${what}: the id "${id}" is used twice`);
    seen.add(id);
  }
}

function readMotion(v: unknown, what: string): Motion | undefined {
  if (v === undefined || v === null) return undefined;
  const m = obj(v, what);
  const kind = oneOf(m.kind, MOTION_KINDS, `${what}.kind`);
  return { kind, speed: num(m.speed, `${what}.speed`, MOTION_DEFAULTS[kind].speed), amount: num(m.amount, `${what}.amount`, MOTION_DEFAULTS[kind].amount) };
}

function readObject(v: unknown, what: string): LevelObject {
  const o = obj(v, what);
  const out: LevelObject = {
    id: str(o.id, `${what}.id`),
    name: str(o.name, `${what}.name`, ""),
    model: str(o.model, `${what}.model`, ""),
    position: place(o.position, `${what}.position`, [0, 0, 0]),
    yaw: num(o.yaw, `${what}.yaw`, 0),
    scale: above(num(o.scale, `${what}.scale`, 1), 0, `${what}.scale`),
    show: oneOf(o.show, OBJECT_SHOWS, `${what}.show`, "points"),
    walkable: bool(o.walkable, `${what}.walkable`, false),
  };
  if (o.density !== undefined && o.density !== null) out.density = above(num(o.density, `${what}.density`), 0, `${what}.density`);
  if (o.color !== undefined && o.color !== null) out.color = color(o.color, `${what}.color`);
  const motion = readMotion(o.motion, `${what}.motion`);
  if (motion) out.motion = motion;
  return out;
}

function readMarker(v: unknown, what: string): Marker {
  const m = obj(v, what);
  const kind = oneOf(m.kind, MARKER_KINDS, `${what}.kind`);
  const out: Marker = {
    id: str(m.id, `${what}.id`),
    kind,
    name: str(m.name, `${what}.name`, ""),
    position: place(m.position, `${what}.position`, [0, 0, 0]),
    yaw: num(m.yaw, `${what}.yaw`, 0),
  };
  if (kind === "link") {
    const to = part(m.to ?? undefined, `${what}.to`);
    out.to = { level: str(to.level, `${what}.to.level`, ""), marker: str(to.marker, `${what}.to.marker`, "") };
  }
  return out;
}

function readZip(v: unknown, what: string): Zip {
  const z = obj(v, what);
  return {
    id: str(z.id, `${what}.id`),
    name: str(z.name, `${what}.name`, ""),
    from: place(z.from, `${what}.from`),
    to: place(z.to, `${what}.to`),
    speed: above(num(z.speed, `${what}.speed`, ZIP_SPEED), 0, `${what}.speed`),
    twoWay: bool(z.twoWay, `${what}.twoWay`, true),
  };
}

/**
 * Reads a level file's text. Empty text is a new level (an untitled editor starts that way). The
 * answer has either the level or what is wrong with the text, naming the field.
 */
export function parseLevel(text: string): { level?: LevelFile; error?: string } {
  if (!text.trim()) return { level: newLevel() };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { error: `Not JSON: ${(e as Error).message}` };
  }
  try {
    const r = obj(raw, "The file");
    if (r.format !== 1) throw new Bad(`format ${JSON.stringify(r.format)} is not one this EDGEspace reads (1)`);
    const name = str(r.name, "name", "New Level");
    const g = part(r.ground, "ground");
    const size = vec(g.size, 2, "ground.size", DEFAULT_GROUND.size) as Vec2;
    for (const i of [0, 1]) {
      if (size[i] < GROUND_MIN || size[i] > GROUND_MAX) throw new Bad(`ground.size[${i}] must be from ${GROUND_MIN} to ${GROUND_MAX}`);
    }
    const ground: Ground = {
      size,
      show: oneOf(g.show, GROUND_SHOWS, "ground.show", DEFAULT_GROUND.show),
      spacing: above(num(g.spacing, "ground.spacing", DEFAULT_GROUND.spacing), 0, "ground.spacing"),
      color: color(g.color, "ground.color", DEFAULT_GROUND.color),
    };
    const edge = part(r.boundary, "boundary");
    const boundary: Boundary = { kind: oneOf(edge.kind, BOUNDARY_KINDS, "boundary.kind", DEFAULT_BOUNDARY.kind), style: oneOf(edge.style, WALL_STYLES, "boundary.style", DEFAULT_BOUNDARY.style) };
    const l = part(r.look, "look");
    const look: Look = {
      tint: color(l.tint, "look.tint", DEFAULT_LOOK.tint),
      pointSize: above(num(l.pointSize, "look.pointSize", DEFAULT_LOOK.pointSize), 0, "look.pointSize"),
      density: above(num(l.density, "look.density", DEFAULT_LOOK.density), 0, "look.density"),
    };
    const s = part(r.sky, "sky");
    const sky: Sky = {
      top: color(s.top, "sky.top", DEFAULT_SKY.top),
      horizon: color(s.horizon, "sky.horizon", DEFAULT_SKY.horizon),
      radius: above(num(s.radius, "sky.radius", DEFAULT_SKY.radius), 0, "sky.radius"),
    };
    if (s.image !== undefined && s.image !== null && str(s.image, "sky.image")) sky.image = str(s.image, "sky.image");
    const u = part(r.sun, "sun");
    const elevation = num(u.elevation, "sun.elevation", DEFAULT_SUN.elevation);
    if (elevation < -90 || elevation > 90) throw new Bad("sun.elevation must be from -90 to 90");
    const sun: Sun = {
      shown: bool(u.shown, "sun.shown", DEFAULT_SUN.shown),
      azimuth: num(u.azimuth, "sun.azimuth", DEFAULT_SUN.azimuth),
      elevation,
      size: above(num(u.size, "sun.size", DEFAULT_SUN.size), 0, "sun.size"),
      color: color(u.color, "sun.color", DEFAULT_SUN.color),
      strength: atLeast(num(u.strength, "sun.strength", DEFAULT_SUN.strength), 0, "sun.strength"),
    };
    const objects = list(r.objects, "objects").map((v, i) => readObject(v, `objects[${i}]`));
    const markers = list(r.markers, "markers").map((v, i) => readMarker(v, `markers[${i}]`));
    unique(objects.map((o) => o.id), "objects");
    const zips = list(r.zips, "zips").map((v, i) => readZip(v, `zips[${i}]`));
    unique(markers.map((m) => m.id), "markers");
    unique(zips.map((z) => z.id), "zips");
    let spot: Vec3 | undefined;
    if (r.spot !== undefined && r.spot !== null) {
      spot = vec(r.spot, 3, "spot") as Vec3;
      if (spot.some((v) => Math.abs(v) > SPOT_REACH)) throw new Bad(`spot must lie within ${SPOT_REACH} m of the world's middle`);
    }
    return {
      level: { format: 1, id: slug(str(r.id, "id", slug(name))), name, notes: str(r.notes, "notes", ""), ground, boundary, look, sky, sun, objects, markers, zips, ...(spot ? { spot } : {}) },
    };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
}

/** The file's fields as the Properties form names them, for a change the form or the editor refuses. */
const FIELD_WORDS: Record<string, string> = {
  "ground.size[0]": "the ground's X size",
  "ground.size[1]": "the ground's Y size",
  "ground.spacing": "the ground's grid spacing",
  "look.pointSize": "the point size",
  "look.density": "the points per square metre",
  "sky.radius": "the sky's dome radius",
  "sun.azimuth": "the sun's bearing",
  "sun.elevation": "the sun's height",
  "sun.size": "the sun's size",
  "sun.strength": "the sun's strength",
  "objects.position": "the object's position",
  "objects.yaw": "the object's turn",
  "objects.scale": "the object's scale",
  "objects.density": "the object's points per square metre",
  "objects.motion.speed": "the motion's speed",
  "objects.motion.amount": "the motion's amount",
  "markers.position": "the marker's position",
  "markers.yaw": "the marker's facing",
  "zips.from": "the zip line's start",
  "zips.to": "the zip line's end",
  "zips.speed": "the zip line's speed",
};

/** A fault as `parseLevel` gives it, with the field in the form's words. A field it has no words for stays as it is. */
export function faultInWords(error: string): string {
  const field = /^\S+/.exec(error)?.[0] ?? "";
  // A list's item is the one being changed, so its number in the file says nothing.
  const words = FIELD_WORDS[field] ?? FIELD_WORDS[field.replace(/^(objects|markers|zips)\[\d+\]/, "$1")];
  return words ? words + error.slice(field.length) : error;
}

/**
 * What a level still lacks, in words: things the file may hold while it is worked on, and the
 * game would trip over. The editor shows them; none stops an edit.
 */
export function levelProblems(level: LevelFile): string[] {
  const out: string[] = [];
  if (!level.markers.some((m) => m.kind === "arrival")) out.push("The level has no arrival: V has nowhere to appear.");
  for (const o of level.objects) if (!o.model) out.push(`${o.name || o.id} has no model.`);
  for (const m of level.markers) {
    if (m.kind === "link" && (!m.to?.level || !m.to.marker)) out.push(`The link ${m.name || m.id} has no target yet.`);
  }
  return out;
}

// ---- changing. Every change answers a new level and leaves the old one as it was.

function round(v: number, places = 3): number {
  const k = 10 ** places;
  return Math.round(v * k) / k;
}
const roundVec = (v: readonly number[]): Vec3 => [round(v[0]), round(v[1]), round(v[2])];

const allIds = (level: LevelFile): string[] => [...level.objects.map((o) => o.id), ...level.markers.map((m) => m.id), ...level.zips.map((z) => z.id)];

/** A zip line's length, metres. */
export function zipLength(zip: Pick<Zip, "from" | "to">): number {
  return Math.hypot(zip.to[0] - zip.from[0], zip.to[1] - zip.from[1], zip.to[2] - zip.from[2]);
}

/** A position held inside the level's reach along X and Y. */
export function withinReach(p: readonly number[]): Vec3 {
  const hold = (v: number) => Math.min(REACH, Math.max(-REACH, v));
  return [hold(p[0]), hold(p[1]), p[2]];
}

export function addZip(level: LevelFile, from: Vec3, to: Vec3, rand: Rand = Math.random): { level: LevelFile; id: string } {
  const id = newId(allIds(level), "zip", rand);
  const zip: Zip = { id, name: freeName(level.zips.map((z) => z.name), "Zip line"), from: roundVec(withinReach(from)), to: roundVec(withinReach(to)), speed: ZIP_SPEED, twoWay: true };
  return { level: { ...level, zips: [...level.zips, zip] }, id };
}

/** A name no other of `names` has: `base`, else `base 2`, `base 3`... */
export function freeName(names: Iterable<string>, base: string): string {
  const used = new Set(names);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`;
}

/** The name an object takes from its model's file: `models/data_tower.glb` is "Data tower". */
export function nameFromModel(model: string): string {
  const base = model.replace(/\\/g, "/").split("/").pop()!.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base ? base[0].toUpperCase() + base.slice(1) : "Object";
}

export function addObject(level: LevelFile, model: string, position: Vec3, rand: Rand = Math.random): { level: LevelFile; id: string } {
  const id = newId(allIds(level), "obj", rand);
  const object: LevelObject = {
    id,
    name: freeName(level.objects.map((o) => o.name), nameFromModel(model)),
    model: model.replace(/\\/g, "/"),
    position: roundVec(withinReach(position)),
    yaw: 0,
    scale: 1,
    show: "points",
    walkable: false,
  };
  return { level: { ...level, objects: [...level.objects, object] }, id };
}

export function addMarker(level: LevelFile, kind: MarkerKind, position: Vec3, rand: Rand = Math.random): { level: LevelFile; id: string } {
  const id = newId(allIds(level), "mk", rand);
  const marker: Marker = { id, kind, name: freeName(level.markers.map((m) => m.name), MARKER_NAMES[kind]), position: roundVec(withinReach(position)), yaw: 0 };
  if (kind === "link") marker.to = { level: "", marker: "" };
  return { level: { ...level, markers: [...level.markers, marker] }, id };
}

/** A copy of an object or a marker, a little to the side, with an id of its own. Nothing for the other parts. */
export function duplicateItem(level: LevelFile, sel: Selection, rand: Rand = Math.random): { level: LevelFile; id?: string } {
  const shift = (p: Vec3): Vec3 => roundVec(withinReach([p[0] + 2, p[1] + 2, p[2]]));
  if (sel.kind === "object") {
    const o = level.objects.find((x) => x.id === sel.id);
    if (!o) return { level };
    const id = newId(allIds(level), "obj", rand);
    const copy: LevelObject = { ...o, id, name: freeName(level.objects.map((x) => x.name), `${o.name || "Object"} copy`), position: shift(o.position), ...(o.motion ? { motion: { ...o.motion } } : {}) };
    return { level: { ...level, objects: [...level.objects, copy] }, id };
  }
  if (sel.kind === "marker") {
    const m = level.markers.find((x) => x.id === sel.id);
    if (!m) return { level };
    const id = newId(allIds(level), "mk", rand);
    const copy: Marker = { ...m, id, name: freeName(level.markers.map((x) => x.name), `${m.name || MARKER_NAMES[m.kind]} copy`), position: shift(m.position), ...(m.to ? { to: { ...m.to } } : {}) };
    return { level: { ...level, markers: [...level.markers, copy] }, id };
  }
  if (sel.kind === "zip") {
    const z = level.zips.find((x) => x.id === sel.id);
    if (!z) return { level };
    const id = newId(allIds(level), "zip", rand);
    const side = (p: Vec3): Vec3 => roundVec(withinReach([p[0] + 20, p[1] + 20, p[2]]));
    const copy: Zip = { ...z, id, name: freeName(level.zips.map((x) => x.name), `${z.name || "Zip line"} copy`), from: side(z.from), to: side(z.to) };
    return { level: { ...level, zips: [...level.zips, copy] }, id };
  }
  return { level };
}

/** `{ "to.level": v }` on an item becomes `{ to: { ...item.to, level: v } }`. */
function expand(item: unknown, patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    const dot = key.indexOf(".");
    if (dot < 0) {
      out[key] = value;
      continue;
    }
    const head = key.slice(0, dot), tail = key.slice(dot + 1);
    const base = (out[head] ?? (item as Record<string, unknown> | undefined)?.[head] ?? {}) as Record<string, unknown>;
    out[head] = { ...base, [tail]: value };
  }
  return out;
}

/** The fields with a patch's laid over them; a field patched to null or undefined is left out. */
function merged<T extends object>(item: T, patch: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...item, ...patch };
  for (const key of Object.keys(out)) if (out[key] === null || out[key] === undefined) delete out[key];
  return out as T;
}

/** Is this the level's only arrival? It can be neither removed nor made another kind. */
export function isLastArrival(level: LevelFile, markerId: string): boolean {
  const arrivals = level.markers.filter((m) => m.kind === "arrival");
  return arrivals.length === 1 && arrivals[0].id === markerId;
}

/**
 * Changes fields of one part. An object's or a marker's id never changes, since links and quests
 * name it. A field patched to null is taken out (an object's `density`, `color`, `motion`; the
 * sky's `image`). The level's only arrival keeps its kind. The result is checked by whoever
 * writes it (parseLevel on its text).
 */
export function patchItem(level: LevelFile, sel: Selection, patch: Record<string, unknown>): LevelFile {
  switch (sel.kind) {
    case "level": {
      const { format: _f, ground: _g, boundary: _b, sky: _s, sun: _u, objects: _o, markers: _m, zips: _z, ...fields } = expand(level, patch);
      if (typeof fields.id === "string") fields.id = slug(fields.id);
      return { ...level, ...fields } as LevelFile;
    }
    case "ground":
      return { ...level, ground: merged(level.ground, expand(level.ground, patch)) };
    case "boundary":
      return { ...level, boundary: merged(level.boundary, expand(level.boundary, patch)) };
    case "sky": {
      const p = expand(level.sky, patch);
      if (p.image === "") p.image = null;
      return { ...level, sky: merged(level.sky, p) };
    }
    case "sun":
      return { ...level, sun: merged(level.sun, expand(level.sun, patch)) };
    case "object": {
      const o = level.objects.find((x) => x.id === sel.id);
      if (!o) return level;
      const { id: _id, ...rest } = expand(o, patch);
      return { ...level, objects: level.objects.map((x) => (x === o ? merged(o, rest) : x)) };
    }
    case "marker": {
      const m = level.markers.find((x) => x.id === sel.id);
      if (!m) return level;
      const { id: _id, ...rest } = expand(m, patch);
      if (rest.kind !== undefined && rest.kind !== m.kind && isLastArrival(level, m.id)) return level;
      const next = merged(m, rest);
      // Only a link has a target, and a link always has one, if empty.
      if (next.kind === "link") next.to = { level: next.to?.level ?? "", marker: next.to?.marker ?? "" };
      else delete next.to;
      return { ...level, markers: level.markers.map((x) => (x === m ? next : x)) };
    }
    case "zip": {
      const z = level.zips.find((x) => x.id === sel.id);
      if (!z) return level;
      const { id: _id, ...rest } = expand(z, patch);
      return { ...level, zips: level.zips.map((x) => (x === z ? merged(z, rest) : x)) };
    }
  }
}

/** Removes an object or a marker. The level's only arrival stays; so do the ground, the sky and the sun. */
export function removeItem(level: LevelFile, sel: Selection): LevelFile {
  if (sel.kind === "object") {
    return level.objects.some((o) => o.id === sel.id) ? { ...level, objects: level.objects.filter((o) => o.id !== sel.id) } : level;
  }
  if (sel.kind === "marker") {
    if (!level.markers.some((m) => m.id === sel.id) || isLastArrival(level, sel.id)) return level;
    return { ...level, markers: level.markers.filter((m) => m.id !== sel.id) };
  }
  if (sel.kind === "zip") {
    return level.zips.some((z) => z.id === sel.id) ? { ...level, zips: level.zips.filter((z) => z.id !== sel.id) } : level;
  }
  return level;
}

export function findItem(level: LevelFile, sel: Selection): unknown {
  switch (sel.kind) {
    case "level":
      return level;
    case "ground":
      return level.ground;
    case "boundary":
      return level.boundary;
    case "sky":
      return level.sky;
    case "sun":
      return level.sun;
    case "object":
      return level.objects.find((o) => o.id === sel.id);
    case "marker":
      return level.markers.find((m) => m.id === sel.id);
    case "zip":
      return level.zips.find((z) => z.id === sel.id);
  }
}

/** A part's name, as the views show it. */
export function itemName(level: LevelFile, sel: Selection): string {
  switch (sel.kind) {
    case "level":
      return level.name;
    case "ground":
      return "Ground";
    case "boundary":
      return "Boundary";
    case "sky":
      return "Sky";
    case "sun":
      return "Sun";
    case "object": {
      const o = level.objects.find((x) => x.id === sel.id);
      return o ? o.name || o.id : sel.id;
    }
    case "marker": {
      const m = level.markers.find((x) => x.id === sel.id);
      return m ? m.name || MARKER_NAMES[m.kind] : sel.id;
    }
    case "zip": {
      const z = level.zips.find((x) => x.id === sel.id);
      return z ? z.name || "Zip line" : sel.id;
    }
  }
}
