import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  LevelFile, Selection, addMarker, addObject, addZip, duplicateItem, faultInWords, findItem, freeName, isLastArrival, itemName, levelProblems, nameFromModel, newId, newLevel,
  parseLevel, patchItem, removeItem, serialize, slug, withinReach, zipLength,
} from "../src/model";
import { seeded } from "../src/points";

const root = path.resolve(__dirname, "..");

/** A seeded source of numbers in place of Math.random, another each time, so a test's ids are the same on every run. */
let seed = 0;
const counter = (): (() => number) => seeded(++seed);

const parsed = (text: string): LevelFile => {
  const r = parseLevel(text);
  assert.equal(r.error, undefined);
  return r.level!;
};
const errorOf = (change: (raw: any) => void): string => {
  const raw = JSON.parse(serialize(newLevel("Test", counter())));
  change(raw);
  const r = parseLevel(JSON.stringify(raw));
  assert.equal(r.level, undefined);
  return r.error!;
};

test("a new level has a 2 km ground, a blackwall, one arrival at the centre and a low sun", () => {
  const level = newLevel("Deep Vault", counter());
  assert.equal(level.format, 1);
  assert.equal(level.id, "deep_vault");
  assert.deepEqual(level.ground.size, [2000, 2000]);
  assert.equal(level.ground.spacing, 50);
  assert.equal(level.boundary.kind, "blackwall");
  assert.equal(level.markers.length, 1);
  assert.equal(level.markers[0].kind, "arrival");
  assert.deepEqual(level.markers[0].position, [0, 0, 0]);
  assert.ok(level.sun.shown && level.sun.elevation > 0 && level.sun.elevation <= 15);
  assert.deepEqual(level.objects, []);
  assert.deepEqual(level.zips, []);
});

test("a level written and read again is the same level", () => {
  let level = newLevel("Round Trip", counter());
  level = addObject(level, "models/tower.glb", [10, 20, 0], counter()).level;
  level = addMarker(level, "link", [5, 5, 0], counter()).level;
  level = addZip(level, [0, 0, 2], [200, 0, 2], counter()).level;
  level = patchItem(level, { kind: "object", id: level.objects[0].id }, { motion: { kind: "spin", speed: 30, amount: 0 }, density: 12, color: "#ff00aa" });
  assert.deepEqual(parsed(serialize(level)), level);
});

test("empty text is a new level, and a file with only its format takes every default", () => {
  assert.equal(parsed("").markers.length, 1);
  const bare = parsed('{ "format": 1 }');
  assert.equal(bare.name, "New Level");
  assert.deepEqual(bare.ground.size, [2000, 2000]);
  assert.equal(bare.boundary.kind, "blackwall");
  assert.equal(bare.look.density, 40);
  assert.deepEqual(bare.markers, []);
  assert.deepEqual(bare.zips, []);
});

test("the sample level in test/fixtures reads without a fault and has nothing missing", () => {
  const level = parsed(fs.readFileSync(path.join(root, "test", "fixtures", "sample.edgespace.json"), "utf8"));
  assert.equal(level.objects.length, 5);
  assert.equal(level.zips.length, 2);
  assert.deepEqual(levelProblems(level), []);
  for (const o of level.objects) assert.ok(fs.existsSync(path.join(root, "test", "fixtures", o.model)), o.model);
});

test("a fault names its field", () => {
  assert.match(parseLevel("{").error!, /^Not JSON/);
  assert.match(parseLevel('{ "format": 2 }').error!, /format 2 is not one this EDGEspace reads/);
  assert.match(errorOf((r) => (r.ground.size = [200])), /ground\.size must be 2 numbers/);
  assert.match(errorOf((r) => (r.ground.show = "lines")), /ground\.show "lines" is not one of points, none/);
  assert.match(errorOf((r) => (r.ground.spacing = 0)), /ground\.spacing must be above 0/);
  assert.match(errorOf((r) => (r.look.tint = "cyan")), /look\.tint must be a colour like/);
  assert.match(errorOf((r) => (r.sky.radius = "big")), /sky\.radius must be a number/);
  assert.match(errorOf((r) => (r.sun.elevation = 120)), /sun\.elevation must be from -90 to 90/);
  assert.match(errorOf((r) => (r.sun.shown = "yes")), /sun\.shown must be true or false/);
  assert.match(errorOf((r) => (r.boundary.kind = "fence")), /boundary\.kind "fence" is not one of blackwall, none/);
  assert.match(errorOf((r) => (r.markers[0].kind = "door")), /markers\[0\]\.kind "door" is not one of/);
  assert.match(errorOf((r) => r.objects.push({ id: "a", scale: 0 })), /objects\[0\]\.scale must be above 0/);
  assert.match(errorOf((r) => r.objects.push({ id: "a", show: "wire" })), /objects\[0\]\.show "wire"/);
  assert.match(errorOf((r) => r.objects.push({ id: "a", motion: { kind: "wobble" } })), /objects\[0\]\.motion\.kind "wobble"/);
  assert.match(errorOf((r) => r.objects.push({ name: "no id" })), /objects\[0\]\.id must be text/);
  assert.match(errorOf((r) => r.zips.push({ id: "z", from: [0, 0, 0] })), /zips\[0\]\.to must be 3 numbers/);
  assert.match(errorOf((r) => r.zips.push({ id: "z", from: [0, 0, 0], to: [1, 1, 1], speed: -4 })), /zips\[0\]\.speed must be above 0/);
});

