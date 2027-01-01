// The app pack's code (packs/edgespace/apps/edgespace) against a made-up game: test/fixtures/rednode.ts.
import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { levelXl, type LevelInfo } from "../src/bake/sector";
import { fake, press, shown, type Point } from "./fixtures/rednode";

const levels = import("../packs/edgespace/apps/edgespace/levels.mjs");
const travels = import("../packs/edgespace/apps/edgespace/travel.mjs");

const info = (change: Partial<LevelInfo> = {}): LevelInfo => ({
  format: 1, id: "neon_sea", name: "Neon Sea", spot: [-7000, 3500, 3000], range: 900, ground: { entity: "mod\\edgespace\\neon_sea\\ground.ent", box: [1200, 800] },
  arrival: { name: "Gate", position: [200, -100, 0], yaw: 45 }, ...change,
});
const xl = (i: LevelInfo) => levelXl(i, `mod\\edgespace\\${i.id}\\level.streamingblock`);

test("the app reads what the bake wrote, whatever the level is called", async () => {
  const { readLevel, readLevels } = await levels;
  const odd = info({ name: 'Ghost\n# "Нет"\u2028- blocks: }' });
  const text = xl(odd);
  // Only our own four lines and the two comments: a name never adds one.
  assert.equal(text.split("\n").length, 6);
  assert.match(text, /^[\x20-\x7e\n]*$/);
  const read = readLevel("edgespace_neon_sea.archive.xl", text)!;
  assert.equal(read.name, odd.name);
  assert.deepEqual([read.spot, read.range, read.ground, read.arrival, read.problem], [odd.spot, odd.range, odd.ground, odd.arrival, undefined]);
  // A file the author gave another name is still a level; another mod's file is none.
  assert.equal(readLevel("my_mod.archive.xl", xl(info()))!.name, "Neon Sea");
  assert.equal(readLevel("my_mod.archive.xl", "streaming:\n  blocks:\n    - a.streamingblock\n"), null);
  assert.deepEqual(readLevels([["b.xl", xl(info())], ["a.xl", "x: 1"], ["c.xl", xl(info({ name: "Alley" }))]]).map((l: { name: string }) => l.name), ["Alley", "Neon Sea"]);
});

test("a level the app cannot take V to says why, and nothing but a ground of ours is ever spawned", async () => {
  const { readLevel } = await levels;
  const why = (text: string) => readLevel("edgespace_old_one.archive.xl", text)!.problem ?? "";
  assert.match(why("# Written by EDGEspace\nstreaming:\n"), /earlier EDGEspace/);
  assert.match(why("# edgespace-level: {oops}\n"), /cannot be read/);
  assert.match(why(xl({ ...info(), format: 2 } as unknown as LevelInfo)), /newer EDGEspace/);
  for (const bad of [
    { spot: [1, 2] }, { spot: [1, 2, null] }, { range: 0 }, { ground: undefined }, { arrival: undefined }, { arrival: { name: "", position: [0, 0], yaw: 0 } },
    { ground: { entity: "base\\vehicles\\car.ent", box: [1200, 800] } }, { ground: { entity: "mod\\edgespace\\..\\x\\ground.ent", box: [1200, 800] } }, { ground: { entity: "mod\\edgespace\\a\\ground.ent", box: [1, 1] } },
  ]) assert.match(why(xl({ ...info(), ...bad } as unknown as LevelInfo)), /not whole/, JSON.stringify(bad));
});

test("which level V is in goes by place; two levels at one place are told", async () => {
  const { levelAt, readLevel, sharesPlace } = await levels;
  const a = readLevel("a.xl", xl(info())), b = readLevel("b.xl", xl(info({ id: "b", name: "B", spot: [-7000, 4000, 3000] }))), far = readLevel("c.xl", xl(info({ id: "c", name: "C", spot: [-7000, 7000, 3000] })));
  const all = [a, b, far];
  assert.equal(levelAt(all, { x: -1300, y: 1200, z: 120 }), null);
  assert.equal(levelAt(all, { x: -7000, y: 3000, z: 3000 }), a);
  assert.equal(levelAt(all, { x: -7000, y: 3800, z: 2990 }, "b.xl"), b);
  assert.equal(levelAt(all, { x: -7000, y: 3800, z: 1500 }), null);
  assert.equal(sharesPlace(a, all), b);
  assert.equal(sharesPlace(far, all), null);
});

