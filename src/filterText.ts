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

/** What a view's message says while its filter is on: how many stayed, or that the filter emptied it. */
export function filterMessage(text: string, shown: number, total: number, what: string): string {
  const typed = `"${text.trim()}"`;
  if (!total) return `Filter ${typed} is on. There is nothing here to filter.`;
  if (!shown) return `The filter ${typed} hides all ${total} ${what}. Clear the Filter to see ${total === 1 ? "it" : "them"}.`;
  return `Filter ${typed}: ${shown} of ${total} ${what} shown.`;
}