test("the ground is from 10 to 16000 m a side, and nothing lies past 8000 m along X or Y", () => {
  assert.match(errorOf((r) => (r.ground.size = [5, 200])), /ground\.size\[0\] must be from 10 to 16000/);
  assert.match(errorOf((r) => (r.ground.size = [200, 16001])), /ground\.size\[1\] must be from 10 to 16000/);
  // A refused change says it in the form's words; a field without words stays as the file has it.
  assert.equal(faultInWords(errorOf((r) => (r.ground.size = [5, 200]))), "the ground's X size must be from 10 to 16000");
  assert.equal(faultInWords(errorOf((r) => (r.sun.elevation = 120))), "the sun's height must be from -90 to 90");
  assert.equal(faultInWords(errorOf((r) => r.objects.push({ id: "a", scale: 0 }))), "the object's scale must be above 0");
  assert.equal(faultInWords(errorOf((r) => (r.markers[0].position = [8001, 0, 0]))), "the marker's position must lie within 8000 m of the level's centre along X and Y");
  assert.equal(faultInWords("objects[0].id must be text"), "objects[0].id must be text");
  assert.equal(parseLevel(JSON.stringify({ format: 1, ground: { size: [16000, 10] } })).error, undefined);
  assert.match(errorOf((r) => (r.markers[0].position = [8001, 0, 0])), /markers\[0\]\.position must lie within 8000 m/);
  assert.match(errorOf((r) => r.objects.push({ id: "a", position: [0, -9000, 0] })), /objects\[0\]\.position must lie within 8000 m/);
  assert.match(errorOf((r) => r.zips.push({ id: "z", from: [0, 0, 0], to: [0, 8000.5, 0] })), /zips\[0\]\.to must lie within 8000 m/);
  // Height is not held.
  assert.equal(parseLevel(JSON.stringify({ format: 1, markers: [{ id: "m", kind: "arrival", position: [8000, -8000, 12000] }] })).error, undefined);
  assert.deepEqual(withinReach([9000, -20000, 50]), [8000, -8000, 50]);
});

test("the boundary is a blackwall unless the file says none", () => {
  assert.equal(parsed('{ "format": 1, "boundary": { "kind": "none" } }').boundary.kind, "none");
  assert.equal(parsed('{ "format": 1, "boundary": {} }').boundary.kind, "blackwall");
  const level = patchItem(newLevel("B", counter()), { kind: "boundary", id: "" }, { kind: "none" });
  assert.deepEqual(findItem(level, { kind: "boundary", id: "" }), { kind: "none", style: "columns" });
  // Its look: columns unless the file says dots.
  assert.equal(parsed('{ "format": 1, "boundary": { "style": "dots" } }').boundary.style, "dots");
  assert.match(errorOf((r) => (r.boundary.style = "bricks")), /boundary\.style "bricks" is not one of columns, dots, glyphs/);
  assert.equal(parsed('{ "format": 1, "boundary": { "style": "glyphs" } }').boundary.style, "glyphs");
  assert.equal(itemName(level, { kind: "boundary", id: "" }), "Boundary");
});

test("ids are unique in a file, and a file that repeats one is refused", () => {
  assert.match(errorOf((r) => r.markers.push({ ...r.markers[0] })), /markers: the id ".*" is used twice/);
  assert.match(errorOf((r) => r.zips.push({ id: "", from: [0, 0, 0], to: [1, 0, 0] })), /zips: an id is empty/);
});

test("a new id is never one the file has, and a removed id is not given out again", () => {
  // The source would give the same six letters twice: the second try moves on.
  let calls = 0;
  const stuck = () => (calls++ < 12 ? 0 : 0.5);
  const first = newId([], "mk", () => 0);
  assert.equal(first, "mk_aaaaaa");
  assert.notEqual(newId([first], "mk", stuck), first);

  let level = newLevel("Ids", counter());
  const seen = new Set<string>(level.markers.map((m) => m.id));
  const rand = counter();
  for (let i = 0; i < 40; i++) {
    const added = addMarker(level, "waypoint", [i, 0, 0], rand);
    assert.ok(!seen.has(added.id), `id ${added.id} was given twice`);
    seen.add(added.id);
    // Each is removed at once: its id must still not come back.
    level = removeItem(added.level, { kind: "marker", id: added.id });
  }
  assert.equal(level.markers.length, 1);
});

