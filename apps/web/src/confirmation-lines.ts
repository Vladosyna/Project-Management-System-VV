// The lines of Decisions, for its page and the number in the menu.
import type { Confirmation } from './api.ts';

/** Suggested form answers are decided field by field on the Forms tab: one line per store, with their number. */
export function grouped(rows: readonly Confirmation[]): { r: Confirmation; n: number }[] {
  const out: { r: Confirmation; n: number }[] = [];
  const forms = new Map<string, { r: Confirmation; n: number }>();
  for (const r of rows) {
    if (r.kind !== 'formAnswer') out.push({ r, n: 1 });
    else {
      const key = r.siteId ?? r.clientId;
      const g = forms.get(key) ?? { r, n: 0 };
      g.n += 1;
      if (!forms.has(key)) {
        forms.set(key, g);
        out.push(g);
      }
    }
  }
  return out;
}

/** Accepted form answers come by the hundred: one line per store, person and day, with their number. */
export function groupedDecided(rows: readonly Confirmation[]): { r: Confirmation; n: number }[] {
  const lines = new Map<string, { r: Confirmation; n: number }>();
  for (const r of rows) {
    const d = r.decided;
    const many = r.kind === 'formAnswer' && d?.decision === 'accepted';
    const key = many
      ? `${r.siteId ?? r.clientId}:${d.by}:${d.at.slice(0, 10)}`
      : `${r.kind}:${r.id}:${d?.at ?? ''}`;
    const line = lines.get(key);
    if (line) line.n += 1;
    else lines.set(key, { r, n: 1 });
  }
  return [...lines.values()];
}
