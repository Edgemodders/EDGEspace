// The Desk, the Library and a project's levels, on a scratch folder: a level travels with its
// models folder wherever it is copied.
import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { addObject, parseLevel, serialize } from "../src/model";
import { copyLevel, fileIdOf, isLevelFile, keepModel, levelsBeside, linkTargetName, modelFiles, modelsDir, readLevelFile } from "../src/levelFiles";
import { ITEM_SUFFIX, copyName, deskCopy, deskItems, deskNameProblem, deskRoot, duplicateDeskLevel, newDeskLevel, onDesk, readAsset, savedInItem } from "../src/desk";
import {
  LibraryItemExists, addToLibrary, itemById, itemOfFile, libraryConfigFile, libraryFolders, libraryItems, noteLevel, noteOfLevel, readLibraryRoot, readNote, safeFolder,
  writeLibraryRoot,
} from "../src/library";
import { addToProject, findProject, projectLevelFolder, projectLevels, projectName, projectPlace } from "../src/projectFiles";

const fixtures = path.resolve(__dirname, "..", "test", "fixtures");
const scratch = (): string => fs.mkdtempSync(path.join(os.tmpdir(), "edgespace-test-"));
const rel = (from: string, to: string): string => path.relative(from, to).split(path.sep).join("/");

/** A Desk level with a model placed in it. */
function deskLevelWithModel(desk: string, name: string) {
  const item = newDeskLevel(desk, name);
  const model = keepModel(item.file, path.join(fixtures, "models", "box.glb"));
  const { level } = readLevelFile(item.file);
  fs.writeFileSync(item.file, serialize(addObject(level!, model, [0, 0, 0]).level));
  return deskItems(desk).find((i) => i.folder === item.folder)!;
}

