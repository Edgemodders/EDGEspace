// The level editor's own materials: the ground's grid, the boundary wall, the sky, the sun and
// the points. Each is a small shader, written for a depth buffer that reaches from half a metre to
// tens of kilometres (three's logarithmic depth chunks), since a level is kilometres across.
import * as THREE from "three";

const LOG_VERT_PARS = "#include <common>\n#include <logdepthbuf_pars_vertex>";
const LOG_VERT = "#include <logdepthbuf_vertex>";
const LOG_FRAG_PARS = "#include <logdepthbuf_pars_fragment>";
const LOG_FRAG = "#include <logdepthbuf_fragment>";
/** Colours are worked out in three's linear space; this turns the result into the screen's. */
const TO_SCREEN = "#include <colorspace_fragment>";

/**
 * The ground: one flat sheet that draws its own grid of lines. Near the camera the lines are
 * `spacing` apart; where they would run together on screen, every fifth is kept, and so on, so a
 * level 16 km across costs the same as a small one.
 */
export function groundMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      spacing: { value: 50 },
      lineColor: { value: new THREE.Color(0x19f3ff) },
      fill: { value: new THREE.Color(0x05070c) },
      fillAlpha: { value: 0.6 },
      glow: { value: 1 },
      lines: { value: 1 },
    },
    vertexShader: `
      ${LOG_VERT_PARS}
      varying vec2 vPlace;
      void main() {
        vPlace = (modelMatrix * vec4(position, 1.0)).xy;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        ${LOG_VERT}
      }`,
    fragmentShader: `
      ${LOG_FRAG_PARS}
      uniform float spacing, fillAlpha, glow, lines;
      uniform vec3 lineColor, fill;
      varying vec2 vPlace;
      float grid(vec2 p, float s, float width) {
        vec2 c = p / s;
        vec2 g = abs(fract(c - 0.5) - 0.5) / fwidth(c);
        return 1.0 - clamp(min(g.x, g.y) - width + 1.0, 0.0, 1.0);
      }
      void main() {
        ${LOG_FRAG}
        // Metres a pixel covers here; lines closer than 24 pixels give way to every fifth.
        float mpp = max(fwidth(vPlace.x), fwidth(vPlace.y));
        float lod = max(0.0, log(mpp * 24.0 / spacing) / log(5.0));
        float step0 = spacing * pow(5.0, floor(lod));
        float blend = fract(lod);
        // Thin and dim, by intent: the ground is a sparse grid, and the structures carry the level.
        float fine = grid(vPlace, step0, 1.0) * (1.0 - blend) * 0.45;
        float coarse = grid(vPlace, step0 * 5.0, 1.0) * 0.7;
        float a = clamp(max(fine, coarse), 0.0, 1.0) * lines;
        vec3 col = mix(fill, lineColor * (1.0 + 0.4 * glow), a);
        gl_FragColor = vec4(col, max(fillAlpha, a));
        ${TO_SCREEN}
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * The sky: a dome round the camera, from `horizon` up to `top`, or a picture that wraps it. The bake
 * makes the game's sky from the same sum in ../sky.ts: change both together.
 */
export function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x02030a) },
      horizon: { value: new THREE.Color(0x123a5c) },
      map: { value: null as THREE.Texture | null },
      useMap: { value: 0 },
      opacity: { value: 1 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w * 0.999999;
      }`,
    fragmentShader: `
      uniform vec3 top, horizon;
      uniform sampler2D map;
      uniform float useMap, opacity;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col;
        if (useMap > 0.5) {
          vec2 uv = vec2(atan(d.x, d.y) / 6.2831853 + 0.5, asin(clamp(d.z, -1.0, 1.0)) / 3.1415927 + 0.5);
          col = texture2D(map, uv).rgb;
        } else {
          float t = pow(clamp(d.z, 0.0, 1.0), 0.55);
          col = mix(horizon, top, t);
          // A brighter band at the horizon, and a darker world under it.
          col += horizon * 0.35 * exp(-abs(d.z) * 18.0);
          if (d.z < 0.0) col = mix(col, top, clamp(-d.z * 5.0, 0.0, 1.0));
        }
        gl_FragColor = vec4(col, opacity);
        ${TO_SCREEN}
      }`,
    side: THREE.BackSide,
    // Drawn at the far end of the depth range (the vertex shader puts it there), so everything in
    // the level covers it.
    depthTest: true,
    depthWrite: false,
    transparent: true,
  });
}

