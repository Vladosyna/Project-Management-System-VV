// UX audit (22 Dec): one order across my actions, alerts, stores at risk and cases, so the first line is the first thing
// to do. Now = late, a P0/P1 case or a store that is at risk or whose date has passed; this week = due in 7 days, a case by its ETA; the rest is later.
import { sameWords } from './alert-text.ts';
import type { CaseRow, OpenAction, ProgrammeTrackerRow } from './api.ts';

export const GROUPS = ['now', 'week', 'later'] as const;
export type WorkGroup = (typeof GROUPS)[number];
export interface WorkItem {
  readonly key: string;
  readonly kind: 'alert' | 'action' | 'store' | 'case';
  readonly group: WorkGroup;
  readonly id: string;
  readonly projectId: string | null;
  readonly title: string;
  readonly date: string | null;
  readonly overdue: boolean;
  /** Where an action came from. */
  readonly source?: OpenAction['source'];
  /** Who has it: an OCS user, or a name outside OCS. */
  readonly owner?: OpenAction['owner'];
  /** The stores of one line: the same alert of the same owner (visual audit of 25 Dec). */
  readonly same?: readonly WorkItem[];
  /** The priority of a case. */
  readonly priority?: string;
}

const WEEK_MS = 7 * 86_400_000;
const caseDate = (c: CaseRow) => c.eta ?? c.committedClientDate;
const isLate = (c: CaseRow, today: string) => (caseDate(c) ?? '9999') < today;
const isUrgent = (c: CaseRow) => c.priority === 'P0' || c.priority === 'P1';

export function workList(
  today: string,
  mine: {
    readonly actions: readonly OpenAction[];
    readonly atRisk: readonly ProgrammeTrackerRow[];
    readonly cases: readonly CaseRow[];
  },
): WorkItem[] {
  const weekEnd = new Date(Date.parse(today) + WEEK_MS).toISOString().slice(0, 10);
  const items: WorkItem[] = [
    ...mine.actions.map((a) => ({
      key: `a-${a.id}`,
      kind: a.source.kind === 'alert' ? ('alert' as const) : ('action' as const),
      group: a.overdue ? ('now' as const) : a.due <= weekEnd ? ('week' as const) : ('later' as const),
      id: a.id,
      projectId: a.projectId,
      title: a.title,
      date: a.due,
      overdue: a.overdue,
      source: a.source,
      owner: a.owner,
    })),
    ...mine.atRisk.map((r) => ({
      key: `s-${r.siteId}`,
      kind: 'store' as const,
      group: 'now' as const,
      id: r.siteId,
      projectId: r.projectId,
      title: r.name,
      date: r.plannedInstallationDate,
      overdue: r.plannedInstallationDate !== null && r.plannedInstallationDate < today,
    })),
    // The internal ETA, as in Cases; without one the date promised to the client.
    ...mine.cases.map((c) => ({
      key: `c-${c.id}`,
      kind: 'case' as const,
      group:
        isUrgent(c) || isLate(c, today)
          ? ('now' as const)
          : (caseDate(c) ?? '9999') <= weekEnd
            ? ('week' as const)
            : ('later' as const),
      id: c.id,
      projectId: null,
      title: `${c.number} ${c.title}`,
      date: caseDate(c),
      overdue: isLate(c, today),
      priority: c.priority,
    })),
  ];
  // Within a group the earliest date first; what has no date goes last.
  return items.sort(
    (a, b) =>
      GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) ||
      (a.date ?? '9999').localeCompare(b.date ?? '9999') ||
      a.key.localeCompare(b.key),
  );
}

const MANY = 3;
/** Three stores or more with the same alert and owner are one line, where the most urgent of them stood. */
export function oneLineEach<T extends Pick<WorkItem, 'key' | 'projectId' | 'source' | 'owner'>>(
  items: readonly T[],
): (T & { readonly same?: readonly T[] })[] {
  const keyOf = (x: T) => {
    const rule = x.source && x.projectId ? sameWords(x.source) : null;
    return rule && x.owner ? `${rule}:${'userId' in x.owner ? x.owner.userId : x.owner.name}` : null;
  };
  const by = new Map<string, T[]>();
  for (const x of items) {
    const key = keyOf(x);
    if (key) by.set(key, [...(by.get(key) ?? []), x]);
  }
  return items.flatMap((x) => {
    const same = by.get(keyOf(x) ?? '') ?? [];
    if (same.length < MANY) return [x];
    return same[0] === x ? [{ ...x, key: `g-${x.key}`, same }] : [];
  });
}

export interface Waiting {
  readonly name: string;
  readonly count: number;
  readonly oldest: string;
}

/** Who outside OCS owes us something: how many open actions, and the oldest date. */
export function waitingOnOthers(actions: readonly OpenAction[]): Waiting[] {
  const by = new Map<string, Waiting>();
  for (const a of actions) {
    if ('userId' in a.owner) continue;
    const was = by.get(a.owner.name);
    by.set(a.owner.name, {
      name: a.owner.name,
      count: (was?.count ?? 0) + 1,
      oldest: was && was.oldest < a.due ? was.oldest : a.due,
    });
  }
  return [...by.values()].sort((a, b) => a.oldest.localeCompare(b.oldest));
}
