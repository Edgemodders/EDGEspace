// Bundles the extension (CommonJS, VS Code's module loader) and its webview pages (dist/webview).
// `node esbuild.mjs --watch` rebuilds on
// change; `--tests` bundles test/*.test.ts for `node --test "dist-test/*.test.cjs"`; `--production`
// (vsce's prepublish) minifies, with no source maps.
import * as esbuild from "esbuild";
import * as fs from "node:fs";

const watch = process.argv.includes("--watch");
const tests = process.argv.includes("--tests");
const production = process.argv.includes("--production");

const common = { bundle: true, sourcemap: !production, minify: production, logLevel: "info" };

const extension = {
  ...common,
  platform: "node",
  format: "cjs",
  target: "node20",
  entryPoints: ["src/extension.ts"],
  outfile: "dist/extension.js",
  external: ["vscode"],
};

const testBuild = {
  ...common,
  platform: "node",
  format: "cjs",
  target: "node20",
  entryPoints: fs.readdirSync("test").filter((f) => f.endsWith(".test.ts")).map((f) => `test/${f}`),
  outdir: "dist-test",
  outExtension: { ".js": ".cjs" },
  logLevel: "warning",
};

// The pages the extension shows in webviews: the level editor (with three.js) and the Properties
// form. One self-contained script each, run in the browser.
const pages = {
  ...common,
  platform: "browser",
  format: "iife",
  target: "es2022",
  entryPoints: { level: "src/webview/level.ts", props: "src/webview/props.ts" },
  outdir: "dist/webview",
};

if (tests) await esbuild.build(testBuild);
else if (watch) await Promise.all([extension, pages].map(async (b) => (await esbuild.context(b)).watch()));
else await Promise.all([esbuild.build(extension), esbuild.build(pages)]);
