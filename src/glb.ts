// Reads a GLB model's surface: its triangles, vertex colours and base colours, in the model's own
// space turned Z up as the game has it. The editor's page draws a model's solid look with three's
// own loader; the points, in the editor and in the bake, both come from this reader, so they are
// the same. Pure: no three.js, no page, no VS Code.
import type { Vec3 } from "./model";
import { areaSums, type PictureFile, type SurfacePart } from "./surface";

interface Accessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: string;
  sparse?: {
    count: number;
    indices: { bufferView: number; byteOffset?: number; componentType: number };
    values: { bufferView: number; byteOffset?: number };
  };
}
interface BufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  extensions?: Record<string, unknown>;
}
interface TextureInfo {
  index: number;
  texCoord?: number;
  extensions?: { KHR_texture_transform?: { offset?: number[]; rotation?: number; scale?: number[]; texCoord?: number } };
}
interface Primitive {
  attributes: Record<string, number>;
  indices?: number;
  material?: number;
  mode?: number;
  extensions?: Record<string, unknown>;
}
interface Node {
  children?: number[];
  mesh?: number;
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}
interface Gltf {
  asset?: { version?: string };
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: Node[];
  meshes?: { primitives: Primitive[] }[];
  accessors?: Accessor[];
  bufferViews?: BufferView[];
  buffers?: { byteLength: number; uri?: string }[];
  materials?: { doubleSided?: boolean; pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: TextureInfo } }[];
  textures?: { source?: number; extensions?: Record<string, { source?: number } | undefined> }[];
  images?: { uri?: string; mimeType?: string; bufferView?: number }[];
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** Each kind of number a model file holds: its bytes, how it is read, and what a normalized one is divided by. */
const NUMBERS: Record<number, { size: number; read: (v: DataView, at: number) => number; most: number }> = {
  5120: { size: 1, read: (v, at) => v.getInt8(at), most: 127 },
  5121: { size: 1, read: (v, at) => v.getUint8(at), most: 255 },
  5122: { size: 2, read: (v, at) => v.getInt16(at, true), most: 32767 },
  5123: { size: 2, read: (v, at) => v.getUint16(at, true), most: 65535 },
  5125: { size: 4, read: (v, at) => v.getUint32(at, true), most: 4294967295 },
  5126: { size: 4, read: (v, at) => v.getFloat32(at, true), most: 1 },
};

/** 16 numbers, column by column, as glTF writes a matrix. */
type Matrix = number[];
/** glTF stands Y up; the game, and the editor, Z up: (x, y, z) becomes (x, -z, y). */
const Z_UP: Matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];

function times(a: Matrix, b: Matrix): Matrix {
  const out: Matrix = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}

