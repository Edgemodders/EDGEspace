// The page's side of a model's points: its pictures decoded by the browser, and the points made a
// round at a time so a structure of a million does not freeze the editor. What the points are is
// in ../surface.ts, which the bake uses too.
import { PointMaker, type PictureFile, type Pixels } from "../surface";

/** A picture's pixels, by the browser: any kind it can show. */
export async function decodePicture(file: PictureFile): Promise<Pixels> {
  // The bytes as they are in the file: no colour profile applied, no alpha multiplied in.
  const bitmap = await createImageBitmap(new Blob([file.bytes as BlobPart], { type: file.mime }), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

export interface SampleJob {
  /** Set to stop the work: a newer job for the same object has started, or the object is gone. */
  cancelled: boolean;
}

const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Runs a maker to its end, about 12 ms at a time. Calls `progress` with how many points are done before each rest. */
export async function makePoints(maker: PointMaker, job: SampleJob, progress: (done: number) => void): Promise<void> {
  let since = performance.now();
  while (maker.round()) {
    if (performance.now() - since < 12) continue;
    progress(maker.done);
    await pause();
    if (job.cancelled) return;
    since = performance.now();
  }
  progress(maker.done);
}
