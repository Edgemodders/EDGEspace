// What check-command.mjs does inside VS Code: bakes the scratch project's level by the command, with
// its question skipped as a script may, then once more with its editor open.
const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");

exports.run = async () => {
  const problems = [], did = [];
  const check = (ok, what) => (ok ? undefined : problems.push(what));
  const file = path.join(process.env.ES_PROJECT, "source", "raw", "edgespace", "ring", "ring.edgespace.json");
  const row = { kind: "projectLevel", entry: { file } };
  const at = (rel) => path.join(process.env.ES_PROJECT, ...rel.split("/"));
  const level = () => JSON.parse(fs.readFileSync(file, "utf8"));
  const bake = async (what) => {
    const started = Date.now(), record = await vscode.commands.executeCommand("edgespace.project.bake", row, true);
    did.push(`${what}: ${record ? `${record.files.length} files in ${((Date.now() - started) / 1000).toFixed(1)} s` : "nothing"}`);
    check(record && record.files.every((f) => fs.existsSync(at(f))), `${what}: not all of its files are there`);
    return record;
  };
  try {
    const ext = vscode.extensions.getExtension("edgemodders.edgespace");
    await ext.activate();
    // The project comes from REDcode, a moment after the start.
    await new Promise((r) => setTimeout(r, 1500));
    const first = await bake("the first bake");
    check(first?.files.some((f) => f.endsWith("/points_0.ent")), "the ring's points are not in it");
    check(JSON.stringify(level().spot) === JSON.stringify(first?.spot), "the spot is not in the level's file");

    // What to know, from the bake's record.
    const words = await vscode.commands.executeCommand("edgespace.project.whatToKnow", row);
    check(words?.some((w) => /object has .+ points/.test(w)) && words.some((w) => /ArchiveXL/.test(w)), `what to know is ${JSON.stringify(words)}`);
    did.push(`what to know: ${words?.length} lines`);

    // With the editor open and a change not saved: the bake saves it, and its spot is written through the document.
    await vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(file), "edgespace.editor");
    const doc = vscode.workspace.textDocuments.find((d) => d.uri.fsPath.toLowerCase() === file.toLowerCase());
    check(doc, "the level's editor did not open");
    const edit = new vscode.WorkspaceEdit();
    const { spot, ...rest } = level();
    edit.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), JSON.stringify({ ...rest, sun: { shown: false } }, null, 2));
    await vscode.workspace.applyEdit(edit);
    check(doc.isDirty, "the change was saved before the bake");
    const second = await bake("again, with its editor open and the sun switched off");
    check(!doc.isDirty && level().sun.shown === false, "the change is not in the saved level");
    check(JSON.stringify(level().spot) === JSON.stringify(spot) && JSON.stringify(second?.spot) === JSON.stringify(spot), "the level moved");
    check(!fs.existsSync(at("source/archive/mod/edgespace/ring/sun.mesh")), "the sun's file is still there");

    // The ring's model placed twice more from one view: beside each other, not on each other.
    const model = level().objects[0].model, was = level().objects.length;
    for (let i = 0; i < 2; i++) await vscode.commands.executeCommand("edgespace.models.place", { kind: "modelFile", model });
    const placed = JSON.parse(doc.getText()).objects.slice(was).map((o) => o.position);
    check(placed.length === 2 && Math.hypot(placed[0][0] - placed[1][0], placed[0][1] - placed[1][1]) > 1, `two models placed from one view stand at ${JSON.stringify(placed)}`);
    did.push(`two models placed from one view: at ${placed.map((p) => p.join(", ")).join(" and ")}`);
    await doc.save();

    // A second level with the same id is refused.
    const twin = path.join(path.dirname(path.dirname(file)), "twin", "twin.edgespace.json");
    fs.mkdirSync(path.dirname(twin));
    fs.copyFileSync(file, twin);
    const refused = await vscode.commands.executeCommand("edgespace.project.bake", row, true);
    check(refused === undefined, "a level whose id another has was baked");
    did.push("a level whose id another has: refused");
  } catch (e) {
    problems.push(String(e?.stack ?? e));
  }
  fs.writeFileSync(process.env.ES_RESULT, JSON.stringify({ problems, did }));
};