test("the floor under V holds V at its edge, and ends before the place the world's ground is looked for", async () => {
  const { arrivalOf, floorFor, readLevel } = await levels;
  for (const x of [-599, -200, 0, 1, 599]) {
    const l = readLevel("a.xl", xl(info({ arrival: { name: "", position: [x, 10, 0], yaw: 0 } })))!, v = arrivalOf(l), f = floorFor(l), half = l.ground.box[0] / 2;
    assert.ok(Math.abs(v.x - f.at.x) <= half - 3 + 1e-9, `V is on it at ${x}`);
    assert.ok(Math.abs(f.probe.x - f.at.x) >= half + 9.99, `the look is past it at ${x}`);
    // The world's ground is at least that box round the middle.
    assert.ok(Math.abs(f.probe.x - l.spot[0]) < half, `the look is on the level's ground at ${x}`);
  }
});

const NIGHT_CITY = { x: -1300, y: 1200, z: 120, yaw: 30 };
/** A game of made-up time for travel.mjs alone. */
async function trip(change: Partial<{ loadsAfter: number; cityAfter: number; spawnFails: boolean; teleportFails: boolean; lockFails: boolean }> = {}) {
  const { readLevel } = await levels, { makeTravel } = await travels;
  const level = readLevel("a.xl", xl(info()));
  const s = { t: 0, v: { ...NIGHT_CITY }, arrived: Infinity, left: 0, back: null as Point | null, floors: new Set<number>(), covered: false, saves: true, log: [] as string[], lows: 0 };
  let id = 0;
  const inLevel = (p: Point) => p.x < -6000;
  const g = {
    state: async () => ({ world: true }),
    place: async () => ({ ...s.v }),
    inVehicle: async () => false,
    teleport: async (to: typeof NIGHT_CITY) => {
      if (change.teleportFails) throw new Error("no facility");
      if (inLevel(to) && !inLevel(s.v)) s.arrived = s.t;
      if (!inLevel(to) && inLevel(s.v)) s.left = s.t;
      assert.ok(change.lockFails || !s.saves, "the game does not save while V is moved");
      assert.ok(s.covered && (!inLevel(to) || s.floors.size), "V is moved under the black, and onto a floor");
      s.v = { ...to };
      s.log.push("moved");
    },
    spawn: async () => {
      if (change.spawnFails) throw new Error("not in the world after 10000 ms");
      s.floors.add(++id);
      return id;
    },
    remove: async (n: number) => {
      s.log.push(s.t >= s.arrived + (change.loadsAfter ?? 1000) || !inLevel(s.v) || s.floors.size > 1 ? "floor gone" : "FLOOR GONE TOO SOON");
      return s.floors.delete(n);
    },
    ray: async (from: Point) => (inLevel(from) ? s.t >= s.arrived + (change.loadsAfter ?? 1000) : s.t >= s.left + (change.cityAfter ?? 0)),
    cover: async (on: boolean) => void (s.covered = on),
    wait: async (ms: number) => {
      s.t += ms;
      if (!inLevel(s.v) && s.left && s.t < s.left + (change.cityAfter ?? 0)) s.v.z -= 5;
    },
    now: () => s.t,
    kept: () => s.back,
    keep: (b: Point) => void (s.back = { ...b }),
    lock: async (on: boolean) => {
      if (change.lockFails) throw new Error("no such call");
      s.saves = !on;
    },
    savesLocked: async () => !s.saves,
  };
  const travel = makeTravel(g);
  travel.setLevels([level]);
  return { travel, level, s, g };
}

