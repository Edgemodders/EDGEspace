// Jack-in spike (EDGEspace research, 2026-12-13; 0.2.0 on 2026-12-14): the README beside the
// project has the steps.
//
//   1 Seat     spawns a chair or a bathtub at V's feet, facing as V does
//   2 Sit      world.useWorkspot("player") with one of the game's own player poses; the pose plays
//              at V's feet, so the seat is what has to move to fit
//   3 Fit      moves the seat under V in small steps (forward, right, up, turn) and shows the
//              values, which are what a level's door would keep for that seat and pose
//   4 Outside  a camera in front of V with V's third-person body on, to see the fit
//   5 Stand    world.stopWorkspot("player"), the camera off
//
// What lines up is for the player to say; calls and the fit's values go to the log.

import fs from 'node:fs';
import path from 'node:path';
import { api, audio, game, ink, pkg, quests, ui, world } from 'rednode';

const VERSION = '0.10.18';
// [kind, path, label]: a template is spawned as an entity, a mesh as a bare mesh with no collision.
const SEATS = [
  ['mesh', 'base\\environment\\decoration\\electronics\\appliances\\poor_refrigerator\\poor_refrigerator_c.mesh', "The Voodoo Boys' tub: a chest freezer (a mesh only)"],
  ['template', 'base\\gameplay\\devices\\utilities\\netrunner\\netrunner_chair.ent', "The game's netrunner chair (a device, with an interaction)"],
  ['template', 'base\\items\\interactive\\furniture\\int_furniture_002__netrunner_chair_voodoo_a.ent', 'The Voodoo Boys chair (a prop)'],
  ['mesh', 'base\\environment\\decoration\\furniture\\bathroom\\poor_bathroom_furniture\\poor_bathtub_corpse.mesh', 'A bathtub (a mesh only, nothing solid)'],
  ['template', 'base\\quest\\side_quests\\sq021\\entities\\sq021_farm_bathtub.ent', 'A bathtub (the same tub as a solid prop)'],
];
const POSES = [
  ['base\\workspots\\player\\ice_tub\\player__sit_ice_tub__sit_around__01.workspot', 'Ice tub 1 (climbs in)'],
  ['base\\workspots\\player\\ice_tub\\player__sit_ice_tub__sit_around__02.workspot', 'Ice tub 2'],
  ['base\\workspots\\player\\ice_tub\\q110__player_sit_ice_tub__01.workspot', "Ice tub, the Voodoo Boys'"],
  ['base\\workspots\\quest\\main_quests\\part1\\q110\\q110_13_alt_intro\\q110__player__sit_tub__01.workspot', "Tub, the Voodoo Boys' other one"],
  ['base\\workspots\\quest\\main_quests\\part1\\q114\\q114_03c_dakota_trailer\\q114__player__sit_bathtub__sit_around__01.workspot', "Bathtub, Dakota's (back from cyberspace)"],
  ['base\\workspots\\quest\\side_quests\\sq030\\sq030_09_pier\\player__sit_bathtub__wait__01.workspot', 'Bathtub, waiting (a side quest)'],
  ['base\\workspots\\quest\\main_quests\\epilogue\\q203\\q203_06_cosmos\\player__sit_netrunner_chair_lean_back__01.workspot', 'Netrunner chair, leaning back (an ending)'],
  ['base\\workspots\\player\\netrunners_chair\\sit_ripper_chair_lean180__2h_on_sides__01.workspot', 'Ripperdoc chair pose 1'],
  ['base\\workspots\\player\\netrunners_chair\\sit_ripper_chair_lean180__2h_on_sides__02.workspot', 'Ripperdoc chair pose 2'],
];
// A bare gameObject with no components, from the game's own files: it carries the camera.
const EMPTY = 'base\\quest\\minor_quests\\mq061\\entities\\mq061_empty_entity.ent';

let seatChoice = 0;
let pose = POSES[0][0];
let follows = true;
let stepSize = 0.05;
let seat = null; // { id, base: { x, y, z }, yaw, forward: { x, y } }
let startedAt = null; // V's place and facing when the last pose started
// The freezer's fit under Ice tub 1, found by hand in the game on 2026-12-14.
let fit = { forward: -0.8, right: 0, up: -0.05, turn: 90 };
let size = { length: 1, width: 1, height: 1 }; // a mesh seat's scale; sizes below are per seat
let camera = null; // { id, ref, around }
let distance = 3;
let tppOn = false;
let wantBody = true;
let busy = '';

