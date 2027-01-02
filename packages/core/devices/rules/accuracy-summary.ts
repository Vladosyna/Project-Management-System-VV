// D-108 — the figures of the Accuracy Test Report (SOP-DEL-04 CIP-L §5): only the last test of each counting point counts,
// summed per level. A point below what the client accepts is named for a new test, whatever the average says.
import { accuracyPercent, verdict, type Counted } from './accuracy.ts';

export interface Tested extends Counted {
  readonly sn: string | null;
  readonly place: string | null;
  readonly level: 'L1' | 'L2' | 'LD' | null;
  readonly metric: string;
  readonly windowTo: Date;
}
const nameOf = (x: Tested) => x.place ?? x.sn ?? '';

/** The last test per counting point, level and metric. */
export function lastTests<T extends Tested>(tests: readonly T[]): T[] {
  const last = new Map<string, T>();
  for (const x of [...tests].sort((a, b) => a.windowTo.getTime() - b.windowTo.getTime()))
    last.set([nameOf(x).toLowerCase(), x.level, x.metric].join('\n'), x);
  return [...last.values()];
}

export function accuracySummary(tests: readonly Tested[], minOf: (metric: string) => number | null) {
  const last = lastTests(tests);
  const groups = new Map<string, Tested[]>();
  for (const x of last) {
    const key = `${x.level ?? ''}\n${x.metric}`;
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  const sum = (rows: readonly Tested[], of: (x: Tested) => number) => rows.reduce((n, x) => n + of(x), 0);
  return {
    totals: [...groups.values()].flatMap((rows) => {
      const [first] = rows;
      if (!first) return [];
      const classes = rows.flatMap((x) => x.classes ?? []);
      const systemCount = sum(rows, (x) => x.systemCount);
      const manualCount = sum(rows, (x) => x.manualCount);
      const percent = accuracyPercent({ systemCount, manualCount, classes });
      const min = minOf(first.metric);
      return [
        {
          ...{ level: first.level, metric: first.metric, points: rows.length, systemCount, manualCount },
          ...{ percent, minPercent: min, verdict: verdict(percent, min) },
        },
      ];
    }),
    retest: last
      .filter((x) => verdict(accuracyPercent(x), minOf(x.metric)) === 'failed')
      .map((x) => ({ place: nameOf(x), metric: x.metric, percent: accuracyPercent(x) })),
  };
}