test("objects, markers and zip lines share one pool of ids", () => {
  let level = newLevel("Pool", counter());
  const o = addObject(level, "models/a.glb", [0, 0, 0], () => 0);
  assert.equal(o.id, "obj_aaaaaa");
  level = o.level;
  const z = addZip(level, [0, 0, 0], [10, 0, 0], () => 0);
  assert.equal(z.id, "zip_aaaaaa");
  assert.equal(new Set([...z.level.objects, ...z.level.markers, ...z.level.zips].map((x) => x.id)).size, 3);
});

test("an added object takes its name from its model and lands where it was put", () => {
  let level = newLevel("Add", counter());
  const a = addObject(level, "models\\data_tower.glb", [12.34567, -3, 0], counter());
  level = a.level;
  const o = level.objects[0];
  assert.equal(o.name, "Data tower");
  assert.equal(o.model, "models/data_tower.glb");
  assert.deepEqual(o.position, [12.346, -3, 0]);
  assert.equal(o.show, "points");
  assert.equal(o.scale, 1);
  assert.equal(o.walkable, false);
  assert.equal(addObject(level, "models/data_tower.glb", [0, 0, 0], counter()).level.objects[1].name, "Data tower 2");
  assert.equal(nameFromModel(""), "Object");
  assert.equal(freeName(["A", "A 2"], "A"), "A 3");
});

test("an added link has an empty target, and only a link has one", () => {
  let level = newLevel("Links", counter());
  const link = addMarker(level, "link", [1, 2, 0], counter());
  level = link.level;
  assert.deepEqual(level.markers[1].to, { level: "", marker: "" });
  assert.match(levelProblems(level).join(" "), /The link Link has no target yet/);
  const sel: Selection = { kind: "marker", id: link.id };
  level = patchItem(level, sel, { "to.level": "deep_vault" });
  assert.deepEqual(level.markers[1].to, { level: "deep_vault", marker: "" });
  level = patchItem(level, sel, { "to.marker": "mk_abc" });
  assert.deepEqual(levelProblems(level), []);
  level = patchItem(level, sel, { kind: "waypoint" });
  assert.equal(level.markers[1].to, undefined);
  assert.equal(parseLevel(serialize(level)).error, undefined);
});

test("a level keeps at least one arrival: the last one is not removed and keeps its kind", () => {
  let level = newLevel("Arrivals", counter());
  const only = level.markers[0].id;
  assert.ok(isLastArrival(level, only));
  assert.equal(removeItem(level, { kind: "marker", id: only }), level);
  assert.equal(patchItem(level, { kind: "marker", id: only }, { kind: "exit" }), level);
  const second = addMarker(level, "arrival", [5, 0, 0], counter());
  level = second.level;
  assert.ok(!isLastArrival(level, only));
  level = removeItem(level, { kind: "marker", id: only });
  assert.deepEqual(level.markers.map((m) => m.id), [second.id]);
  assert.match(levelProblems({ ...level, markers: [] }).join(" "), /no arrival/);
});

test("a patch changes fields and never an id; null takes an optional field out", () => {
  let level = addObject(newLevel("Patch", counter()), "models/a.glb", [0, 0, 0], counter()).level;
  const sel: Selection = { kind: "object", id: level.objects[0].id };
  level = patchItem(level, sel, { id: "other", name: "Tower", density: 8, color: "#112233", motion: { kind: "bob", speed: 0.25, amount: 0.5 } });
  assert.equal(level.objects[0].id, sel.id);
  assert.equal(level.objects[0].name, "Tower");
  assert.equal(level.objects[0].density, 8);
  level = patchItem(level, sel, { "motion.speed": 2 });
  assert.deepEqual(level.objects[0].motion, { kind: "bob", speed: 2, amount: 0.5 });
  level = patchItem(level, sel, { density: null, color: null, motion: null });
  assert.ok(!("density" in level.objects[0]) && !("color" in level.objects[0]) && !("motion" in level.objects[0]));
  assert.equal(patchItem(level, { kind: "object", id: "nobody" }, { name: "x" }), level);
});