test("Enter: a floor first, then V, and the floor goes only once the world's own ground is there", async () => {
  const { travel, level, s } = await trip({ loadsAfter: 6000 });
  assert.equal(await travel.enter(level), true);
  assert.deepEqual(s.log, ["moved", "floor gone"]);
  assert.deepEqual([s.v.x, s.v.y, s.v.yaw, s.floors.size, s.covered], [-6800, 3400, 45, 0, false]);
  assert.deepEqual(s.back, NIGHT_CITY);
  assert.equal(travel.status().inside, level);

  // And back: to the same place, though the city took a while and V fell meanwhile.
  assert.equal(await travel.leave(), true);
  assert.deepEqual(s.v, NIGHT_CITY);
  assert.equal(travel.status().inside, null);
});

test("a level the world does not load in time: V keeps the floor, it goes when the world comes, and Leave works", async () => {
  const { travel, level, s } = await trip({ loadsAfter: 40000, cityAfter: 2000 });
  assert.equal(await travel.enter(level), false);
  assert.deepEqual([s.floors.size, s.covered, travel.status().loading], [1, false, true]);
  await travel.look();
  assert.equal(s.floors.size, 1);
  s.t += 40000;
  await travel.look();
  assert.deepEqual([s.floors.size, travel.status().loading], [0, false]);
  assert.equal(await travel.leave(), true);
  assert.deepEqual(s.v, NIGHT_CITY);
  assert.ok(!s.log.includes("FLOOR GONE TOO SOON"));
});

test("when it cannot be done V stays where V is, and the black is lifted", async () => {
  const gone = await trip({ spawnFails: true });
  await assert.rejects(gone.travel.enter(gone.level), /not loaded, so V stays here.*next start/);
  assert.deepEqual([gone.s.v, gone.s.log, gone.s.covered, gone.travel.status().busy], [NIGHT_CITY, [], false, ""]);
  const stuck = await trip({ teleportFails: true });
  await assert.rejects(stuck.travel.enter(stuck.level), /no facility/);
  assert.deepEqual([stuck.s.v, stuck.s.floors.size, stuck.s.covered, stuck.travel.status().inside], [NIGHT_CITY, 0, false, null]);
  for (const [state, why] of [[{ world: false }, /Load a save/], [{ world: true, scene: true }, /scene/], [{ world: true, photoMode: true }, /photo mode/]] as const) {
    const t = await trip();
    t.g.state = async () => state;
    await assert.rejects(t.travel.enter(t.level), why);
  }
  const driving = await trip();
  driving.g.inVehicle = async () => true;
  await assert.rejects(driving.travel.enter(driving.level), /vehicle/);
  await assert.rejects(driving.travel.leave(), /not known/);
});

test("the game does not save while V is in a level: a load takes the lock off and it comes back; leaving, or a load elsewhere, lets it save", async () => {
  const { travel, level, s } = await trip();
  // Left on by an earlier run of the app, with V in Night City.
  s.saves = false;
  await travel.look();
  assert.equal(s.saves, true);
  await travel.enter(level);
  assert.deepEqual([s.saves, travel.status().locked], [false, true]);
  s.saves = true;
  await travel.look();
  assert.deepEqual([s.saves, travel.status().locked], [false, true]);
  await travel.leave();
  assert.deepEqual([s.saves, travel.status().locked], [true, false]);
  await travel.enter(level);
  Object.assign(s.v, NIGHT_CITY);
  await travel.look();
  assert.equal(s.saves, true);

  const stuck = await trip({ teleportFails: true });
  await assert.rejects(stuck.travel.enter(stuck.level));
  assert.equal(stuck.s.saves, true);
  // A game without that list: the trip goes on, and the window warns as before.
  const without = await trip({ lockFails: true });
  assert.equal(await without.travel.enter(without.level), true);
  await without.travel.look();
  assert.equal(without.travel.status().locked, false);
  assert.equal(await without.travel.leave(), true);
});

