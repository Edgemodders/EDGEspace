// What a view's Filter matches and says, apart from VS Code so it can be tested: exactly what was
// typed, every word required, in any order, in the name or the path.

/** The typed words, lower case. Empty when the filter is off. */
export function filterWords(text: string): string[] {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

/** True when every word is in one of the texts. With no words everything matches. */
export function matchesWords(words: readonly string[], texts: readonly (string | undefined)[]): boolean {
  if (!words.length) return true;
  const hay = texts.filter(Boolean).join("\n").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/**
 * A path as the filter reads it: below the view's own folder, with forward slashes and without the
 * file's ending, so the folders above the view and "json" or "glb" never match every row.
 */
export function filterPath(file: string, root?: string): string {
  let p = file.replace(/\\/g, "/");
  const r = root ? root.replace(/\\/g, "/").replace(/\/+$/, "") : "";
  if (r && p.toLowerCase().startsWith(`${r.toLowerCase()}/`)) p = p.slice(r.length + 1);
  else if (r) p = p.split("/").pop() ?? p;
  return p.replace(/(\.edgespace\.(json|asset)|\.[a-z0-9]+)$/i, "");
}

/**
 * Which of a view's rows that hold others are open. VS Code forgets whether a row was open once a
 * filter has hidden it, and draws it again at its first state (found by EDGEfx, 2026-12-20), so the
 * view keeps what the modder opened or folded and gives it back to a row that returns.
 *
 * A row the filter keeps only for what is in it is opened, so the match shows, under an id of its
 * own for those words (VS Code keeps a row's open state by its id). A row folded by hand while a
 * filter is on stays folded, whatever the words change to and after Clear, until a new filter
 * finds something in it (the owner's rule for every tool, 2026-12-25).
 */
export class HeldRows {
  private readonly left = new Map<string, boolean>();
  /** The rows folded by hand since the filter came on, by their own ids. */
  private readonly foldedNow = new Set<string>();

  /** @param usual whether a row nobody has touched is open */
  constructor(private readonly usual: boolean) {}

  /** @param itself true when the row matches the words by itself, not only for what is in it */
  row(id: string, words: readonly string[], itself: boolean): { id: string; open: boolean } {
    if (!words.length || itself) return { id, open: this.left.get(id) ?? this.usual };
    return { id: `${id}:for:${words.join(" ")}`, open: !this.foldedNow.has(id) };
  }

  /** The row was opened or folded in the view. */
  note(id: string, words: readonly string[], itself: boolean, open: boolean): void {
    if (words.length) {
      const again = this.foldedNow.delete(id);
      if (!open) this.foldedNow.add(id);
      // The filter opens a row for its match itself: opening one is the modder's only after a fold.
      else if (!itself && !again) return;
    }
    this.left.set(id, open);
  }

  /** The filter was cleared: the next one opens the rows its matches are in. */
  cleared(): void {
    this.foldedNow.clear();
  }
}

/** What a view's message says while its filter is on: how many stayed, or that the filter emptied it. */
export function filterMessage(text: string, shown: number, total: number, what: string): string | undefined {
  if (!total) return undefined;
  const typed = `"${text.trim()}"`;
  if (!shown) return `The filter ${typed} hides all ${total} ${what}. Clear the Filter to see ${total === 1 ? "it" : "them"}.`;
  return `Filter ${typed}: ${shown} of ${total} ${what} shown.`;
}
