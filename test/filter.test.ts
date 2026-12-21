import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { filterMessage, filterWords, matchesWords } from "../src/filterText";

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

test("no words keeps every row, and a missing text is skipped", () => {
  assert.equal(matchesWords([], ["anything"]), true);
  assert.equal(matchesWords(["a"], [undefined, "Arrival"]), true);
  assert.equal(matchesWords(["a"], [undefined]), false);
});

test("the message says how many stayed, or that the filter emptied the list", () => {
  assert.equal(filterMessage("neon", 2, 5, "levels"), 'Filter "neon": 2 of 5 levels shown.');
  assert.equal(filterMessage("zzz", 0, 5, "levels"), 'The filter "zzz" hides all 5 levels. Clear the Filter to see them.');
  assert.equal(filterMessage("zzz", 0, 1, "levels"), 'The filter "zzz" hides all 1 levels. Clear the Filter to see it.');
  assert.equal(filterMessage("zzz", 0, 0, "levels"), 'Filter "zzz" is on. There is nothing here to filter.');
});

test("every browsing view has Filter... and Clear the Filter in its header, and Properties has none", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const title = pkg.contributes.menus["view/title"] as { command: string; when: string }[];
  const commands = pkg.contributes.commands as { command: string; title: string; icon?: string }[];
  for (const v of ["desk", "project", "library", "level", "models"]) {
    const filter = commands.find((c) => c.command === `edgespace.${v}.filter`);
    const clear = commands.find((c) => c.command === `edgespace.${v}.clearFilter`);
    assert.equal(filter?.title, "Filter...");
    assert.equal(filter?.icon, "$(filter)");
    assert.equal(clear?.title, "Clear the Filter");
    assert.ok(title.some((m) => m.command === `edgespace.${v}.filter` && m.when === `view == edgespace.${v}`), `${v}: the funnel is in the header`);
    assert.ok(title.some((m) => m.command === `edgespace.${v}.clearFilter` && m.when.includes(`edgespace.filtered.${v}`)), `${v}: Clear shows only while it is on`);
    // A welcome text would say the view is empty while it is the filter that emptied it.
    for (const w of pkg.contributes.viewsWelcome.filter((x: { view: string }) => x.view === `edgespace.${v}`)) assert.ok(String(w.when).includes(`!edgespace.filtered.${v}`), `${v}: the welcome text waits`);
  }
  assert.equal(commands.some((c) => c.command.startsWith("edgespace.properties.") && /filter/i.test(c.command)), false);
  assert.equal(commands.some((c) => /search|find/i.test(c.title)), false, "no Search and no Find: there is nothing beyond names to search");
});
