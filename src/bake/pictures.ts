// The bake's side of a model's pictures: PNG and JPEG decoded, and PNG written, without a browser. The kind is told
// by the file's first bytes, not by what the model calls it. No VS Code here.
import * as jpeg from "jpeg-js";
import { PNG } from "pngjs";
import type { PictureFile, Pixels } from "../surface";

/** Pixels as a PNG file. */
export function encodePng({ data, width, height }: Pixels): Uint8Array {
  return new Uint8Array(PNG.sync.write(Object.assign(new PNG({ width, height }), { data: Buffer.from(data.buffer, data.byteOffset, data.byteLength) })));
}

export async function decodePicture(file: PictureFile): Promise<Pixels> {
  const b = file.bytes;
  if (b[0] === 0x89 && b[1] === 0x50) {
    const { data, width, height } = PNG.sync.read(Buffer.from(b.buffer, b.byteOffset, b.byteLength));
    return { data, width, height };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    const { data, width, height } = jpeg.decode(b, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 300, maxMemoryUsageInMB: 2048 });
    return { data, width, height };
  }
  throw new Error("only PNG and JPEG pictures can be baked");
}