test("a fall off the ground brings V back to the arrival; a trip inside a level keeps the way home; a load elsewhere ends the visit", async () => {
  const { travel, level, s } = await trip();
  await travel.enter(level);
  Object.assign(s.v, { x: -6300, z: 2990 });
  await travel.look();
  assert.deepEqual([s.v.x, s.v.y, Math.round(s.v.z)], [-6800, 3400, 3001]);
  await travel.enter(level);
  assert.deepEqual(s.back, NIGHT_CITY);
  Object.assign(s.v, { x: 500, y: 500, z: 30 });
  await travel.look();
  assert.equal(travel.status().inside, null);
});

test("the app itself: the list from the mod folder, Enter, Leave, and what it says", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "edgespace-app-")), real = [globalThis.setInterval, globalThis.setTimeout] as const;
  let tick: () => Promise<void> = async () => undefined;
  try {
    const apps = path.join(root, "game", "red4ext", "plugins", "REDnode", "apps"), mods = path.join(root, "game", "archive", "pc", "mod");
    for (const dir of [apps, mods, path.join(root, "game", "bin", "x64")]) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(root, "game", "bin", "x64", "Cyberpunk2077.exe"), "");
    fs.writeFileSync(path.join(mods, "edgespace_neon_sea.archive.xl"), xl(info()));
    fs.writeFileSync(path.join(mods, "edgespace_old.archive.xl"), "streaming:\n");
    fs.writeFileSync(path.join(mods, "other.archive.xl"), "customSounds: 1\n");
    Object.assign(fake, { appsDirs: [path.join(root, "work"), apps], dataDir: path.join(root, "data"), v: { ...NIGHT_CITY }, ground: (p: Point) => p.x > -6000 || Math.abs(p.z - 3000) < 1 });
    fake.templates.add("mod\\edgespace\\neon_sea\\ground.ent");
    globalThis.setInterval = ((f: () => Promise<void>) => void (tick = f)) as unknown as typeof setInterval;
    globalThis.setTimeout = ((f: () => void) => void setImmediate(f)) as unknown as typeof setTimeout;
    await import("../packs/edgespace/apps/edgespace/mod.mjs");
    assert.deepEqual(shown(), ["Levels", "[Enter]", "Neon Sea", "[Enter] off", "old", "Baked by an earlier EDGEspace. Bake it again."]);

    await press("Enter");
    assert.deepEqual(fake.log.splice(0), ["floor 1", "teleport -6800.0 3400.0 3000.6 in the black", "floor 1 gone"]);
    assert.deepEqual([shown().slice(0, 4), fake.black, fake.locks], [["V is in Neon Sea.", "[Leave]", "[To the arrival]", "The game does not save while V is here. Leave first."], 0, ["EDGEspace"]]);
    const back = JSON.parse(fs.readFileSync(path.join(root, "data", "back.json"), "utf8"));
    assert.ok(["x", "y", "z", "yaw"].every((k) => Math.abs(back[k] - NIGHT_CITY[k as "x"]) < 1e-6), JSON.stringify(back));

    fake.v = { x: -6800, y: 4000, z: 2950, yaw: 0 };
    fake.log.length = 0;
    await tick();
    assert.match(fake.log.join(), /teleport -6800\.0 3400\.0/);

    await press("Leave");
    assert.ok(Math.abs(fake.v.x - NIGHT_CITY.x) < 1e-6 && fake.spawned.size === 0);
    assert.equal(shown()[0], "V is back.");
    assert.deepEqual(fake.locks, []);

    // Put in while the game runs: its files are not loaded.
    fake.templates.clear();
    await press("Enter");
    assert.match(shown()[0], /Neon Sea is not loaded, so V stays here/);
    fake.state.world = false;
    await press("Enter");
    assert.equal(shown()[0], "Load a save first.");
    await tick();
  } finally {
    [globalThis.setInterval, globalThis.setTimeout] = real;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
