// D-96: articles link to each other by title, as in any wiki: [[Title]] or [[Title|words shown]].
export function linksOf(body: string): string[] {
  const found = new Map<string, string>();
  for (const [, title = ''] of body.matchAll(/\[\[([^[\]|\n]{1,120})(?:\|[^[\]\n]{1,200})?\]\]/g)) {
    const name = title.trim();
    if (name && !found.has(name.toLowerCase())) found.set(name.toLowerCase(), name);
  }
  return [...found.values()];
}

/** Which article a title leads to: the one that has it now, else the one that had it before it was renamed. */
export function linkResolver(
  current: readonly { id: string; title: string }[],
  earlier: readonly { id: string; title: string }[],
): (title: string) => string | null {
  const ids = new Map([...earlier, ...current].map((a) => [a.title.toLowerCase(), a.id]));
  return (title) => ids.get(title.trim().toLowerCase()) ?? null;
}
