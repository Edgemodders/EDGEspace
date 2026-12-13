// Turning a model's surface into points, in the editor's page: so many points for each square
// metre, spread evenly by area (three's MeshSurfaceSampler), each with a colour from the model's
// vertex colours, else its texture or base colour, else the colour the object gives. The work is
// done a slice at a time, so a structure of a million points does not freeze the editor.
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { seeded } from "../points";

/** One mesh of a loaded model, placed in the model's own space (Z up). */
export interface ModelPart {
  mesh: THREE.Mesh;
  /** From the mesh's space to the model's. */
  matrix: THREE.Matrix4;
  /** Its surface in the model's space, square metres. */
  area: number;
  sampler?: MeshSurfaceSampler;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** A mesh's surface area after `matrix`, square metres. */
export function meshArea(mesh: THREE.Mesh, matrix: THREE.Matrix4): number {
  const pos = mesh.geometry.getAttribute("position");
  if (!pos) return 0;
  const index = mesh.geometry.getIndex();
  const count = index ? index.count : pos.count;
  let area = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const ia = index ? index.getX(i) : i, ib = index ? index.getX(i + 1) : i + 1, ic = index ? index.getX(i + 2) : i + 2;
    _a.fromBufferAttribute(pos, ia).applyMatrix4(matrix);
    _b.fromBufferAttribute(pos, ib).applyMatrix4(matrix);
    _c.fromBufferAttribute(pos, ic).applyMatrix4(matrix);
    area += _b.sub(_a).cross(_c.sub(_a)).length() * 0.5;
  }
  return area;
}

/** A texture's pixels, read once, for colours by uv. */
interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
const pixelCache = new WeakMap<THREE.Texture, Pixels | null>();

function pixelsOf(texture: THREE.Texture): Pixels | null {
  const had = pixelCache.get(texture);
  if (had !== undefined) return had;
  let out: Pixels | null = null;
  try {
    const image = texture.image as CanvasImageSource & { width: number; height: number };
    if (image && image.width && image.height) {
      const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      out = { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
    }
  } catch {
    out = null;
  }
  pixelCache.set(texture, out);
  return out;
}

// Colours are kept in three's linear space, as a model's vertex colours and base colours are; the
// points' material turns them into the screen's. A picture's bytes and a `#rrggbb` are the screen's.
const srgbToLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

/** Where a part's points get their colour from. */
type ColourSource =
  | { kind: "vertex" }
  | { kind: "texture"; pixels: Pixels; base: [number, number, number]; flipY: boolean }
  | { kind: "flat"; color: [number, number, number] };

function colourSource(mesh: THREE.Mesh, own: [number, number, number]): ColourSource {
  if (mesh.geometry.getAttribute("color")) return { kind: "vertex" };
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as (THREE.Material & { map?: THREE.Texture | null; color?: THREE.Color }) | undefined;
  const base = material?.color;
  if (material?.map && mesh.geometry.getAttribute("uv")) {
    const pixels = pixelsOf(material.map);
    if (pixels) return { kind: "texture", pixels, base: base ? [base.r, base.g, base.b] : [1, 1, 1], flipY: material.map.flipY };
  }
  // A base colour of plain white is a material that names none: the object's own colour then.
  if (base && !(base.r > 0.999 && base.g > 0.999 && base.b > 0.999)) return { kind: "flat", color: [base.r, base.g, base.b] };
  return { kind: "flat", color: [srgbToLinear(own[0]), srgbToLinear(own[1]), srgbToLinear(own[2])] };
}

export interface SampleJob {
  /** Set to stop the work: a newer job for the same object has started, or the object is gone. */
  cancelled: boolean;
}

const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Fills `positions` and `colors` (three numbers a point, in the model's space) with `count` points
 * over the parts' surfaces, most to the largest. Calls `progress` with how many are done after
 * each slice, and yields between slices. Answers false when it was cancelled.
 */
export async function samplePoints(
  parts: ModelPart[],
  count: number,
  seed: number,
  own: [number, number, number],
  positions: Float32Array,
  colors: Float32Array,
  job: SampleJob,
  progress: (done: number) => void,
): Promise<boolean> {
  const total = parts.reduce((sum, p) => sum + p.area, 0);
  if (!(total > 0) || count <= 0) return true;
  // Each part's share by its area; the last takes what rounding left.
  const shares: number[] = [];
  let given = 0;
  parts.forEach((p, i) => {
    const n = i === parts.length - 1 ? count - given : Math.min(count - given, Math.round((count * p.area) / total));
    shares.push(n);
    given += n;
  });
  const random = seeded(seed);
  const pos = new THREE.Vector3(), nor = new THREE.Vector3(), col = new THREE.Color(), uv = new THREE.Vector2();
  // The parts are sampled in turn, a slice from each, so the points arrive in an even mix: the
  // first so many of them are a fair thinning of the whole (points.ts, drawnPoints).
  const left = shares.slice();
  const sources = parts.map((p) => colourSource(p.mesh, own));
  let done = 0;
  let sliceStart = performance.now();
  const SLICE = 4096;
  while (done < count) {
    for (let i = 0; i < parts.length && done < count; i++) {
      if (!left[i]) continue;
      const part = parts[i];
      if (!part.sampler) part.sampler = new MeshSurfaceSampler(part.mesh).build();
      // three's own setRandomGenerator, which its types leave out.
      (part.sampler as unknown as { setRandomGenerator(f: () => number): void }).setRandomGenerator(random);
      const n = Math.min(left[i], Math.max(1, Math.round((SLICE * shares[i]) / count)));
      const src = sources[i];
      for (let k = 0; k < n; k++) {
        part.sampler.sample(pos, nor, col, uv);
        pos.applyMatrix4(part.matrix);
        const o = done * 3;
        positions[o] = pos.x;
        positions[o + 1] = pos.y;
        positions[o + 2] = pos.z;
        if (src.kind === "vertex") {
          colors[o] = col.r;
          colors[o + 1] = col.g;
          colors[o + 2] = col.b;
        } else if (src.kind === "texture") {
          const u = uv.x - Math.floor(uv.x), v0 = uv.y - Math.floor(uv.y);
          const v = src.flipY ? 1 - v0 : v0;
          const px = Math.min(src.pixels.width - 1, Math.floor(u * src.pixels.width));
          const py = Math.min(src.pixels.height - 1, Math.floor(v * src.pixels.height));
          const at = (py * src.pixels.width + px) * 4;
          colors[o] = srgbToLinear(src.pixels.data[at] / 255) * src.base[0];
          colors[o + 1] = srgbToLinear(src.pixels.data[at + 1] / 255) * src.base[1];
          colors[o + 2] = srgbToLinear(src.pixels.data[at + 2] / 255) * src.base[2];
        } else {
          colors[o] = src.color[0];
          colors[o + 1] = src.color[1];
          colors[o + 2] = src.color[2];
        }
        done++;
      }
      left[i] -= n;
    }
    if (performance.now() - sliceStart > 12) {
      progress(done);
      await pause();
      if (job.cancelled) return false;
      sliceStart = performance.now();
    }
  }
  progress(done);
  return !job.cancelled;
}
