// EDGEspace in the game: a window with the installed levels, Enter and Leave. The travel itself is
// in travel.mjs and the levels' notes in levels.mjs, both free of game calls; here are the calls.
import fs from "node:fs";
import path from "node:path";
import { api, game, ink, pkg, ui, world } from "rednode";
import { MOST_BYTES, readLevels, sharesPlace } from "./levels.mjs";
import { makeTravel } from "./travel.mjs";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const words = (err) => String(err?.message ?? err);

// ---- The levels in the game's mod folder ---------------------------------------------------

/** The game's folder: the apps folder is red4ext\plugins\REDnode\apps in it. The player's development folders come before it. */
const gameFolder = () => [...pkg.appsDirs].reverse().map((dir) => path.resolve(dir, "..", "..", "..", "..")).find((dir) => fs.existsSync(path.join(dir, "bin", "x64", "Cyberpunk2077.exe")));

function findLevels() {
  const folder = gameFolder();
  if (!folder) throw new Error("The game's folder was not found.");
  const mods = path.join(folder, "archive", "pc", "mod");
  if (!fs.existsSync(mods)) return [];
  const files = [];
  for (const file of fs.readdirSync(mods)) {
    if (!/\.xl$/i.test(file)) continue;
    try {
      const at = path.join(mods, file);
      if (fs.statSync(at).size <= MOST_BYTES) files.push([file, fs.readFileSync(at, "utf8")]);
    } catch {
      // Another program has it, or it just went: Look again finds it.
    }
  }
  return readLevels(files);
}

// ---- V, and the way back -------------------------------------------------------------------

async function player() {
  const v = await api.GetPlayer(game.instance);
  if (!v) throw new Error("Load a save first.");
  return v;
}
async function place() {
  const v = await player();
  const [at, ahead] = [await v.GetWorldPosition(), await v.GetWorldForward()];
  return { x: at.X, y: at.Y, z: at.Z, yaw: (Math.atan2(ahead.Y, ahead.X) * 180) / Math.PI - 90 };
}
async function inVehicle() {
  try {
    return (await api.$static("VehicleComponent", "IsMountedToVehicle;GameInstanceGameObject", game.instance, await player())) === true;
  } catch (err) {
    // Not worth stopping a visit for: the player sees where V sits.
    console.log(`Whether V is in a vehicle could not be asked: ${words(err)}`);
    return false;
  }
}

const backFile = path.join(pkg.dataDir, "back.json");
function kept() {
  try {
    const back = JSON.parse(fs.readFileSync(backFile, "utf8"));
    return ["x", "y", "z", "yaw"].every((k) => Number.isFinite(back[k])) ? back : null;
  } catch {
    return null;
  }
}
function keep({ x, y, z, yaw }) {
  fs.mkdirSync(pkg.dataDir, { recursive: true });
  fs.writeFileSync(backFile, JSON.stringify({ x, y, z, yaw }));
}

// ---- No saves in a level -------------------------------------------------------------------

/** Why the last try at the lock failed. */
let lockFault = "";
/** The game's own list of reasons not to save, by name. Off first: whether it takes a name twice is not known. */
async function lock(on) {
  try {
    await api.SaveLocksManager.RequestSaveLockRemove(game.instance, "EDGEspace");
    if (on) await api.SaveLocksManager.RequestSaveLockAdd(game.instance, "EDGEspace");
    lockFault = "";
  } catch (err) {
    // Asked again with every look while V is in a level: told once.
    if (lockFault !== words(err)) console.log(`Saving could not be ${on ? "stopped" : "let on again"}: ${words(err)}`);
    lockFault = words(err);
    throw err;
  }
}
const savesLocked = async () => (await api.GameInstance.IsSavingLocked(game.instance, api.$out))?.result === true;

// ---- The black over a jump -----------------------------------------------------------------

const black = ink.rect({ width: 8000, height: 5000, color: "black", opacity: 0 });
ink.mount("hud", { anchor: "center" }, black);
async function cover(on) {
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    black.set({ opacity: on ? i / steps : 1 - i / steps });
    await wait(50);
  }
}

