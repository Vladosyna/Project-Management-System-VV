// The weekly report by what changed (visual audit, 23 Dec, step 4): stores with exactly the same changes stand on one line,
// so a week in which 60 stores moved fits on a few pages.
import type { WeeklyProject } from './api.ts';

export interface WeeklyGroup {
  readonly key: string;
  readonly stores: readonly Pick<WeeklyProject, 'siteId' | 'projectId' | 'name'>[];
  readonly steps: WeeklyProject['steps'];
  readonly dates: WeeklyProject['dates'];
}

/** Largest group first; stores keep the order they came in. */
export function groupWeek(projects: readonly WeeklyProject[]): WeeklyGroup[] {
  const groups = new Map<string, WeeklyProject[]>();
  for (const p of projects) {
    const key = JSON.stringify([
      p.steps.map((s) => [s.step, s.doneOn, s.recordedOn]),
      p.dates.map((d) => [d.from, d.to, d.changedOn]),
    ]);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups]
    .flatMap(([key, stores]) => {
      const first = stores[0];
      return first ? [{ key, stores, steps: first.steps, dates: first.dates }] : [];
    })
    .sort((a, b) => b.stores.length - a.stores.length);
}
