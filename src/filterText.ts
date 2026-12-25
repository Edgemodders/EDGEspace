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
 * The id and the open state of a row that holds others. A row the filter keeps only for what is in
 * it is open, so the match shows; it has an id of its own under that filter, since VS Code keeps a
 * row's open state by its id. Any other row is as the modder left it.
 */
export function holderRow(id: string, words: readonly string[], own: string, folded: boolean): { id: string; open: boolean; forMatch: boolean } {
  const forMatch = words.length > 0 && !matchesWords(words, [own]);
  return forMatch ? { id: `${id}:for:${words.join(" ")}`, open: true, forMatch } : { id, open: !folded, forMatch };
}

/** What a view's message says while its filter is on: how many stayed, or that the filter emptied it. */
export function filterMessage(text: string, shown: number, total: number, what: string): string | undefined {
  if (!total) return undefined;
  const typed = `"${text.trim()}"`;
  if (!shown) return `The filter ${typed} hides all ${total} ${what}. Clear the Filter to see ${total === 1 ? "it" : "them"}.`;
  return `Filter ${typed}: ${shown} of ${total} ${what} shown.`;
}
