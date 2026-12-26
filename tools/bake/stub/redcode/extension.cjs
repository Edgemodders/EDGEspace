// A stand-in for REDcode in check-command.mjs: the parts of its API that EDGEspace uses, over a real
// REDbridge on the real game. ES_BRIDGE is REDbridge.exe, ES_GAME the game folder, ES_PROJECT the
// open project.
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let bridge;
exports.activate = async () => {
  const { startBridge } = await import(pathToFileURL(path.join(__dirname, "..", "..", "bridge.mjs")).href);
  bridge = startBridge(process.env.ES_BRIDGE, process.env.ES_GAME);
  return {
    apiVersion: 1,
    bridge: () => ({ running: true, request: (method, params) => bridge.call(method, params ?? {}) }),
    gamePath: () => process.env.ES_GAME,
    project: () => ({ dir: process.env.ES_PROJECT }),
    onDidChangeProject: () => ({ dispose() {} }),
  };
};
exports.deactivate = () => bridge?.stop();
