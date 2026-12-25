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

/** Accepted form answers come by the hundred: one line per store, person and day, with every answer. */
export function groupedDecided(rows: readonly Confirmation[]): { r: Confirmation; all: Confirmation[] }[] {
  const lines = new Map<string, { r: Confirmation; all: Confirmation[] }>();
  for (const r of rows) {
    const d = r.decided;
    const many = r.kind === 'formAnswer' && d?.decision === 'accepted';
    const key = many
      ? `${r.siteId ?? r.clientId}:${d.by}:${d.at.slice(0, 10)}`
      : `${r.kind}:${r.id}:${d?.at ?? ''}`;
    const line = lines.get(key);
    if (line) line.all.push(r);
    else lines.set(key, { r, all: [r] });
  }
  return [...lines.values()];
}

/** A decided line in words: a form answer as "question: before → after", without an arrow when it had no answer. */
export function changeText(
  r: Confirmation,
  language: 'en' | 'zh',
  answer: (type: string, value: unknown) => string,
): string {
  const c = r.change;
  if (!c) return r.label;
  const said = answer(c.type, c.after);
  const was = c.before === null ? '' : `${answer(c.type, c.before)} → `;
  return `${language === 'zh' ? c.labelZh : r.label}: ${was}${said}`;
}

/** R49: the only value stated where OCS has none is confirmed from the list; between several a person chooses on the store. */
export const onlyValue = (r: Confirmation): string | undefined =>
  r.stated?.used === null && r.stated.values.length === 1 ? r.stated.values[0] : undefined;
