// One open level: its document, what is selected, and the files it draws. The hub knows which
// level is in front, so the side bar's views show that one. Ported from EDGEmap's session.ts.
import * as vscode from "vscode";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  LevelFile, MarkerKind, Selection, Vec3, addMarker, addObject, addZip, duplicateItem, faultInWords, findItem, levelProblems, newLevel, parseLevel, patchItem, removeItem,
  serialize, withinReach,
} from "./model";
import { forgetView, rememberView, viewOf } from "./viewState";
import { KnownLevel, keepModel, levelsBeside, linkTargetName } from "./levelFiles";
import { deskItems } from "./desk";
import { readGlb } from "./glb";
import { STAND_IN, freePlace, modelBox, objectBox, type Box } from "./placing";

/** Each level's view in the editor, kept on this PC (viewState.ts). Never in the level file. */
const VIEWS_KEY = "edgespace.views";
const PICTURE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
/** The largest sky picture the editor draws, bytes. */
const MOST_PICTURE = 24 * 1024 * 1024;

/** How many points the page drew for the level: the total, and each object's. */
export interface Counts {
  total: number;
  /** The game's chunks they fill. */
  chunks: number;
  objects: Record<string, { count: number; capped: boolean }>;
}

export class Hub {
  private readonly changed = new vscode.EventEmitter<void>();
  /** Fires when the level in front, its content or its selection changes. */
  readonly onChange = this.changed.event;
  readonly sessions = new Set<LevelSession>();
  active: LevelSession | undefined;

  constructor(readonly context: vscode.ExtensionContext) {}

  fire(): void {
    void vscode.commands.executeCommand("setContext", "edgespace.hasLevel", !!this.active);
    this.changed.fire();
  }

  /** Drops the view kept for a level file: a new level written over an old file starts in the default view. */
  async forgetView(file: string): Promise<void> {
    await this.context.globalState.update(VIEWS_KEY, forgetView(this.context.globalState.get(VIEWS_KEY), file));
  }

  setActive(session: LevelSession | undefined): void {
    if (this.active === session) return;
    this.active = session;
    this.fire();
  }
}

export class LevelSession {
  level: LevelFile = newLevel();
  error: string | undefined;
  selection: Selection | undefined;
  /** Where the middle of the editor's view meets the ground, and the way the camera faces along it. */
  centre: Vec3 = [0, 0, 0];
  ahead: [number, number] = [0, 1];
  counts: Counts = { total: 0, chunks: 0, objects: {} };
  private ready = false;
  private readonly sentModels = new Map<string, string>();
  /** Each model file's box, read when a model is placed, and again when the file changes. */
  private readonly boxes = new Map<string, { stamp: string; box: Box }>();
  private skyPicture: { stamp: string; url: string } | undefined;
  private knownAt = 0;
  private knownLevels: KnownLevel[] = [];

  constructor(readonly hub: Hub, readonly document: vscode.TextDocument, readonly panel: vscode.WebviewPanel) {
    this.read();
  }

  // ---- the document

  private read(): void {
    const { level, error } = parseLevel(this.document.getText());
    if (level) this.level = level;
    this.error = error;
    const s = this.selection;
    if (s && (s.kind === "object" || s.kind === "marker" || s.kind === "zip") && !findItem(this.level, s)) this.selection = undefined;
  }

  /** The document changed (an edit of ours, an undo, typing in the text editor). */
  documentChanged(): void {
    this.read();
    this.postDoc();
    this.hub.fire();
  }

  /** Changes the level through its document, so undo, redo and save are VS Code's own. */
  async update(change: (level: LevelFile) => LevelFile): Promise<boolean> {
    if (this.error) {
      void vscode.window.showWarningMessage(`EDGEspace cannot change this level until its file is fixed: ${this.error}`);
      return false;
    }
    const next = change(this.level);
    if (next === this.level) return true;
    const text = serialize(next);
    const check = parseLevel(text);
    if (check.error) {
      // Short: a notice shows one line, about 65 letters, and the limits are at its end.
      void vscode.window.showWarningMessage(`Not changed: ${faultInWords(check.error)}.`);
      // The page and the form show the level as it still is.
      this.postDoc();
      this.hub.fire();
      return false;
    }
    const edit = new vscode.WorkspaceEdit();
    const whole = new vscode.Range(0, 0, this.document.lineCount, 0);
    edit.replace(this.document.uri, whole, text);
    return vscode.workspace.applyEdit(edit);
  }

  // ---- files beside the level

  /** The level's file; none for a level not saved yet. */
  get file(): string | undefined {
    return this.document.uri.scheme === "file" ? this.document.uri.fsPath : undefined;
  }

