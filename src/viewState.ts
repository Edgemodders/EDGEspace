// The editor's view of each level (where the camera is and what it looks at), kept on this PC
// between openings. It is not part of the level: the level file never holds it, so opening a level
// and looking round changes nothing a modder would save or commit. No VS Code here, for tests.

/** The camera in the level editor: where it is, and the point it looks at and turns round. Metres. */
export interface LevelView {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
}

/** How many levels' views are kept; the one looked at longest ago goes first. */
export const MOST_VIEWS = 50;
/** The nearest and the farthest the camera may be from what it looks at, metres. */
export const NEAREST = 0.5;
export const FARTHEST = 60000;

const FIELDS = ["px", "py", "pz", "tx", "ty", "tz"] as const;
const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** A view read from storage or from the page: undefined unless every number is one, limits applied. */
export function cleanView(value: unknown): LevelView | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const out = {} as LevelView;
  for (const f of FIELDS) {
    const x = v[f];
    if (typeof x !== "number" || !Number.isFinite(x)) return undefined;
    out[f] = within(x, -1e5, 1e5);
  }
  // The camera is held to the editor's zoom limits, along its own line of sight.
  const dx = out.px - out.tx, dy = out.py - out.ty, dz = out.pz - out.tz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-9) return { ...out, pz: out.tz + NEAREST };
  const held = within(dist, NEAREST, FARTHEST);
  if (held !== dist) {
    const k = held / dist;
    out.px = out.tx + dx * k;
    out.py = out.ty + dy * k;
    out.pz = out.tz + dz * k;
  }
  return out;
}

/** The key a level file's view is kept under: its path, whatever the case of its letters. */
export function viewKey(file: string): string {
  return file.replace(/\\/g, "/").toLowerCase();
}

/** Every kept view that still reads as one, oldest first. */
export function readViews(store: unknown): Record<string, LevelView> {
  const out: Record<string, LevelView> = {};
  if (!store || typeof store !== "object" || Array.isArray(store)) return out;
  for (const [key, value] of Object.entries(store as Record<string, unknown>)) {
    const view = cleanView(value);
    if (view) out[key] = view;
  }
  return out;
}

/** The view kept for a level file, if any. */
export function viewOf(store: unknown, file: string): LevelView | undefined {
  return readViews(store)[viewKey(file)];
}

/** The store with this level's view put last (the newest), and the oldest dropped past `most`. */
export function rememberView(store: unknown, file: string, view: unknown, most = MOST_VIEWS): Record<string, LevelView> {
  const views = readViews(store);
  const clean = cleanView(view);
  if (!clean) return views;
  const key = viewKey(file);
  delete views[key];
  views[key] = clean;
  const keys = Object.keys(views);
  for (const old of keys.slice(0, Math.max(0, keys.length - most))) delete views[old];
  return views;
}

/** The store without this level's view: a new level written over an old file starts in the default view. */
export function forgetView(store: unknown, file: string): Record<string, LevelView> {
  const views = readViews(store);
  delete views[viewKey(file)];
  return views;
}
