// Takes EDGEfx's button states as they are (the owner's rule of 2026-12-19: every EDGE tool's
// buttons answer the same way) and writes them as src/webview/buttons.ts, since this extension
// keeps its pages' CSS in TypeScript. Run it again when EDGEfx's file changes:
//   node tools/take-buttons.mjs [path to EDGEfx's media/buttons.css]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = process.argv[2] ?? path.resolve(here, '..', '..', 'EDGEfx', 'media', 'buttons.css');
const css = fs.readFileSync(source, 'utf8').replace(/\r\n/g, '\n');
if (css.includes('`') || css.includes('${')) throw new Error('the CSS has a backtick or ${, which a template string cannot hold as it is');

const out = `// EDGEfx's button states, taken as they are from its media/buttons.css by tools/take-buttons.mjs.
// Do not edit here: change EDGEfx's file and take it again. The states: yellow when pointed at, a
// stronger fill while pressed and for 100 ms on each click (.hit, a script's click too), .on for what
// is switched on, faded when it cannot be used.

export const BUTTONS_CSS = \`
${css}\`;

/** The script for .hit, once per page, as the CSS's header gives it. */
export function wireButtons(): void {
  document.addEventListener("click", (e) => {
    const b = (e.target as Element | null)?.closest?.("button");
    if (!b || (b as HTMLButtonElement).disabled) return;
    b.classList.add("hit");
    setTimeout(() => b.classList.remove("hit"), 100);
  });
}
`;
fs.writeFileSync(path.resolve(here, '..', 'src', 'webview', 'buttons.ts'), out);
console.log(`src/webview/buttons.ts written from ${source} (${css.length} characters)`);
