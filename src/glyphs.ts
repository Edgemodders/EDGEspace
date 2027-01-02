// The Blackwall made of glyphs that scramble (the owner's wish of 2027-01-01): small panes along
// the wall, each showing one place of a picture that the game's television material plays as 32
// frames. Our own glyphs, drawn here. The page and the bake both use it. Pure.
import { MOST_CORNERS, hashText, seeded } from "./points";
import { WALL_HEIGHT, WALL_RED, columnHeights } from "./wall";
import type { Vec2, WallStyle } from "./model";
import type { Pixels } from "./surface";

/** The picture's frames, across and down: played row by row, if the game goes as its name says. */
export const FRAMES: Vec2 = [8, 4];
/** A frame holds this many glyphs each way, each of them on its own clock. */
const CELLS = 16;
/** A glyph's place on the picture, pixels: 5 by 7 dots of 2 pixels, and room around them. */
const CELL = 16;
/** Glyphs to choose from. */
const GLYPHS = 48;
/** Of the 32 frames, a glyph is whole for so many at least and at most; in the others it scrambles. */
const WHOLE = [14, 24];
/** A pane's width and height, metres, while the wall has no more than MOST_PANES. */
const PANE = 0.9;
/** Panes of a whole wall, about: a longer wall has larger ones, farther apart. Test B7's level had 55,000. */
const MOST_PANES = 100_000;

/** One piece of a mesh of panes, as the bake's shapes are (bake/shape.ts). */
export interface Panes {
  positions: number[];
  normals: number[];
  uvs: number[];
  index: number[];
  oneSided: true;
}

export interface GlyphLook {
  /** Columns of uneven height so many metres apart, or panes everywhere, so many metres apart. */
  columns: boolean;
  apart: number;
  /** Frames a second, as the material's `PlaySpeed`. */
  speed: number;
  /** Brightness, in EV. */
  ev: number;
  /**
   * Only the glyph shows, not the black pane behind it: the material's `AlphaThreshold`. Keep it low:
   * from afar a glyph and what is around it are one average, and a pane below the threshold is gone.
   */
  cut?: number;
}

/** The style `glyphs`: side 2 of test B7, the best there, with its dark panes. Test B8 tries it without them (`cut`). */
export const GLYPH_STYLE: GlyphLook = { columns: true, apart: 1.5, speed: 5, ev: 3 };
/** Each side's glyphs in a style: none in those of points. */
export const styleGlyphs = (style: WallStyle): (GlyphLook | undefined)[] => new Array(4).fill(style === "glyphs" ? GLYPH_STYLE : undefined);

/** One glyph, 5 by 7 dots: a few straight strokes between the points of a grid of 3 by 4. */
function glyph(random: () => number): boolean[] {
  const dots = new Array<boolean>(35).fill(false), strokes = 4 + Math.floor(random() * 3);
  let x = Math.floor(random() * 3), y = Math.floor(random() * 4);
  for (let s = 0; s < strokes; s++) {
    const across = random() < 0.5, to = across ? [x === 1 ? (random() < 0.5 ? 0 : 2) : 1, y] : [x, y === 0 ? 1 : y === 3 ? 2 : y + (random() < 0.5 ? -1 : 1)];
    for (let i = 0; i <= 2; i++) dots[(y * 2 + (to[1] - y) * i) * 5 + x * 2 + (to[0] - x) * i] = true;
    [x, y] = to;
    // Now and then it goes on somewhere else, so a glyph can have two parts.
    if (random() < 0.2) [x, y] = [Math.floor(random() * 3), Math.floor(random() * 4)];
  }
  return dots;
}

const byte = (v: number): number => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));

