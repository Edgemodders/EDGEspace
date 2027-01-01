// Takes V into a level and back (docs/design.md, "B1.4"). The game's calls come in as `g`, so
// test/app.test.ts plays both sides; mod.mjs has the real ones.
//
// The world loads a level only once V is near it, and until then there is nothing there to stand
// on. So a floor of the level's own is spawned first, V is put on it, and it goes when the world's
// own ground answers beside it. V is never moved to a place with nothing underfoot.
import { arrivalOf, floorFor, levelAt } from "./levels.mjs";

/** How long the world has to load a level before the player is told it did not, ms. */
const LOAD_MS = 15000;
/** How long Night City has to be there again under V, ms. */
const HOME_MS = 8000;
/** V this far under a level's ground has fallen off it, metres. */
const FALLEN = 3;

/**
 * `g`: `state()`, `place()` (V's `{x, y, z, yaw}`), `inVehicle()`, `teleport(to)`,
 * `spawn(template, at)` (an id), `remove(id)`, `ray(from, to)` (whether something solid is between),
 * `cover(on)` (the black over the jump), `wait(ms)`, `now()`, `kept()` and `keep(back)` (where V came
 * from, kept over a restart), `lock(on)` (the game does not save while on; on twice is on once) and
 * `savesLocked()` (whether the game refuses to save now, for any reason). `changed` is called when `status()` may be another.
 */
export function makeTravel(g, changed = () => {}) {
  let levels = [];
  /** The level V is in. */
  let inside = null;
  /** The spawned floor V may be standing on: `{ id, level }`. */
  let floor = null;
  let busy = "";
  /** Whether the game refuses to save, as last seen. Not known at the start: an earlier run of the app may have left it on. */
  let locked;

  const solidAt = (p, up, down) => g.ray({ x: p.x, y: p.y, z: p.z + up }, { x: p.x, y: p.y, z: p.z - down }).catch(() => false);
  const worldLoaded = (level) => solidAt(floorFor(level).probe, 2, 2);
  async function until(ms, every, done) {
    const end = g.now() + ms;
    for (;;) {
      if (await done()) return true;
      if (g.now() >= end) return false;
      await g.wait(every);
    }
  }
  async function removeFloor(old = floor) {
    if (!old) return;
    if (old === floor) floor = null;
    await g.remove(old.id).catch(() => false);
  }

  /** A save made in a level would keep V there. A load takes the lock off, so `look` asks again. Never a reason to stop a trip. */
  async function lockSaves(on) {
    try {
      await g.lock(on);
      locked = on;
    } catch {
      locked = on ? false : undefined;
    }
  }

  /** One trip at a time; the window shows `words` meanwhile. */
  async function alone(words, trip) {
    if (busy) throw new Error("One trip at a time.");
    busy = words;
    changed();
    try {
      return await trip();
    } finally {
      busy = "";
      changed();
    }
  }
  /** The black goes again whatever happens under it. */
  async function covered(trip) {
    try {
      await g.cover(true);
      return await trip();
    } finally {
      await g.cover(false);
    }
  }

  /** V to the level's arrival. Throws before V moves when the level's files are not in the game. */
  async function arrive(level) {
    const old = floor;
    let id;
    try {
      id = await g.spawn(level.ground.entity, floorFor(level).at);
    } catch (err) {
      throw new Error(`${level.name} is not loaded, so V stays here. A level put in while the game runs is there after the game's next start. (${err.message})`);
    }
    floor = { id, level };
    const at = arrivalOf(level);
    return covered(async () => {
      await lockSaves(true);
      await g.wait(500);
      try {
        await g.teleport({ ...at, z: at.z + 0.6 });
      } catch (err) {
        if (!inside) await lockSaves(false);
        await removeFloor();
        floor = old;
        throw err;
      }
      inside = level;
      await removeFloor(old);
      await g.wait(700);
      const loaded = await until(LOAD_MS, 500, () => worldLoaded(level));
      if (loaded) await removeFloor();
      return loaded;
    });
  }

  async function ready() {
    const s = await g.state();
    if (!s.world) throw new Error("Load a save first.");
    if (s.photoMode) throw new Error("Close photo mode first.");
    if (s.scene) throw new Error("Not during a scene.");
  }

  async function enter(level) {
    return alone(`Going to ${level.name}`, async () => {
      await ready();
      if (await g.inVehicle()) throw new Error("Get out of the vehicle first.");
      const from = await g.place();
      // From one level to another, the way back stays the one to Night City.
      if (!levelAt(levels, from)) g.keep(from);
      return arrive(level);
    });
  }

  async function leave() {
    return alone("Going back", async () => {
      await ready();
      const back = g.kept();
      if (!back) throw new Error("Where V came from is not known on this PC. Load a save from before the visit.");
      return covered(async () => {
        await g.teleport(back);
        inside = null;
        await g.wait(500);
        await removeFloor();
        // The city loads round V. Should V drop through before its ground is there, up again.
        try {
          return await until(HOME_MS, 250, async () => {
            const solid = await solidAt(back, 1, 3);
            const v = await g.place();
            if (v.z < back.z - 1.5) await g.teleport(back);
            else if (solid) return true;
            return false;
          });
        } finally {
          await lockSaves(false);
        }
      });
    });
  }

  /** Looks where V is; brings V back up after a fall off the ground; lets the floor go once the world is there. */
  async function look() {
    if (busy) return;
    const s = await g.state();
    if (busy || !s.world) return;
    const v = await g.place();
    if (busy) return;
    const was = inside, held = floor, shut = locked;
    inside = levelAt(levels, v, was?.file);
    if (!inside && locked !== false) await lockSaves(false);
    else if (inside) {
      locked = await g.savesLocked().catch(() => false);
      if (!locked && !busy) await lockSaves(true);
    }
    if (busy) return;
    if (floor && !inside) await removeFloor();
    if (inside && v.z < inside.spot[2] - FALLEN) {
      const level = inside;
      await alone(`Back to ${level.name}`, () => arrive(level));
    } else if (floor && inside && (await worldLoaded(floor.level)) && !busy) await removeFloor();
    if (inside !== was || floor !== held || locked !== shut) changed();
  }

  return {
    enter,
    leave,
    look,
    setLevels(next) {
      levels = next;
      if (inside) inside = levels.find((l) => l.file === inside.file) ?? null;
      changed();
    },
    /** `loading`: V is in the level on a floor of the app's, and the world's own part is not there. `locked`: the game does not save now. */
    status: () => ({ levels, inside, busy, loading: !!inside && !!floor && !busy, wayBack: !!g.kept(), locked: !!locked }),
  };
}
