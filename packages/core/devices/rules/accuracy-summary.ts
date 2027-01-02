// D-108 — the figures of the Accuracy Test Report (SOP-DEL-04 CIP-L §5). A counting point may be tested several times: its last
// test counts, or that test summed with those before it where a person said so (`adds`), to reach the number of people. A point
// below what the client accepts is named for a new test, whatever the average says.
import { accuracyPercent, verdict, type Counted } from './accuracy.ts';

export interface Tested extends Counted {
  readonly sn: string | null;
  readonly place: string | null;
  readonly level: 'L1' | 'L2' | 'LD' | null;
  readonly metric: string;
  readonly windowFrom: Date;
  readonly windowTo: Date;
  readonly lowTraffic: boolean;
  /** Summed with the test of this point before it. */
  readonly adds: boolean;
  readonly classes:
    readonly { readonly name: string; readonly system: number; readonly manual: number }[] | null;
}
const total = <T>(rows: readonly T[], of: (x: T) => number) => rows.reduce((n, x) => n + of(x), 0);

/** The result of each counting point, per level and metric. */
export function pointResults<T extends Tested>(tests: readonly T[]) {
  const points = new Map<string, T[]>();
  for (const x of [...tests].sort((a, b) => a.windowTo.getTime() - b.windowTo.getTime())) {
    const key = [(x.place ?? x.sn ?? '').toLowerCase(), x.level, x.metric].join('\n');
    points.set(key, [...(points.get(key) ?? []), x]);
  }
  return [...points.values()].flatMap((all) => {
    const last = all.at(-1);
    if (!last) return [];
    let from = all.length - 1;
    while (from > 0 && all[from]?.adds) from -= 1;
    const counted = all.slice(from);
    const names = [...new Set(counted.flatMap((x) => (x.classes ?? []).map((c) => c.name)))];
    const ofClass = (name: string, side: 'system' | 'manual') =>
      total(counted, (x) => x.classes?.find((c) => c.name === name)?.[side] ?? 0);
    const manualCount = total(counted, (x) => x.manualCount);
    return [
      {
        ...{ name: last.place ?? last.sn ?? '', level: last.level, metric: last.metric },
        systemCount: total(counted, (x) => x.systemCount),
        manualCount,
        classes:
          names.length === 0
            ? null
            : names.map((name) => ({
                name,
                system: ofClass(name, 'system'),
                manual: ofClass(name, 'manual'),
              })),
        // L2 counts twenty people; summed tests that reach them are a full sample.
        lowTraffic: counted.some((x) => x.lowTraffic) && !(last.level === 'L2' && manualCount >= 20),
        /** The tests that count, first to last, and how many were made in all. */
        windows: counted.map((x) => ({ from: x.windowFrom.toISOString(), to: x.windowTo.toISOString() })),
        attempts: all.length,
      },
    ];
  });
}

export function accuracySummary<T extends Tested>(
  tests: readonly T[],
  minOf: (metric: string) => number | null,
) {
  const results = pointResults(tests).map((x) => {
    const percent = accuracyPercent(x);
    return { ...x, percent, verdict: verdict(percent, minOf(x.metric)) };
  });
  const groups = new Map<string, typeof results>();
  for (const x of results) {
    const key = `${x.level ?? ''}\n${x.metric}`;
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  return {
    results,
    totals: [...groups.values()].flatMap((rows) => {
      const [first] = rows;
      if (!first) return [];
      const classes = rows.flatMap((x) => x.classes ?? []);
      const systemCount = total(rows, (x) => x.systemCount);
      const manualCount = total(rows, (x) => x.manualCount);
      const percent = accuracyPercent({ systemCount, manualCount, classes });
      const min = minOf(first.metric);
      return [
        {
          ...{ level: first.level, metric: first.metric, points: rows.length, systemCount, manualCount },
          ...{ percent, minPercent: min, verdict: verdict(percent, min) },
        },
      ];
    }),
    retest: results
      .filter((x) => x.verdict === 'failed')
      .map((x) => ({ place: x.name, metric: x.metric, percent: x.percent })),
  };
}