/** The picture: its 32 frames, the same each time. With `cut`, what is not a glyph is see-through. */
export function glyphPicture(cut = false): Pixels {
  const [across, down] = FRAMES, side = CELLS * CELL, width = across * side, height = down * side, frames = across * down;
  const data = new Uint8Array(width * height * 4), random = seeded(hashText("glyphs"));
  for (let i = 3; i < data.length; i += 4) data[i] = cut ? 0 : 255;
  const all = Array.from({ length: GLYPHS }, () => glyph(random)), any = () => all[Math.floor(random() * GLYPHS)];
  for (let c = 0; c < CELLS * CELLS; c++) {
    const own = any(), whole = WHOLE[0] + Math.floor(random() * (WHOLE[1] - WHOLE[0] + 1)), from = Math.floor(random() * frames), light = 0.35 + 0.65 * random();
    for (let f = 0; f < frames; f++) {
      const still = (f - from + frames) % frames < whole, dots = still ? own : any(), lit = still ? light : 0.3 + 0.7 * random();
      const left = (f % across) * side + (c % CELLS) * CELL + 3, top = Math.floor(f / across) * side + Math.floor(c / CELLS) * CELL + 1;
      dots.forEach((on, d) => {
        if (!on) return;
        for (let p = 0; p < 4; p++) {
          const at = ((top + Math.floor(d / 5) * 2 + (p >> 1)) * width + left + (d % 5) * 2 + (p & 1)) * 4;
          for (let a = 0; a < 3; a++) data[at + a] = byte(WALL_RED[a] * lit);
          data[at + 3] = 255;
        }
      });
    }
  }
  return { data, width, height };
}

/** How much larger everything is on a wall too long for MOST_PANES small ones. */
function growth([sx, sy]: Vec2, look: GlyphLook): number {
  const rows = WALL_HEIGHT / (look.columns ? PANE : look.apart), panes = ((2 * (sx + sy)) / look.apart) * rows * (look.columns ? 0.775 : 1);
  return Math.max(1, Math.sqrt(panes / MOST_PANES));
}

/** The panes of one side of the wall, as the pieces of a mesh: +Y, +X, -Y, -X, as the wall's sides. Each faces the level. */
export function glyphPanes([sx, sy]: Vec2, side: number, look: GlyphLook): Panes[] {
  const long = side % 2 ? sy : sx, off = (side % 2 ? sx : sy) / 2, random = seeded(hashText(`panes ${sx} ${sy} ${side}`));
  const grow = growth([sx, sy], look), wide = PANE * grow, apart = look.apart * grow;
  // The way out of the level through this side, and what is on the right of who looks that way.
  const out = [[0, 1], [1, 0], [0, -1], [-1, 0]][side], right = [out[1], -out[0]];
  const piece = (): Panes => ({ positions: [], normals: [], uvs: [], index: [], oneSided: true });
  let shape = piece();
  const shapes = [shape];
  const pane = (along: number, up: number) => {
    if (shape.positions.length / 3 + 4 > MOST_CORNERS) shapes.push((shape = piece()));
    // Never a glyph at a frame's own edge: the game drew a fine red line along such a pane (test B7).
    const first = shape.positions.length / 3, u = 1 + Math.floor(random() * (CELLS - 2)), v = 1 + Math.floor(random() * (CELLS - 2));
    for (const [r, z] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const a = along + (r - 0.5) * wide;
      shape.positions.push(out[0] * off + right[0] * a, out[1] * off + right[1] * a, up + z * wide);
      shape.normals.push(-out[0], -out[1], 0);
      shape.uvs.push((u + r) / CELLS, (v + 1 - z) / CELLS);
    }
    shape.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const columns = Math.floor(long / apart), rise = look.columns ? wide : apart, rows = Math.floor(WALL_HEIGHT / rise), tall = columnHeights(columns, random);
  for (let c = 0; c < columns; c++) {
    const along = (c + 0.5) * (long / columns) - long / 2;
    for (let r = 0; r < rows; r++) if (!look.columns || r < tall[c] * rows || r === rows - 1) pane(along, r * rise);
  }
  return shapes;
}