function project(dir: string, name = "MyMod"): string {
  fs.mkdirSync(path.join(dir, "source", "archive"), { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.cpmodproj`), "<Project />");
  return dir;
}

test("the Desk is in LOCALAPPDATA, or where EDGESPACE_DESK says", () => {
  assert.equal(deskRoot({ EDGESPACE_DESK: "X:\\desk" }), "X:\\desk");
  assert.equal(deskRoot({ LOCALAPPDATA: "C:\\Users\\v\\AppData\\Local" }), path.join("C:\\Users\\v\\AppData\\Local", "EDGEspace", "desk"));
});

test("a new level on the Desk is an item folder with asset.json and the level in a folder of its own", () => {
  const desk = scratch();
  const item = newDeskLevel(desk, "Deep Vault");
  assert.equal(rel(desk, item.file), `deep_vault${ITEM_SUFFIX}/source/raw/edgespace/deep_vault/deep_vault.edgespace.json`);
  assert.ok(isLevelFile(item.file));
  assert.equal(fileIdOf(item.file), "deep_vault");
  const asset = readAsset(item.folder)!;
  assert.deepEqual({ format: asset.format, name: asset.name, kind: asset.kind, main: asset.main, version: asset.version }, {
    format: 1, name: "Deep Vault", kind: "edgespace", main: "source/raw/edgespace/deep_vault/deep_vault.edgespace.json", version: 1,
  });
  assert.match(asset.id, /^[0-9a-f]{16}$/);
  const { level } = readLevelFile(item.file);
  assert.equal(level!.name, "Deep Vault");
  assert.equal(level!.markers[0].kind, "arrival");
  assert.ok(onDesk(item.file, desk));
  assert.ok(!onDesk(path.join(os.tmpdir(), "elsewhere.edgespace.json"), desk));
  assert.deepEqual(deskItems(desk).map((i) => i.level?.name), ["Deep Vault"]);
  assert.deepEqual(deskItems(path.join(desk, "none")), []);
});

test("a name the Desk cannot use is refused in words", () => {
  const desk = scratch();
  newDeskLevel(desk, "Vault");
  assert.match(deskNameProblem(desk, " ")!, /needs a name/);
  assert.match(deskNameProblem(desk, "!!!")!, /at least one letter/);
  assert.match(deskNameProblem(desk, "vault")!, /already has vault/);
  assert.equal(deskNameProblem(desk, "Vault two"), undefined);
  assert.throws(() => newDeskLevel(desk, "VAULT"), /already has vault/);
  assert.equal(copyName(desk, "Vault"), "Vault copy");
  newDeskLevel(desk, "Vault copy");
  assert.equal(copyName(desk, "Vault"), "Vault copy 2");
});

test("a model file is copied into the level's models folder, once", () => {
  const desk = scratch();
  const item = newDeskLevel(desk, "Models");
  const box = path.join(fixtures, "models", "box.glb");
  assert.equal(keepModel(item.file, box), "models/box.glb");
  assert.ok(fs.existsSync(path.join(modelsDir(item.file), "box.glb")));
  // The same file again is the one already there; one already in the folder is left where it is.
  assert.equal(keepModel(item.file, box), "models/box.glb");
  assert.equal(keepModel(item.file, path.join(modelsDir(item.file), "box.glb")), "models/box.glb");
  // Another file of the same name gets a number.
  const other = path.join(scratch(), "box.glb");
  fs.writeFileSync(other, "not the same bytes");
  assert.equal(keepModel(item.file, other), "models/box_2.glb");
  fs.writeFileSync(path.join(modelsDir(item.file), "notes.txt"), "x");
  assert.deepEqual(modelFiles(item.file).sort(), ["models/box.glb", "models/box_2.glb"]);
  assert.deepEqual(modelFiles(path.join(desk, "nowhere", "x.edgespace.json")), []);
});

test("a duplicate on the Desk has another id and name, and its own copy of the models", () => {
  const desk = scratch();
  const item = deskLevelWithModel(desk, "Vault");
  const copy = duplicateDeskLevel(desk, item, "Vault two");
  assert.equal(copy.level!.id, "vault_two");
  assert.equal(copy.level!.name, "Vault two");
  assert.equal(copy.level!.objects.length, 1);
  assert.notEqual(copy.asset.id, item.asset.id);
  assert.ok(fs.existsSync(path.join(modelsDir(copy.file), "box.glb")));
  assert.equal(deskItems(desk).length, 2);
  assert.throws(() => duplicateDeskLevel(desk, item, "Vault"), /already has vault/);
});

test("a save raises the item's version and keeps its name the level's", () => {
  const desk = scratch();
  const item = newDeskLevel(desk, "Vault");
  savedInItem(item.file, "The Vault");
  assert.deepEqual([readAsset(item.folder)!.version, readAsset(item.folder)!.name], [2, "The Vault"]);
  savedInItem(item.file, undefined);
  assert.deepEqual([readAsset(item.folder)!.version, readAsset(item.folder)!.name], [3, "The Vault"]);
  // A level in no item: nothing happens.
  const loose = path.join(scratch(), "loose.edgespace.json");
  fs.writeFileSync(loose, "");
  savedInItem(loose, "x");
});

test("copyLevel takes the models folder and replaces the target's", () => {
  const desk = scratch();
  const item = deskLevelWithModel(desk, "Vault");
  const target = path.join(scratch(), "there", "vault.edgespace.json");
  fs.mkdirSync(modelsDir(target), { recursive: true });
  fs.writeFileSync(path.join(modelsDir(target), "stale.glb"), "old");
  copyLevel(item.file, target);
  assert.deepEqual(fs.readdirSync(modelsDir(target)), ["box.glb"]);
  assert.equal(fs.readFileSync(target, "utf8"), fs.readFileSync(item.file, "utf8"));
  // With a change: the copy is the level changed.
  copyLevel(item.file, target, (level) => ({ ...level, name: "Renamed" }));
  assert.equal(parseLevel(fs.readFileSync(target, "utf8")).level!.name, "Renamed");
});

test("the Library's root is kept in a file every EDGE tool shares, with its other fields", () => {
  const dir = scratch();
  const config = path.join(dir, "EDGE", "library.json");
  assert.equal(libraryConfigFile({ EDGE_LIBRARY_CONFIG: config }), config);
  assert.equal(libraryConfigFile({ APPDATA: "C:\\Roaming" }), path.join("C:\\Roaming", "EDGE", "library.json"));
  assert.equal(readLibraryRoot(config), undefined);
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ other: 1 }));
  const root = writeLibraryRoot(path.join(dir, "EDGE Library"), config);
  assert.equal(readLibraryRoot(config), root);
  assert.equal(JSON.parse(fs.readFileSync(config, "utf8")).other, 1);
  assert.ok(fs.existsSync(root));
});

test("Library folders are the modder's, and cannot leave the root", () => {
  assert.equal(safeFolder("Levels\\Vaults/"), "Levels/Vaults");
  assert.equal(safeFolder(undefined), "");
  assert.throws(() => safeFolder("../out"), /cannot go through/);
  assert.throws(() => safeFolder("a/b.asset"), /is a Library item/);
  assert.throws(() => safeFolder("bad:name"), /Not a folder name/);
});

test("Add to Library copies the level and its models; the same level again replaces its item", () => {
  const desk = scratch(), root = scratch();
  const item = deskLevelWithModel(desk, "Vault");
  const added = addToLibrary(root, "Levels/Vaults", { file: item.file, assetId: item.asset.id, name: "Vault" });
  assert.equal(added.replaced, false);
  assert.equal(added.item.rel, `Levels/Vaults/vault${ITEM_SUFFIX}`);
  assert.equal(added.item.place, "Levels/Vaults");
  assert.equal(added.item.asset.id, item.asset.id);
  assert.equal(added.item.asset.kind, "edgespace");
  assert.equal(added.item.asset.version, 1);
  assert.ok(fs.existsSync(path.join(modelsDir(added.item.file), "box.glb")));
  assert.deepEqual(libraryFolders(root), ["Levels", "Levels/Vaults"]);
  assert.deepEqual(libraryItems(root).map((i) => i.asset.name), ["Vault"]);
  assert.equal(itemById(root, item.asset.id)!.folder, added.item.folder);
  assert.equal(itemOfFile(root, added.item.file)!.asset.id, item.asset.id);
  assert.equal(itemOfFile(root, item.file), undefined);

  // Again without asking to replace: refused. With it: the same item, a version up.
  assert.throws(() => addToLibrary(root, "", { file: item.file, assetId: item.asset.id }), LibraryItemExists);
  fs.rmSync(modelsDir(item.file), { recursive: true });
  const again = addToLibrary(root, "Elsewhere", { file: item.file, assetId: item.asset.id, name: "Vault" }, { replace: true });
  assert.equal(again.replaced, true);
  assert.equal(again.item.folder, added.item.folder);
  assert.equal(again.item.asset.version, 2);
  assert.ok(!fs.existsSync(modelsDir(again.item.file)), "the models the level no longer has are gone from its item");

  // Another tool's item is passed over.
  fs.mkdirSync(path.join(root, "hack.quickhack.asset"), { recursive: true });
  fs.writeFileSync(path.join(root, "hack.quickhack.asset", "asset.json"), JSON.stringify({ format: 1, id: "x", kind: "quickhack", main: "a.json", version: 1 }));
  assert.equal(libraryItems(root).length, 1);
});

test("Copy to the Desk keeps the Library item's id, and asks before it replaces a Desk level", () => {
  const desk = scratch(), root = scratch(), otherDesk = scratch();
  const item = deskLevelWithModel(desk, "Vault");
  const lib = addToLibrary(root, "", { file: item.file, assetId: item.asset.id }).item;
  const copied = deskCopy(otherDesk, { file: lib.file, asset: lib.asset }, fileIdOf(lib.file));
  assert.equal(copied.item!.asset.id, lib.asset.id);
  assert.ok(fs.existsSync(path.join(modelsDir(copied.item!.file), "box.glb")));
  const second = deskCopy(otherDesk, { file: lib.file, asset: lib.asset }, fileIdOf(lib.file));
  assert.equal(second.item, undefined);
  assert.equal(second.exists!.folder, copied.item!.folder);
  assert.ok(deskCopy(otherDesk, { file: lib.file, asset: lib.asset }, fileIdOf(lib.file), { replace: true }).item);
});

test("a project is found by its .cpmodproj, from a file deep inside it", () => {
  const dir = project(scratch());
  const deep = path.join(dir, "source", "raw", "edgespace", "vault");
  fs.mkdirSync(deep, { recursive: true });
  assert.equal(findProject(path.join(deep, "vault.edgespace.json")), dir);
  assert.equal(findProject(dir), dir);
  assert.equal(projectName(dir), "MyMod");
  assert.equal(findProject(path.parse(dir).root), undefined);
});

test("Add to Project copies the level and its models into source/raw/edgespace, and replaces only when asked", () => {
  const desk = scratch(), dir = project(scratch());
  const item = deskLevelWithModel(desk, "Vault");
  assert.deepEqual(projectLevels(dir), []);
  const place = projectPlace(dir, item.file);
  assert.equal(rel(dir, place.file), "source/raw/edgespace/vault/vault.edgespace.json");
  assert.equal(place.replaces, false);
  const added = addToProject(dir, item.file);
  assert.deepEqual([added.added, added.replaces], [true, false]);
  const levels = projectLevels(dir);
  assert.deepEqual(levels.map((l) => [l.rel, l.level?.name, l.models.map((m) => path.basename(m))]), [["source/raw/edgespace/vault/vault.edgespace.json", "Vault", ["box.glb"]]]);
  // Nothing else was written: no game files, only the copy.
  assert.deepEqual(fs.readdirSync(path.join(dir, "source", "archive")), []);

  fs.writeFileSync(added.file, serialize({ ...levels[0].level!, name: "Changed in the project" }));
  assert.deepEqual(addToProject(dir, item.file), { file: added.file, added: false, replaces: true });
  assert.equal(readLevelFile(added.file).level!.name, "Changed in the project");
  assert.equal(addToProject(dir, item.file, { replace: true }).added, true);
  assert.equal(readLevelFile(added.file).level!.name, "Vault");
  // The project's own file added to its own project: nothing to do.
  assert.equal(addToProject(dir, added.file, { replace: true }).added, false);

  assert.deepEqual(projectLevelFolder(dir, added.file), { target: path.dirname(added.file), folder: true });
  const loose = path.join(dir, "source", "raw", "edgespace", "loose.edgespace.json");
  fs.writeFileSync(loose, "{");
  assert.deepEqual(projectLevelFolder(dir, loose), { target: loose, folder: false });
  const withLoose = projectLevels(dir);
  assert.equal(withLoose.length, 2);
  assert.match(withLoose.find((l) => l.file === loose)!.error!, /Not JSON/);
});

test("the came-from note records the Library item a project's level is, beside other tools' entries", () => {
  const desk = scratch(), root = scratch(), dir = project(scratch());
  const item = deskLevelWithModel(desk, "Vault");
  const lib = addToLibrary(root, "Levels", { file: item.file, assetId: item.asset.id }).item;
  const added = addToProject(dir, lib.file);
  fs.writeFileSync(path.join(dir, "source", "library.json"), JSON.stringify({ format: 1, items: [{ kind: "quickhack", path: "x", added: "then", by: "edgehack", files: ["a"] }] }));
  const entry = noteLevel(dir, added.file, lib, root);
  assert.deepEqual({ id: entry.id, kind: entry.kind, path: entry.path, version: entry.version, by: entry.by, files: entry.files }, {
    id: lib.asset.id, kind: "edgespace", path: `Levels/vault${ITEM_SUFFIX}`, version: 1, by: "edgespace", files: ["source/raw/edgespace/vault/vault.edgespace.json"],
  });
  noteLevel(dir, added.file, lib, root);
  assert.deepEqual(readNote(dir).items.map((i) => i.by), ["edgehack", "edgespace"]);
  assert.equal(noteOfLevel(dir, added.file)!.id, lib.asset.id);
  assert.equal(noteOfLevel(dir, path.join(dir, "other.edgespace.json")), undefined);
});

test("a link's target is named from the levels kept beside the level", () => {
  const dir = project(scratch());
  const desk = scratch();
  const a = addToProject(dir, newDeskLevel(desk, "Alpha").file).file;
  const b = addToProject(dir, newDeskLevel(desk, "Beta Vault").file).file;
  const known = levelsBeside(a);
  assert.deepEqual(known.map((k) => k.id).sort(), ["alpha", "beta_vault"]);
  const arrival = readLevelFile(b).level!.markers[0];
  assert.equal(linkTargetName({ level: "beta_vault", marker: arrival.id }, known), "Beta Vault: Arrival");
  assert.equal(linkTargetName({ level: "beta_vault", marker: "" }, known), "Beta Vault");
  assert.equal(linkTargetName({ level: "gone", marker: "mk_x" }, known), "gone: mk_x");
  assert.equal(linkTargetName({ level: "", marker: "" }, known), "no target");
  assert.equal(linkTargetName(undefined, known), "no target");
});