  /** The folder paths in the level are relative to; none for a level not saved yet. */
  get folder(): string | undefined {
    return this.file ? path.dirname(this.file) : undefined;
  }

  resolve(file: string): string {
    return path.isAbsolute(file) || !this.folder ? file : path.join(this.folder, file);
  }

  /** A model file made the level's own: copied into its models folder when it is elsewhere. Its path as the level writes it. */
  storedModel(full: string): string {
    if (!this.file) throw new Error("Save the level first: its models are kept in a folder beside its file.");
    return keepModel(this.file, full);
  }

  /** The sky's picture as a data URL, when the level names one that can be read. */
  private skyUrl(): string | undefined {
    const file = this.level.sky.image;
    if (!file) return undefined;
    const full = this.resolve(file);
    try {
      const st = fs.statSync(full);
      const stamp = `${full}|${st.mtimeMs}|${st.size}`;
      if (this.skyPicture?.stamp === stamp) return this.skyPicture.url;
      const type = PICTURE_TYPES[path.extname(full).toLowerCase()];
      if (!type || st.size > MOST_PICTURE) return undefined;
      const url = `data:${type};base64,${fs.readFileSync(full).toString("base64")}`;
      this.skyPicture = { stamp, url };
      return url;
    } catch {
      return undefined;
    }
  }

  /** The levels a link may lead to: those kept beside this one, and the Desk's. Read again after a few seconds. */
  known(): KnownLevel[] {
    if (Date.now() - this.knownAt < 4000) return this.knownLevels;
    const out = new Map<string, KnownLevel>();
    const add = (k: KnownLevel) => {
      const key = path.resolve(k.file).toLowerCase();
      if (!out.has(key)) out.set(key, k);
    };
    try {
      if (this.file) levelsBeside(this.file).forEach(add);
      for (const item of deskItems()) {
        if (item.level) add({ id: item.level.id, name: item.level.name, file: item.file, markers: item.level.markers.map((m) => ({ id: m.id, name: m.name, kind: m.kind })) });
      }
    } catch {
      // a folder that cannot be read names no levels
    }
    this.knownLevels = [...out.values()];
    this.knownAt = Date.now();
    return this.knownLevels;
  }

  /** Each link's target in words, by the marker's id. */
  linkNames(): Record<string, string> {
    const links = this.level.markers.filter((m) => m.kind === "link");
    if (!links.length) return {};
    const known = this.known();
    // The level in front as it is now, saved or not.
    const own: KnownLevel = { id: this.level.id, name: this.level.name, file: this.file ?? "", markers: this.level.markers };
    const all = [own, ...known.filter((k) => k.id !== own.id)];
    return Object.fromEntries(links.map((m) => [m.id, linkTargetName(m.to, all)]));
  }

  // ---- the editor's page

  post(message: unknown): void {
    if (this.ready) void this.panel.webview.postMessage(message);
  }

  pageReady(): void {
    this.ready = true;
    this.sentModels.clear();
    // The view this level was last left in, before the level itself: the page takes it only when
    // it has none of its own (a tab that was only hidden keeps its own).
    const view = this.file ? viewOf(this.hub.context.globalState.get(VIEWS_KEY), this.file) : undefined;
    if (view) this.post({ type: "view", view });
    this.postDoc();
  }

  postDoc(): void {
    this.post({
      type: "doc",
      level: this.level,
      error: this.error ?? null,
      problems: this.error ? [] : levelProblems(this.level),
      linkNames: this.linkNames(),
      skyImage: this.skyUrl() ?? null,
      skyImageMissing: !!this.level.sky.image && !this.skyUrl(),
    });
    this.postState();
    this.sendModels();
  }

  postState(): void {
    this.post({ type: "state", selection: this.selection ?? null });
  }

