import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { HeldRows, filterMessage, filterPath, filterWords, matchesWords } from "../src/filterText";

const root = path.resolve(__dirname, "..");

test("a filter's words are what was typed, lower case, split at spaces", () => {
  assert.deepEqual(filterWords("  Neon   Tower "), ["neon", "tower"]);
  assert.deepEqual(filterWords("   "), []);
});

test("every typed word is required, in any order, in the name or the path", () => {
  const texts = ["Neon Tower", "source/raw/edgespace/neon_tower/neon_tower.edgespace.json"];
  assert.equal(matchesWords(filterWords("tower neon"), texts), true);
  assert.equal(matchesWords(filterWords("neon raw"), texts), true);
  assert.equal(matchesWords(filterWords("neon bridge"), texts), false);
  // Exactly what was typed: no loose or partial meaning beyond a part of the text.
  assert.equal(matchesWords(filterWords("towr"), texts), false);
  assert.equal(matchesWords(filterWords("tow"), texts), true);
});

test("a path is read below the view's own folder and without its ending", () => {
  // The folders above the view (the Desk's own place, the user's name) are in every row's path.
  assert.equal(filterPath("C:\\Users\\data\\AppData\\Local\\EDGEspace\\desk\\neon_tower\\neon_tower.edgespace.json", "C:\\Users\\data\\AppData\\Local\\EDGEspace\\desk"), "neon_tower/neon_tower");
  assert.equal(filterPath("source/raw/edgespace/vault/vault.edgespace.json"), "source/raw/edgespace/vault/vault");
  assert.equal(filterPath("ring.glb"), "ring");
  // A level's own folder on the Desk and in the Library.
  assert.equal(filterPath("neon_tower.edgespace.asset"), "neon_tower");
  assert.equal(matchesWords(filterWords("edgespace"), ["Neon Tower", filterPath("neon_tower.edgespace.asset")]), false);
  assert.equal(matchesWords(filterWords("asset"), ["Neon Tower", filterPath("neon_tower.edgespace.asset")]), false);
  // A file outside the root is read by its name alone.
  assert.equal(filterPath("D:/elsewhere/ring.glb", "C:/desk"), "ring");
  assert.equal(matchesWords(filterWords("glb"), [filterPath("ring.glb")]), false);
  assert.equal(matchesWords(filterWords("json"), ["Data Fortress", filterPath("data_fortress.edgespace.json")]), false);
});

test("no words keeps every row, and a missing text is skipped", () => {
  assert.equal(matchesWords([], ["anything"]), true);
  assert.equal(matchesWords(["a"], [undefined, "Arrival"]), true);
  assert.equal(matchesWords(["a"], [undefined]), false);
});

test("a folded row is open while a filter keeps it for what is in it, and folded again after", () => {
  const rows = new HeldRows(true);
  const id = "group:markers";
  assert.deepEqual(rows.row(id, [], true), { id, open: true });
  rows.note(id, [], true, false);
  assert.deepEqual(rows.row(id, [], true), { id, open: false });
  // "waypoint" is a row in Markers, not the group's own name: open, under an id of its own.
  const hit = rows.row(id, ["waypoint"], false);
  assert.equal(hit.open, true);
  assert.notEqual(hit.id, id);
  assert.notEqual(hit.id, rows.row(id, ["link"], false).id);
  // Should VS Code report the filter's own opening, it is not the modder's.
  rows.note(id, ["waypoint"], false, true);
  assert.equal(rows.row(id, [], true).open, false);
  // The row matches by itself: as the modder left it.
  assert.deepEqual(rows.row(id, ["mark"], true), { id, open: false });
});

test("a row folded by hand while a filter is on stays folded, with the filter on and after Clear", () => {
  for (const usual of [true, false]) {
    const rows = new HeldRows(usual);
    const id = "project:a.edgespace.json";
    rows.note(id, [], true, true);
    rows.note(id, ["ring"], false, false);
    assert.equal(rows.row(id, ["ring"], false).open, false, "a redraw under the filter leaves it folded");
    assert.equal(rows.row(id, [], true).open, false, "and so does Clear");
    // Another filter still shows its match.
    assert.equal(rows.row(id, ["box"], false).open, true);
    // Opened again by hand: open, there and after Clear.
    rows.note(id, ["ring"], false, true);
    assert.equal(rows.row(id, ["ring"], false).open, true);
    assert.equal(rows.row(id, [], true).open, true);
  }
});

test("the message says how many stayed, or that the filter emptied the list", () => {
  assert.equal(filterMessage("neon", 2, 5, "levels"), 'Filter "neon": 2 of 5 levels shown.');
  assert.equal(filterMessage("zzz", 0, 5, "levels"), 'The filter "zzz" hides all 5 levels. Clear the Filter to see them.');
  assert.equal(filterMessage("zzz", 0, 1, "levels"), 'The filter "zzz" hides all 1 levels. Clear the Filter to see it.');
  // A view with nothing of its own gets no line: VS Code shows a view's welcome text only without one.
  assert.equal(filterMessage("zzz", 0, 0, "levels"), undefined);
});

test("every browsing view has Filter... and Clear the Filter in its header, and Properties has none", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const title = pkg.contributes.menus["view/title"] as { command: string; when: string; group?: string }[];
  const commands = pkg.contributes.commands as { command: string; title: string; icon?: string }[];
  for (const v of ["desk", "project", "library", "level", "models"]) {
    const filter = commands.find((c) => c.command === `edgespace.${v}.filter`);
    const clear = commands.find((c) => c.command === `edgespace.${v}.clearFilter`);
    assert.equal(filter?.title, "Filter...");
    assert.equal(filter?.icon, "$(filter)");
    assert.equal(clear?.title, "Clear the Filter");
    // The funnel is filled while the filter is on: one of the two shows, in the same place.
    const filled = commands.find((c) => c.command === `edgespace.${v}.filterChange`);
    assert.equal(filled?.title, "Filter...");
    assert.equal(filled?.icon, "$(filter-filled)");
    const off = title.find((m) => m.command === `edgespace.${v}.filter`);
    const on = title.find((m) => m.command === `edgespace.${v}.filterChange`);
    assert.equal(off?.when, `view == edgespace.${v} && !edgespace.filtered.${v}`);
    assert.equal(on?.when, `view == edgespace.${v} && edgespace.filtered.${v}`);
    assert.equal(on?.group, off?.group);
    assert.ok(title.some((m) => m.command === `edgespace.${v}.clearFilter` && m.when.includes(`edgespace.filtered.${v}`)), `${v}: Clear shows only while it is on`);
    // A welcome text would say the view is empty while it is the filter that emptied it.
    for (const w of pkg.contributes.viewsWelcome.filter((x: { view: string }) => x.view === `edgespace.${v}`)) assert.ok(String(w.when).includes(`!edgespace.filterHides.${v}`), `${v}: the welcome text waits`);
  }
  assert.equal(commands.some((c) => c.command.startsWith("edgespace.properties.") && /filter/i.test(c.command)), false);
  assert.equal(commands.some((c) => /search|find/i.test(c.title)), false, "no Search and no Find: there is nothing beyond names to search");
});