const fitLine = ui.text('No seat yet.', { tone: 'dim' });
const log = ui.list({ keep: 400 });
function say(text) {
  log.push(`${new Date().toLocaleTimeString()}  ${text}`);
  console.log(text);
}
async function step(label, fn) {
  if (busy) return say(`${label}: not run, ${busy} is still running`);
  busy = label;
  const started = performance.now();
  try {
    const note = await fn();
    say(`${label}: ${note ?? 'done'} (${(performance.now() - started).toFixed(0)} ms)`);
  } catch (err) {
    say(`${label} failed: ${err.message}`);
  } finally {
    busy = '';
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = (p) => Promise.resolve(p).catch((err) => `(${err.message})`);
const name = (path) => path.split('\\').pop();

async function player() {
  const v = await api.GetPlayer(game.instance);
  if (!v) throw new Error('No player: load a save first');
  return v;
}

// ---- 1. The seat ---------------------------------------------------------------------------

function fitText() {
  return `forward ${fit.forward.toFixed(2)} m, right ${fit.right.toFixed(2)} m, up ${fit.up.toFixed(2)} m, turned ${fit.turn}°; size: length ${size.length.toFixed(2)}, width ${size.width.toFixed(2)}, height ${size.height.toFixed(2)}`;
}
function seatPlace() {
  const f = seat.forward;
  return {
    position: {
      x: seat.base.x + f.x * fit.forward + f.y * fit.right,
      y: seat.base.y + f.y * fit.forward - f.x * fit.right,
      z: seat.base.z + fit.up,
    },
    yaw: seat.yaw + fit.turn,
  };
}

// The ice bath: the game's own ice and water for this tub (the quest's simulation entity), which
// the game places 1.08 m along the freezer and 0.14 m up, its long side across the entity's own
// forward. Only the freezer gets it.
const ICE = 'base\\fx\\quest\\q110\\simulation\\npc_adds_ice_cubes__sim_bathtub.ent';
let wantIce = true;
let iceTurn = 90;
let iceRuns = true;
let ice = null; // the ice entity's id
function icePlace() {
  const at = seatPlace();
  const t = (at.yaw * Math.PI) / 180;
  return { position: { x: at.position.x + Math.cos(t) * 1.08, y: at.position.y + Math.sin(t) * 1.08, z: at.position.z + 0.14 }, yaw: at.yaw + iceTurn };
}
async function removeIce() {
  if (ice) await world.remove(ice).catch(() => false);
  ice = null;
}
async function spawnIce() {
  await removeIce();
  if (!wantIce || seatChoice !== 0 || !seat) return;
  try {
    const at = icePlace();
    ice = (await world.spawn({ template: ICE, position: at.position, yaw: at.yaw, ground: false })).id;
  } catch (err) {
    say(`  the ice bath did not spawn: ${err.message}`);
  }
}
async function moveIce() {
  if (!ice) return;
  const at = icePlace();
  await world.move(ice, at.position, undefined, at.yaw).catch(() => false);
}
// The quest starts this effect as V gets in: the ice and water's own movement.
async function startIce() {
  if (!ice || !iceRuns) return;
  try {
    const o = await world.entity(ice);
    await api.$static('GameObjectEffectHelper', 'StartEffectEvent', o, 'enter_bathtub_effect');
    say("  the ice bath's effect asked for");
  } catch (err) {
    say(`  the ice bath's effect was not started: ${err.message}`);
  }
}
const turnIce = () =>
  step('Ice: turn 180\u00b0', async () => {
    iceTurn = (iceTurn + 180) % 360;
    await moveIce();
    return ice ? `the ice is turned ${iceTurn}\u00b0 from the tub` : 'no ice in the world; the next tub gets the new turn';
  });

const spawnSeat = () =>
  step('Seat here', async () => {
    await removeIce();
    if (seat) await world.remove(seat.id).catch(() => false);
    seat = null;
    const v = await player();
    const p = await v.GetWorldPosition();
    const f = await v.GetWorldForward();
    const length = Math.hypot(f.X, f.Y) || 1;
    const made = { base: { x: p.X, y: p.Y, z: p.Z }, yaw: (Math.atan2(f.Y, f.X) * 180) / Math.PI - 90, forward: { x: f.X / length, y: f.Y / length } };
    seat = made; // seatPlace reads it
    const at = seatPlace();
    const [kind, path] = SEATS[seatChoice];
    const what = kind === 'mesh' ? { mesh: path, meshAppearance: 'default', scale: { x: size.length, y: size.width, z: size.height } } : { template: path };
    try {
      const r = await world.spawn({ ...what, position: at.position, yaw: at.yaw, ground: false });
      seat = { ...made, id: r.id };
      await spawnIce();
    } catch (err) {
      seat = null;
      throw err;
    }
    fitLine.set({ text: `Seat's fit: ${fitText()}` });
    return `${name(path)} at V's feet with the fit ${fitText()}. Sit from here, or switch the door on and walk around`;
  });

const removeSeat = () =>
  step('Remove the seat', async () => {
    if (!seat) return 'no seat';
    await removeIce();
    const done = await world.remove(seat.id);
    seat = null;
    fitLine.set({ text: 'No seat yet.' });
    return done ? 'removed' : 'was already gone';
  });

// ---- 2. V sits -----------------------------------------------------------------------------

const sit = () =>
  step('Sit', async () => {
    // Where V stands and faces as the pose starts: the pose plays from here, wherever the seat was put.
    const v = await player();
    const p = await v.GetWorldPosition();
    const f = await v.GetWorldForward();
    const start = { x: p.X, y: p.Y, z: p.Z, yaw: (Math.atan2(f.Y, f.X) * 180) / Math.PI - 90 };
    const r = await world.useWorkspot('player', { workspot: pose, camera: follows });
    if (!r.started) return `not started: ${r.why}`;
    startedAt = start;
    seated = true;
    await startIce();
    await iceSplash();
    return `${name(pose)} started with V at ${start.x.toFixed(2)}, ${start.y.toFixed(2)}, ${start.z.toFixed(2)}, facing ${start.yaw.toFixed(1)}°. Use Outside view and the fit buttons to line the seat up`;
  });

const stand = () =>
  step('Stand up', async () => {
    const cam = await cameraOffNow();
    const had = await world.stopWorkspot('player', { fast: true });
    seated = false;
    ++trip;
    return `${had ? 'V given back' : 'V was not sitting for this app'}; camera: ${cam}`;
  });

// ---- The door: walk up to the tub, jack in, the room, jack out -----------------------------

// The seat's base is where V stood as it was placed, which is where the pose must start. While
// the door is on, a watch reads V's place; near the start spot it shows one dialog choice through
// the spike's script (r6\scripts\JackInSpike), which raises the fact USED when the choice is taken.
// In the room the choice is "Jack out", wherever V stands.
const USED = 'jackin_spike_used';
const NEAR = 1.8; // metres from the start spot
const CLOUD = 'mod\\cyberspike\\cloud.ent';
const FLOOR = 'mod\\cyberspike\\mirror.mesh';
let doorOn = false;
let seated = false;
let prompt = ''; // '', 'in' or 'out': the choice on screen
let scriptMissing = false;
let watching = false;
let ticking = false;
let goesOn = true; // after lying in the tub, the curtain falls and V is in the room
let lieMs = 7000;
let room = null; // { cloud, floor } while V is in the room
let trip = 0; // counts trips, so a Stand up or a new trip ends a waiting one

async function showPrompt(want) {
  if (want === prompt || scriptMissing) return;
  try {
    if (want) {
      const text = want === 'out' ? 'Jack out' : 'Jack in';
      const shown = await api.$static('JackInSpike', 'Show', want === 'out' ? 'Cyberspace' : 'Netrunner tub', text);
      say(`  the choice "${text}" ${shown ? 'shows' : 'was asked for, and the script answered false'}`);
    } else {
      await api.$static('JackInSpike', 'Hide');
      say('  the choice is hidden');
    }
    prompt = want;
  } catch (err) {
    scriptMissing = true;
    say(`  no dialog choice: ${err.message}. The spike's script is not in the game (it loads at the game's start); the buttons still work`);
  }
}

async function tick() {
  if (ticking || !doorOn) return;
  ticking = true;
  try {
    if (busy) return;
    if (room) return await showPrompt('out');
    if (!seat || seated) return await showPrompt('');
    const v = await player();
    const p = await v.GetWorldPosition();
    const near = Math.hypot(p.X - seat.base.x, p.Y - seat.base.y) < NEAR && Math.abs(p.Z - seat.base.z) < 1.5;
    await showPrompt(near ? 'in' : '');
  } catch {
    // no player (a load, the main menu): try again at the next tick
  } finally {
    ticking = false;
  }
}

// A black sheet over the game's HUD layer, to hide V's jumps: to the start spot, then to where the
// pose's own entry begins. Faded in steps; always faded out again, also when a step throws.
let fades = true;
let holdMs = 1000;
const shade = ink.rect({ width: 8000, height: 5000, color: 'black', opacity: 0 });
ink.mount('hud', { anchor: 'center' }, shade);
async function fade(to, ms = 300) {
  const from = 1 - to;
  for (let i = 1; i <= 6; i++) {
    shade.set({ opacity: from + ((to - from) * i) / 6 });
    await wait(ms / 6);
  }
}

// The curtain: a black sheet that drops from the top of the screen behind a bright edge, then
// thins away once V is on the other side. Two rectangles on the HUD layer.
const DROP = 2600; // layer units; the HUD layer is 2160 tall
const sheet = ink.rect({ width: 8000, height: 4, color: 'black', opacity: 0 });
const edge = ink.rect({ width: 8000, height: 14, color: 'cyan', opacity: 0, y: 0 });
ink.mount('hud', { anchor: 'top' }, sheet);
ink.mount('hud', { anchor: 'top' }, edge);
async function curtainFalls(ms = 700) {
  sheet.set({ opacity: 1, width: 8000, height: 4 });
  edge.set({ opacity: 1, y: 0 });
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const h = DROP * t * t; // it speeds up as it falls
    sheet.set({ width: 8000, height: h });
    edge.set({ y: h });
    await wait(ms / steps);
  }
  edge.set({ opacity: 0 });
}
async function curtainThins(ms = 900) {
  for (let i = 1; i <= 9; i++) {
    sheet.set({ opacity: 1 - i / 9 });
    await wait(ms / 9);
  }
  sheet.set({ width: 8000, height: 4 });
}

// The cover over the swap. V's own entity carries the game's two cyberspace effects, by name:
// "warp_into_cyberspace" (p_cyberspace_warp.effect) and "cyberspace_teleport" (the fullscreen
// one). 'sheet' is the spike's own black sheet. The warp covers the screen for well under a second,
// from about 0.5 s after it is asked for (seen 2026-12-28), and the swap takes 3 s going in and over
// 7 s coming out. So since 0.10.18 a black sheet closes at the warp's thickest and stays to the end.
let cover = 'warp_into_cyberspace';
let coverMs = 500; // from the effect's start to the swap behind it
let iceSound = true;
async function playerEffect(call, effect) {
  const v = await player();
  await api.$static('GameObjectEffectHelper', call, v, effect);
}
async function coverOn() {
  if (cover === 'sheet') return curtainFalls();
  await playerEffect('StartEffectEvent', cover);
  say(`  the game's effect "${cover}" asked for; black closes ${coverMs} ms later, and the swap comes behind it`);
  await wait(coverMs);
  await fade(1, 150);
}
async function coverOff() {
  if (cover === 'sheet') return curtainThins();
  await playerEffect('BreakEffectLoopEvent', cover).catch(() => {});
  await fade(0, 500);
}
const tryEffect = (effect) =>
  step(`Play "${effect}"`, async () => {
    await playerEffect('StartEffectEvent', effect);
    return 'asked for, on V; Stop the effects ends it if it stays';
  });
const stopEffects = () =>
  step('Stop the effects', async () => {
    for (const e of ['warp_into_cyberspace', 'cyberspace_teleport']) await playerEffect('StopEffectEvent', e).catch(() => {});
    sheet.set({ opacity: 0 });
    edge.set({ opacity: 0 });
    shade.set({ opacity: 0 });
    return "both of the game's effects stopped, the spike's sheets cleared";
  });
// The quest's own sound for V getting into the ice.
async function iceSplash() {
  if (!iceSound || !ice) return;
  try {
    await audio.event('q110_sc_13_V_goes_in_bathtube_ice');
    say('  the sound of V getting into the ice asked for');
  } catch (err) {
    say(`  the ice sound was not played: ${err.message}`);
  }
}

// The room's own way of showing: the cloud entity carries the game's "reveal_effect" and
// "unreveal" (the points move into and out of their places).
let reveals = true;
async function cloudEffect(id, effect) {
  try {
    const o = await world.entity(id);
    await api.$static('GameObjectEffectHelper', 'StartEffectEvent', o, effect);
    say(`  the cloud's "${effect}" asked for`);
  } catch (err) {
    say(`  the cloud's "${effect}" was not started: ${err.message}`);
  }
}

async function spawnTub() {
  const at = seatPlace();
  const [kind, path] = SEATS[seatChoice];
  const what = kind === 'mesh' ? { mesh: path, meshAppearance: 'default', scale: { x: size.length, y: size.width, z: size.height } } : { template: path };
  const r = await world.spawn({ ...what, position: at.position, yaw: at.yaw, ground: false });
  seat = { ...seat, id: r.id };
  await spawnIce();
}

// Behind the curtain: V out of the pose, the tub away, the room around the tub's place.
async function enterRoom() {
  await coverOn();
  try {
    await world.stopWorkspot('player', { fast: true });
    seated = false;
    await wait(300);
    await removeIce();
    if (seat.id) await world.remove(seat.id).catch(() => false);
    seat = { ...seat, id: null };
    const at = { x: seat.base.x, y: seat.base.y, z: seat.base.z };
    const cloud = await world.spawn({ template: CLOUD, position: at, ground: false });
    const floor = await world.spawn({ mesh: FLOOR, position: { ...at, z: at.z + 0.02 } });
    room = { cloud: cloud.id, floor: floor.id };
    await game.player.teleport({ ...at, yaw: seat.yaw });
    await wait(600);
    // Last, as the cover lifts: the reveal is short, and played behind the black it would be missed.
    if (reveals) await cloudEffect(cloud.id, 'reveal_effect');
  } finally {
    await coverOff();
  }
}

// Behind the curtain again: the room away, the tub back, V in the pose; then V climbs out.
async function leaveRoom() {
  if (reveals && room) {
    await cloudEffect(room.cloud, 'unreveal');
    await wait(1200);
  }
  await coverOn();
  try {
    if (room) {
      await world.remove(room.cloud).catch(() => false);
      await world.remove(room.floor).catch(() => false);
    }
    room = null;
    await spawnTub();
    await game.player.teleport({ x: seat.base.x, y: seat.base.y, z: seat.base.z, yaw: seat.yaw });
    await wait(250);
    const r = await world.useWorkspot('player', { workspot: pose, camera: follows });
    seated = r.started;
    if (r.started) await wait(lieMs); // behind the curtain the pose's climbing in plays unseen
  } finally {
    await coverOff();
  }
}

const jackIn = (how) =>
  step(`Jack in (${how})`, async () => {
    if (!seat || !seat.id) throw new Error('Press Seat here first');
    if (seated) return 'V is already in the pose';
    if (room) return 'V is in the room: Jack out first';
    await showPrompt('');
    const mine = ++trip;
    const v = await player();
    const p = await v.GetWorldPosition();
    const from = Math.hypot(p.X - seat.base.x, p.Y - seat.base.y);
    if (fades) await fade(1);
    let r;
    try {
      await game.player.teleport({ x: seat.base.x, y: seat.base.y, z: seat.base.z, yaw: seat.yaw });
      await wait(250);
      r = await world.useWorkspot('player', { workspot: pose, camera: follows });
      if (r.started) await startIce();
      if (r.started) await iceSplash();
      if (fades && r.started) await wait(holdMs);
    } finally {
      if (fades) await fade(0, 500);
    }
    if (!r.started) return `V moved to the start spot (${from.toFixed(2)} m), but the pose did not start: ${r.why}`;
    seated = true;
    startedAt = { x: seat.base.x, y: seat.base.y, z: seat.base.z, yaw: seat.yaw };
    if (!goesOn) return `V moved ${from.toFixed(2)} m to the start spot and ${name(pose)} started; the room is switched off`;
    say(`  V lies in the tub for ${lieMs / 1000} s, then the curtain falls`);
    await wait(lieMs);
    if (mine !== trip || !seated) return 'V stood up before the curtain: no room';
    await enterRoom();
    return `V is in the room (our cloud and the polished floor, around the tub's place). The choice "Jack out" or the Jack out button brings V back`;
  });

const jackOut = (how) =>
  step(`Jack out (${how})`, async () => {
    if (!room) return 'V is not in the room';
    await showPrompt('');
    ++trip;
    await leaveRoom();
    if (!seated) return 'the room is gone and the tub is back, but the pose did not start';
    await wait(2500);
    await world.stopWorkspot('player');
    seated = false;
    return "the room is gone, the tub is back, and V was let out of the pose with its own exit";
  });

const door = (on) =>
  step(on ? 'Door on' : 'Door off', async () => {
    doorOn = on;
    if (!on) {
      await showPrompt('');
      return 'the watch is off';
    }
    scriptMissing = false;
    if (!watching) {
      let last = await quests.fact(USED);
      await quests.watch([USED], ({ value }) => {
        if (value > last && doorOn && prompt === 'in') jackIn('the dialog choice');
        else if (value > last && doorOn && prompt === 'out') jackOut('the dialog choice');
        last = value;
      });
      setInterval(tick, 300);
      watching = true;
    }
    return `walk away and back: within ${NEAR} m of the start spot the choice "Jack in" shows`;
  });

// ---- The landscape: a solid ground far above the city --------------------------------------

// The first piece of an open level: an unseen solid ground 4 km square (mod\cyberspike\ground.ent,
// one box collider), put LIFT metres straight above where V stands, with the test cloud and the
// polished floor on it. From up there: does Night City still show, and what does each weather
// make of the sky?
const GROUND = 'mod\\cyberspike\\ground.ent';
let lift = 1500;
// The darkness spike's two fixed sites, high over the western sea, each inside a trigger area of
// the spike's own sector that applies an environment: the game's own cyberspace one, and ours with
// the game's sun, moon and sky turned off (tools/bake_dark.mjs has the same places).
const SITES = {
  game: { at: { x: -7000, y: -5000, z: 3000 }, what: "the game's own cyberspace environment" },
  dark: { at: { x: -7000, y: 1000, z: 3000 }, what: "our environment: the game's sun, moon and sky turned off" },
  // 0.8.3: no environment of ours, 8 km from the dark site, for the game's own sun and sky (the owner:
  // a toggle for the game's sun, with the time of day set to get the game's sky right).
  open: { at: { x: -7000, y: 9000, z: 3000 }, what: "no environment of ours: the game's own sun and sky" },
  // 0.10.16: our darkness with the game's own directional light left on, orange, its brightness chosen
  // by the clock (tools/make_env.py --sun); the second with the sun's turn set to 90.
  sunlit: { at: { x: -7000, y: 5000, z: 3000 }, what: "our darkness with the game's sunlight on, in orange" },
  sunturned: { at: { x: -7000, y: -2000, z: 3000 }, what: "our darkness with the game's sunlight on, in orange, the sun turned 90 degrees" },
};
const isSunSite = () => site === 'sunlit' || site === 'sunturned';
// The sunlight's brightness steps, each 4 times the last: 1 is 10:00, 2 is 10:30, 9 is 14:00.
const SUN_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
let sunStep = 4;
const chooseSunStep = (n) => {
  sunStep = n;
  if (!isSunSite()) return say('Sunlight brightness: set; it works at the two sunlight sites only');
  timeHold = true;
  return chooseTime(10 + Math.floor((n - 1) / 2), ((n - 1) % 2) * 30);
};
// ---- The time of day (0.8.3) -----------------------------------------------------------------------
// The game's clock, set by the level and given back when V leaves (the owner, 2026-12-21: a level that
// uses the game's sky sets the time and gives the game's own back on exit). Held: set again every 20 s.
let timeBefore = null; // { h, m } read before the first change
let timeWanted = null; // { h, m } or null
let timeHold = true;
let timeTimer = null;
async function timeSystem() {
  const ts = await api.GameInstance.GetTimeSystem(game.instance);
  if (!ts) throw new Error('no time system');
  return ts;
}
async function readTime() {
  const ts = await timeSystem();
  const t = await ts.GetGameTime();
  return { h: await api.GameTime.Hours(t), m: await api.GameTime.Minutes(t) };
}
async function setTime(h, m) {
  const ts = await timeSystem();
  if (!timeBefore) timeBefore = await readTime();
  await ts.SetGameTimeByHMS(h, m, 0, 'jackin-spike');
}
function holdTime() {
  clearInterval(timeTimer);
  timeTimer = null;
  if (timeWanted && timeHold) timeTimer = setInterval(() => setTime(timeWanted.h, timeWanted.m).catch(() => {}), 20000);
}
const pad = (n) => String(n).padStart(2, '0');
const chooseTime = (h, m) =>
  step('Time of day', async () => {
    timeWanted = { h, m };
    await setTime(h, m);
    holdTime();
    return `the game's clock set to ${pad(h)}:${pad(m)}${timeHold ? ', held' : ', running'} (it was ${pad(timeBefore.h)}:${pad(timeBefore.m)})`;
  });
async function giveTimeBack() {
  clearInterval(timeTimer);
  timeTimer = null;
  timeWanted = null;
  if (!timeBefore) return 'the clock was not changed';
  const was = timeBefore;
  timeBefore = null;
  await (await timeSystem()).SetGameTimeByHMS(was.h, was.m, 0, 'jackin-spike');
  return `the game's clock back to ${pad(was.h)}:${pad(was.m)}`;
}
let gameSun = false; // the game's own sun and sky: the open site, not the dark one
const switchGameSun = (on) =>
  step(on ? "The game's sun and sky: on" : "The game's sun and sky: off", async () => {
    gameSun = on;
    site = on ? 'open' : 'dark';
    if (!land) return `set: To the landscape goes to the ${on ? 'open' : 'dark'} site`;
    const { from } = land;
    await clearLand();
    return toLandNow(from);
  });
let site = 'dark'; // '', or a key of SITES
let land = null; // { ids, from: { x, y, z, yaw } }
let weatherAt = -1;
// The drawn floor: the polished floor piece is 48.8 by 35.6 m, its middle 20.5 m and 17.8 m from its
// origin, its top at the origin's height. Stretched flat, it can reach past a dome's foot, so the
// dome's open underside is never seen. 0 leaves it as it is.
let floorAcross = 12000;
// 'grid' is the glowing line grid, one mesh per spacing (mod\cyberspike\grid_<metres>.mesh, built
// 12 km across by tools/make_grids.mjs), each with appearances ev0 to ev7 for its glow strength.
let floorMesh = 'grid';
let gridSpacing = 10; // 2, 5, 10, 25 or 50 m, at 12 km across (Across stretches it)
let gridGlow = 'ev3'; // ev0, ev1, ev3, ev5 or ev7: the lines' EmissiveEV
let gridColour = 'cyan'; // one of LOOK_COLOURS
const GRID_SPACINGS = [2, 5, 10, 25, 50];
const GRID_GLOWS = ['ev0', 'ev1', 'ev3', 'ev5', 'ev7'];
const isGrid = () => floorMesh === 'grid' || floorMesh.includes('grid_lines');
const floorName = () => (floorMesh === 'grid' ? `${gridColour} grid of lines ${gridSpacing} m apart, glow EV ${gridGlow.slice(2)}, ${Math.round(gridReach / 1000) ** 2} tiles of 1 km` : name(floorMesh));
// The point cloud room on the landscape: off since 0.8.0 (the owner: ground, horizon, sun and sky first).
let withRoom = false;
let floorFlip = false;
// A plane floor is the game's 1 m plane, its origin at its middle: stretched, its entity stays at
// the level's middle. The Mikoshi pieces have their origin at a corner, so they are moved to be
// centred, which puts their entity far off when stretched (12 km across: 9 km away, and unseen).
function floorSpawn(at) {
  const base = { mesh: floorMesh, ground: false, alwaysSpawned: true };
  if (isGrid()) {
    const k = (floorAcross || 12000) / 12000;
    const lines = floorMesh === 'grid' ? { mesh: `mod\\cyberspike\\grid_${gridSpacing}.mesh`, meshAppearance: `${gridColour}_${gridGlow}` } : {};
    return { ...base, ...lines, scale: { x: k, y: k, z: 1 }, position: { ...at, z: at.z + 0.06 } };
  }
  if (floorMesh.includes('plane_')) {
    const k = floorAcross || 60;
    return { ...base, scale: { x: k, y: floorFlip ? -k : k, z: 1 }, position: { ...at, z: at.z + 0.03 } };
  }
  if (!floorAcross) return { ...base, position: { ...at, z: at.z + 0.02 } };
  const k = floorAcross / 35.6;
  return { ...base, scale: { x: k, y: k, z: 1 }, position: { x: at.x - 20.48 * k, y: at.y - 17.8 * k, z: at.z + 0.02 } };
}

const toLand = () =>
  step('To the landscape', async () => {
    if (land) return 'V is already there: Back first';
    if (room || seated) throw new Error('Jack out or Stand up first');
    return toLandNow();
  });
// fromGiven: where Back returns V to, kept when the landscape moves between sites.
async function toLandNow(fromGiven) {
  {
    const v = await player();
    const p = await v.GetWorldPosition();
    const f = await v.GetWorldForward();
    const from = fromGiven ?? { x: p.X, y: p.Y, z: p.Z, yaw: (Math.atan2(f.Y, f.X) * 180) / Math.PI - 90 };
    const at = site ? { ...SITES[site].at } : { x: p.X, y: p.Y, z: p.Z + lift };
    const ids = [];
    try {
      ids.push((await world.spawn({ template: GROUND, position: at, ground: false, alwaysSpawned: true })).id);
      if (withRoom) ids.push((await world.spawn({ template: CLOUD, position: at, ground: false, alwaysSpawned: true })).id);
      floorIds = await layFloor(at);
      ids.push(...floorIds);
      underId = await layUnder(at);
      if (underId) ids.push(underId);
    } catch (err) {
      for (const id of ids) await world.remove(id).catch(() => false);
      throw new Error(`${err.message} (is the new archive with ground.ent in the game? It loads at the game's start)`);
    }
    land = { ids, from, centre: at };
    await wait(500);
    await game.player.teleport({ x: at.x, y: at.y, z: at.z + 0.6, yaw: from.yaw });
    await wait(1500);
    const now = await (await player()).GetWorldPosition();
    const skyNote = await placeSky().catch((err) => `the sky failed: ${err.message}`);
    const sunNote = await placeSun().catch((err) => `the sun failed: ${err.message}`);
    const starNote = await placeStars().catch((err) => `the stars failed: ${err.message}`);
    const bandNote = await placeBands().catch((err) => `the band failed: ${err.message}`);
    const lightNote = await placeAmbient().catch((err) => `the light failed: ${err.message}`);
    say(`  ${lightNote}`);
    say(`  ${await placeSunLight().catch((err) => `the sunlight failed: ${err.message}`)}`);
    say(`  ${skyNote}`);
    say(`  ${sunNote}`);
    say(`  ${starNote}`);
    say(`  ${bandNote}`);
    if (isSunSite()) {
      timeWanted = { h: 10 + Math.floor((sunStep - 1) / 2), m: ((sunStep - 1) % 2) * 30 };
      timeHold = true;
      holdTime();
      say(`  the game's sunlight at step ${sunStep} of 9`);
    }
    if (timeWanted) say(`  ${await setTime(timeWanted.h, timeWanted.m).then(() => `the clock at ${pad(timeWanted.h)}:${pad(timeWanted.m)}`).catch((err) => `the clock failed: ${err.message}`)}`);
    return `the ground, ${withRoom ? 'the cloud ' : ''}and the floor (${floorName()}, ${floorAcross ? `stretched to ${floorAcross} m across` : 'as it is'}) are ${site ? `at the site with ${SITES[site].what}` : `${lift} m above where V stood`}; V is at height ${now.Z.toFixed(1)} (the ground's top is ${at.z.toFixed(1)}): ${Math.abs(now.Z - at.z) < 3 ? 'V stands on it' : 'V is not on it, perhaps falling'}`;
  }
}

async function clearLand() {
  for (const id of land.ids) await world.remove(id).catch(() => false);
  land = null;
  sunId = null;
  domeId = null;
  skyId = null;
  sunIds = [];
  starId = null;
  bandIds = [];
  ambientId = null;
  ambientLight = null;
  clearInterval(ambientTimer);
  ambientTimer = null;
  sunLightId = null;
  sunLightComp = null;
  clearInterval(sunLightTimer);
  sunLightTimer = null;
  testPropIds = [];
  floorIds = [];
  underId = null;
}
async function fromLandNow() {
  const { from } = land;
  await game.player.teleport(from);
  await wait(500);
  await clearLand();
  const clock = await giveTimeBack().catch((err) => `the clock was not given back: ${err.message}`);
  return `V is back where the trip began, and the landscape is removed; ${clock}`;
}
const fromLand = () =>
  step('Back from the landscape', async () => {
    if (!land) return 'V is not there';
    return fromLandNow();
  });

// The sky's first pieces, from the game's own files (no archive of ours): a round sun (Phantom
// Liberty's glowing sphere, 1 m across, five looks) and a dome around the landscape (the game's
// sky hemisphere, 263 m in radius and 244 m tall, or its small sphere whose faces look inward,
// 0.05 m in radius). What each looks like from inside, and what it hides, is for the test to say.
const SUN = 'ep1\\lighting\\emissive_sphere.mesh';
const SUN_LOOKS = ['sts_06_yellow', 'q305_on', 'sts_06_blue_green', 'q307_cosmic_body', 'default'];
const DOMES = [
  ['mod\\cyberspike\\sky_e0.mesh', 263.4, 'our sky on the glowing material, middle strength'],
  ['mod\\cyberspike\\sky_em3.mesh', 263.4, 'our sky on the glowing material, an eighth of that'],
  ['mod\\cyberspike\\sky_e3.mesh', 263.4, 'our sky on the glowing material, eight times that'],
  ['mod\\cyberspike\\sky_a.mesh', 263.4, 'our baked sky A (dark, a horizon glow, a set sun, stars)'],
  ['mod\\cyberspike\\sky_b.mesh', 263.4, 'our baked sky B (the same, the other way up)'],
  ['base\\fx\\meshes\\sky\\hemisphere.mesh', 263.4, "the game's sky hemisphere"],
  ['base\\fx\\_meshes\\primitives\\fx_base_sphere_invert_normals.mesh', 0.05, 'a sphere whose faces look inward'],
];
let sunLook = -1;
let sunId = null;
let domeKind = -1;
let domeId = null;
let domeRadius = 5000;
let skyDim = '8'; // '', '30', '8' or '2': the baked sky at 100, 30, 8 or 2 percent

async function dropPiece(id) {
  if (!id) return;
  await world.remove(id).catch(() => false);
  if (land) land.ids = land.ids.filter((x) => x !== id);
}
// The floor again, with the choices as they are now, without leaving the landscape.
let floorIds = [];
let underId = null;
// The grid of lines comes in 1 km tiles (a mesh 12 km across stores its corners in 18 cm steps,
// which bunched the fine lines together: tools/make_grid_glb.mjs), laid side by side round the
// middle. Every spacing divides 500 m, so the lines run on through the tiles' joins.
let gridReach = 6000; // metres across that carry lines; the black plane under them is 12.6 km
let gridWider = true; // far tiles with wider lines
let gridCoarser = true; // far tiles with lines farther apart, against the shimmer
async function layFloor(at) {
  if (floorMesh !== 'grid') return [(await world.spawn(floorSpawn(at))).id];
  const n = Math.max(1, Math.round(gridReach / 1000));
  const places = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) places.push({ x: at.x + (i - (n - 1) / 2) * 1000, y: at.y + (j - (n - 1) / 2) * 1000, z: at.z + 0.06 });
  // nearest first, so the tiles round V show before the far ones
  places.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
  // Far tiles carry wider lines (grid_<s>_w1 to _w3: 2, 4, 8 times), so a far line stays about a
  // pixel wide instead of being blended into the black floor and looking dim (the owner: the lines
  // should not dim with distance). By the tile's middle: under 1 km, 2, 4 km, past that.
  const widthClass = (p) => {
    if (!gridWider) return 0;
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    return d < 1000 ? 0 : d < 2000 ? 1 : d < 4000 ? 2 : 3;
  };
  // Far tiles with a coarser spacing (0.8.3): the owner saw a jarring shimmer on the far lines, most
  // likely lines thinner than a pixel moving between pixels as the game's anti-aliasing shifts the
  // image each frame, worst where lines lie closer together than pixels. At least 10 m apart past
  // 1 km, 25 m past 2 km, 50 m past 4 km.
  const spacingFor = (p) => {
    if (!gridCoarser) return gridSpacing;
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    const least = d < 1000 ? 0 : d < 2000 ? 10 : d < 4000 ? 25 : 50;
    return Math.max(gridSpacing, least);
  };
  const ids = [];
  for (let k = 0; k < places.length; k += 8) {
    const batch = places.slice(k, k + 8).map((position) => {
      const cls = widthClass(position);
      return world.spawn({ mesh: `mod\\cyberspike\\grid_${spacingFor(position)}${cls ? `_w${cls}` : ''}.mesh`, meshAppearance: `${gridColour}_${gridGlow}`, position, ground: false, alwaysSpawned: true });
    });
    for (const r of await Promise.allSettled(batch)) if (r.status === 'fulfilled') ids.push(r.value.id);
  }
  if (ids.length < places.length) say(`  ${places.length - ids.length} of ${places.length} grid tiles failed to spawn`);
  return ids;
}
// Under the grid of lines: the flat black plane, so nothing of the world shows between them.
async function layUnder(at) {
  if (!isGrid()) return null;
  const k = (floorAcross || 12000) * 1.05;
  return (await world.spawn({ mesh: 'mod\\cyberspike\\plane_black.mesh', scale: { x: k, y: floorFlip ? -k : k, z: 1 }, position: { ...at, z: at.z + 0.02 }, ground: false, alwaysSpawned: true })).id;
}
const newFloor = () =>
  step('Floor: lay it again', async () => {
    if (!land) throw new Error('To the landscape first');
    return newFloorNow();
  });
