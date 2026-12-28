// The levels in the game: what EDGEspace's Bake Level wrote about each (src/bake/sector.ts, levelXl),
// and where V is among them. No game calls here, so test/app.test.ts runs it as it is.

const NOTE = /^# edgespace-level: (\{.*\})\s*$/m;
/** An ArchiveXL file larger than this is not one of ours. */
export const MOST_BYTES = 64 * 1024;

const number = (v) => typeof v === "number" && Number.isFinite(v);
const numbers = (v, n) => Array.isArray(v) && v.length === n && v.every(number);

/**
 * One ArchiveXL file from the game's mod folder: a level, a level this app cannot take V to
 * (`problem` says why), or null when it is no level at all.
 */
export function readLevel(file, text) {
  const note = NOTE.exec(text)?.[1];
  if (!note) {
    const id = /^edgespace_(\w+)\.archive\.xl$/i.exec(file)?.[1];
    return id ? { file, name: id, problem: "Baked by an earlier EDGEspace. Bake it again." } : null;
  }
  let level;
  try {
    level = JSON.parse(note);
  } catch {
    return { file, name: file, problem: "Its note cannot be read. Bake it again." };
  }
  const name = typeof level.name === "string" && level.name.trim() ? level.name.trim().slice(0, 80) : file;
  if (number(level.format) && level.format > 1) return { file, name, problem: "Baked by a newer EDGEspace. Update this app." };
  const whole =
    level.format === 1 &&
    typeof level.id === "string" &&
    numbers(level.spot, 3) &&
    number(level.range) && level.range > 0 &&
    // Only a ground of ours is ever spawned from what a file says.
    /^mod\\edgespace\\\w+\\ground\.ent$/.test(level.ground?.entity) &&
    numbers(level.ground.box, 2) && level.ground.box.every((side) => side >= 100) &&
    numbers(level.arrival?.position, 3) &&
    number(level.arrival.yaw);
  if (!whole) return { file, name, problem: "Its note is not whole. Bake it again." };
  return { file, id: level.id, name, spot: level.spot, range: level.range, ground: level.ground, arrival: { ...level.arrival, name: String(level.arrival.name ?? "") } };
}

/** Every level among the mod folder's ArchiveXL files, by name. `files` is `[name, text]` each. */
export const readLevels = (files) =>
  files
    .map(([file, text]) => readLevel(file, text))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name) || a.file.localeCompare(b.file));

/** V counts as in a level this far under its ground (a fall off its edge) and this far over it, metres. */
const UNDER = 1000;
const OVER = 3000;

/** The level V is in, by place alone, so it is right after any load; null when in none. `first` is tried first. */
export function levelAt(levels, at, first) {
  const inside = (l) => !l.problem && Math.hypot(at.x - l.spot[0], at.y - l.spot[1]) <= l.range && at.z > l.spot[2] - UNDER && at.z < l.spot[2] + OVER;
  const all = levels.filter(inside);
  return all.find((l) => l.file === first) ?? all[0] ?? null;
}

/** The level whose place in the world this one shares, so that both would be there at once, or null. */
export function sharesPlace(level, levels) {
  if (level.problem) return null;
  return levels.find((o) => o !== level && !o.problem && Math.hypot(...level.spot.map((v, i) => v - o.spot[i])) < level.range + o.range) ?? null;
}

/** V's place on arriving, in the world. */
export const arrivalOf = (level) => ({
  x: level.spot[0] + level.arrival.position[0],
  y: level.spot[1] + level.arrival.position[1],
  z: level.spot[2] + level.arrival.position[2],
  yaw: level.arrival.yaw,
});

/** The floor under V ends this far past V, and the world's own ground is looked for this much further, metres. */
const EDGE = 3;
const PAST_EDGE = 10;

/**
 * The floor that holds V until the world has loaded: the level's own ground box, laid so that V
 * stands near its edge, on the side towards the level's middle. A line down past that edge
 * (`probe`) can then only meet the world's ground, never this floor.
 */
export function floorFor(level) {
  const at = arrivalOf(level);
  const side = level.arrival.position[0] > 0 ? -1 : 1;
  return {
    at: { x: at.x + side * (EDGE - level.ground.box[0] / 2), y: at.y, z: level.spot[2] },
    probe: { x: at.x + side * (EDGE + PAST_EDGE), y: at.y, z: level.spot[2] },
  };
}
