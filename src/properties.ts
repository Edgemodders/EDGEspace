// The Properties view: the sheet of whatever is selected in the level in front (the level itself,
// its ground, boundary, sky or sun, an object, a marker, a zip line). The page
// (src/webview/props.ts) draws the form; a changed field comes back as a patch and goes into the
// document. Ported from EDGEmap's properties.ts.
import * as vscode from "vscode";
import { pageHtml } from "./editor";
import { Hub } from "./session";
import { Selection, findItem, patchItem } from "./model";
import { modelFiles } from "./levelFiles";

export class PropertiesView implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private ready = false;

  constructor(private readonly hub: Hub) {
    hub.onChange(() => this.show());
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.ready = false;
    const dist = vscode.Uri.joinPath(this.hub.context.extensionUri, "dist", "webview");
    view.webview.options = { enableScripts: true, localResourceRoots: [dist] };
    view.webview.html = pageHtml(view.webview, vscode.Uri.joinPath(dist, "props.js"), "Properties", "props");
    view.webview.onDidReceiveMessage((msg) => void this.onMessage(msg));
    view.onDidDispose(() => {
      this.view = undefined;
      this.ready = false;
    });
  }

  private show(): void {
    if (!this.view || !this.ready) return;
    const s = this.hub.active;
    const selection: Selection | undefined = s ? s.selection ?? { kind: "level", id: "" } : undefined;
    void this.view.webview.postMessage({
      type: "show",
      selection: selection ?? null,
      item: s && selection ? findItem(s.level, selection) ?? null : null,
      level: s?.level ?? null,
      error: s?.error ?? null,
      counts: s?.counts ?? { total: 0, chunks: 0, objects: {} },
      models: s?.file ? modelFiles(s.file) : [],
      known: s ? s.known().map((k) => ({ id: k.id, name: k.name, markers: k.markers })) : [],
    });
  }

  private async onMessage(msg: { type: string; [k: string]: unknown }): Promise<void> {
    const s = this.hub.active;
    if (msg.type === "ready") {
      this.ready = true;
      this.show();
      return;
    }
    if (!s) return;
    switch (msg.type) {
      case "patch":
        await s.update((level) => patchItem(level, msg.selection as Selection, msg.patch as Record<string, unknown>));
        // A change that was refused leaves the form showing what was typed: show the level again.
        this.show();
        break;
      case "command":
        await vscode.commands.executeCommand(String(msg.command), ...((msg.args as unknown[]) ?? []));
        break;
    }
  }
}