async function newFloorNow() {
  {
    for (const id of floorIds) await dropPiece(id);
    floorIds = [];
    await dropPiece(underId);
    floorIds = await layFloor(land.centre);
    land.ids.push(...floorIds);
    underId = await layUnder(land.centre);
    if (underId) land.ids.push(underId);
    return `${floorName()}, ${floorAcross ? `${floorAcross} m across` : 'at its own size'}${floorFlip ? ', its face turned over' : ''}`;
  }
}

const nextSun = () =>
  step('Sun: next look', async () => {
    if (!land) throw new Error('To the landscape first');
    await dropPiece(sunId);
    sunId = null;
    for (const id of sunIds) await dropPiece(id);
    sunIds = [];
    sunLook = (sunLook + 1) % (SUN_LOOKS.length + 1);
    if (sunLook === SUN_LOOKS.length) return 'no sun';
    const c = land.centre;
    const r = await world.spawn({ mesh: SUN, meshAppearance: SUN_LOOKS[sunLook], scale: { x: 60, y: 60, z: 60 }, position: { x: c.x, y: c.y + 400, z: c.z + 80 }, ground: false, alwaysSpawned: true });
    sunId = r.id;
    land.ids.push(r.id);
    return `a round sun 60 m across, 400 m north and 80 m up, look "${SUN_LOOKS[sunLook]}"`;
  });
const nextDome = () =>
  step('Dome: next kind', async () => {
    if (!land) throw new Error('To the landscape first');
    await dropPiece(domeId);
    domeId = null;
    await dropPiece(skyId);
    skyId = null;
    domeKind = (domeKind + 1) % (DOMES.length + 1);
    if (domeKind === DOMES.length) return 'no dome';
    const [file, own, what] = DOMES[domeKind];
    const baked = /sky_[ab]\.mesh$/.test(file);
    const mesh = baked ? file.replace('.mesh', `${skyDim}.mesh`) : file;
    const label = baked ? `${what}, at ${skyDim || '100'}%` : what;
    const s = domeRadius / own;
    const c = land.centre;
    const r = await world.spawn({ mesh, meshAppearance: 'default', scale: { x: s, y: s, z: s }, position: { x: c.x, y: c.y, z: c.z - 2 }, ground: false, alwaysSpawned: true });
    domeId = r.id;
    land.ids.push(r.id);
    return `${label}, ${domeRadius} m in radius around the landscape's middle (scale ${s.toFixed(1)})`;
  });

// ---- The look (0.8.0): the owner's controls for sky, sun and grid ---------------------------------
// The owner, 2026-12-21: configure the grid (spacing, colour, glow), the sky (sunset, dusk, midnight
// with stars) and the sun (size, type, colour, place, brightness, and a haze if possible). Every
// choice applies at once while V is on the landscape. Files from tools/make_look.mjs and
// tools/grid_appearances.mjs.
const LOOK_COLOURS = ['cyan', 'magenta', 'purple', 'orange', 'yellow', 'red', 'green', 'white'];
const SKY_KINDS = ['', 'sunset', 'dusk', 'midnight'];
const SKY_BRIGHT = Array.from({ length: 13 }, (_, i) => String(i)); // EmissiveEV 0 to 12, each double the last
const SUN_EVS = [2, 5, 8, 11];
const look = {
  sky: 'sunset',
  skyBright: '3',
  skyTurn: 0, // degrees added to the dome's turn, to put the sky's afterglow under the sun
  sun: 'ours', // 'ours', '' (none), or one of the game's looks (SUN_LOOKS)
  sunColour: 'yellow',
  sunEv: 8,
  sunSize: 4, // degrees across, as seen from the middle
  sunDistance: 1500, // metres from the middle
  sunHeight: 5, // degrees above the horizon (0: half below it)
  sunDirection: 0, // degrees from north, clockwise
  haze: '', // '', 'faint', 'medium', 'strong'
  // Stars as geometry (tools/make_stars.mjs), since baked ones streaked: a shell 1000 m in radius,
  // scaled to sit inside the dome.
  stars: 'sparse', // '', 'sparse' (1,500 above 12 degrees), 'dense' (5,000 above 3 degrees)
  starTint: 'white', // white, blue, warm
  starEv: 2, // -2, 0, 2, 4, 6
  bandsOn: true,
  bandMode: 'add', // 'add' (see-through, blends) or 'solid'
  bands: null, // four { on, colour, lo, hi, strength }; the sunset preset to start
  bandStyle: 'gradient', // 'gradient' (one ring, 0.9.1) or 'rings' (the four rings of 0.9.0)
  gradient: 'sunset',
  gradEv: 3,
  gradTurn: 'a', // 'b' if the gradient shows upside down
  gradHeight: 1,
  ambient: false, // 0.10.7: a soft light of our own in our sun's colour
  ambientStrength: 8, // 0.10.10: brightness in EV (the game's EV100 unit, linear falloff)
  sunLight: true, // 0.10.9: a spot light from the sun's direction, in its colour, on V
  sunLightStrength: 10, // 0.10.10: brightness in EV
  sunLightAxis: 'forward', // 'forward' (+Y) or 'down' (-Z): which axis the light shines along
  lightKind: 'game', // 0.10.14: plain, photo or game (see LIGHT_KINDS); 0.10.15: game, which the light test lit with
  ambientHeight: 5, // 0.10.15: metres over V's head; it reaches three times that
  sunLightDistance: 10, // 0.10.15: metres from V toward the sun; it reaches twice that
};
// ---- The horizon band (0.9.0) ----------------------------------------------------------------------
// The owner, 2026-12-21: the one thing missing is the colour and gradient of the sunset and dusk band.
// Up to four rings round the horizon (mod\cyberspike\band_ring.mesh, tools/make_bands.mjs), each a
// soft bell of colour between two heights in degrees; overlapping rings blend into a gradient in the
// see-through mode ("add", unverified that it adds), or hide each other in the solid mode.
const BAND_COLOURS = ['yellow', 'gold', 'orange', 'red', 'crimson', 'magenta', 'pink', 'purple', 'violet', 'deepblue', 'blue', 'cyan'];
const BAND_FROM = [0, 1, 2, 3, 5, 8, 12, 16, 20, 25];
const BAND_TO = [2, 4, 6, 9, 12, 16, 20, 25, 30, 40];
const BAND_STRENGTHS = ['faint', 'medium', 'strong'];
const BAND_PRESETS = {
  sunset: [['yellow', 0, 4, 'medium'], ['orange', 1, 9, 'medium'], ['red', 5, 16, 'medium'], ['purple', 12, 30, 'faint']],
  low: [['red', 0, 4, 'medium'], ['magenta', 2, 9, 'faint'], ['purple', 5, 16, 'faint'], ['deepblue', 12, 30, 'faint']],
  dusk: [['crimson', 0, 2, 'faint'], ['purple', 1, 9, 'faint'], ['violet', 5, 16, 'faint'], ['deepblue', 12, 30, 'faint']],
};
const bandsFrom = (preset) => BAND_PRESETS[preset].map(([colour, lo, hi, strength]) => ({ on: true, colour, lo, hi, strength }));
let bandIds = [];
// 0.9.1: one ring carrying the whole gradient (mod\cyberspike\band_grad.mesh, tools/make_gradients.mjs),
// since the four rings did not blend (the see-through material is not see-through here: dark seams,
// and a jagged pattern on the third ring hiding the fourth). Looks "<preset>_<a|b>_ev<n>"; the ring
// spans from just under the horizon to the preset's top height times look.gradHeight.
const GRADIENTS = {
  sunset: [34, 'sunset: deep purple, red, orange, yellow'],
  low: [28, 'low sunset: deep blue, purple, magenta, red'],
  dusk: [26, 'dusk: deep blue, violet, purple, crimson'],
  blue: [22, 'lower still: black, deep blue, purple'],
  synth: [24, 'synth: purple, hot pink, orange, yellow'],
};
const GRAD_EVS = [1, 2, 3, 4, 5, 6, 7, 8]; // the strip band's looks (0.10.5)
const GRAD_HEIGHTS = [0.5, 0.75, 1, 1.5, 2];
async function placeGradient(R, c, tan) {
  const [top] = GRADIENTS[look.gradient];
  const deg = Math.min(80, top * look.gradHeight);
  const z0 = c.z + EYE - R * tan(1); // from 1 degree under the horizon, so no gap shows at the floor's edge
  const tall = R * (tan(deg) + tan(1));
  // 0.10.5: 48 stacked strips, each its colour in EmissiveColor (tools/make_band_strips.mjs): the
  // glow material takes colour only from EmissiveColor, its texture for brightness only (the
  // gradient textures came out warm white, as data and as colour pictures). Looks <preset>_ev<1..8>.
  const r = await world.spawn({ mesh: 'mod\\cyberspike\\band_strips.mesh', meshAppearance: `${look.gradient}_ev${look.gradEv}`, scale: { x: R / 1000, y: R / 1000, z: tall }, position: { x: c.x, y: c.y, z: z0 }, ground: false, alwaysSpawned: true });
  bandIds.push(r.id);
  land.ids.push(r.id);
  return `horizon band (48 strips): ${GRADIENTS[look.gradient][1]}, up to ${Math.round(deg)}\u00b0, EV ${look.gradEv}, ${Math.round(R)} m out`;
}
// 0.9.3: the band stays inside the dome. The game's hemisphere is flattened (244 m tall for 263 m
// across) and low in polygons, so near its rim it is far lower than a band 34 degrees tall at 0.95 of
// its radius: the dome hid the band's top and drew its own facets as a jagged edge with peaks (seen on
// the rings and the gradient, 2026-12-21). The ring's radius is now chosen so its top is inside the
// dome, with room for the dome's facets; the stars sit inside the ring, so they show in front of it.
const domeR = () => (look.sky ? domeRadius : 5000);
const DOME_FLAT = 244 / 263.4;
function bandTopDeg() {
  if (!look.bandsOn) return 0;
  if (look.bandStyle !== 'rings') return Math.min(80, GRADIENTS[look.gradient][0] * look.gradHeight);
  return Math.max(0, ...look.bands.filter((b) => b.on).map((b) => b.hi));
}
function bandRadius() {
  const t = Math.tan((bandTopDeg() * Math.PI) / 180) / DOME_FLAT;
  return (0.88 * domeR()) / Math.sqrt(1 + t * t);
}
function starRadius() {
  const inDome = 0.85 * DOME_FLAT * domeR();
  return look.bandsOn ? Math.min(0.95 * bandRadius(), inDome) : Math.min(0.9 * domeR(), inDome);
}
async function placeBands() {
  if (!land) return 'not on the landscape';
  for (const id of bandIds) await dropPiece(id);
  bandIds = [];
  if (!look.bandsOn) return 'no horizon band';
  const R = bandRadius();
  const c = land.centre;
  const tan = (d) => Math.tan((d * Math.PI) / 180);
  if (look.bandStyle !== 'rings') return placeGradient(R, c, tan);
  const said = [];
  for (const b of look.bands) {
    if (!b.on || b.hi <= b.lo) continue;
    const z0 = c.z + EYE + R * tan(b.lo);
    const tall = R * (tan(b.hi) - tan(b.lo));
    const r = await world.spawn({ mesh: 'mod\\cyberspike\\band_ring.mesh', meshAppearance: `${look.bandMode}_${b.colour}_${b.strength}`, scale: { x: R / 1000, y: R / 1000, z: tall }, position: { x: c.x, y: c.y, z: z0 }, ground: false, alwaysSpawned: true });
    bandIds.push(r.id);
    land.ids.push(r.id);
    said.push(`${b.colour} ${b.lo} to ${b.hi}\u00b0 ${b.strength}`);
  }
  return `horizon band (${look.bandMode === 'add' ? 'see-through' : 'solid'}): ${said.join(', ') || 'every ring off'}`;
}
const setPreset = (preset) => step('Band preset', async () => {
  look.bands = bandsFrom(preset);
  look.bandsOn = true;
  for (let i = 0; i < 4; i++) bandRows[i]?.();
  return land ? placeBands() : `the ${preset} preset is set; it shows on the landscape`;
});
const bandRows = []; // set by the window: refreshes a ring's controls after a preset
if (!look.bands) look.bands = bandsFrom('sunset');
// One ring's row of controls; its refresh function goes into bandRows.
function bandRow(i) {
  const b = () => look.bands[i];
  const apply = () => applyLook('Band');
  const on = ui.toggle(`Ring ${i + 1}`, (v) => ((b().on = v), apply()), { checked: b().on });
  const colour = ui.select('Colour', BAND_COLOURS.map((c) => ({ value: c, label: c })), { value: b().colour, onChange: (v) => ((b().colour = v), apply()) });
  const lo = ui.select('From', BAND_FROM.map((d) => ({ value: String(d), label: `${d}\u00b0` })), { value: String(b().lo), onChange: (v) => ((b().lo = Number(v)), apply()) });
  const hi = ui.select('To', BAND_TO.map((d) => ({ value: String(d), label: `${d}\u00b0` })), { value: String(b().hi), onChange: (v) => ((b().hi = Number(v)), apply()) });
  const strength = ui.select('Strength', BAND_STRENGTHS.map((s) => ({ value: s, label: s })), { value: b().strength, onChange: (v) => ((b().strength = v), apply()) });
  bandRows[i] = () => {
    on.set({ checked: b().on });
    colour.set({ value: b().colour });
    lo.set({ value: String(b().lo) });
    hi.set({ value: String(b().hi) });
    strength.set({ value: b().strength });
  };
  return ui.row(on, colour, lo, hi, strength);
}