function placeOf(node: Node): Matrix {
  if (node.matrix) return node.matrix;
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function fromDataUri(uri: string): PictureFile {
  const m = /^data:([^;,]*)(;base64)?,/.exec(uri);
  if (!m || !m[2]) throw new Error("it points at a file outside itself; export it as one GLB with everything inside");
  const text = atob(uri.slice(m[0].length));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return { bytes, mime: m[1] };
}

/**
 * The model's surface, a part for each piece with its own material, in the order the file has
 * them. Lines, loose points and pieces without area are left out. Throws, in words for the author,
 * when the file is not a GLB this can read. `facing` reads which way each corner faces too, for a
 * solid; the points have no use for it.
 */
export function readGlb(file: Uint8Array, facing = false): SurfacePart[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error("it is not a GLB file");
  if (view.getUint32(4, true) !== 2) throw new Error(`it is glTF ${view.getUint32(4, true)}; version 2 is needed`);
  let json: Gltf | undefined;
  let bin: Uint8Array | undefined;
  for (let at = 12; at + 8 <= file.byteLength; ) {
    const length = view.getUint32(at, true), kind = view.getUint32(at + 4, true);
    if (at + 8 + length > file.byteLength) throw new Error("it is cut short");
    const body = file.subarray(at + 8, at + 8 + length);
    if (kind === 0x4e4f534a && !json) json = JSON.parse(new TextDecoder().decode(body)) as Gltf;
    else if (kind === 0x004e4942 && !bin) bin = body;
    at += 8 + length;
  }
  if (!json) throw new Error("it has no contents");
  const gltf = json;

  const buffers = (gltf.buffers ?? []).map((b, i) => (b.uri !== undefined ? fromDataUri(b.uri).bytes : i === 0 ? bin : undefined));
  const viewBytes = (index: number): Uint8Array => {
    const bv = gltf.bufferViews?.[index];
    const buffer = bv && buffers[bv.buffer];
    if (!bv || !buffer) throw new Error("a part of it is missing");
    if (bv.extensions?.EXT_meshopt_compression) throw new Error("it is packed with meshopt; export it without compression");
    const from = bv.byteOffset ?? 0;
    if (from + bv.byteLength > buffer.byteLength) throw new Error("it is cut short");
    return buffer.subarray(from, from + bv.byteLength);
  };

  /** An accessor's numbers, `take` for each of its elements (missing ones are left 0). */
  const numbers = (index: number, take: number): Float64Array => {
    const acc = gltf.accessors?.[index];
    const kind = acc && NUMBERS[acc.componentType], width = acc && COMPONENTS[acc.type];
    if (!acc || !kind || !width) throw new Error("it holds numbers of a kind that cannot be read");
    const out = new Float64Array(acc.count * take);
    const use = Math.min(take, width);
    const value = (v: DataView, at: number): number => {
      const n = kind.read(v, at);
      return acc.normalized ? Math.max(-1, n / kind.most) : n;
    };
    const fits = (v: DataView, end: number): void => {
      if (end > v.byteLength) throw new Error("it is cut short");
    };
    if (acc.bufferView !== undefined) {
      const bytes = viewBytes(acc.bufferView);
      const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const from = acc.byteOffset ?? 0, stride = gltf.bufferViews![acc.bufferView].byteStride || width * kind.size;
      if (acc.count) fits(v, from + (acc.count - 1) * stride + width * kind.size);
      for (let i = 0; i < acc.count; i++) for (let c = 0; c < use; c++) out[i * take + c] = value(v, from + i * stride + c * kind.size);
    }
    if (acc.sparse) {
      const { count, indices, values } = acc.sparse;
      const ib = viewBytes(indices.bufferView), vb = viewBytes(values.bufferView);
      const iv = new DataView(ib.buffer, ib.byteOffset, ib.byteLength), vv = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
      const ik = NUMBERS[indices.componentType];
      if (!ik) throw new Error("it holds numbers of a kind that cannot be read");
      fits(iv, (indices.byteOffset ?? 0) + count * ik.size);
      fits(vv, (values.byteOffset ?? 0) + count * width * kind.size);
      for (let i = 0; i < count; i++) {
        const to = ik.read(iv, (indices.byteOffset ?? 0) + i * ik.size);
        for (let c = 0; c < use; c++) out[to * take + c] = value(vv, (values.byteOffset ?? 0) + (i * width + c) * kind.size);
      }
    }
    return out;
  };

  const pictures = new Map<number, PictureFile | undefined>();
  const pictureOf = (texture: number): PictureFile | undefined => {
    const t = gltf.textures?.[texture];
    // A newer kind of picture sits in an extension, sometimes with a PNG or JPEG beside it.
    const source = t?.source ?? Object.values(t?.extensions ?? {}).find((e) => e?.source !== undefined)?.source;
    if (source === undefined) return undefined;
    if (!pictures.has(source)) {
      const image = gltf.images?.[source];
      let file: PictureFile | undefined;
      if (image?.bufferView !== undefined) file = { bytes: viewBytes(image.bufferView), mime: image.mimeType ?? "" };
      else if (image?.uri?.startsWith("data:")) file = fromDataUri(image.uri);
      pictures.set(source, file);
    }
    return pictures.get(source);
  };

  const parts: SurfacePart[] = [];
  const addPrimitive = (prim: Primitive, place: Matrix): void => {
    const mode = prim.mode ?? 4;
    if (mode < 4 || prim.attributes.POSITION === undefined) return;
    if (prim.extensions?.KHR_draco_mesh_compression) throw new Error("it is packed with Draco; export it without compression");
    const local = numbers(prim.attributes.POSITION, 3);
    const corners = local.length / 3;
    const positions = new Float32Array(local.length);
    for (let i = 0; i < local.length; i += 3) {
      const x = local[i], y = local[i + 1], z = local[i + 2];
      for (let r = 0; r < 3; r++) positions[i + r] = place[r] * x + place[4 + r] * y + place[8 + r] * z + place[12 + r];
    }

    let index = prim.indices !== undefined ? Uint32Array.from(numbers(prim.indices, 1)) : undefined;
    if (mode !== 4) {
      // A strip or a fan: written out as triangles.
      const run = index ?? Uint32Array.from({ length: corners }, (_, i) => i);
      const out: number[] = [];
      for (let i = 2; i < run.length; i++) {
        if (mode === 6) out.push(run[0], run[i - 1], run[i]);
        else if (i % 2) out.push(run[i], run[i - 1], run[i - 2]);
        else out.push(run[i - 2], run[i - 1], run[i]);
      }
      index = Uint32Array.from(out);
    }
    if (index?.some((i) => i >= corners)) throw new Error("a triangle in it names a corner that is not there");
    // A piece mirrored by its place has its triangles the other way round: turned back, so its outside stays outside.
    const across = [0, 1, 2].map((c) => [0, 1, 2].map((r) => place[((c + 1) % 3) * 4 + ((r + 1) % 3)] * place[((c + 2) % 3) * 4 + ((r + 2) % 3)] - place[((c + 1) % 3) * 4 + ((r + 2) % 3)] * place[((c + 2) % 3) * 4 + ((r + 1) % 3)]));
    const mirrored = place[0] * across[0][0] + place[1] * across[0][1] + place[2] * across[0][2] < 0;
    if (facing && mirrored) {
      index ??= Uint32Array.from({ length: corners }, (_, i) => i);
      for (let i = 0; i + 2 < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    }

    const pbr = gltf.materials?.[prim.material ?? -1]?.pbrMetallicRoughness;
    const factor = pbr?.baseColorFactor ?? [1, 1, 1, 1];
    const part: SurfacePart = { positions, index, base: [factor[0], factor[1], factor[2]] as Vec3, area: 0 };
    if (facing && gltf.materials?.[prim.material ?? -1]?.doubleSided) part.twoSided = true;
    if (facing && prim.attributes.NORMAL !== undefined) {
      const own = numbers(prim.attributes.NORMAL, 3), normals = (part.normals = new Float32Array(local.length));
      for (let i = 0; i < local.length; i += 3) {
        // A stretched piece's facings go by the places' cross products, not by the places.
        const n = [0, 1, 2].map((r) => across[0][r] * own[i] + across[1][r] * own[i + 1] + across[2][r] * own[i + 2]), long = (mirrored ? -1 : 1) * (Math.hypot(...n) || 1);
        for (let r = 0; r < 3; r++) normals[i + r] = n[r] / long;
      }
    }
    const vertex = prim.attributes.COLOR_0;
    if (vertex !== undefined) part.colors = Float32Array.from(numbers(vertex, 3));
    const texture = pbr?.baseColorTexture;
    if (texture) {
      const turn = texture.extensions?.KHR_texture_transform;
      const at = prim.attributes[`TEXCOORD_${turn?.texCoord ?? texture.texCoord ?? 0}`];
      part.picture = pictureOf(texture.index);
      if (at !== undefined && part.picture) {
        const uvs = Float32Array.from(numbers(at, 2));
        if (turn) {
          // The same sum three uses for the solid look.
          const [ox, oy] = turn.offset ?? [0, 0], [sx, sy] = turn.scale ?? [1, 1];
          const cos = Math.cos(turn.rotation ?? 0), sin = Math.sin(turn.rotation ?? 0);
          for (let i = 0; i < uvs.length; i += 2) {
            const u = uvs[i], v = uvs[i + 1];
            uvs[i] = sx * (cos * u + sin * v) + ox;
            uvs[i + 1] = sy * (cos * v - sin * u) + oy;
          }
        }
        part.uvs = uvs;
      }
    }
    part.sums = areaSums(part);
    part.area = part.sums.length ? part.sums[part.sums.length - 1] : 0;
    if (part.area > 0) parts.push(part);
  };

  const above = new Set<number>();
  const walk = (index: number, parent: Matrix): void => {
    const node = gltf.nodes?.[index];
    if (!node || above.has(index)) return;
    above.add(index);
    const place = times(parent, placeOf(node));
    if (node.mesh !== undefined) for (const prim of gltf.meshes?.[node.mesh]?.primitives ?? []) addPrimitive(prim, place);
    for (const child of node.children ?? []) walk(child, place);
    above.delete(index);
  };
  for (const root of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) walk(root, Z_UP);
  return parts;
}