// ---- The window ----------------------------------------------------------------------------

const SOLID = ["Static", "Terrain", "PlayerBlocker", "Dynamic"];
let said = { text: "" };
const travel = makeTravel(
  {
    state: () => game.state(),
    place,
    inVehicle,
    teleport: (to) => game.player.teleport(to),
    spawn: async (template, position) => (await world.spawn({ template, position, ground: false, alwaysSpawned: true })).id,
    remove: (id) => world.remove(id),
    ray: async (from, to) => (await world.ray(from, to, { groups: SOLID })) !== null,
    cover,
    wait,
    now: () => Date.now(),
    kept,
    keep,
    lock,
    savesLocked,
  },
  () => draw(),
);

/** Runs what a button asks, and says how it went. */
async function run(what) {
  said = { text: "" };
  draw();
  try {
    said = { text: (await what()) ?? "" };
  } catch (err) {
    said = { text: words(err), tone: "danger" };
    console.log(words(err));
  }
  draw();
}
const enter = (level) =>
  run(async () => {
    const loaded = await travel.enter(level);
    console.log(`${level.name}: V is there, ${loaded ? "and the world loaded it" : "and the world did not load it in time"}`);
    return loaded ? "" : `${level.name} did not load. V stands on a floor of this app's; Leave takes V back.`;
  });
const leave = () => run(async () => ((await travel.leave()) ? "V is back." : "V is back, but the ground there was slow to load. If V falls, load a save."));
const find = () =>
  run(async () => {
    const levels = findLevels();
    travel.setLevels(levels);
    console.log(`Levels: ${levels.map((l) => l.name + (l.problem ? ` (${l.problem})` : "")).join(", ") || "none"}`);
  });

function content() {
  const { levels, inside, busy, loading, wayBack, locked } = travel.status();
  const nodes = [];
  if (busy) nodes.push(ui.text(`${busy}...`, { tone: "accent" }));
  else if (inside) {
    nodes.push(ui.text(`V is in ${inside.name}.${loading ? " It has not loaded yet." : ""}`, { tone: "accent" }));
    nodes.push(ui.row(ui.button("Leave", leave, { disabled: !wayBack }), ui.button("To the arrival", () => enter(inside), { variant: "ghost" })));
    nodes.push(ui.text(wayBack ? (locked ? "The game does not save while V is here. Leave first." : "Leave before you save: a save made here keeps V here.") : "Where V came from is not known on this PC. Load a save from before the visit.", { tone: "dim" }));
  }
  if (said.text) nodes.push(ui.text(said.text, { tone: said.tone ?? "normal" }));
  nodes.push(ui.heading("Levels"));
  for (const level of levels) {
    if (level === inside) continue;
    nodes.push(ui.row(ui.button("Enter", () => enter(level), { disabled: !!busy || !!level.problem }), ui.text(level.name)));
    const other = sharesPlace(level, levels);
    const note = level.problem ?? (other ? `It has the same place in the world as ${other.name}, so both show at once. Take one out.` : "");
    if (note) nodes.push(ui.text(note, { tone: "dim" }));
  }
  if (!levels.length) nodes.push(ui.text("No level in the game yet. Bake one in EDGEspace, install its mod, and start the game again.", { tone: "dim" }));
  return nodes;
}

const window = ui.window({
  title: "EDGEspace",
  width: 400,
  height: 420,
  anchor: "left",
  x: 40,
  titleButtons: [{ id: "find", label: "Look for levels again", icon: "refresh", onClick: find }],
  children: [ui.text("Looking for levels...")],
});
function draw() {
  window.set({ children: content() });
}

// Where V is, after a load too. Often enough to catch a fall off the ground.
let looking = false;
let turn = 0;
setInterval(async () => {
  // In a level every time; elsewhere every fifth.
  if (looking || (!travel.status().inside && turn++ % 5)) return;
  looking = true;
  try {
    await travel.look();
  } catch {
    // A load began under it: the next look sees where V is.
  } finally {
    looking = false;
  }
}, 300);
find();