// ---- A soft light of our own (0.10.7) -------------------------------------------------------------
// The owner, 2026-12-23: in our darkness nothing lights V (the weapon sits in shadow), while the
// game's own sun and sky lights it; a soft light in the colour of our sun, so the two agree, as an
// option beside the game's sun and sky. A game light (gameLightComponent, a point light) on a bare
// entity high over the landscape's middle, reaching far; its colour and strength change live
// (SetColor, SetIntensity). Which strength reads as soft is for the test (the units are not known).
const SUN_RGB = { cyan: [40, 200, 255], magenta: [255, 40, 200], purple: [150, 60, 255], orange: [255, 130, 30], yellow: [255, 220, 90], red: [255, 40, 40], green: [40, 255, 120], white: [235, 240, 255] };
// 0.10.8: 400 m up, strengths 0.5 to 500 showed nothing on V (the owner, 2026-12-23; the log shows
// the light placed and every change taken: a point light fades fast with distance). Now it follows V,
// 20 m over V's head, reaching 150 m, with far greater strengths.
// 0.10.10: read live on 2026-12-23, a fresh light component is in lumens with inverse-square falloff, so
// 100,000 lumens 80 m away come to almost nothing. Both lights now use the game's EV100 unit, linear falloff.
const AMBIENT_STRENGTHS = [2, 4, 6, 8, 10, 12, 14, 16, 18];
// 0.10.11: read live, a fresh light lights channels 1 to 8 and the world (511) but not LC_Character
// (bit 9) or LC_Player (bit 10), so V's first-person arms and gun never took it. 2047 lights all of them.
const LIGHT_CHANNELS = 2047;
const lightUnits = (ev) => ({ unit: 'LU_EV100', EV: ev, intensity: 1, attenuation: 'LA_Linear', lightChannel: LIGHT_CHANNELS });
// 0.10.15: the light test (2 m from V, reaching 12 m) lit V's gun and the props with the same class
// and settings, at our darkness too, while the soft light (20 m up, reaching 150 m) and our sun's light
// (80 m off, reaching 250 m) lit nothing. So distance and reach are the difference (a limit on a local
// light's reach is likely, unverified). Both are now choices; each light reaches past V by a margin.
const AMBIENT_HEIGHTS = [3, 5, 10, 20];
const SUNLIGHT_DISTANCES = [5, 10, 20, 40, 80];
const TEST_DISTANCES = [2, 5, 10, 20, 40];
const TEST_REACHES = [12, 25, 50, 100, 150, 250];
let testDistance = 2;
let testReach = 12;
const AMBIENT_HEIGHT_DEFAULT = 5;
let ambientTimer = null;
const BARE = 'base\\quest\\minor_quests\\mq061\\entities\\mq061_empty_entity.ent';
let ambientId = null;
let ambientLight = null; // the light component, for live changes
const ambientColour = () => { const [r, g, b] = SUN_RGB[look.sunColour] ?? SUN_RGB.white; return { Red: r, Green: g, Blue: b, Alpha: 255 }; };
// ---- The kind of light (0.10.14) ------------------------------------------------------------------
// The owner, 2026-12-23: photo mode spawns lights. Its files are base\entities\lights\
// photomode_spotlight.ent and photomode_arealight.ent, each holding an entLightComponent named
// Flashlight (an area light, 500 nits, inverse square, reaching 150 m, isEnabled 0 in the file). Ours
// were gameLightComponent, the device lamps' class, which drew nothing. Three kinds to choose from:
//   plain: an entLightComponent of our own, made at spawn (the render light alone);
//   photo: photo mode's spotlight file, its Flashlight recoloured and switched on;
//   game:  a gameLightComponent of our own (what 0.10.9 to 0.10.13 used).
const LIGHT_KINDS = [['game', 'a device light (gameLightComponent: the light test lit with it)'], ['plain', 'a plain light (entLightComponent)'], ['photo', "photo mode's spotlight file"]];
const PHOTO_SPOT = 'base\\entities\\lights\\photomode_spotlight.ent';
// 0.10.17: a light component hides itself 15 m from the camera unless told otherwise (autoHideDistance's
// default), which fits every light of ours that lit at 10 m and not at 20 (2026-12-28).
const LIGHT_SHOWS_TO = 5000;
async function makeLight(name, props, position, orientation) {
  const kind = look.lightKind;
  let r;
  let comp = null;
  if (kind === 'photo') {
    r = await world.spawn({ template: PHOTO_SPOT, position, orientation, ground: false, alwaysSpawned: true });
    const e = r.entity ?? (await world.entity(r.id).catch(() => null));
    comp = e ? await e.FindComponentByName('Flashlight').catch(() => null) : null;
    if (comp) {
      await comp.SetColor(props.color).catch(() => {});
      await comp.SetRadius(props.radius).catch(() => {});
      await comp.SetIntensity(500 * 2 ** ((props.EV ?? 10) - 8)).catch(() => {}); // nits: 500 at EV 8, doubling each step
      await comp.Toggle(true).catch(() => {});
    }
  } else {
    const cls = kind === 'game' ? 'gameLightComponent' : 'entLightComponent';
    let light;
    try {
      light = await api.$new(cls, { ...props, name, autoHideDistance: LIGHT_SHOWS_TO, isEnabled: true });
    } catch (err) {
      say(`  the light's settings were refused (${err.message}); with fewer`);
      light = await api.$new(cls, { name, color: props.color, radius: props.radius, autoHideDistance: LIGHT_SHOWS_TO, isEnabled: true });
    }
    r = await world.spawn({ template: BARE, position, orientation, components: [light], ground: false, alwaysSpawned: true });
    const e = r.entity ?? (await world.entity(r.id).catch(() => null));
    comp = e ? await e.FindComponentByName(name).catch(() => null) : null;
    if (comp && kind === 'game') {
      await comp.ToggleLight(true).catch(() => {});
      await comp.SetStrength(1).catch(() => {});
    } else if (comp) {
      await comp.Toggle(true).catch(() => {});
    }
  }
  if (comp) {
    const read = async (k) => comp.$get(k).catch(() => '?');
    say(`  ${name} (${kind}) reads back: ${await read('type')}, ${await read('unit')}, EV ${await read('EV')}, intensity ${await read('intensity')}, ${await read('attenuation')}, channels ${await read('lightChannel')}, enabled ${await read('isEnabled')}`);
  } else {
    say(`  ${name} (${kind}): its light component was not found`);
  }
  return { id: r.id, comp };
}
async function placeAmbient() {
  if (!land) return 'not on the landscape';
  await dropPiece(ambientId);
  ambientId = null;
  ambientLight = null;
  clearInterval(ambientTimer);
  ambientTimer = null;
  if (!look.ambient) return 'no light of our own';
  if (isSunSite()) return "no soft light of our own here, so that only the game's sunlight is seen";
  const p = await (await player()).GetWorldPosition();
  const props = { type: 'LT_Point', color: ambientColour(), ...lightUnits(look.ambientStrength), radius: look.ambientHeight * 3, enableLocalShadows: false };
  const made = await makeLight('cyber_ambient', props, { x: p.X, y: p.Y, z: p.Z + look.ambientHeight });
  ambientId = made.id;
  land.ids.push(made.id);
  ambientLight = made.comp;
  // follow V twice a second
  ambientTimer = setInterval(async () => {
    if (!ambientId || !land) return;
    try {
      const q = await (await player()).GetWorldPosition();
      await world.move(ambientId, { x: q.X, y: q.Y, z: q.Z + look.ambientHeight });
    } catch {
      // V or the light gone for a moment: the next tick tries again
    }
  }, 500);
  return `a soft light of our own, ${look.sunColour} as our sun, EV ${look.ambientStrength}, following V ${look.ambientHeight} m over V's head, reaching ${look.ambientHeight * 3} m${ambientLight ? '' : ' (its component not found: changes will place it again)'}`;
}
// ---- The sun's own light (0.10.9) -----------------------------------------------------------------
// The owner, 2026-12-23: a directional light in the sun's colour, shining on V from the sun's
// direction, since our sun (a glowing sphere) gives off no light. A spot light 80 m from V toward the
// sun, aimed at V, following V: over V's surroundings it falls as from one direction. Which local axis
// a light shines along is not known, so the aim is a choice (forward, +Y; or down, -Z).
let sunLightId = null;
let sunLightComp = null;
let sunLightTimer = null;
const sunLightDistance = () => look.sunLightDistance;
function sunLightPlace(v) {
  const az = (look.sunDirection * Math.PI) / 180;
  const el = (Math.max(3, look.sunHeight) * Math.PI) / 180; // a sun under the horizon still lights from just above it
  const dir = [Math.cos(el) * Math.sin(az), Math.cos(el) * Math.cos(az), Math.sin(el)]; // toward the sun
  const D = sunLightDistance();
  const at = { x: v.X + dir[0] * D, y: v.Y + dir[1] * D, z: v.Z + 1 + dir[2] * D };
  // the light shines back along -dir; turn the chosen axis onto it: yaw about Z, then pitch about X
  const d = [-dir[0], -dir[1], -dir[2]];
  const yaw = Math.atan2(-d[0], d[1]);
  const p = Math.asin(d[2]) + (look.sunLightAxis === 'down' ? Math.PI / 2 : 0);
  const s1 = Math.sin(yaw / 2), c1 = Math.cos(yaw / 2), s2 = Math.sin(p / 2), c2 = Math.cos(p / 2);
  return { at, orientation: { i: c1 * s2, j: s1 * s2, k: s1 * c2, r: c1 * c2 } };
}
async function placeSunLight() {
  if (!land) return 'not on the landscape';
  clearInterval(sunLightTimer);
  sunLightTimer = null;
  await dropPiece(sunLightId);
  sunLightId = null;
  sunLightComp = null;
  if (!look.sunLight) return "no light from our sun";
  if (isSunSite()) return "no spot light of our own here, so that only the game's sunlight is seen";
  const v = await (await player()).GetWorldPosition();
  const { at, orientation } = sunLightPlace(v);
  const props = { type: 'LT_Spot', color: ambientColour(), ...lightUnits(look.sunLightStrength), radius: Math.max(12, sunLightDistance() * 2), innerAngle: 40, outerAngle: 60, enableLocalShadows: true };
  const made = await makeLight('cyber_sunlight', props, at, orientation);
  sunLightId = made.id;
  land.ids.push(made.id);
  sunLightComp = made.comp;
  sunLightTimer = setInterval(async () => {
    if (!sunLightId || !land) return;
    try {
      const q = await (await player()).GetWorldPosition();
      const next = sunLightPlace(q);
      await world.move(sunLightId, next.at, next.orientation);
    } catch {
      // the next tick tries again
    }
  }, 500);
  return `our sun's light (${look.lightKind}): a ${look.sunColour} spot light ${sunLightDistance()} m from V toward the sun, reaching ${Math.max(12, sunLightDistance() * 2)} m, aimed at V along its ${look.sunLightAxis === 'down' ? 'down (-Z)' : 'forward (+Y)'} axis, EV ${look.sunLightStrength}, following V`;
}
// ---- Test props (0.10.12) ------------------------------------------------------------------------
// The owner, 2026-12-23: the level has nothing for a light to fall on but V's gun (the ground is unseen,
// the grid, band, sun and stars glow by themselves). Two ordinary game props in front of V, on ordinary
// lit materials, to see both lights on world surfaces.
const TEST_PROPS = [
  ['base\\environment\\decoration\\electronics\\appliances\\poor_refrigerator\\poor_refrigerator_c.mesh', 4, -1.2],
  ['base\\environment\\decoration\\furniture\\bathroom\\poor_bathroom_furniture\\poor_bathtub_corpse.mesh', 4, 1.4],
];
let testPropIds = [];
async function dropTestProps() {
  for (const id of testPropIds) await dropPiece(id);
  testPropIds = [];
}
async function placeTestProps() {
  if (!land) return 'not on the landscape: press To the landscape first';
  await dropTestProps();
  const v = await player();
  const p = await v.GetWorldPosition();
  const f = await v.GetWorldForward();
  const a = Math.atan2(f.Y, f.X);
  const side = { x: Math.cos(a - Math.PI / 2), y: Math.sin(a - Math.PI / 2) }; // to V's right
  const yaw = (a * 180) / Math.PI - 90 + 180; // 0 faces +Y; turned to face V
  const names = [];
  for (const [mesh, ahead, right] of TEST_PROPS) {
    const position = { x: p.X + Math.cos(a) * ahead + side.x * right, y: p.Y + Math.sin(a) * ahead + side.y * right, z: p.Z };
    const r = await world.spawn({ mesh, meshAppearance: 'default', position, yaw, ground: false, alwaysSpawned: true });
    testPropIds.push(r.id);
    land.ids.push(r.id);
    names.push(mesh.split('\\').pop());
  }
  return `test props: ${names.join(' and ')}, 4 m in front of V, facing V`;
}

