// The Properties view's page: the sheet of the selected part. A field is sent as a patch when it
// is left or Enter is pressed (a colour as it is picked), so one change is one step of undo.
// Ported from EDGEmap's props.ts.
import {
  BOUNDARY_KINDS, Boundary, Ground, LevelFile, LevelObject, MARKER_KINDS, MARKER_NAMES, MOTION_DEFAULTS, MOTION_KINDS, Marker, MotionKind, OBJECT_SHOWS, Selection,
  Sky, Sun, Zip, isLastArrival, zipLength,
} from "../model";
import { CHUNK_POINTS, MOST_OBJECT_POINTS, WARN_CHUNKS, countText, distanceText } from "../points";
import { PROPS_CSS } from "./style";
import { BUTTONS_CSS, wireButtons } from "./buttons";

declare function acquireVsCodeApi(): { postMessage(m: unknown): void };
const vscode = acquireVsCodeApi();
const send = (m: unknown) => vscode.postMessage(m);

interface Known {
  id: string;
  name: string;
  markers: { id: string; name: string; kind: string }[];
}

interface Show {
  selection: Selection | null;
  item: unknown;
  level: LevelFile | null;
  error: string | null;
  counts: { total: number; chunks: number; objects: Record<string, { count: number; capped: boolean }> };
  models: string[];
  known: Known[];
}

const style = document.createElement("style");
style.textContent = PROPS_CSS + BUTTONS_CSS;
wireButtons();
document.head.appendChild(style);
const root = document.createElement("div");
document.body.appendChild(root);

let shownKey = "";
let state: Show | undefined;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { class: cls, ...rest } = props;
  if (cls) e.className = cls;
  Object.assign(e, rest);
  for (const c of children) e.append(c);
  return e;
}

function patch(change: Record<string, unknown>): void {
  if (state?.selection) send({ type: "patch", selection: { kind: state.selection.kind, id: state.selection.id }, patch: change });
}

const hint = (text: string): HTMLElement => el("div", { class: "hint" }, text);
const fact = (label: string, text: string): HTMLElement => el("div", {}, el("label", {}, label), el("div", { class: "fact" }, text));

function text(label: string, field: string, value: string, opts: { area?: boolean; hint?: string; list?: string[] } = {}): HTMLElement {
  const input = opts.area ? el("textarea", { value }) : el("input", { type: "text", value });
  input.dataset.field = field;
  input.addEventListener("change", () => patch({ [field]: input.value }));
  if (!opts.area) input.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") input.blur(); });
  const extra: HTMLElement[] = [];
  if (opts.list && !opts.area) {
    const id = `list-${field.replace(/\W/g, "-")}`;
    const list = el("datalist", { id });
    for (const v of opts.list) list.append(el("option", { value: v }));
    (input as HTMLInputElement).setAttribute("list", id);
    extra.push(list);
  }
  return el("div", {}, el("label", {}, label), input, ...extra, ...(opts.hint ? [hint(opts.hint)] : []));
}

function numbers(label: string, field: string, values: number[], names: string[], note?: string): HTMLElement {
  const row = el("div", { class: "row" });
  const inputs: HTMLInputElement[] = [];
  values.forEach((v, i) => {
    const input = el("input", { type: "number", value: String(v), step: "any" });
    input.dataset.field = `${field}.${i}`;
    input.addEventListener("change", () => {
      const next = inputs.map((x) => Number(x.value));
      if (inputs.every((x) => x.value.trim() !== "") && next.every((n) => Number.isFinite(n))) patch({ [field]: values.length === 1 ? next[0] : next });
    });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
    inputs.push(input);
    row.append(el("div", { class: "axis" }, ...(names[i] ? [el("span", {}, names[i])] : []), input));
  });
  return el("div", {}, el("label", {}, label), row, ...(note ? [hint(note)] : []));
}

const number = (label: string, field: string, value: number, note?: string): HTMLElement => numbers(label, field, [value], [""], note);