test("the level's own fields, its look, ground, sky and sun are patched by part", () => {
  let level = newLevel("Parts", counter());
  level = patchItem(level, { kind: "level", id: "" }, { name: "The Vault", id: "The Vault!", "look.density": 12, objects: [], format: 9 });
  assert.equal(level.name, "The Vault");
  assert.equal(level.id, "the_vault");
  assert.equal(level.look.density, 12);
  assert.equal(level.look.tint, "#19f3ff");
  assert.equal(level.format, 1);
  level = patchItem(level, { kind: "ground", id: "" }, { size: [400, 300], show: "none" });
  assert.deepEqual(level.ground.size, [400, 300]);
  level = patchItem(level, { kind: "sky", id: "" }, { image: "sky.png", top: "#000000" });
  assert.equal(level.sky.image, "sky.png");
  level = patchItem(level, { kind: "sky", id: "" }, { image: "" });
  assert.ok(!("image" in level.sky));
  level = patchItem(level, { kind: "sun", id: "" }, { elevation: 30, shown: false });
  assert.equal(level.sun.elevation, 30);
  assert.equal(level.sun.shown, false);
  assert.equal(parseLevel(serialize(level)).error, undefined);
  assert.equal(slug("  Ünïcode & More  "), "unicode_more");
  assert.equal(slug("!!!"), "level");
});

test("a zip line: defaults, its ends held inside the level, its length, a patch of one end", () => {
  let level = newLevel("Zips", counter());
  const added = addZip(level, [0, 0, 2], [9000, 0, 2], counter());
  level = added.level;
  const z = level.zips[0];
  assert.equal(z.name, "Zip line");
  assert.equal(z.speed, 60);
  assert.equal(z.twoWay, true);
  assert.deepEqual(z.to, [8000, 0, 2]);
  assert.equal(zipLength(z), 8000);
  assert.equal(zipLength({ from: [0, 0, 0], to: [3, 4, 12] }), 13);
  const sel: Selection = { kind: "zip", id: added.id };
  level = patchItem(level, sel, { to: [300, 400, 2], twoWay: false, id: "zip_other" });
  assert.equal(level.zips[0].id, added.id);
  assert.deepEqual(level.zips[0].to, [300, 400, 2]);
  assert.equal(level.zips[0].twoWay, false);
  assert.equal(itemName(level, sel), "Zip line");
  // A file without speed or twoWay takes the defaults.
  const read = parsed(JSON.stringify({ format: 1, zips: [{ id: "zip_1", from: [0, 0, 0], to: [10, 0, 0] }] }));
  assert.deepEqual(read.zips[0], { id: "zip_1", name: "", from: [0, 0, 0], to: [10, 0, 0], speed: 60, twoWay: true });
  level = removeItem(level, sel);
  assert.deepEqual(level.zips, []);
});

test("a duplicate is a copy to the side with an id and a name of its own", () => {
  let level = addObject(newLevel("Dup", counter()), "models/a.glb", [10, 10, 0], counter()).level;
  level = patchItem(level, { kind: "object", id: level.objects[0].id }, { motion: { kind: "spin", speed: 30, amount: 0 }, scale: 3 });
  const o = duplicateItem(level, { kind: "object", id: level.objects[0].id }, counter());
  assert.ok(o.id && o.id !== level.objects[0].id);
  const copy = o.level.objects[1];
  assert.equal(copy.name, "A copy");
  assert.deepEqual(copy.position, [12, 12, 0]);
  assert.equal(copy.scale, 3);
  assert.notEqual(copy.motion, o.level.objects[0].motion);
  const m = duplicateItem(o.level, { kind: "marker", id: level.markers[0].id }, counter());
  assert.equal(m.level.markers.length, 2);
  assert.equal(m.level.markers[1].name, "Arrival copy");
  const withZip = addZip(m.level, [0, 0, 2], [100, 0, 2], counter());
  const z = duplicateItem(withZip.level, { kind: "zip", id: withZip.id }, counter());
  assert.equal(z.level.zips.length, 2);
  assert.deepEqual(z.level.zips[1].from, [20, 20, 2]);
  assert.equal(duplicateItem(level, { kind: "sun", id: "" }).id, undefined);
  assert.equal(parseLevel(serialize(z.level)).error, undefined);
});

test("removing an object leaves the rest, and the ground, the sky and the sun cannot be removed", () => {
  let level = newLevel("Remove", counter());
  level = addObject(level, "models/a.glb", [0, 0, 0], counter()).level;
  level = addObject(level, "models/b.glb", [0, 0, 0], counter()).level;
  const [a, b] = level.objects.map((o) => o.id);
  level = removeItem(level, { kind: "object", id: a });
  assert.deepEqual(level.objects.map((o) => o.id), [b]);
  for (const kind of ["level", "ground", "boundary", "sky", "sun"] as const) assert.equal(removeItem(level, { kind, id: "" }), level);
  assert.equal(findItem(level, { kind: "object", id: a }), undefined);
  assert.equal(itemName(level, { kind: "object", id: b }), "B");
});