// ---- Light test (0.10.13) ------------------------------------------------------------------------
// Neither of our lights showed at our darkness, though its camera is fixed at about EV 0 (ISO 6400,
// f/2, 1/15 s: very sensitive), so any light that draws should be plain. This one works anywhere,
// in Night City at night too: a bright white point light 2 m in front of V at chest height, not
// following, to tell whether a light spawned this way draws at all.
let lightTestId = null;
async function lightTest() {
  await dropPiece(lightTestId);
  lightTestId = null;
  const v = await player();
  const p = await v.GetWorldPosition();
  const f = await v.GetWorldForward();
  const at = { x: p.X + f.X * testDistance, y: p.Y + f.Y * testDistance, z: p.Z + 1.3 };
  // photo mode's spotlight shines along its forward axis, presumably: turn it to face back at V
  const a = Math.atan2(f.Y, f.X) + Math.PI;
  const yaw = a - Math.PI / 2; // 0 faces +Y
  const orientation = { i: 0, j: 0, k: Math.sin(yaw / 2), r: Math.cos(yaw / 2) };
  const made = await makeLight('cyber_lighttest', { type: 'LT_Point', color: { Red: 255, Green: 255, Blue: 255, Alpha: 255 }, ...lightUnits(14), radius: testReach, enableLocalShadows: false }, at, orientation);
  lightTestId = made.id;
  if (!made.comp) return `a white light (${look.lightKind}) ${testDistance} m in front of V, but its component was not found`;
  return `a white light (${look.lightKind}) ${testDistance} m in front of V at chest height, EV 14, reaching ${testReach} m, facing V`;
}

async function tuneSunLight() {
  if (!look.sunLight || !sunLightComp) return placeSunLight();
  await sunLightComp.SetColor(ambientColour());
  return `our sun's light now ${look.sunColour}`;
}

// colour or strength now, without placing it again when the component is at hand
async function tuneAmbient() {
  if (!look.ambient || !ambientLight) return placeAmbient();
  await ambientLight.SetColor(ambientColour());
  return `the light now ${look.sunColour}`;
}

let starId = null;
async function placeStars() {
  if (!land) return 'not on the landscape';
  await dropPiece(starId);
  starId = null;
  if (!look.stars) return 'no stars';
  const r = starRadius(); // inside the band ring and the dome, so the stars show in front of both
  const k = r / 1000;
  const c = land.centre;
  const s = await world.spawn({ mesh: `mod\\cyberspike\\stars_${look.stars}.mesh`, meshAppearance: `${look.starTint}_ev${look.starEv}`, scale: { x: k, y: k, z: k }, position: { x: c.x, y: c.y, z: c.z + EYE }, ground: false, alwaysSpawned: true });
  starId = s.id;
  land.ids.push(s.id);
  return `${look.stars} stars, ${look.starTint} at EV ${look.starEv}, on a shell ${Math.round(r)} m out`;
}
let skyId = null;
let sunIds = [];
const EYE = 1.7;

async function placeSky() {
  if (!land) return 'not on the landscape';
  await dropPiece(skyId);
  skyId = null;
  await dropPiece(domeId);
  domeId = null;
  if (!look.sky) return site === 'dark' || isSunSite() ? "no sky dome: at the dark site the game's sun and sky are off, so the sky is black; switch on The game's own sun and sky to see the game's sky" : 'no sky dome: the game\'s own sky';
  const s = domeRadius / 263.4;
  const c = land.centre;
  const yaw = look.sunDirection + look.skyTurn;
  const mesh = `mod\\cyberspike\\sky_${look.sky}_${look.skyBright}.mesh`;
  const r = await world.spawn({ mesh, scale: { x: s, y: s, z: s }, position: { x: c.x, y: c.y, z: c.z - 2 }, yaw, ground: false, alwaysSpawned: true });
  skyId = r.id;
  land.ids.push(r.id);
  return `sky ${look.sky} at EV ${look.skyBright}, ${domeRadius} m in radius, turned ${yaw}\u00b0`;
}

async function placeSun() {
  if (!land) return 'not on the landscape';
  for (const id of sunIds) await dropPiece(id);
  sunIds = [];
  await dropPiece(sunId);
  sunId = null;
  if (!look.sun) return 'no sun';
  const c = land.centre;
  const az = (look.sunDirection * Math.PI) / 180;
  const el = (look.sunHeight * Math.PI) / 180;
  // 0.10.6: the sun stays in front of the band and the dome. The band is a solid ring 3.5 to 4.2 km
  // out, so a sun at 4500 m was hidden behind it (the owner's ES9 run, 2026-12-23).
  const inside = 0.9 * (look.bandsOn ? bandRadius() : domeR());
  const d = Math.min(look.sunDistance, inside);
  const at = { x: c.x + d * Math.cos(el) * Math.sin(az), y: c.y + d * Math.cos(el) * Math.cos(az), z: c.z + EYE + d * Math.sin(el) };
  const across = 2 * d * Math.tan(((look.sunSize / 2) * Math.PI) / 180);
  const ball = (k) => ({ x: across * k, y: across * k, z: across * k });
  const own = look.sun === 'ours';
  const r = await world.spawn({ mesh: own ? 'mod\\cyberspike\\sun.mesh' : SUN, meshAppearance: own ? `${look.sunColour}_ev${look.sunEv}` : look.sun, scale: ball(1), position: at, ground: false, alwaysSpawned: true });
  sunIds.push(r.id);
  land.ids.push(r.id);
  let hazeNote = '';
  if (look.haze) {
    for (const k of [2, 3.5, 6]) {
      const h = await world.spawn({ mesh: 'mod\\cyberspike\\haze.mesh', meshAppearance: `${look.sunColour}_${look.haze}`, scale: ball(k), position: at, ground: false, alwaysSpawned: true });
      sunIds.push(h.id);
      land.ids.push(h.id);
    }
    hazeNote = `, a ${look.haze} haze in three shells (2, 3.5 and 6 times its size)`;
  }
  const far = d < look.sunDistance ? ` (brought in from ${look.sunDistance} m to stay in front of the ${look.bandsOn ? 'band' : 'dome'})` : '';
  return `${own ? `our sun, ${look.sunColour} at EV ${look.sunEv}` : `the game's sphere, look ${look.sun}`}, ${look.sunSize}\u00b0 across (${across.toFixed(0)} m), ${Math.round(d)} m away${far}, ${look.sunHeight}\u00b0 up, ${look.sunDirection}\u00b0 from north${hazeNote}`;
}
const applyLook = (what) =>
  step(what, async () => {
    if (!land) return 'set; it shows on the landscape';
    if (what.startsWith('Grid')) return (await newFloorNow());
    if (what.startsWith('Stars')) return placeStars();
    if (what === 'Light') return placeAmbient();
    if (what === 'Light strength') return placeAmbient(); // the EV is set at spawn
    if (what === 'Sunlight') return placeSunLight();
    if (what === 'Light kind') return `${land ? `${await placeAmbient()}; ${await placeSunLight()}` : 'the lights change at the landscape'}; ${lightTestId ? await lightTest() : 'press Light test to try it'}`;
    if (what === 'Sunlight strength') return placeSunLight();
    if (what === 'Sun colour') return `${await placeSun()}; ${look.ambient ? await tuneAmbient() : 'no light of our own'}; ${look.sunLight ? await tuneSunLight() : 'no light from our sun'}`;
    if (what === 'Sun direction' || what === 'Sun height') {
      const sun = await placeSun();
      const sky = what === 'Sun direction' && look.sky ? `; ${await placeSky()}` : '';
      return `${sun}${sky}; the sunlight follows on its next move`;
    }
    if (what.startsWith('Band')) return `${await placeBands()}; ${await placeStars()}; ${await placeSun()}`; // the stars and the sun follow the band's radius
    if (what.startsWith('Sky')) return `${await placeSky()}; ${await placeStars()}; ${await placeBands()}`;
    if (what.startsWith('Sun') || what.startsWith('Haze')) {
      const sun = await placeSun();
      return what.includes('direction') && look.sky ? `${sun}; ${await placeSky()}` : sun;
    }
    return 'nothing to place';
  });

const nextWeather = (by) =>
  step(by > 0 ? 'Next weather' : 'Previous weather', async () => {
    const { states } = await world.weather();
    if (!states?.length) throw new Error('the game listed no weather states');
    weatherAt = (weatherAt + by + states.length) % states.length;
    const r = await world.setWeather(states[weatherAt], { blend: 2 });
    return `${states[weatherAt]} (${weatherAt + 1} of ${states.length})${r && r.applied === false ? ': the game did not apply it' : ''}`;
  });
const giveWeather = () =>
  step('Give the weather back', async () => {
    await world.resetWeather();
    return "the game's own weather is back";
  });

// ---- 3. The fit ----------------------------------------------------------------------------

const nudge = (label, change) =>
  step(label, async () => {
    if (!seat) throw new Error('Press Seat here first');
    change();
    fit = { forward: Math.round(fit.forward * 100) / 100, right: Math.round(fit.right * 100) / 100, up: Math.round(fit.up * 100) / 100, turn: ((fit.turn % 360) + 360) % 360 };
    const at = seatPlace();
    const moved = await world.move(seat.id, at.position, undefined, at.yaw);
    await moveIce();
    fitLine.set({ text: `Seat's fit: ${fitText()}` });
    return `${moved ? 'moved' : 'the move answered false'}; fit: ${fitText()}`;
  });

// A mesh's size is set when it is spawned, so a new size spawns the seat again in the same place.
const resize = (label, change) =>
  step(label, async () => {
    if (!seat) throw new Error('Press Seat here first');
    const [kind, path] = SEATS[seatChoice];
    if (kind !== 'mesh') throw new Error('Only a mesh-only seat can be resized');
    change();
    for (const k of Object.keys(size)) size[k] = Math.min(2, Math.max(0.3, Math.round(size[k] * 100) / 100));
    const at = seatPlace();
    await world.remove(seat.id).catch(() => false);
    const r = await world.spawn({ mesh: path, meshAppearance: 'default', scale: { x: size.length, y: size.width, z: size.height }, position: at.position, yaw: at.yaw, ground: false });
    seat = { ...seat, id: r.id };
    fitLine.set({ text: `Seat's fit: ${fitText()}` });
    return `size: length ${size.length.toFixed(2)}, width ${size.width.toFixed(2)}, height ${size.height.toFixed(2)} of the mesh's own`;
  });

const noteFit = () =>
  step('Note this fit', async () => {
    const [, path, label] = SEATS[seatChoice];
    say(`  FIT  seat ${name(path)} (${label})`);
    say(`  FIT  pose ${name(pose)}`);
    say(`  FIT  ${fitText()}`);
    if (seat && startedAt) {
      // The door's numbers: where V must stand and face as the pose starts, measured from the seat
      // (its own forward, right and up), so they hold wherever a level puts the seat.
      const at = seatPlace();
      const turn = (at.yaw * Math.PI) / 180;
      const forward = { x: -Math.sin(turn), y: Math.cos(turn) }; // yaw 0 faces +Y
      const d = { x: startedAt.x - at.position.x, y: startedAt.y - at.position.y, z: startedAt.z - at.position.z };
      const facing = (((startedAt.yaw - at.yaw) % 360) + 540) % 360 - 180;
      say(`  DOOR V starts ${(d.x * forward.x + d.y * forward.y).toFixed(2)} m forward of the seat, ${(d.x * forward.y - d.y * forward.x).toFixed(2)} m to its right, ${d.z.toFixed(2)} m above it, facing ${facing.toFixed(1)}° from the seat's facing`);
      say(`  DOOR in the world: V ${startedAt.x.toFixed(2)}, ${startedAt.y.toFixed(2)}, ${startedAt.z.toFixed(2)} facing ${startedAt.yaw.toFixed(1)}°; seat ${at.position.x.toFixed(2)}, ${at.position.y.toFixed(2)}, ${at.position.z.toFixed(2)} facing ${at.yaw.toFixed(1)}°`);
    } else {
      say('  DOOR not written: press Seat here and Sit first');
    }
    return 'written to the log above';
  });

// ---- 4. The outside view -------------------------------------------------------------------

// The camera's place on a circle around V, and the turn that looks at V's middle from there.
async function cameraPlace() {
  const v = await player();
  const p = await v.GetWorldPosition();
  const f = await v.GetWorldForward();
  const front = Math.atan2(f.Y, f.X) + (camera?.around ?? 0) * (Math.PI / 180);
  const at = { x: p.X + Math.cos(front) * distance, y: p.Y + Math.sin(front) * distance, z: p.Z + 1.4 };
  const look = { x: p.X - at.x, y: p.Y - at.y, z: p.Z + 0.6 - at.z };
  const yaw = (Math.atan2(look.y, look.x) * 180) / Math.PI - 90; // 0 faces +Y
  const pitch = (Math.atan2(look.z, Math.hypot(look.x, look.y)) * 180) / Math.PI;
  // yaw about Z, then pitch about X: q = qz * qx
  const hz = (yaw * Math.PI) / 360;
  const hx = (pitch * Math.PI) / 360;
  const orientation = { i: Math.cos(hz) * Math.sin(hx), j: Math.sin(hz) * Math.sin(hx), k: Math.sin(hz) * Math.cos(hx), r: Math.cos(hz) * Math.cos(hx) };
  return { at, orientation };
}

const cameraOn = () =>
  step('Outside view', async () => {
    if (camera) await cameraOffNow();
    camera = { around: 45 };
    const place = await cameraPlace();
    const component = await api.$new('gameCameraComponent', { name: 'jackin_camera' });
    const { id, entity } = await world.spawn({ template: EMPTY, position: place.at, orientation: place.orientation, components: [component], ground: false });
    const e = entity ?? (await world.entity(id));
    const cam = e ? await e.FindComponentByName('jackin_camera') : null;
    camera = { id, ref: cam, around: 45 };
    if (!cam) return 'the camera was spawned, but its camera component was not found';
    const before = await stateText();
    const answer = await quiet(cam.Activate(0.3, false));
    await wait(1000);
    const afterCamera = await stateText();
    if (wantBody) {
      await quiet((await player()).QueueEvent(await api.$new('gameActivateTPPRepresentationEvent')));
      tppOn = true;
      await wait(1000);
    }
    say(`  before: ${before}`);
    say(`  after the camera: ${afterCamera}`);
    if (wantBody) say(`  after V's third-person body: ${await stateText()}`);
    return `camera ${distance} m from V, 45° from V's front; Activate answered ${answer}; V's third-person body ${wantBody ? 'asked for' : 'left off'}`;
  });

const around = (degrees) =>
  step(`Around V ${degrees > 0 ? '+' : ''}${degrees}°`, async () => {
    if (!camera) throw new Error('Press Outside view first');
    camera.around = (camera.around + degrees + 360) % 360;
    const place = await cameraPlace();
    const moved = await world.move(camera.id, place.at, place.orientation);
    return `${moved ? 'moved' : 'the move answered false'}: ${camera.around}° from V's front`;
  });

const closer = (by) =>
  step(by < 0 ? 'Closer' : 'Farther', async () => {
    if (!camera) throw new Error('Press Outside view first');
    distance = Math.min(8, Math.max(1.5, distance + by));
    const place = await cameraPlace();
    const moved = await world.move(camera.id, place.at, place.orientation);
    return `${moved ? 'moved' : 'the move answered false'}: ${distance} m from V`;
  });

async function stateText() {
  const s = await world.workspotState('player').catch((err) => ({ why: err.message }));
  return s.why ? `(${s.why})` : `in workspot ${s.inWorkspot}, active ${s.isActive}, entering ${s.entering}, exiting ${s.exiting}`;
}
const state = () => step('State', stateText);

async function cameraOffNow() {
  const was = camera;
  camera = null;
  if (tppOn) await quiet((await player()).QueueEvent(await api.$new('gameDeactivateTPPRepresentationEvent')));
  tppOn = false;
  if (!was) return 'none';
  const answer = was.ref ? await quiet(was.ref.Deactivate(0.3, false)) : 'no component';
  await wait(300);
  const removed = await world.remove(was.id).catch(() => false);
  return `Deactivate answered ${answer}; removed ${removed}`;
}
const cameraOff = () => step("V's own view", async () => cameraOffNow());