/** The sun: a bright disc with a halo, on a card that faces the camera. The disc is the card's inner quarter. */
export function sunMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(0xff5a3c) }, strength: { value: 1 }, glow: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      varying float vAbove;
      void main() {
        vUv = uv;
        // How far this spot of the card is above the eye's own level: the sky's horizon is there.
        vAbove = (modelMatrix * vec4(position, 1.0)).z - cameraPosition.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w * 0.999998;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float strength, glow;
      varying vec2 vUv;
      varying float vAbove;
      void main() {
        // A sun set below the horizon: what is under the horizon is hidden, disc and halo alike,
        // as a ground that reaches the horizon would hide it.
        if (vAbove < 0.0) discard;
        float r = length(vUv - 0.5) * 8.0;
        float disc = smoothstep(1.0, 0.92, r);
        float halo = exp(-max(r - 1.0, 0.0) * 1.6) * (1.0 - smoothstep(3.2, 4.0, r));
        vec3 core = mix(color, vec3(1.0), 0.55);
        vec3 col = core * disc + color * halo * 0.6 * glow;
        float a = clamp(disc + halo * 0.6 * glow, 0.0, 1.0) * clamp(strength, 0.0, 1.0);
        gl_FragColor = vec4(col * max(strength, 1.0), a);
        ${TO_SCREEN}
      }`,
    // Drawn at the far end of the depth range (the vertex shader puts it there), so everything in
    // the level covers it.
    depthTest: true,
    depthWrite: false,
    transparent: true,
  });
}

/**
 * The Blackwall's glyphs: each pane shows its place of one frame of their picture (../glyphs.ts), as
 * the game's material plays it. `cut`: what is fainter is see-through; 0 leaves the dark pane. From
 * outside the level a pane is never there, only its glyph, so the wall does not hide the level. The
 * game draws nothing from there.
 */
export function glyphMaterial(map: THREE.Texture, [across, down]: [number, number], cut: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, tiles: { value: new THREE.Vector2(across, down) }, frame: { value: 0 }, cut: { value: cut } },
    vertexShader: `
      ${LOG_VERT_PARS}
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        ${LOG_VERT}
      }`,
    fragmentShader: `
      ${LOG_FRAG_PARS}
      uniform sampler2D map;
      uniform vec2 tiles;
      uniform float frame, cut;
      varying vec2 vUv;
      void main() {
        ${LOG_FRAG}
        vec3 col = texture2D(map, (vec2(mod(frame, tiles.x), floor(frame / tiles.x)) + vUv) / tiles).rgb;
        // The picture has no colour but the glyphs' red, so its red says how much of a glyph is here.
        if (col.r < (gl_FrontFacing ? cut : max(cut, 0.05))) discard;
        // Brighter, as in the game, and held at the red: past it a glyph would turn pink.
        col *= 3.0;
        gl_FragColor = vec4(col / max(1.0, col.r), 1.0);
        ${TO_SCREEN}
      }`,
    side: THREE.DoubleSide,
  });
}

/**
 * Points: round dots `size` metres across, never under `minPx` pixels. In the cyberspace look they
 * glow (added to what is behind them) and take some of the level's tint; in the plain look they
 * are flat dots in their own colours. `square`: the Blackwall's, squares in their own colour in
 * both looks, as the game draws them.
 */
export function pointsMaterial(cyber: boolean, square = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      size: { value: 0.08 },
      square: { value: square ? 1 : 0 },
      maxPx: { value: square ? 400 : 48 },
      pxScale: { value: 800 },
      minPx: { value: 2 },
      tint: { value: new THREE.Color(0x19f3ff) },
      cyber: { value: cyber ? 1 : 0 },
    },
    vertexShader: `
      ${LOG_VERT_PARS}
      attribute vec3 color;
      uniform float size, pxScale, minPx, maxPx;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float px = size * pxScale / max(0.001, -mv.z);
        gl_PointSize = clamp(px, minPx, maxPx);
        // A point smaller than the least dot is drawn at that size and dimmed by as much, so a far
        // structure glows no brighter than a near one.
        vFade = clamp((px * px) / (minPx * minPx), 0.1, 1.0);
        ${LOG_VERT}
        // Nearer by its own half and 2 cm: on a solid that shows its points too, they lie on the
        // surface and would be cut by it. In the game the solid is 2 cm smaller instead (bake/solid.ts).
        vFragDepth -= min(0.02 + 0.5 * size, 0.5 * gl_Position.w);
      }`,
    fragmentShader: `
      ${LOG_FRAG_PARS}
      uniform vec3 tint;
      uniform float cyber, square;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float r = square > 0.5 ? 0.0 : length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        ${LOG_FRAG}
        // How bright the wall glows is the game's matter: past 1 a red would turn pink here.
        vec3 own = square > 0.5 ? vColor / max(vColor.r, max(vColor.g, vColor.b)) : vColor;
        if (cyber > 0.5) {
          vec3 col = square > 0.5 ? own : mix(vColor, tint, 0.3) * 1.15;
          gl_FragColor = vec4(col, (1.0 - r * r) * 0.8 * vFade);
        } else {
          gl_FragColor = vec4(own, 1.0);
        }
        ${TO_SCREEN}
      }`,
    transparent: cyber,
    depthWrite: !cyber,
    // The Blackwall's are not added up: thousands of them lie on each other from afar, and would be white.
    blending: cyber && !square ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
