// The lines of Decisions, for its page and the number in the menu.
import type { Confirmation } from './api.ts';

/** Suggested form answers: one line per form (their label is its request), with the ids of its suggestions. */
export function grouped(rows: readonly Confirmation[]): { r: Confirmation; n: number; ids: string[] }[] {
  const out: { r: Confirmation; n: number; ids: string[] }[] = [];
  const forms = new Map<string, { r: Confirmation; n: number; ids: string[] }>();
  for (const r of rows) {
    if (r.kind !== 'formAnswer') out.push({ r, n: 1, ids: [r.id] });
    else {
      const g = forms.get(r.label) ?? { r, n: 0, ids: [] };
      g.n += 1;
      g.ids.push(r.id);
      if (!forms.has(r.label)) {
        forms.set(r.label, g);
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
