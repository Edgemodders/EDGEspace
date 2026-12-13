// The level editor: a custom editor over a `*.edgespace.json` document, one tab per level. The
// page (src/webview/level.ts) draws the level; every change goes through the document, so undo,
// redo, save and the dirty mark are VS Code's own. Ported from EDGEmap's editor.ts.
import * as vscode from "vscode";
import * as crypto from "node:crypto";
import { Hub, LevelSession } from "./session";

export const EDITOR_VIEW_TYPE = "edgespace.editor";

export class LevelEditorProvider implements vscode.CustomTextEditorProvider {
  constructor(private readonly hub: Hub) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const dist = vscode.Uri.joinPath(this.hub.context.extensionUri, "dist", "webview");
    panel.webview.options = { enableScripts: true, localResourceRoots: [dist] };
    const session = new LevelSession(this.hub, document, panel);
    this.hub.sessions.add(session);
    panel.webview.html = pageHtml(panel.webview, vscode.Uri.joinPath(dist, "level.js"), "EDGEspace", "level");

    const subs: vscode.Disposable[] = [
      panel.webview.onDidReceiveMessage((msg) => void session.onMessage(msg)),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() === document.uri.toString() && e.contentChanges.length) session.documentChanged();
      }),
      panel.onDidChangeViewState(() => {
        if (panel.active) this.hub.setActive(session);
      }),
    ];
    panel.onDidDispose(() => {
      for (const s of subs) s.dispose();
      this.hub.sessions.delete(session);
      if (this.hub.active === session) this.hub.setActive([...this.hub.sessions].pop());
    });
    this.hub.setActive(session);
  }
}

/** A page that runs one bundled script, with a policy that lets nothing else in. */
export function pageHtml(webview: vscode.Webview, script: vscode.Uri, title: string, bodyClass: string): string {
  const nonce = crypto.randomBytes(16).toString("base64");
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    "img-src data: blob:",
    "connect-src data: blob:",
    `font-src ${webview.cspSource}`,
  ].join("; ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body class="${bodyClass}">
<script nonce="${nonce}" src="${webview.asWebviewUri(script)}"></script>
</body>
</html>`;
}