// ---- The cyberspace car (0.10.0) ------------------------------------------------------------------
// The owner, 2026-12-21: can a car use the game's cyberspace point cloud shader and still work like a
// car? And as an option, a pure wireframe of glowing lines. A car's driving comes from its physics,
// not its meshes, so the car is spawned by its record (drivable, Codeware's dynamic entity), with the
// point cloud and the wireframe added as components while it assembles (they ride on its root), and
// its own meshes switched off afterwards. Made from the Archer Hella's whole-car proxy mesh by
// tools/make_car.mjs: car_cloud.mesh (262,144 points: 70% on the surface, 30% on the feature edges)
// and car_wire.mesh (2,587 feature edges as crossed glowing quads, looks <colour>_ev<n>).
// 0.10.1: the motorcycle too (the owner: Jackie's Arch), from its whole-bike proxy mesh
// (base\vehicles\appearances\sportbike\proxy\arch_nemesis_basic_jackie\...mesh: 1,594 triangles,
// 0.8 by 2.3 by 1.1 m, 1,232 feature edges) by the same tools/make_car.mjs (prefix "bike").
const VEHICLES = {
  car: { record: 'Vehicle.v_standard2_archer_hella_player', files: 'car', label: "the Archer Hella (V's first car)" },
  bike: { record: 'Vehicle.v_sportbike2_arch_jackie_player', files: 'bike', label: "Jackie's Arch" },
};
let carModel = 'car';
let carId = null;
let carAt = null; // where the vehicle was put, to find it again among the nearby entities
// 0.10.3: the points and lines sat a little below the floor (the owner): the proxy mesh's origin
// is not quite the vehicle's root. Lifted by this many metres (the components' local position).
// 0.10.4: back to 0 by default: the wireframe sat right at 0.3 above the real bike only because the
// bike sank into the floor (its wheels likely do not meet the ground's collision; unverified).
let carLift = 0;
const CAR_LIFTS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8];
// 0.10.4: the lines' thickness (the owner): meshes <prefix>_wire_06, _12, _wire (2.4 cm), _48
const CAR_THICK = [['_wire_06', '0.6 cm'], ['_wire_12', '1.2 cm'], ['_wire', '2.4 cm'], ['_wire_48', '4.8 cm']];
let carThick = '_wire';
let carEntity = null; // the entity the spawn handed back, to hide its own parts
let carNoAppearance = true; // 0.10.5: spawn light looks with an appearance that does not exist
const liftTransform = () => ({ Position: { x: { Bits: 0 }, y: { Bits: 0 }, z: { Bits: Math.round(carLift * 131072) } }, Orientation: { i: 0, j: 0, k: 0, r: 1 } });
let carLook = 'points'; // 'points', 'wire', 'both', 'over' (points over the normal car), 'normal'
let carWireColour = 'cyan';
let carWireGlow = 'ev3';
let carHidden = [];
const CAR_LOOKS = [
  ['points', 'point cloud'],
  ['wire', 'wireframe of glowing lines'],
  ['both', 'point cloud and wireframe'],
  ['over', 'point cloud over the normal car (to check the fit)'],
  ['normal', 'the normal car'],
];
// The cloud needs the render layer "Default, Cyberspace" (the room's cloud did), but the call wants
// that flags value as a number (2026-12-21: "RenderSceneLayerMask needs a number") and the game's
// type data does not list it, so it is read once from the room's cloud: spawned 50 m under V, its
// component's value read, then removed.
let cyberLayerValue;
async function cyberLayer() {
  if (cyberLayerValue !== undefined) return cyberLayerValue;
  cyberLayerValue = null;
  const v = await player();
  const p = await v.GetWorldPosition();
  const r = await world.spawn({ template: CLOUD, position: { x: p.X, y: p.Y, z: p.Z - 50 }, ground: false, timeoutMs: 8000 });
  try {
    const e = await world.entity(r.id);
    const c = e && (await e.FindComponentByName('Cyberparticles04'));
    cyberLayerValue = c ? await c.$get('renderSceneLayerMask') : null;
  } catch (err) {
    say(`  the cyberspace layer could not be read: ${err.message}`);
  } finally {
    await world.remove(r.id).catch(() => false);
  }
  say(`  the room cloud's render layer reads ${JSON.stringify(cyberLayerValue)}`);
  // 0.10.3: the read came back null in the game; fall back to 3, Default (1) and Cyberspace (2) as
  // WolvenKit's RenderSceneLayerMask has them (from memory, unverified)
  if (typeof cyberLayerValue !== 'number') cyberLayerValue = 3;
  return cyberLayerValue;
}
async function carParts() {
  const parts = [];
  if (carLook === 'points' || carLook === 'both' || carLook === 'over') {
    const cloud = { name: 'cyber_points', mesh: `mod\\cyberspike\\${VEHICLES[carModel].files}_cloud.mesh`, meshAppearance: 'default', numInstances: 4096, LODMode: 'AlwaysVisible', castShadows: 'Never', castLocalShadows: 'Never', localTransform: liftTransform() };
    // the render layer the spike's cloud needed (Default, Cyberspace); unverified that the call
    // takes a flags enum as text, so without it if refused
    const layer = await cyberLayer().catch(() => null);
    const withLayer = layer === null ? null : await newPart({ ...cloud, renderSceneLayerMask: layer }).catch((err) => (say(`  the cloud's render layer ${JSON.stringify(layer)} was refused (${err.message}); without it`), null));
    parts.push(withLayer ?? (await newPart(cloud)));
  }
  if (carLook === 'wire' || carLook === 'both') {
    parts.push(await newPart({ name: 'cyber_wire', mesh: `mod\\cyberspike\\${VEHICLES[carModel].files}${carThick}.mesh`, meshAppearance: `${carWireColour}_${carWireGlow}`, LODMode: 'AlwaysVisible', castShadows: 'Never', castLocalShadows: 'Never', localTransform: liftTransform() }));
  }
  return parts;
}
// a component; without the lift if the call refuses the local transform (unverified that it takes one)
async function newPart(props) {
  try {
    return await api.$new('entMeshComponent', props);
  } catch (err) {
    say(`  ${props.name}: the lift was refused (${err.message}); without it`);
    const { localTransform, ...rest } = props;
    return api.$new('entMeshComponent', rest);
  }
}
// Switch the car's own visible parts off (or on again), leaving ours and its physics alone.
async function carOwnMeshes(on) {
  if (!carId) return 'no car';
  // By its id first; then (0.10.3) the nearest vehicle to where it was put: on 2026-12-21 the bike
  // stood there while REDnode found nothing under the id the spawn gave (likely the game hands the
  // vehicle on to an entity of its own; unverified).
  // 0.10.4: the entity the spawn handed back first (by id and as the nearest vehicle both failed
  // for the bike on 2026-12-21)
  let e = carEntity;
  let how = 'as the spawn handed it back';
  if (!e) {
    e = await world.entity(carId).catch(() => null);
    how = 'by its id';
  }
  if (!e && carAt) {
    for (let i = 0; i < 10 && !e; i++) {
      const near = await world.near({ radius: 30 }).catch(() => []);
      const vehicles = near.filter((n) => /vehicle|car|bike/i.test(n.type));
      if (vehicles.length) {
        const v = await player();
        const p = await v.GetWorldPosition();
        const d = (n) => Math.abs(n.distance - Math.hypot(carAt.x - p.X, carAt.y - p.Y));
        vehicles.sort((a, b) => d(a) - d(b));
        e = vehicles[0].entity;
        how = `as the nearest vehicle (${vehicles[0].type})`;
      } else await wait(400);
    }
  }
  if (!e) return 'the vehicle was not found';
  const list = (await e.GetComponents()) ?? [];
  let n = 0;
  const kinds = new Set();
  for (const c of list) {
    const type = c?.$type ?? '';
    if (!/Mesh|Decal/i.test(type)) continue;
    const nm = String(await c.GetName().catch(() => ''));
    if (nm.startsWith('cyber_')) continue;
    await c.Toggle(on).catch(() => {});
    kinds.add(type);
    n++;
  }
  return `found ${how}; ${on ? 'showed' : 'hid'} ${n} of its own parts (${[...kinds].join(', ') || 'none found'}) of ${list.length} components`;
}
const spawnCar = () =>
  step('Cyberspace car: spawn', async () => {
    if (carId) {
      await world.remove(carId).catch(() => false);
      carId = null;
    }
    const v = await player();
    const p = await v.GetWorldPosition();
    const f = await v.GetWorldForward();
    const at = { x: p.X + f.X * 7, y: p.Y + f.Y * 7, z: p.Z + 0.5 };
    carAt = at;
    const yaw = (Math.atan2(f.Y, f.X) * 180) / Math.PI - 90 + 90; // side on to V
    // 0.10.5: the vehicle could not be found to switch its own parts off (by id, as the nearest, by
    // the game's FindEntityByID: the id is in the world a moment, then gone; likely the game hands a
    // spawned vehicle to an entity of its own). Its visible parts come from its appearance, its
    // physics from its template, so "light" looks ask for an appearance that does not exist: no
    // surfaces, if the game does not fall back to the default (unverified).
    const light = carLook !== 'normal' && carLook !== 'over' && carNoAppearance;
    const r = await world.spawn({ record: VEHICLES[carModel].record, position: at, yaw, components: await carParts(), ground: true, timeoutMs: 15000, ...(light ? { appearance: 'cyberspike_no_surfaces' } : {}) });
    carId = r.id;
    carEntity = r.entity ?? null;
    await wait(800);
    const hid = carLook === 'normal' || carLook === 'over' ? 'its own parts left on' : await carOwnMeshes(false);
    return `${VEHICLES[carModel].label} 7 m ahead, side on, as ${CAR_LOOKS.find(([k]) => k === carLook)[1]}; ${hid}. Get on with the game's own key and drive`;
  });
const removeCar = () =>
  step('Cyberspace car: remove', async () => {
    if (!carId) return 'no car';
    await world.remove(carId).catch(() => false);
    carId = null;
    carEntity = null;
    return 'the car is removed';
  });

