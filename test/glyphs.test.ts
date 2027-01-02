import { test } from "node:test";
import * as assert from "node:assert/strict";
import { FRAMES, GLYPH_STYLE, glyphPanes, glyphPicture, styleGlyphs } from "../src/glyphs";
import { WALL_HEIGHT } from "../src/wall";
import { picture } from "../src/bake/materials";

test("every glyph is whole for a while, scrambles in the other frames, and is the same each time", () => {
  const p = glyphPicture(), frames = FRAMES[0] * FRAMES[1], side = p.width / FRAMES[0], cell = side / 16;
  assert.deepEqual([p.width, p.height], [2048, 1024]);
  const shape = (f: number, c: number) => {
    const x0 = (f % FRAMES[0]) * side + (c % 16) * cell, y0 = Math.floor(f / FRAMES[0]) * side + Math.floor(c / 16) * cell;
    return Array.from({ length: cell * cell }, (_, i) => (p.data[((y0 + Math.floor(i / cell)) * p.width + x0 + (i % cell)) * 4] ? "#" : ".")).join("");
  };
  const wholes = new Set<string>(), starts = new Set<number>();
  for (let c = 0; c < 256; c++) {
    const seen = Array.from({ length: frames }, (_, f) => shape(f, c));
    assert.ok(seen.every((s) => s.includes("#")), `glyph ${c} is gone in a frame`);
    // The longest run of one shape, the 32 frames going round.
    let best = 0, at = 0;
    for (let f = 0; f < frames; f++) {
      let run = 1;
      while (run < frames && seen[(f + run) % frames] === seen[f]) run++;
      if (run > best) [best, at] = [run, f];
    }
    assert.ok(best >= 14 && best <= 27, `glyph ${c} is whole for ${best} frames`);
    assert.ok(new Set(seen).size >= 5, `glyph ${c} has ${new Set(seen).size} shapes`);
    wholes.add(seen[at]);
    starts.add(at);
  }
  assert.ok(wholes.size > 30 && starts.size > 25, `${wholes.size} glyphs, ${starts.size} starts`);
  assert.deepEqual(glyphPicture().data, p.data);
  // See-through but for the glyphs.
  const cut = glyphPicture(true).data;
  for (let i = 0; i < cut.length; i += 4) if ((cut[i] > 0) !== (cut[i + 3] === 255)) assert.fail(`pixel ${i / 4}`);
});

test("a wall of many panes goes in several pieces of a mesh", () => {
  const shapes = glyphPanes([800, 800], 0, { columns: false, apart: 1.2, speed: 10, ev: 1 });
  assert.ok(shapes.length > 1 && shapes.every((s) => s.positions.length / 3 <= 65535));
});

test("a long wall has larger glyphs, farther apart, and never many more panes than a short one", () => {
  const wall = (size: [number, number]) => {
    const all = [0, 1, 2, 3].flatMap((side) => glyphPanes(size, side, GLYPH_STYLE)), xs = all[0].positions;
    return { panes: all.reduce((n, s) => n + s.index.length / 6, 0), wide: Math.abs(xs[3] - xs[0]), top: Math.max(...all.map((s) => s.positions.reduce((a, v, i) => (i % 3 === 2 ? Math.max(a, v) : a), 0))) };
  };
  // As test B7's level had them.
  const small = wall([800, 800]);
  assert.ok(Math.abs(small.wide - 0.9) < 1e-9 && small.panes > 78_000 && small.panes < 88_000, JSON.stringify(small));
  for (const size of [[2000, 2000], [16000, 16000], [16000, 10]] as [number, number][]) {
    const w = wall(size);
    assert.ok(w.panes > 80_000 && w.panes < 115_000 && w.wide > 1.2 && w.wide < 4 && w.top > WALL_HEIGHT - w.wide && w.top <= WALL_HEIGHT + 1e-9, `${size}: ${JSON.stringify(w)}`);
  }
});

test("only the style of glyphs has them", () => {
  assert.deepEqual(styleGlyphs("glyphs"), [GLYPH_STYLE, GLYPH_STYLE, GLYPH_STYLE, GLYPH_STYLE]);
  for (const style of ["columns", "dots"] as const) assert.ok(styleGlyphs(style).every((s) => !s));
});

test("the panes stand on the ground's edge, face the level, and show one glyph each, upright", () => {
  for (const [side, out] of [[0, 1], [1, 0], [0, -1], [-1, 0]].entries())
    for (const s of [true, false].flatMap((columns) => glyphPanes([200, 300], side, { columns, apart: columns ? 3 : 1, speed: 10, ev: 1 }))) {
      assert.ok(s.index.length > 600 && s.positions.length / 3 <= 65535);
      for (let t = 0; t < s.index.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => s.positions.slice(s.index[t + k] * 3, s.index[t + k] * 3 + 3));
        const e = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2]];
        assert.ok(n[0] * out[0] + n[1] * out[1] < 0, `side ${side} faces away`);
      }
      for (let i = 0; i < s.positions.length; i += 12) {
        const [x, y, z] = s.positions.slice(i, i + 3);
        assert.ok(Math.abs(x * out[0] + y * out[1] - (out[0] ? 100 : 150)) < 1e-9 && z >= 0 && s.positions[i + 8] <= WALL_HEIGHT + 1e-9);
        // From within, its first corner is on the left and below: the left and lower edge of its glyph.
        const uv = s.uvs.slice((i / 3) * 2, (i / 3) * 2 + 8);
        assert.ok(Math.abs(uv[2] - uv[0] - 1 / 16) < 1e-9 && Math.abs(uv[1] - uv[5] - 1 / 16) < 1e-9 && uv.every((v) => v >= 1 / 16 - 1e-9 && v <= 15 / 16 + 1e-9), "a glyph at the frame's edge");
        assert.ok((s.positions[i + 3] - x) * out[1] - (s.positions[i + 4] - y) * out[0] > 0, `side ${side} is mirrored`);
      }
    }
});

test("a see-through picture has the material's mask on, and no other has", () => {
  assert.equal(picture("a.xbm", 3).enableMask, 0);
  const cut = picture("a.xbm", 3, { AlphaThreshold: 0.1 });
  assert.equal(cut.enableMask, 1);
  assert.ok(cut.values.some((v: Record<string, unknown>) => v.AlphaThreshold === 0.1));
});
