// A made-up game behind the `rednode` package, for the app pack's tests: V has a place, the world has
// solid ground where a test says so, and time runs at once. esbuild.mjs puts it in rednode's place.
export interface Point {
  x: number;
  y: number;
  z: number;
}
interface Node {
  type: string;
  props: Record<string, unknown>;
  click?: () => unknown;
  children: Node[];
  set(props: Record<string, unknown>): void;
}
const node = (type: string, props: Record<string, unknown>, click?: () => unknown, children: Node[] = []): Node => {
  const self: Node = { type, props, click, children, set: (next) => void Object.assign(self.props, next) };
  return self;
};

/** What a test sets and reads. */
export const fake = {
  appsDirs: [] as string[],
  dataDir: "",
  v: { x: 0, y: 0, z: 0, yaw: 0 },
  state: { world: true, photoMode: false, scene: false },
  inVehicle: false,
  /** Whether the world has ground at a place; the spawned floors are not in it. */
  ground: (_p: Point): boolean => false,
  /** The templates the running game has. */
  templates: new Set<string>(),
  spawned: new Map<number, { template: string; position: Point; alwaysSpawned?: boolean }>(),
  black: 0,
  /** The names on the game's list of reasons not to save. */
  locks: [] as string[],
  /** What happened, in order. */
  log: [] as string[],
  window: { title: "", children: [] as Node[] },
};
let ids = 0;

export const game = {
  instance: {},
  state: async () => ({ ...fake.state }),
  player: {
    teleport: async (to: Point & { yaw?: number }) => {
      fake.log.push(`teleport ${[to.x, to.y, to.z].map((n) => n.toFixed(1)).join(" ")}${fake.black === 1 ? " in the black" : ""}`);
      fake.v = { ...to, yaw: to.yaw ?? 0 };
    },
  },
};
export const api = {
  GetPlayer: async () => {
    if (!fake.state.world) return null;
    const a = ((fake.v.yaw + 90) * Math.PI) / 180;
    return { GetWorldPosition: async () => ({ X: fake.v.x, Y: fake.v.y, Z: fake.v.z }), GetWorldForward: async () => ({ X: Math.cos(a), Y: Math.sin(a), Z: 0 }) };
  },
  $out: { $out: true },
  SaveLocksManager: {
    RequestSaveLockAdd: async (_game: object, reason: string) => void fake.locks.push(reason),
    RequestSaveLockRemove: async (_game: object, reason: string) => void (fake.locks = fake.locks.filter((l) => l !== reason)),
  },
  GameInstance: { IsSavingLocked: async () => ({ result: fake.locks.length > 0, out: { locks: fake.locks.map((reason) => ({ reason })) } }) },
  $static: async (type: string, name: string) => {
    if (type !== "VehicleComponent" || !name.startsWith("IsMountedToVehicle")) throw new Error(`no ${type}.${name}`);
    return fake.inVehicle;
  },
};
export const world = {
  spawn: async (o: { template: string; position: Point; alwaysSpawned?: boolean }) => {
    if (!fake.templates.has(o.template)) throw new Error("world.spawn: the entity was created but not in the world");
    fake.spawned.set(++ids, o);
    fake.log.push(`floor ${ids}`);
    return { id: ids };
  },
  remove: async (id: number) => {
    fake.log.push(`floor ${id} gone`);
    return fake.spawned.delete(id);
  },
  ray: async (from: Point, to: Point) => (fake.ground({ x: from.x, y: from.y, z: (from.z + to.z) / 2 }) ? { point: to } : null),
};
export const ink = {
  rect: (_props: object) => ({ set: (p: { opacity: number }) => void (fake.black = p.opacity) }),
  mount: () => undefined,
};
export const pkg = {
  get appsDirs() {
    return fake.appsDirs;
  },
  get dataDir() {
    return fake.dataDir;
  },
};
export const ui = {
  text: (text: string, o: object = {}) => node("text", { text, ...o }),
  heading: (text: string) => node("heading", { text }),
  button: (label: string, click: () => unknown, o: object = {}) => node("button", { label, ...o }, click),
  row: (...children: Node[]) => node("row", {}, undefined, children),
  window: (o: { title: string; children: Node[] }) => {
    fake.window = { ...o };
    return { set: (next: object) => void Object.assign(fake.window, next) };
  },
};

const all = (nodes: Node[]): Node[] => nodes.flatMap((n) => [n, ...all(n.children)]);
/** The window's words, a line each. */
export const shown = (): string[] => all(fake.window.children).filter((n) => n.type !== "row").map((n) => (n.type === "button" ? `[${n.props.label}]${n.props.disabled ? " off" : ""}` : String(n.props.text)));
/** Presses the window's nth button of that name. */
export async function press(label: string, n = 0): Promise<void> {
  const b = all(fake.window.children).filter((x) => x.type === "button" && x.props.label === label)[n];
  if (!b || b.props.disabled) throw new Error(`no ${label} to press in: ${shown().join(" / ")}`);
  await b.click?.();
}