// ---- Settings kept between starts (0.8.4) --------------------------------------------------------
// The owner, 2026-12-21: the spike's settings should be kept between restarts. They are written to
// the package's data folder (never its own folder: a write there restarts the app and removes its
// spawns), read once here before the window is built so every control opens as it was left, and
// written again within 2 s of any change.
const SETTINGS_FILE = path.join(pkg.dataDir, 'settings.json');
function snapshot() {
  return {
    seatChoice, pose, follows, stepSize, fit, size, wantBody,
    wantIce, iceTurn, iceRuns, goesOn, lieMs, fades, holdMs, cover, coverMs, iceSound, reveals,
    site, gameSun, lift, withRoom, floorMesh, floorAcross, floorFlip, domeRadius, skyDim,
    gridSpacing, gridColour, gridGlow, gridReach, gridWider, gridCoarser,
    look, timeWanted, timeHold, sunStep,
    carLook, carWireColour, carWireGlow, carModel, carLift2: carLift, carThick,
  };
}
function restore(s) {
  const pick = (k, ok) => (k in s && ok(s[k]) ? s[k] : undefined);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const bool = (v) => typeof v === 'boolean';
  const str = (v) => typeof v === 'string';
  let v;
  if ((v = pick('seatChoice', (x) => num(x) && x >= 0 && x < SEATS.length)) !== undefined) seatChoice = v;
  if ((v = pick('pose', (x) => POSES.some(([p]) => p === x))) !== undefined) pose = v;
  if ((v = pick('follows', bool)) !== undefined) follows = v;
  if ((v = pick('stepSize', num)) !== undefined) stepSize = v;
  if ((v = pick('fit', (x) => x && num(x.forward) && num(x.right) && num(x.up) && num(x.turn))) !== undefined) fit = v;
  if ((v = pick('size', (x) => x && num(x.length) && num(x.width) && num(x.height))) !== undefined) size = v;
  if ((v = pick('wantBody', bool)) !== undefined) wantBody = v;
  if ((v = pick('wantIce', bool)) !== undefined) wantIce = v;
  if ((v = pick('iceTurn', num)) !== undefined) iceTurn = v;
  if ((v = pick('iceRuns', bool)) !== undefined) iceRuns = v;
  if ((v = pick('goesOn', bool)) !== undefined) goesOn = v;
  if ((v = pick('lieMs', num)) !== undefined) lieMs = v;
  if ((v = pick('fades', bool)) !== undefined) fades = v;
  if ((v = pick('holdMs', num)) !== undefined) holdMs = v;
  if ((v = pick('cover', str)) !== undefined) cover = v;
  if ((v = pick('coverMs', num)) !== undefined) coverMs = v;
  if ((v = pick('iceSound', bool)) !== undefined) iceSound = v;
  if ((v = pick('reveals', bool)) !== undefined) reveals = v;
  if ((v = pick('site', (x) => x === '' || x in SITES)) !== undefined) site = v;
  if ((v = pick('gameSun', bool)) !== undefined) gameSun = v;
  if ((v = pick('sunStep', (x) => SUN_STEPS.includes(x))) !== undefined) sunStep = v;
  if ((v = pick('lift', num)) !== undefined) lift = v;
  if ((v = pick('withRoom', bool)) !== undefined) withRoom = v;
  if ((v = pick('floorMesh', str)) !== undefined) floorMesh = v;
  if ((v = pick('floorAcross', num)) !== undefined) floorAcross = v;
  if ((v = pick('floorFlip', bool)) !== undefined) floorFlip = v;
  if ((v = pick('domeRadius', num)) !== undefined) domeRadius = v;
  if ((v = pick('skyDim', str)) !== undefined) skyDim = v;
  if ((v = pick('gridSpacing', (x) => GRID_SPACINGS.includes(x))) !== undefined) gridSpacing = v;
  if ((v = pick('gridColour', (x) => LOOK_COLOURS.includes(x))) !== undefined) gridColour = v;
  if ((v = pick('gridGlow', (x) => GRID_GLOWS.includes(x))) !== undefined) gridGlow = v;
  if ((v = pick('gridReach', num)) !== undefined) gridReach = v;
  if ((v = pick('gridWider', bool)) !== undefined) gridWider = v;
  if ((v = pick('gridCoarser', bool)) !== undefined) gridCoarser = v;
  if ((v = pick('look', (x) => x && typeof x === 'object')) !== undefined) Object.assign(look, v);
  if (!SKY_BRIGHT.includes(look.skyBright)) look.skyBright = '3';
  const goodBand = (b) => b && typeof b.on === 'boolean' && BAND_COLOURS.includes(b.colour) && num(b.lo) && num(b.hi) && BAND_STRENGTHS.includes(b.strength);
  if (!Array.isArray(look.bands) || look.bands.length !== 4 || !look.bands.every(goodBand)) look.bands = bandsFrom('sunset');
  if (look.bandMode !== 'add' && look.bandMode !== 'solid') look.bandMode = 'add';
  if (look.bandStyle !== 'gradient' && look.bandStyle !== 'rings') look.bandStyle = 'gradient';
  look.haze = ''; // 0.9.3: no haze (see the window)
  if (!(look.gradient in GRADIENTS)) look.gradient = 'sunset';
  if (!GRAD_EVS.includes(look.gradEv)) look.gradEv = 3;
  if (look.gradTurn !== 'a' && look.gradTurn !== 'b') look.gradTurn = 'a';
  if (!GRAD_HEIGHTS.includes(look.gradHeight)) look.gradHeight = 1;
  if (typeof look.ambient !== 'boolean') look.ambient = false;
  if (!AMBIENT_STRENGTHS.includes(look.ambientStrength)) look.ambientStrength = 8;
  if (typeof look.sunLight !== 'boolean') look.sunLight = true;
  if (!AMBIENT_STRENGTHS.includes(look.sunLightStrength)) look.sunLightStrength = 10;
  if (look.sunLightAxis !== 'forward' && look.sunLightAxis !== 'down') look.sunLightAxis = 'forward';
  if (!LIGHT_KINDS.some(([k]) => k === look.lightKind)) look.lightKind = 'game';
  if (!AMBIENT_HEIGHTS.includes(look.ambientHeight)) look.ambientHeight = AMBIENT_HEIGHT_DEFAULT;
  if (!SUNLIGHT_DISTANCES.includes(look.sunLightDistance)) look.sunLightDistance = 10;
  if ((v = pick('timeWanted', (x) => x === null || (x && num(x.h) && num(x.m)))) !== undefined) timeWanted = v;
  if ((v = pick('timeHold', bool)) !== undefined) timeHold = v;
  if ((v = pick('carLook', (x) => CAR_LOOKS.some(([k]) => k === x))) !== undefined) carLook = v;
  if ((v = pick('carWireColour', (x) => LOOK_COLOURS.includes(x))) !== undefined) carWireColour = v;
  if ((v = pick('carWireGlow', (x) => GRID_GLOWS.includes(x))) !== undefined) carWireGlow = v;
  if ((v = pick('carModel', (x) => x in VEHICLES)) !== undefined) carModel = v;
  // carLift2: 0.10.4 starts the lift at 0 again, so the 0.10.3 value is not read back
  if ((v = pick('carLift2', (x) => CAR_LIFTS.includes(x))) !== undefined) carLift = v;
  if ((v = pick('carThick', (x) => CAR_THICK.some(([k]) => k === x))) !== undefined) carThick = v;
}
let savedText = '';
try {
  savedText = fs.readFileSync(SETTINGS_FILE, 'utf8');
  restore(JSON.parse(savedText));
  say(`settings read from ${SETTINGS_FILE}`);
} catch (err) {
  if (err.code !== 'ENOENT') say(`settings not read: ${err.message}`);
}
setInterval(() => {
  const text = JSON.stringify(snapshot(), null, 2);
  if (text === savedText) return;
  try {
    fs.mkdirSync(pkg.dataDir, { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, text);
    savedText = text;
  } catch (err) {
    say(`settings not written: ${err.message}`);
  }
}, 2000);
const timeValue = () => (timeWanted ? String(timeWanted.h * 60 + timeWanted.m) : undefined);

// ---- The window ----------------------------------------------------------------------------

const ghost = { variant: 'ghost' };
ui.window({
  title: 'Jack-in spike',
  anchor: 'left',
  x: 40,
  y: 60,
  width: 640,
  height: 860,
  closable: true,
  children: [
    ui.text('Load a save and stand on flat, open ground. Seat here, then Sit without walking away.', { tone: 'dim' }),
    ui.heading('1. The seat'),
    ui.select('Seat', SEATS.map(([, , label], i) => ({ value: String(i), label })), { value: String(seatChoice), onChange: (v) => (seatChoice = Number(v)) }),
    ui.row(ui.button('Seat here', spawnSeat), ui.button('Remove the seat', removeSeat, ghost)),
    ui.heading('2. V sits'),
    ui.select('Pose', POSES.map(([value, label]) => ({ value, label })), { value: pose, onChange: (v) => (pose = v) }),
    ui.toggle('The first person camera follows the animation', (on) => (follows = on), { checked: follows }),
    ui.row(ui.button('Sit', sit), ui.button('Stand up', stand, ghost)),
    ui.row(ui.toggle('An ice bath in the freezer', (on) => (wantIce = on), { checked: wantIce }), ui.toggle("Start the ice's own effect as V gets in", (on) => (iceRuns = on), { checked: iceRuns }), ui.button('Ice: turn 180\u00b0', turnIce, ghost)),
    ui.heading('The door: walk up and jack in'),
    ui.text('With a seat placed (Seat here) and V standing: switch the door on, walk away, walk back. Near the tub the dialog choice Jack in shows; take it with the game\'s own key (F, or the pad\'s interact button).', { tone: 'dim' }),
    ui.row(ui.toggle('The door is on', (on) => door(on)), ui.button('Jack in', () => jackIn('the button'), ghost), ui.button('Jack out', () => jackOut('the button'), ghost)),
    ui.row(ui.toggle('After a moment in the tub, the curtain falls and V is in the room', (on) => (goesOn = on), { checked: goesOn }), ui.select('V lies in the tub for', [{ value: '4000', label: '4 s' }, { value: '7000', label: '7 s' }, { value: '10000', label: '10 s' }, { value: '14000', label: '14 s' }], { value: String(lieMs), onChange: (v) => (lieMs = Number(v)) })),
    ui.row(ui.toggle('Fade to black around the jump', (on) => (fades = on), { checked: fades }), ui.select('Black holds after the pose starts', [{ value: '500', label: '0.5 s' }, { value: '1000', label: '1 s' }, { value: '1500', label: '1.5 s' }, { value: '2500', label: '2.5 s' }], { value: String(holdMs), onChange: (v) => (holdMs = Number(v)) })),
    ui.row(ui.select('The cover over the swap', [{ value: 'warp_into_cyberspace', label: "The game's warp into cyberspace" }, { value: 'cyberspace_teleport', label: "The game's cyberspace teleport" }, { value: 'sheet', label: "The spike's black sheet" }], { value: cover, onChange: (v) => (cover = v) }), ui.select('The swap comes after', [{ value: '500', label: '0.5 s' }, { value: '1000', label: '1 s' }, { value: '2000', label: '2 s' }, { value: '3000', label: '3 s' }, { value: '5000', label: '5 s' }], { value: String(coverMs), onChange: (v) => (coverMs = Number(v)) })),
    ui.row(ui.button('Play the warp', () => tryEffect('warp_into_cyberspace'), ghost), ui.button('Play the teleport', () => tryEffect('cyberspace_teleport'), ghost), ui.button('Stop the effects', stopEffects, ghost), ui.toggle('The sound of getting into the ice', (on) => (iceSound = on), { checked: iceSound })),
    ui.row(ui.toggle("The room shows with the cloud's own reveal, and goes with its unreveal", (on) => (reveals = on), { checked: reveals })),
    ui.heading('The cyberspace vehicle: a car or a motorcycle as points or glowing lines, still drivable'),
    ui.row(
      ui.select('Vehicle', Object.entries(VEHICLES).map(([value, { label }]) => ({ value, label })), { value: carModel, onChange: (v) => (carModel = v) }),
      ui.select('Look', CAR_LOOKS.map(([value, label]) => ({ value, label })), { value: carLook, onChange: (v) => (carLook = v) }),
      ui.select('Line colour', LOOK_COLOURS.map((c) => ({ value: c, label: c })), { value: carWireColour, onChange: (v) => (carWireColour = v) }),
      ui.select('Line glow', GRID_GLOWS.map((g) => ({ value: g, label: `EV ${g.slice(2)}` })), { value: carWireGlow, onChange: (v) => (carWireGlow = v) }),
      ui.select('Lift', CAR_LIFTS.map((m) => ({ value: String(m), label: `points and lines ${m} m up` })), { value: String(carLift), onChange: (v) => (carLift = Number(v)) }),
      ui.select('Line thickness', CAR_THICK.map(([value, label]) => ({ value, label })), { value: carThick, onChange: (v) => (carThick = v) }),
    ),
    ui.toggle('Spawn with no appearance (try for no hard surfaces)', (on) => (carNoAppearance = on), { checked: carNoAppearance }),
    ui.text('Line glow is the lines\' brightness. A change takes effect at the next Spawn.', { tone: 'dim' }),
    ui.row(
      ui.button('Spawn the car', spawnCar),
      ui.button("Show the car's own parts", () => step("Cyberspace car: its own parts on", () => carOwnMeshes(true)), ghost),
      ui.button("Hide the car's own parts", () => step("Cyberspace car: its own parts off", () => carOwnMeshes(false)), ghost),
      ui.button('Remove the car', removeCar, ghost),
    ),
    ui.heading('The landscape: a solid ground far above the city'),
    ui.row(ui.select('Where', [{ value: 'dark', label: 'site: our darkness (no sun, moon or sky of the game)' }, { value: 'sunlit', label: "site: our darkness with the game's sunlight, orange" }, { value: 'sunturned', label: "site: the same, the sun turned 90\u00b0" }, { value: 'game', label: "site: the game's own cyberspace environment" }, { value: 'open', label: "site: the game's own sun and sky (no environment of ours)" }, { value: '', label: 'above where V stands (the choice beside)' }], { value: site, onChange: (v) => (site = v) })),
    ui.row(ui.select('Above where V stands', [{ value: '0', label: 'here, on the real ground' }, { value: '500', label: '500 m up' }, { value: '1500', label: '1.5 km up' }, { value: '3000', label: '3 km up' }, { value: '6000', label: '6 km up' }], { value: String(lift), onChange: (v) => (lift = Number(v)) }), ui.button('To the landscape', toLand), ui.button('Back', fromLand, ghost)),
    ui.toggle('Bring the point cloud room onto the landscape', (on) => (withRoom = on), { checked: withRoom }),
    ui.heading('The look: grid, sky and sun (each applies at once on the landscape)'),
    ui.row(
      ui.toggle("The game's own sun and sky (moves the landscape to the open site; off: our darkness)", (on) => switchGameSun(on), { checked: gameSun }),
    ),
    ui.row(
      ui.toggle('A soft light of our own, in our sun\'s colour (so V is seen in our darkness)', (on) => ((look.ambient = on), applyLook('Light')), { checked: look.ambient }),
      ui.select('Light height', AMBIENT_HEIGHTS.map((h) => ({ value: String(h), label: `${h} m over V, reaching ${h * 3} m` })), { value: String(look.ambientHeight), onChange: (v) => ((look.ambientHeight = Number(v)), applyLook('Light')) }),
      ui.select('Light strength', AMBIENT_STRENGTHS.map((s) => ({ value: String(s), label: `light EV ${s}` })), { value: String(look.ambientStrength), onChange: (v) => ((look.ambientStrength = Number(v)), applyLook('Light strength')) }),
    ),
    ui.row(
      ui.toggle("Our sun's light: shines on V from the sun's direction, in its colour", (on) => ((look.sunLight = on), applyLook('Sunlight')), { checked: look.sunLight }),
      ui.select('Sunlight strength', AMBIENT_STRENGTHS.map((s) => ({ value: String(s), label: `sunlight EV ${s}` })), { value: String(look.sunLightStrength), onChange: (v) => ((look.sunLightStrength = Number(v)), applyLook('Sunlight strength')) }),
      ui.select('Sunlight distance', SUNLIGHT_DISTANCES.map((d) => ({ value: String(d), label: `${d} m from V, reaching ${Math.max(12, d * 2)} m` })), { value: String(look.sunLightDistance), onChange: (v) => ((look.sunLightDistance = Number(v)), applyLook('Sunlight')) }),
      ui.select('Sunlight aim', [{ value: 'forward', label: 'aim along forward (+Y)' }, { value: 'down', label: 'aim along down (-Z)' }], { value: look.sunLightAxis, onChange: (v) => ((look.sunLightAxis = v), applyLook('Sunlight')) }),
    ),
    ui.row(
      ui.select("Game sunlight brightness", SUN_STEPS.map((n) => ({ value: String(n), label: `sunlight ${n} of 9` })), { value: String(sunStep), onChange: (v) => chooseSunStep(Number(v)) }),
      ui.text('At the two sunlight sites only. Each step is 4 times the last. It sets the clock (1 is 10:00, 9 is 14:00) and holds it.', { tone: 'dim' }),
    ),
    ui.row(
      ui.button('Test props', () => step('Test props', placeTestProps), { tip: 'A chest freezer and a bathtub, ordinary game props, 4 m in front of V: something for the lights to fall on' }),
      ui.button('Remove the test props', () => step('Remove the test props', async () => (await dropTestProps(), 'test props removed')), ghost),
      ui.select('Kind of light', LIGHT_KINDS.map(([value, label]) => ({ value, label })), { value: look.lightKind, onChange: (v) => ((look.lightKind = v), applyLook('Light kind')) }),
      ui.select('Test distance', TEST_DISTANCES.map((d) => ({ value: String(d), label: `test ${d} m from V` })), { value: String(testDistance), onChange: (v) => (testDistance = Number(v)) }),
      ui.select('Test reach', TEST_REACHES.map((d) => ({ value: String(d), label: `test reaching ${d} m` })), { value: String(testReach), onChange: (v) => (testReach = Number(v)) }),
      ui.button('Light test', () => step('Light test', lightTest), { tip: 'A bright white light 2 m in front of V; works anywhere, in Night City too' }),
      ui.button('Remove the light test', () => step('Remove the light test', async () => (await dropPiece(lightTestId), (lightTestId = null), 'light test removed')), ghost),
    ),
    ui.row(
      ui.select('Time of day', Array.from({ length: 48 }, (_, i) => ({ value: String(i * 30), label: `${pad(Math.floor(i / 2))}:${pad((i % 2) * 30)}` })), { value: timeValue(), placeholder: 'the game\'s own', onChange: (v) => chooseTime(Math.floor(Number(v) / 60), Number(v) % 60) }),
      ui.toggle('Hold the clock still', (on) => ((timeHold = on), holdTime()), { checked: timeHold }),
      ui.button('Give the time back', () => step('Give the time back', giveTimeBack), ghost),
    ),
    ui.row(
      ui.select('Grid spacing', GRID_SPACINGS.map((s) => ({ value: String(s), label: `${s} m` })), { value: String(gridSpacing), onChange: (v) => ((gridSpacing = Number(v)), (floorMesh = 'grid'), applyLook('Grid spacing')) }),
      ui.select('Grid colour', LOOK_COLOURS.map((c) => ({ value: c, label: c })), { value: gridColour, onChange: (v) => ((gridColour = v), (floorMesh = 'grid'), applyLook('Grid colour')) }),
      ui.select('Grid glow', GRID_GLOWS.map((g) => ({ value: g, label: `EV ${g.slice(2)}` })), { value: gridGlow, onChange: (v) => ((gridGlow = v), (floorMesh = 'grid'), applyLook('Grid glow')) }),
      ui.select('Grid reach', [2000, 4000, 6000, 12000].map((m) => ({ value: String(m), label: `${m / 1000} km across (${(m / 1000) ** 2} tiles)` })), { value: String(gridReach), onChange: (v) => ((gridReach = Number(v)), (floorMesh = 'grid'), applyLook('Grid reach')) }),
    ),
    ui.row(
      ui.select('Sky', [{ value: 'sunset', label: 'sunset' }, { value: 'dusk', label: 'dusk' }, { value: 'midnight', label: 'midnight with stars' }, { value: '', label: 'none (the game\'s own sky)' }], { value: look.sky, onChange: (v) => ((look.sky = v), applyLook('Sky')) }),
      ui.select('Sky brightness', SKY_BRIGHT.map((b) => ({ value: b, label: `EV ${b}` })), { value: look.skyBright, onChange: (v) => ((look.skyBright = v), applyLook('Sky brightness')) }),
      ui.button('Sky: turn 45\u00b0', () => ((look.skyTurn = (look.skyTurn + 45) % 360), applyLook('Sky: turn')), ghost),
    ),
    ui.heading('The horizon band'),
    ui.text('For a clean base under the band, pick Sky: midnight. The gradient fades to black at its top.', { tone: 'dim' }),
    ui.row(
      ui.toggle('The band is on', (on) => ((look.bandsOn = on), applyLook('Band')), { checked: look.bandsOn }),
      ui.select('Style', [{ value: 'gradient', label: 'one smooth gradient' }, { value: 'rings', label: 'four rings (the first try)' }], { value: look.bandStyle, onChange: (v) => ((look.bandStyle = v), applyLook('Band')) }),
    ),
    ui.row(
      ui.select('Gradient', Object.entries(GRADIENTS).map(([value, [, label]]) => ({ value, label })), { value: look.gradient, onChange: (v) => ((look.gradient = v), applyLook('Band')) }),
      ui.select('Band brightness', GRAD_EVS.map((e) => ({ value: String(e), label: `EV ${e}` })), { value: String(look.gradEv), onChange: (v) => ((look.gradEv = Number(v)), applyLook('Band')) }),
      ui.select('Band height', GRAD_HEIGHTS.map((k) => ({ value: String(k), label: `${k} times` })), { value: String(look.gradHeight), onChange: (v) => ((look.gradHeight = Number(v)), applyLook('Band')) }),
    ),
    ui.text('Four rings (the first try; they do not blend, so they show dark seams):', { tone: 'dim' }),
    ui.row(
      ui.select('Preset', [{ value: 'sunset', label: 'sunset: yellow, orange, red, purple' }, { value: 'low', label: 'low sunset: red, magenta, purple, deep blue' }, { value: 'dusk', label: 'dusk: crimson, purple, violet, deep blue' }], { placeholder: 'fill the rings from a preset', onChange: (v) => setPreset(v) }),
      ui.select('Blend', [{ value: 'add', label: 'see-through, rings blend' }, { value: 'solid', label: 'solid, rings hide each other' }], { value: look.bandMode, onChange: (v) => ((look.bandMode = v), applyLook('Band')) }),
    ),
    bandRow(0),
    bandRow(1),
    bandRow(2),
    bandRow(3),
    ui.row(
      ui.select('Stars', [{ value: 'sparse', label: 'stars: sparse (1,500)' }, { value: 'dense', label: 'stars: dense (5,000)' }, { value: '', label: 'no stars' }], { value: look.stars, onChange: (v) => ((look.stars = v), applyLook('Stars')) }),
      ui.select('Star tint', ['white', 'blue', 'warm'].map((t) => ({ value: t, label: t })), { value: look.starTint, onChange: (v) => ((look.starTint = v), applyLook('Stars tint')) }),
      ui.select('Star brightness', [-2, 0, 2, 4, 6].map((e) => ({ value: String(e), label: `EV ${e}` })), { value: String(look.starEv), onChange: (v) => ((look.starEv = Number(v)), applyLook('Stars brightness')) }),
    ),
    ui.row(
      ui.toggle('Far grid lines wider, so they stay bright', (on) => ((gridWider = on), applyLook('Grid width with distance')), { checked: gridWider }),
      ui.toggle('Far grid lines farther apart, against the shimmer', (on) => ((gridCoarser = on), applyLook('Grid spacing with distance')), { checked: gridCoarser }),
    ),
    ui.row(
      ui.select('Sun', [{ value: 'ours', label: 'ours (a plain glow, any colour)' }, ...SUN_LOOKS.map((l) => ({ value: l, label: `the game's sphere: ${l}` })), { value: '', label: 'none' }], { value: look.sun, onChange: (v) => ((look.sun = v), applyLook('Sun type')) }),
      ui.select('Sun colour', LOOK_COLOURS.map((c) => ({ value: c, label: c })), { value: look.sunColour, onChange: (v) => ((look.sunColour = v), applyLook('Sun colour')) }),
      ui.select('Sun brightness', SUN_EVS.map((e) => ({ value: String(e), label: `EV ${e}` })), { value: String(look.sunEv), onChange: (v) => ((look.sunEv = Number(v)), applyLook('Sun brightness')) }),
    ),
    ui.row(
      ui.select('Sun size', [1, 2, 4, 8, 15, 25].map((d) => ({ value: String(d), label: `${d}\u00b0 across` })), { value: String(look.sunSize), onChange: (v) => ((look.sunSize = Number(v)), applyLook('Sun size')) }),
      ui.select('Sun height', [-10, -5, 0, 5, 10, 20, 35, 60].map((d) => ({ value: String(d), label: d === 0 ? '0\u00b0 (half below the horizon)' : `${d}\u00b0` })), { value: String(look.sunHeight), onChange: (v) => ((look.sunHeight = Number(v)), applyLook('Sun height')) }),
      ui.select('Sun distance', [400, 800, 1500, 3000, 4500].map((d) => ({ value: String(d), label: `${d} m` })), { value: String(look.sunDistance), onChange: (v) => ((look.sunDistance = Number(v)), applyLook('Sun distance')) }),
    ),
    ui.row(
      ui.button('Sun: 15\u00b0 left', () => ((look.sunDirection = (look.sunDirection + 345) % 360), applyLook('Sun direction')), ghost),
      ui.button('Sun: 15\u00b0 right', () => ((look.sunDirection = (look.sunDirection + 15) % 360), applyLook('Sun direction')), ghost),
      // 0.9.3: the haze is gone from the window: its material (hud_markers_transparent) is not
      // see-through here, and its largest shell can enclose V.
    ),
    ui.heading('Older pieces'),
    ui.row(ui.select('Floor', [{ value: 'grid', label: 'flat black, a grid of glowing lines (the look above)' }, { value: 'mod\\cyberspike\\grid_lines.mesh', label: 'the first grid of lines (50 m apart, 0.3 m wide)' }, { value: 'mod\\cyberspike\\plane_tile1200.mesh', label: 'flat black, grid repeated 1200 times (shows nothing)' }, { value: 'mod\\cyberspike\\plane_tile240.mesh', label: 'flat black, grid repeated 240 times (50 m cells at 12 km)' }, { value: 'mod\\cyberspike\\plane_tile120.mesh', label: 'flat black, grid repeated 120 times (100 m cells at 12 km)' }, { value: 'mod\\cyberspike\\plane_tile1200dim.mesh', label: 'flat black, 1200 times, a quarter of the glow' }, { value: 'mod\\cyberspike\\plane_black_grid.mesh', label: 'plane: flat black, one grid stretched (too coarse)' }, { value: 'mod\\cyberspike\\plane_black.mesh', label: 'plane: flat black' }, { value: 'mod\\cyberspike\\plane_grid.mesh', label: 'plane: polished, fine grid lines' }, { value: 'mod\\cyberspike\\plane_mirror.mesh', label: 'plane: polished, plain' }, { value: 'mod\\cyberspike\\plane_glow.mesh', label: 'plane: a faint even glow' }, { value: 'mod\\cyberspike\\floor_grid.mesh', label: 'Mikoshi piece: grid lines' }, { value: 'mod\\cyberspike\\mirror.mesh', label: 'Mikoshi piece: polished, plain' }], { value: floorMesh, onChange: (v) => (floorMesh = v) }), ui.select('Across', [{ value: '0', label: 'small (60 m, or the piece as it is)' }, { value: '2000', label: '2 km' }, { value: '6000', label: '6 km' }, { value: '12000', label: '12 km' }, { value: '24000', label: '24 km' }], { value: String(floorAcross), onChange: (v) => (floorAcross = Number(v)) })),
    ui.row(ui.toggle("Turn the floor's face over", (on) => (floorFlip = on), { checked: floorFlip }), ui.button('Floor: lay it again', newFloor, ghost)),
    // 0.8.5: the baked skies on the game's sky material (sky A and B, their brightness) and the old
    // dome round are gone from the window: that material does not take a brightness (the owner: still
    // blinding at 2%). The Sky choice above replaces them. Commands 400+ still reach nextDome.
    ui.row(ui.select('Sky dome radius', [{ value: '1000', label: '1 km' }, { value: '1900', label: '1.9 km' }, { value: '5000', label: '5 km' }], { value: String(domeRadius), onChange: (v) => ((domeRadius = Number(v)), applyLook('Sky radius')) })),
    ui.row(ui.button('Previous weather', () => nextWeather(-1), ghost), ui.button('Next weather', () => nextWeather(1), ghost), ui.button('Give the weather back', giveWeather, ghost)),
    ui.heading('3. Fit the seat under V'),
    fitLine,
    ui.select('Step', [{ value: '0.05', label: '5 cm, 5°' }, { value: '0.2', label: '20 cm, 15°' }, { value: '0.01', label: '1 cm, 1°' }], { value: String(stepSize), onChange: (v) => (stepSize = Number(v)) }),
    ui.row(
      ui.button('Up', () => nudge('Up', () => (fit.up += stepSize)), ghost),
      ui.button('Down', () => nudge('Down', () => (fit.up -= stepSize)), ghost),
      ui.button('Forward', () => nudge('Forward', () => (fit.forward += stepSize)), ghost),
      ui.button('Back', () => nudge('Back', () => (fit.forward -= stepSize)), ghost),
    ),
    ui.row(
      ui.button('Left', () => nudge('Left', () => (fit.right -= stepSize)), ghost),
      ui.button('Right', () => nudge('Right', () => (fit.right += stepSize)), ghost),
      ui.button('Turn left', () => nudge('Turn left', () => (fit.turn += stepSize === 0.2 ? 15 : stepSize === 0.01 ? 1 : 5)), ghost),
      ui.button('Turn right', () => nudge('Turn right', () => (fit.turn -= stepSize === 0.2 ? 15 : stepSize === 0.01 ? 1 : 5)), ghost),
    ),
    ui.row(
      ui.button('Turn 90°', () => nudge('Turn 90°', () => (fit.turn += 90)), ghost),
      ui.button('Fit back to zero', () => nudge('Fit back to zero', () => (fit = { forward: 0, right: 0, up: 0, turn: 0 })), ghost),
      ui.button('Note this fit', noteFit),
    ),
    ui.text('The freezer is 2.25 m long, 0.88 m wide, 0.90 m tall; the bathtub 2.5 by 1.23 by 0.56 m. Each press changes one size by 5% (mesh-only seats).', { tone: 'dim' }),
    ui.row(
      ui.button('Narrower', () => resize('Narrower', () => (size.width -= 0.05)), ghost),
      ui.button('Wider', () => resize('Wider', () => (size.width += 0.05)), ghost),
      ui.button('Shorter', () => resize('Shorter', () => (size.length -= 0.05)), ghost),
      ui.button('Longer', () => resize('Longer', () => (size.length += 0.05)), ghost),
    ),
    ui.row(
      ui.button('Lower sides', () => resize('Lower sides', () => (size.height -= 0.05)), ghost),
      ui.button('Taller sides', () => resize('Taller sides', () => (size.height += 0.05)), ghost),
      ui.button('Size back to 1', () => resize('Size back to 1', () => (size = { length: 1, width: 1, height: 1 })), ghost),
    ),
    ui.heading('4. The outside view'),
    ui.toggle("Show V's third-person body in the outside view", (on) => (wantBody = on), { checked: wantBody }),
    ui.row(ui.button('Outside view', cameraOn), ui.button("V's own view", cameraOff, ghost), ui.button('State', state, ghost)),
    ui.row(
      ui.button('Around V -45°', () => around(-45), ghost),
      ui.button('Around V +45°', () => around(45), ghost),
      ui.button('Closer', () => closer(-0.5), ghost),
      ui.button('Farther', () => closer(0.5), ghost),
    ),
    log,
  ],
});
// ---- commands by fact, for a test session -----------------------------------------------------
// An assistant with a test session cannot press this window's buttons, and REDnode's own spawn
// tool sets no size. It sets the quest fact "jackin_spike_cmd" to a number and the app runs the
// matching step, the same code as the buttons. The fact is set back to 0 when the step is done.
const CMD = 'jackin_spike_cmd';
const CMD_FLOORS = ['grid_lines', 'plane_tile1200', 'plane_tile240', 'plane_tile120', 'plane_tile1200dim', 'plane_black_grid', 'plane_black', 'plane_grid', 'plane_mirror', 'plane_glow'];
async function command(n) {
  if (n === 101 || n === 102 || (n >= 104 && n <= 106)) {
    if (land) await fromLand();
    site = n === 101 ? 'dark' : n === 102 ? 'game' : n === 105 ? 'sunlit' : n === 106 ? 'sunturned' : '';
    return toLand();
  }
  if (n === 103) return fromLand();
  if (n >= 200 && n < 200 + CMD_FLOORS.length) {
    floorMesh = `mod\\cyberspike\\${CMD_FLOORS[n - 200]}.mesh`;
    return newFloor();
  }
  if (n >= 300 && n < 305) {
    floorAcross = [0, 2000, 6000, 12000, 24000][n - 300];
    return newFloor();
  }
  if (n === 400 || (n >= 410 && n < 410 + DOMES.length)) {
    domeKind = n === 400 ? DOMES.length - 1 : n - 411; // nextDome steps on by one
    return nextDome();
  }
  if (n >= 500 && n < 504) return void (skyDim = ['', '30', '8', '2'][n - 500]);
  if (n >= 600 && n < 604) return void (domeRadius = [300, 1000, 1900, 5000][n - 600]);
  if (n === 700) return nextSun();
  // 0.8.0, the look: 800+ grid spacing, 810+ grid colour, 820+ grid glow, 830+ sky (0 none),
  // 840+ sky brightness, 850 and 851 sky turn -45/+45, 860+ sun colour, 870+ sun brightness,
  // 880+ sun size, 890+ sun height, 900+ sun direction in steps of 45, 910+ haze (0 none),
  // 920+ sun distance, 930 and 931 the room off and on, 940 the sun none, 941 ours.
  const pick = (base, list) => (n >= base && n < base + list.length ? list[n - base] : undefined);
  let v;
  if ((v = pick(800, GRID_SPACINGS)) !== undefined) return (gridSpacing = v), (floorMesh = 'grid'), applyLook('Grid spacing');
  if ((v = pick(810, LOOK_COLOURS)) !== undefined) return (gridColour = v), (floorMesh = 'grid'), applyLook('Grid colour');
  if ((v = pick(820, GRID_GLOWS)) !== undefined) return (gridGlow = v), (floorMesh = 'grid'), applyLook('Grid glow');
  if ((v = pick(830, SKY_KINDS)) !== undefined) return (look.sky = v), applyLook('Sky');
  if ((v = pick(840, SKY_BRIGHT)) !== undefined) return (look.skyBright = v), applyLook('Sky brightness');
  if (n === 850 || n === 851) return (look.skyTurn = (look.skyTurn + (n === 850 ? 315 : 45)) % 360), applyLook('Sky: turn');
  if ((v = pick(860, LOOK_COLOURS)) !== undefined) return (look.sunColour = v), applyLook('Sun colour');
  if ((v = pick(870, SUN_EVS)) !== undefined) return (look.sunEv = v), applyLook('Sun brightness');
  if ((v = pick(880, [1, 2, 4, 8, 15, 25])) !== undefined) return (look.sunSize = v), applyLook('Sun size');
  if ((v = pick(890, [-10, -5, 0, 5, 10, 20, 35, 60])) !== undefined) return (look.sunHeight = v), applyLook('Sun height');
  if ((v = pick(900, [0, 45, 90, 135, 180, 225, 270, 315])) !== undefined) return (look.sunDirection = v), applyLook('Sun direction');
  if (n >= 910 && n < 914) return say('command: the haze is gone since 0.9.3 (its material is not see-through)');
  if ((v = pick(920, [400, 800, 1500, 3000, 4500])) !== undefined) return (look.sunDistance = v), applyLook('Sun distance');
  if (n === 930 || n === 931) return void (withRoom = n === 931);
  if (n === 940 || n === 941) return (look.sun = n === 941 ? 'ours' : ''), applyLook('Sun type');
  if ((v = pick(950, [2000, 4000, 6000, 12000])) !== undefined) return (gridReach = v), (floorMesh = 'grid'), applyLook('Grid reach');
  // 0.8.2: 960+ stars (none, sparse, dense), 965+ star tint, 970+ star brightness, 980/981 far lines wider off/on
  if ((v = pick(960, ['', 'sparse', 'dense'])) !== undefined) return (look.stars = v), applyLook('Stars');
  if ((v = pick(965, ['white', 'blue', 'warm'])) !== undefined) return (look.starTint = v), applyLook('Stars tint');
  if ((v = pick(970, [-2, 0, 2, 4, 6])) !== undefined) return (look.starEv = v), applyLook('Stars brightness');
  if (n === 980 || n === 981) return (gridWider = n === 981), applyLook('Grid width with distance');
  // 0.8.3: 982/983 far lines farther apart off/on, 990/991 the game's sun and sky off/on,
  // 1000+i the clock at i half hours (1000 midnight, 1024 noon), 1050 the time back, 1051/1052 hold off/on
  if (n === 982 || n === 983) return (gridCoarser = n === 983), applyLook('Grid spacing with distance');
  if (n === 990 || n === 991) return switchGameSun(n === 991);
  if (n >= 1000 && n < 1048) return chooseTime(Math.floor((n - 1000) / 2), ((n - 1000) % 2) * 30);
  if (n >= 1061 && n <= 1069) return chooseSunStep(n - 1060); // 0.10.16: the sunlight's brightness
  if (n === 1050) return step('Give the time back', giveTimeBack);
  if (n === 1051 || n === 1052) return void ((timeHold = n === 1052), holdTime());
  say(`command ${n}: not one this app knows`);
}
let commanding = Promise.resolve();
// 0.10.17: one change of the fact was heard twice (2026-12-28), so a command waiting or running is not taken again.
const taken = new Set();
(async () => {
  try {
    await quests.watch([CMD], ({ value }) => {
      if (!value || taken.has(value)) return;
      taken.add(value);
      commanding = commanding.then(() => command(value)).catch((err) => say(`command ${value} failed: ${err.message}`)).then(() => quests.setFact(CMD, 0).catch(() => {})).then(() => taken.delete(value));
    });
    say('commands by fact are on (jackin_spike_cmd)');
  } catch (err) {
    say(`commands by fact are off: ${err.message}`);
  }
})();

say(`Jack-in spike ${VERSION} ready`);
