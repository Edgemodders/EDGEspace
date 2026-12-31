// A mesh shape of our own, written as a GLB for WolvenKit's importer (REDbridge's project.import):
// one node a piece, named as WolvenKit names a mesh's pieces, each with the normals, tangents, uvs
// and colours the importer asks for, and every triangle facing both ways.
//
// The game keeps a mesh's corners as 16-bit numbers scaled to half the mesh's size on each axis, so
// a corner can only stand on such a step (1.5 cm on a mesh 1 km across). The corners are put on
// those steps here, so nothing moves when the game's file is written.
import type { Vec3 } from "../model";

/** Triangles in the game's axes, metres, Z up. */
export interface Shape {
  positions: number[];
  /** Three corners a triangle. */
  index: number[];
  /** Which way each corner faces, and its place on the picture (from the top left): left out where one flat colour makes them matter to nothing. */
  normals?: number[];
  uvs?: number[];
  /** Seen from its front only, the side its triangles turn counter-clockwise on. */
  oneSided?: boolean;
}

/** The most corners a piece may have: its triangles name them by 16-bit numbers. */
export const MOST_CORNERS = 65535;
const STEPS = 32767;

/** The box around the shapes' corners. */
export function boundsOf(shapes: Shape[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const s of shapes) {
    for (let i = 0; i < s.positions.length; i++) {
      min[i % 3] = Math.min(min[i % 3], s.positions[i]);
      max[i % 3] = Math.max(max[i % 3], s.positions[i]);
    }
  }
  return { min, max };
}

/** The shapes with every corner on a step the game can keep. */
export function snapped(shapes: Shape[]): Shape[] {
  const { min, max } = boundsOf(shapes);
  const snap = (v: number, axis: number): number => {
    const middle = (min[axis] + max[axis]) / 2, step = (max[axis] - min[axis]) / 2 / STEPS;
    return step > 0 ? middle + Math.round((v - middle) / step) * step : v;
  };
  return shapes.map((s) => ({ ...s, positions: s.positions.map((v, i) => snap(v, i % 3)) }));
}

/** For each normal a direction across it, and 1. */
function tangents(normals: Float32Array): Float32Array {
  const out = new Float32Array((normals.length / 3) * 4);
  for (let i = 0; i * 3 < normals.length; i++) {
    const [x, y, z] = normals.subarray(i * 3, i * 3 + 3);
    const t = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y], long = Math.hypot(...t) || 1;
    out.set([t[0] / long, t[1] / long, t[2] / long, 1], i * 4);
  }
  return out;
}

/** The shapes as one GLB, a piece each. */
export function shapeGlb(shapes: Shape[]): Uint8Array {
  if (!shapes.length || shapes.length > 99) throw new Error(`A mesh has 1 to 99 pieces, not ${shapes.length}`);
  const views: { buffer: 0; byteOffset: number; byteLength: number; target: number }[] = [];
  const accessors: object[] = [];
  const chunks: Buffer[] = [];
  let offset = 0;
  const add = (data: Float32Array | Uint32Array, target: number, accessor: object): number => {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    chunks.push(bytes);
    offset += bytes.length;
    accessors.push({ bufferView: views.length - 1, ...accessor });
    return accessors.length - 1;
  };
  const repeat = (n: number, values: number[]): Float32Array => Float32Array.from({ length: n * values.length }, (_, i) => values[i % values.length]);

  const names = shapes.map((_, i) => `submesh_${String(i).padStart(2, "0")}_LOD_1`);
  const meshes = snapped(shapes).map((s, i) => {
    const n = s.positions.length / 3;
    if (n > MOST_CORNERS) throw new Error(`A piece of a mesh has ${n} corners; the most is ${MOST_CORNERS}`);
    // glTF stands Y up: (x, y, z) of the game is (x, z, -y) there.
    const stood = (v: number[]) => Float32Array.from(v, (_, k) => (k % 3 === 0 ? v[k] : k % 3 === 1 ? v[k + 1] : -v[k - 1]));
    const positions = stood(s.positions);
    const both = s.oneSided ? Uint32Array.from(s.index) : new Uint32Array(s.index.length * 2);
    if (!s.oneSided) for (let k = 0; k < s.index.length; k += 3) both.set([s.index[k], s.index[k + 1], s.index[k + 2], s.index[k], s.index[k + 2], s.index[k + 1]], k * 2);
    const box = boundsOf([{ positions: Array.from(positions), index: [] }]);
    const float = (type: string, more = {}) => ({ componentType: 5126, count: n, type, ...more });
    return {
      name: names[i],
      primitives: [{
        attributes: {
          POSITION: add(positions, 34962, float("VEC3", { min: box.min, max: box.max })),
          // A mesh that is black or glows in one colour has no light and no picture that a normal
          // or a uv would matter to. A tangent only has to lie across its normal: no surface of
          // ours has bumps.
          NORMAL: add(s.normals ? stood(s.normals) : repeat(n, [0, 1, 0]), 34962, float("VEC3")),
          TANGENT: add(s.normals ? tangents(stood(s.normals)) : repeat(n, [1, 0, 0, 1]), 34962, float("VEC4")),
          TEXCOORD_0: add(s.uvs ? Float32Array.from(s.uvs) : repeat(n, [0, 0]), 34962, float("VEC2")),
          COLOR_0: add(repeat(n, [1, 1, 1, 1]), 34962, float("VEC4")),
        },
        indices: add(both, 34963, { componentType: 5125, count: both.length, type: "SCALAR" }),
        material: 0,
        mode: 4,
      }],
    };
  });
  const pad = (b: Buffer, fill = 0): Buffer => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  const json = pad(Buffer.from(JSON.stringify({
    asset: { version: "2.0", generator: "EDGEspace" }, scene: 0, scenes: [{ nodes: names.map((_, i) => i) }], nodes: names.map((name, mesh) => ({ mesh, name })),
    materials: [{ name: "m0" }], meshes, buffers: [{ byteLength: offset }], bufferViews: views, accessors,
  })), 0x20);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + bin.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(bin.length, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  return new Uint8Array(Buffer.concat([head, json, mid, bin]));
}
