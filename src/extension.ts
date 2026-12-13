// EDGEspace's extension, at S0: the side bar's Levels view (empty, with a link to the plan) and one
// command. The editor comes with the phases in docs/design.md.
import * as vscode from "vscode";
import { DOCS_URL } from "./links";

/** The Levels view has no rows yet; its welcome text (package.json) says so. */
class LevelsView implements vscode.TreeDataProvider<never> {
  getTreeItem(): vscode.TreeItem {
    throw new Error("The Levels view has no rows yet");
  }
  getChildren(): never[] {
    return [];
  }
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("edgespace.levels", new LevelsView()),
    vscode.commands.registerCommand("edgespace.openDocs", () => vscode.env.openExternal(vscode.Uri.parse(DOCS_URL))),
  );
}

export function deactivate(): void {}
