// What the bake's checks share: their three arguments, the bake's own code bundled as the
// extension's is, and REDbridge over its stdin and stdout (JSON-RPC with a Content-Length line).
import * as esbuild from "esbuild";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** `--bridge`, `--game` and `--out`. The out folder must be new and outside the repo: files made from the game's never go in it. */
export function setUp() {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    if (i < 0 || !process.argv[i + 1]) throw new Error(`--${name} is missing (the usage is at the top of this file)`);
    return path.resolve(process.argv[i + 1]);
  };
  const exe = arg("bridge"), game = arg("game"), out = arg("out");
  if (fs.existsSync(out)) throw new Error(`${out} is there already; name a new folder`);
  const inside = path.relative(root, out);
  if (!inside.startsWith("..") && !path.isAbsolute(inside)) throw new Error("Name a folder outside the repo: files made from the game's never go in it");
  fs.mkdirSync(out, { recursive: true });
  return { exe, game, out };
}

/** The named source files' exports (`bake/cloud`, `points`), bundled into `out`. */
export async function bakeCode(out, files) {
  const outfile = path.join(out, "bake.cjs");
  await esbuild.build({
    stdin: { contents: files.map((f) => `export * from "./src/${f}";`).join("\n"), resolveDir: root, loader: "ts" },
    bundle: true, platform: "node", format: "cjs", target: "node20", outfile, logLevel: "warning",
  });
  return createRequire(import.meta.url)(outfile);
}

/** A REDbridge of our own: `call(method, params)` and `stop()`. */
export function startBridge(exe, game) {
  const dotnet = path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "dotnet");
  // The .NET of this user, when it has all this REDbridge asks for: a build of 2027-01-01 asked for the Windows Desktop part too, by mistake, and did not start from it.
  const { frameworks, framework } = readJson(exe.replace(/\.exe$/i, ".runtimeconfig.json")).runtimeOptions, asked = frameworks ?? [framework];
  const has = asked.every((f) => fs.existsSync(path.join(dotnet, "shared", f.name)) && fs.readdirSync(path.join(dotnet, "shared", f.name)).some((v) => v.split(".")[0] === f.version.split(".")[0]));
  const env = has ? { ...process.env, DOTNET_ROOT: dotnet } : process.env;
  const child = spawn(exe, ["--game", game], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, env });
  const waiting = new Map();
  let buffer = Buffer.alloc(0), next = 1;
  const failAll = (why) => {
    for (const w of waiting.values()) w.reject(new Error(why));
    waiting.clear();
  };
  child.on("error", (e) => failAll(`REDbridge did not start: ${e.message}`));
  child.on("exit", (c) => failAll(`REDbridge ended (${c})`));
  // Written to after it ended: the line above says so, better than "write EPIPE".
  child.stdin.on("error", () => {});
  child.stdout.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const end = buffer.indexOf("\r\n\r\n");
      if (end < 0) return;
      const length = Number(/content-length:\s*(\d+)/i.exec(buffer.subarray(0, end).toString("latin1"))?.[1]);
      if (buffer.length < end + 4 + length) return;
      const msg = JSON.parse(buffer.subarray(end + 4, end + 4 + length).toString("utf8"));
      buffer = buffer.subarray(end + 4 + length);
      const w = waiting.get(msg.id);
      if (!w) continue;
      waiting.delete(msg.id);
      if (msg.error) w.reject(new Error(msg.error.message));
      else w.resolve(msg.result);
    }
  });
  return {
    call: (method, params) =>
      new Promise((resolve, reject) => {
        const id = next++, body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
        waiting.set(id, { resolve, reject });
        child.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]));
      }),
    stop: () => {
      child.stdin.end();
      setTimeout(() => child.kill(), 2000).unref();
    },
  };
}

/** Collects what is wrong, and says so at the end. */
export function checker() {
  const problems = [];
  return {
    check: (ok, what) => {
      if (!ok) problems.push(what);
      return ok;
    },
    end: (passed) => {
      if (problems.length) {
        console.error(`FAILED:\n  ${problems.join("\n  ")}`);
        process.exitCode = 1;
      } else console.log(`PASSED: ${passed}`);
    },
  };
}

export const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