  /** Each model file the level names goes to the page once, and again when the file changes. */
  private sendModels(): void {
    const wanted = new Set(this.level.objects.map((o) => o.model).filter(Boolean));
    for (const key of [...this.sentModels.keys()]) if (!wanted.has(key)) this.sentModels.delete(key);
    for (const key of wanted) {
      const full = this.resolve(key);
      let stamp: string;
      try {
        const st = fs.statSync(full);
        stamp = `${full}|${st.mtimeMs}|${st.size}`;
      } catch {
        stamp = `${full}|missing`;
      }
      if (this.sentModels.get(key) === stamp) continue;
      this.sentModels.set(key, stamp);
      if (stamp.endsWith("|missing")) {
        this.post({ type: "modelError", key, message: `File not found: ${key}` });
        continue;
      }
      fs.readFile(full, (err, data) => {
        if (this.sentModels.get(key) !== stamp) return;
        if (err) this.post({ type: "modelError", key, message: err.message });
        else this.post({ type: "model", key, stamp, name: path.basename(full), data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) });
      });
    }
  }

  // ---- selection

  select(selection: Selection | undefined, opts: { focus?: boolean } = {}): void {
    this.selection = selection;
    this.postState();
    if (selection && opts.focus) this.post({ type: "focus", selection });
    this.hub.fire();
  }

  // ---- adding

  private boxOf(model: string): Box {
    if (!model) return STAND_IN;
    try {
      const full = this.resolve(model), st = fs.statSync(full), stamp = `${full}|${st.mtimeMs}|${st.size}`;
      const known = this.boxes.get(model);
      if (known?.stamp === stamp) return known.box;
      const box = modelBox(readGlb(new Uint8Array(fs.readFileSync(full))));
      this.boxes.set(model, { stamp, box });
      return box;
    } catch {
      // A file that is missing or cannot be read: the page draws a stand-in for it, and says why.
      return STAND_IN;
    }
  }

  /** A new object for a model of the level's, at the middle of the view, on the ground, beside whatever stands there. */
  async placeModel(model: string): Promise<string | undefined> {
    let id = "";
    const ok = await this.update((level) => {
      const others = level.objects.map((o) => objectBox(this.boxOf(o.model), o));
      const r = addObject(level, model, freePlace(this.boxOf(model), [this.centre[0], this.centre[1], 0], others, this.ahead));
      id = r.id;
      return r.level;
    });
    if (!ok || !id) return undefined;
    this.select({ kind: "object", id });
    // The page looks at it when it is too small to make out. It may not have read the model yet, so it gets its box.
    const placed = this.level.objects.find((o) => o.id === id);
    if (placed) this.post({ type: "added", box: objectBox(this.boxOf(placed.model), placed) });
    return id;
  }

  async placeMarker(kind: MarkerKind): Promise<string | undefined> {
    let id = "";
    const ok = await this.update((level) => {
      const r = addMarker(level, kind, [this.centre[0], this.centre[1], 0]);
      id = r.id;
      return r.level;
    });
    if (!ok || !id) return undefined;
    this.select({ kind: "marker", id });
    return id;
  }

  /** A new zip line from the middle of the view to 200 m ahead, both ends 2 m over the ground. */
  async placeZip(): Promise<string | undefined> {
    let id = "";
    const from: Vec3 = [this.centre[0], this.centre[1], 2];
    const to = withinReach([from[0] + this.ahead[0] * 200, from[1] + this.ahead[1] * 200, 2]);
    const ok = await this.update((level) => {
      const r = addZip(level, from, to);
      id = r.id;
      return r.level;
    });
    if (!ok || !id) return undefined;
    this.select({ kind: "zip", id });
    return id;
  }

  async duplicate(sel: Selection): Promise<void> {
    let id: string | undefined;
    const ok = await this.update((level) => {
      const r = duplicateItem(level, sel);
      id = r.id;
      return r.level;
    });
    if (ok && id) this.select({ kind: sel.kind, id });
  }

  async remove(sel: Selection): Promise<void> {
    const before = this.level;
    await this.update((level) => removeItem(level, sel));
    if (this.level === before && sel.kind === "marker" && findItem(before, sel)) {
      void vscode.window.showInformationMessage("A level keeps at least one arrival. Add another one first.");
    }
  }

  /** A message from the editor's page. */
  async onMessage(msg: { type: string; [k: string]: unknown }): Promise<void> {
    switch (msg.type) {
      case "ready":
        this.pageReady();
        break;
      case "select":
        this.select((msg.selection as Selection | null) ?? undefined);
        break;
      case "patch":
        await this.update((level) => patchItem(level, msg.selection as Selection, msg.patch as Record<string, unknown>));
        break;
      case "remove":
        await this.remove(msg.selection as Selection);
        break;
      case "duplicate":
        await this.duplicate(msg.selection as Selection);
        break;
      case "addMarker":
        await this.placeMarker(msg.kind as MarkerKind);
        break;
      case "view": {
        if (Array.isArray(msg.centre)) this.centre = msg.centre as Vec3;
        if (Array.isArray(msg.ahead)) this.ahead = msg.ahead as [number, number];
        const state = this.hub.context.globalState;
        if (this.file && msg.view) await state.update(VIEWS_KEY, rememberView(state.get(VIEWS_KEY), this.file, msg.view));
        break;
      }
      case "counts":
        this.counts = msg.counts as Counts;
        this.hub.fire();
        break;
      case "command":
        await vscode.commands.executeCommand(String(msg.command));
        break;
    }
  }
}
