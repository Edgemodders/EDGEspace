// A side bar view's Filter, as every EDGE tool's browsing views have it (the owner's rule of
// 2026-12-20): the funnel in the view's header narrows what the view shows, in place. It matches
// exactly what was typed, in the name or the path, every typed word required, in any order; it
// keeps the tree, never adds a row, and stays on with a visible mark until cleared. EDGEspace's
// views have no Search: there is nothing beyond names to search.
import * as vscode from "vscode";
import { filterMessage, filterWords, matchesWords } from "./filterText";

export class ViewFilter {
  private text = "";
  private hides = false;
  /** The view it marks, set once the tree view is made. */
  view?: { message?: string };

  /**
   * @param id the view's short name, as in its commands and its context key (`edgespace.filtered.<id>`)
   * @param what what the view lists, in the plural, for its message ("levels")
   * @param refresh draws the view again
   * @param kept where the words are kept between windows: the workspace's own state
   */
  constructor(readonly id: string, private readonly what: string, private readonly refresh: () => void, private readonly kept?: vscode.Memento) {
    this.text = String(kept?.get(`edgespace.filter.${id}`) ?? "").trim();
    if (this.on) void vscode.commands.executeCommand("setContext", `edgespace.filtered.${id}`, true);
  }

  get on(): boolean {
    return this.words.length > 0;
  }

  get words(): string[] {
    return filterWords(this.text);
  }

  /** The words as typed, for a row's id: a row gets a new one under each filter. */
  get key(): string {
    return this.words.join(" ");
  }

  /** True when a row with these texts (its name, its path) stays. */
  keeps(...texts: (string | undefined)[]): boolean {
    return matchesWords(this.words, texts);
  }

  /** The view tells how many of its rows stayed, each time it lists them. */
  count(shown: number, total: number): void {
    if (this.view) this.view.message = this.on ? filterMessage(this.text, shown, total, this.what) : undefined;
    // The view's welcome text is held back only when the filter is what emptied it: a view with
    // nothing of its own still says so, and still offers its buttons.
    const hides = this.on && total > 0;
    if (hides !== this.hides) void vscode.commands.executeCommand("setContext", `edgespace.filterHides.${this.id}`, (this.hides = hides));
  }

  /** Filter...: asks for the words, with the ones in place to change. An empty answer clears it. */
  async ask(): Promise<void> {
    const typed = await vscode.window.showInputBox({
      title: "Filter",
      prompt: "Words that must all be in the name or in the names of its folders here, in any order. Leave it empty to clear the filter.",
      placeHolder: "Filter...",
      value: this.text,
    });
    if (typed === undefined) return;
    this.set(typed);
  }

  /** Clear the Filter. */
  clear(): void {
    this.set("");
  }

  private set(text: string): void {
    this.text = text.trim();
    void this.kept?.update(`edgespace.filter.${this.id}`, this.text || undefined);
    void vscode.commands.executeCommand("setContext", `edgespace.filtered.${this.id}`, this.on);
    if (!this.on) this.count(0, 0);
    this.refresh();
  }
}