function color(label: string, field: string, value: string): HTMLElement {
  const input = el("input", { type: "color", value });
  input.dataset.field = field;
  input.addEventListener("change", () => patch({ [field]: input.value }));
  return el("div", {}, el("label", {}, label), el("div", { class: "row" }, input, el("span", { class: "hint" }, value)));
}

function choice(label: string, field: string, value: string, options: [string, string][], onChange?: (v: string) => void): HTMLElement {
  const select = el("select");
  select.dataset.field = field;
  for (const [v, name] of options) select.append(el("option", { value: v, selected: v === value }, name));
  select.addEventListener("change", () => (onChange ? onChange(select.value) : patch({ [field]: select.value })));
  return el("div", {}, el("label", {}, label), select);
}

function check(label: string, field: string, value: boolean, note?: string, onChange?: (v: boolean) => void): HTMLElement {
  const box = el("input", { type: "checkbox", checked: value });
  box.dataset.field = field;
  box.addEventListener("change", () => (onChange ? onChange(box.checked) : patch({ [field]: box.checked })));
  return el("div", {}, el("div", { class: "checks" }, el("label", {}, box, label)), ...(note ? [hint(note)] : []));
}

function removeButton(label: string): HTMLElement {
  const b = el("button", { class: "danger" }, label);
  const sel = state!.selection!;
  b.addEventListener("click", () => send({ type: "command", command: "edgespace.remove", args: [{ kind: sel.kind, id: sel.id }] }));
  return b;
}

const title = (s: string): string => s[0].toUpperCase() + s.slice(1);

function levelSheet(level: LevelFile, s: Show): HTMLElement[] {
  const { total, chunks } = s.counts;
  return [
    el("h2", {}, "Level"),
    text("Name", "name", level.name),
    text("Id", "id", level.id, { hint: "Doors, links and quests name the level by it: lowercase letters, digits and _. Change it only before anything names it." }),
    text("Notes", "notes", level.notes, { area: true }),
    el("h3", {}, "Look"),
    color("Tint", "look.tint", level.look.tint),
    number("Point size, metres", "look.pointSize", level.look.pointSize),
    number("Points per square metre", "look.density", level.look.density, "The level's default; an object may have its own."),
    el("h3", {}, "Points"),
    el("div", { class: "fact" }, countText(total, chunks)),
    hint(`The game keeps points in chunks of ${CHUNK_POINTS.toLocaleString("en-US")}. ${chunks > WARN_CHUNKS ? `This level is past ${WARN_CHUNKS} chunks.` : "Counted by the editor from the models it has drawn."}`),
    hint(`${level.objects.length} object(s), ${level.markers.length} marker(s), ${level.zips.length} zip line(s).`),
  ];
}

function groundSheet(g: Ground): HTMLElement[] {
  return [
    el("h2", {}, "Ground"),
    numbers("Size, metres", "size", g.size, ["X", "Y"], "From 10 to 16000 a side, centred on the level's origin. Always walkable."),
    choice("Shown as", "show", g.show, [["points", "A grid of glowing lines"], ["none", "Not shown"]]),
    number("Grid lines every, metres", "spacing", g.spacing, "Minimal by intent: the level's points are spent on its structures."),
    color("Colour", "color", g.color),
  ];
}

function boundarySheet(b: Boundary): HTMLElement[] {
  return [
    el("h2", {}, "Boundary"),
    choice("At the ground's edges", "kind", b.kind, BOUNDARY_KINDS.map((k) => [k, k === "blackwall" ? "Blackwall" : "Nothing"])),
    hint("The Blackwall is a tall red wall along all four edges of the ground. It stops V."),
    ...(b.kind === "blackwall" ? [choice("Its look", "style", b.style, [["columns", "Columns of uneven height"], ["dots", "Rows of dots"], ["glyphs", "Columns of glyphs that scramble"]])] : []),
  ];
}

