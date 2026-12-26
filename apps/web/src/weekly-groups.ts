// The weekly report by what happened (audit of 25 Dec): one row per kind of change with its stores and days, so a week
// in which 60 stores moved fits on a page. What was done earlier and only entered this week is counted, not listed.
import type { WeeklyProject } from './api.ts';

export interface WeekStore extends Pick<WeeklyProject, 'siteId' | 'projectId' | 'name'> {
  /** The day the step was done, or the new planned date; null when a date was taken away. */
  readonly on: string | null;
  /** The planned date before; undefined for a step. */
  readonly from?: string | null;
}
export interface WeekRow {
  /** A step, or `date`: the installation date was set or moved. */
  readonly what: string;
  readonly stores: readonly WeekStore[];
}

const FIRST = ['installed', 'accepted', 'date'];
const rank = (what: string) => (FIRST.includes(what) ? FIRST.indexOf(what) : FIRST.length);

export function weekRows(projects: readonly WeeklyProject[], enteredLater = false): WeekRow[] {
  const rows = new Map<string, WeekStore[]>();
  const add = (what: string, store: WeekStore) => rows.set(what, [...(rows.get(what) ?? []), store]);
  for (const { siteId, projectId, name, steps, dates } of projects) {
    const store = { siteId, projectId, name };
    // The steps before it that were recorded together with the installation are part of it (audit, 26 Dec).
    const at = steps.find((s) => s.step === 'installed')?.recordedOn;
    const own = steps.filter((s) => FIRST.includes(s.step) || s.recordedOn !== at);
    for (const s of own) if (s.enteredLater === enteredLater) add(s.step, { ...store, on: s.doneOn });
    // Moved twice in one week: one move, from the first date to the last.
    const moves = dates.filter((d) => d.enteredLater === enteredLater);
    const [first, last] = [moves[0], moves.at(-1)];
    if (first && last && first.from !== last.to) add('date', { ...store, on: last.to, from: first.from });
  }
  return [...rows]
    .map(([what, stores]) => ({
      what,
      stores: stores.sort((a, b) => (a.on ?? '').localeCompare(b.on ?? '') || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => rank(a.what) - rank(b.what) || b.stores.length - a.stores.length);
}