function skySheet(sky: Sky): HTMLElement[] {
  return [
    el("h2", {}, "Sky"),
    color("Top", "top", sky.top),
    color("Horizon", "horizon", sky.horizon),
    text("Picture", "image", sky.image ?? "", { hint: "Optional: a picture that wraps the whole sky (equirectangular), as a path from the level's file. Empty for the two colours." }),
    number("Dome radius, metres", "radius", sky.radius, "The dome's size in the game. The editor draws the sky round the camera, so it never cuts the level off."),
  ];
}

function sunSheet(sun: Sun): HTMLElement[] {
  return [
    el("h2", {}, "Sun"),
    check("Shown", "shown", sun.shown),
    number("Bearing, degrees", "azimuth", sun.azimuth, "A compass bearing: 0 is +Y, 90 is +X."),
    number("Height, degrees", "elevation", sun.elevation, "Above the horizon, from -90 to 90."),
    number("Size, degrees across", "size", sun.size),
    color("Colour", "color", sun.color),
    number("Strength", "strength", sun.strength),
  ];
}

function objectSheet(o: LevelObject, s: Show): HTMLElement[] {
  const models = [...new Set([...(o.model ? [o.model] : []), ...s.models])];
  const points = s.counts.objects[o.id];
  const shows = o.show !== "solid";
  const density = el("input", { type: "number", value: o.density === undefined ? "" : String(o.density), step: "any", placeholder: `${s.level?.look.density ?? ""} (the level's)` });
  density.dataset.field = "density";
  density.addEventListener("change", () => {
    const v = density.value.trim();
    if (v === "") patch({ density: null });
    else if (Number.isFinite(Number(v))) patch({ density: Number(v) });
  });
  density.addEventListener("keydown", (e) => { if (e.key === "Enter") density.blur(); });
  const ownColor = el("input", { type: "checkbox", checked: o.color !== undefined });
  ownColor.dataset.field = "ownColor";
  ownColor.addEventListener("change", () => patch({ color: ownColor.checked ? s.level?.look.tint ?? "#19f3ff" : null }));
  const colorInput = el("input", { type: "color", value: o.color ?? s.level?.look.tint ?? "#19f3ff", disabled: o.color === undefined });
  colorInput.dataset.field = "color";
  colorInput.addEventListener("change", () => patch({ color: colorInput.value }));
  const motion: HTMLElement[] = [
    choice("Motion", "motion.kind", o.motion?.kind ?? "", [["", "None"], ...MOTION_KINDS.map((k): [string, string] => [k, title(k)])], (v) =>
      patch({ motion: v ? { ...MOTION_DEFAULTS[v as MotionKind] } : null }),
    ),
  ];
  if (o.motion) {
    const kind = o.motion.kind;
    motion.push(number(kind === "spin" ? "Speed, degrees a second" : "Speed, times a second", "motion.speed", o.motion.speed));
    if (kind !== "spin") motion.push(number(kind === "bob" ? "Amount, metres" : "Amount, as a share of its size", "motion.amount", o.motion.amount));
  }
  return [
    el("h2", {}, "Object"),
    text("Name", "name", o.name),
    choice("Model", "model", o.model, [["", "None"], ...models.map((m): [string, string] => [m, m.replace(/^models\//, "")])]),
    numbers("Position", "position", o.position, ["X", "Y", "Z"]),
    number("Turned, degrees", "yaw", o.yaw),
    number("Scale", "scale", o.scale),
    choice("Shown as", "show", o.show, OBJECT_SHOWS.map((k) => [k, k === "both" ? "Points and solid" : title(k)])),
    el("div", {}, el("label", {}, "Points per square metre"), density),
    el("div", {}, el("label", {}, "Point colour"), el("div", { class: "checks" }, el("label", {}, ownColor, "Its own colour, where the model gives none")), el("div", { class: "row" }, colorInput)),
    fact(
      "Points",
      !shows ? "None: shown as a solid."
        : points ? `${countText(points.count)}${points.capped ? `. Held to the most one object gets (${MOST_OBJECT_POINTS.toLocaleString("en-US")}): lower its density to thin it evenly.` : ""}`
        : "Not counted yet.",
    ),
    check("Walkable", "walkable", o.walkable, "Gets colliders in the game, so V can stand on it."),
    ...motion,
    hint(`Id: ${o.id}`),
    removeButton("Remove the object"),
  ];
}

function markerSheet(m: Marker, s: Show): HTMLElement[] {
  const last = !!s.level && isLastArrival(s.level, m.id);
  const out: HTMLElement[] = [
    el("h2", {}, "Marker"),
    text("Name", "name", m.name),
    choice("Kind", "kind", m.kind, MARKER_KINDS.map((k) => [k, MARKER_NAMES[k]])),
    ...(last ? [hint("The level's only arrival: it stays an arrival, and cannot be removed, until there is another.")] : []),
    numbers("Position", "position", m.position, ["X", "Y", "Z"]),
    number("Facing, degrees", "yaw", m.yaw, "0 faces +Y."),
  ];
  if (m.kind === "link") {
    const target = s.known.find((k) => k.id === m.to?.level);
    const arrivals = (target?.markers ?? []).filter((x) => x.kind === "arrival");
    out.push(
      el("h3", {}, "Leads to"),
      text("Level id", "to.level", m.to?.level ?? "", { list: s.known.map((k) => k.id), hint: target ? `${target.name}.` : m.to?.level ? "No level with this id is kept beside this one or on the Desk." : "The id of the level it takes V to." }),
      text("Arrival id", "to.marker", m.to?.marker ?? "", {
        list: arrivals.map((a) => a.id),
        hint: arrivals.length ? `That level's arrivals: ${arrivals.map((a) => `${a.name || "Arrival"} (${a.id})`).join(", ")}.` : "The id of an arrival in that level.",
      }),
    );
  }
  out.push(hint(`Id: ${m.id}`));
  if (!last) out.push(removeButton("Remove the marker"));
  return out;
}

function zipSheet(z: Zip): HTMLElement[] {
  const length = zipLength(z);
  return [
    el("h2", {}, "Zip line"),
    text("Name", "name", z.name),
    numbers("From", "from", z.from, ["X", "Y", "Z"]),
    numbers("To", "to", z.to, ["X", "Y", "Z"]),
    number("Speed, metres a second", "speed", z.speed),
    check("Two way", "twoWay", z.twoWay, "V may ride it from either end."),
    fact("Length", `${distanceText(length)}${z.speed > 0 ? `, a ride of ${Math.max(1, Math.round(length / z.speed))} s` : ""}`),
    hint(`Id: ${z.id}`),
    removeButton("Remove the zip line"),
  ];
}

function render(s: Show): void {
  state = s;
  // The same item again (a change of ours came back): keep the field being typed in.
  const key = s.selection ? `${s.selection.kind}:${s.selection.id}` : "";
  const active = document.activeElement as HTMLElement | null;
  const field = key === shownKey ? active?.dataset?.field : undefined;
  shownKey = key;
  root.replaceChildren();
  if (s.error) root.append(el("div", { class: "hint bad" }, `The level's file has a fault: ${s.error}`));
  if (!s.level || !s.selection) {
    root.append(hint("Open a level to see its properties here."));
    return;
  }
  if (!s.item) {
    root.append(hint("Nothing selected."));
    return;
  }
  let nodes: HTMLElement[];
  switch (s.selection.kind) {
    case "level": nodes = levelSheet(s.item as LevelFile, s); break;
    case "ground": nodes = groundSheet(s.item as Ground); break;
    case "boundary": nodes = boundarySheet(s.item as Boundary); break;
    case "sky": nodes = skySheet(s.item as Sky); break;
    case "sun": nodes = sunSheet(s.item as Sun); break;
    case "object": nodes = objectSheet(s.item as LevelObject, s); break;
    case "marker": nodes = markerSheet(s.item as Marker, s); break;
    case "zip": nodes = zipSheet(s.item as Zip); break;
  }
  root.append(...nodes);
  if (field) (root.querySelector(`[data-field="${field}"]`) as HTMLElement | null)?.focus();
}

window.addEventListener("message", (e) => {
  if (e.data?.type === "show") render(e.data as Show);
});
send({ type: "ready" });
