// D-108 (SOP-DEL-04 CIP-L §5): the Accuracy Test Report from the tests OCS holds: the result of each counting point, by level,
// with the sums, the points not in operation and the conclusion. Picked field by field: no note, serial number, case or name of a
// tester goes to the client. What is missing comes apart, for staff, and is never printed.
import type { SiteAccuracy } from './api.ts';
import { storeClock } from './store-time.ts';

type Result = SiteAccuracy['results'][number];
type Metric = Result['metric'];
export interface ReportRow {
  readonly name: string;
  /** The tests behind the result, on the clock of the store; several were summed. */
  readonly windows: readonly { readonly day: string; readonly time: string }[];
  readonly system: number;
  readonly manual: number;
  readonly percent: number;
  /** Fewer people passed than the level asks for. */
  readonly low: boolean;
  /** In the order of the group's `classes`. */
  readonly classes: readonly { readonly system: number; readonly manual: number }[];
}
export interface ReportGroup {
  readonly level: Result['level'];
  readonly metric: Metric;
  readonly classes: readonly string[];
  readonly rows: readonly ReportRow[];
  readonly total: ReportRow;
  readonly min: number | null;
}
type Gap = 'noTests' | 'noThreshold' | 'noLevel' | 'retest';

const ORDER = ['L1', 'L2', 'LD', null];
const METRICS: readonly Metric[] = [
  ...(['traffic', 'people_in', 'people_out', 'gender', 'age'] as const),
  ...(['queue', 'engagement'] as const),
];
const CLASSES = ['male', 'female', '56+', '36-55', '19-35', '13-18', '7-12', '0-6'];
const rank = (name: string) => (CLASSES.includes(name) ? CLASSES.indexOf(name) : CLASSES.length);

export function accuracyReport(data: SiteAccuracy, countryCode: string) {
  const groups = data.totals
    .map((total): ReportGroup => {
      const tests = data.results.filter((x) => x.level === total.level && x.metric === total.metric);
      const classes = [...new Set(tests.flatMap((x) => (x.classes ?? []).map((c) => c.name)))].sort(
        (a, b) => rank(a) - rank(b) || a.localeCompare(b),
      );
      const rows = tests
        .map((x): ReportRow => {
          return {
            name: x.name,
            windows: x.windows.map((w) => {
              const [from, to] = [storeClock(w.from, countryCode), storeClock(w.to, countryCode)];
              return { day: from.day, time: `${from.time}–${to.time}` };
            }),
            ...{ system: x.systemCount, manual: x.manualCount, percent: x.percent, low: x.lowTraffic },
            classes: classes.map((name) => {
              const c = x.classes?.find((y) => y.name === name);
              return { system: c?.system ?? 0, manual: c?.manual ?? 0 };
            }),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const sum = (side: 'system' | 'manual', n: number) =>
        rows.reduce((all, r) => all + (r.classes[n]?.[side] ?? 0), 0);
      return {
        ...{ level: total.level, metric: total.metric, classes, rows, min: total.minPercent },
        total: {
          ...{ name: '', windows: [], low: false },
          ...{ system: total.systemCount, manual: total.manualCount, percent: total.percent },
          classes: classes.map((_, n) => ({ system: sum('system', n), manual: sum('manual', n) })),
        },
      };
    })
    .sort(
      (a, b) =>
        ORDER.indexOf(a.level) - ORDER.indexOf(b.level) ||
        METRICS.indexOf(a.metric) - METRICS.indexOf(b.metric),
    );
  const days = groups.flatMap((g) => g.rows.flatMap((r) => r.windows.map((w) => w.day))).sort();
  const tested = new Set(groups.flatMap((g) => g.rows.map((r) => r.name.toLowerCase())));
  const out = data.notInOperation.filter((p) => !tested.has(p.place.toLowerCase()));
  const gaps: readonly (readonly [Gap, boolean])[] = [
    ['noTests', groups.length === 0],
    ['noThreshold', groups.some((g) => g.min === null)],
    ['noLevel', groups.some((g) => g.level === null)],
    ['retest', data.retest.length > 0],
  ];
  return {
    groups,
    from: days[0] ?? null,
    to: days.at(-1) ?? null,
    tested: tested.size,
    out: out.map(({ place, reason }) => ({ place, reason })),
    retest: data.retest.map((x) => ({ name: x.place, metric: x.metric, percent: x.percent })),
    /** Every point reaches what the client accepts, and that is set for everything tested. */
    reached: groups.length > 0 && data.retest.length === 0 && groups.every((g) => g.min !== null),
    summed: groups.some((g) => g.rows.some((r) => r.windows.length > 1)),
    low: groups.some((g) => g.rows.some((r) => r.low)),
    missing: gaps.flatMap(([key, found]) => (found ? [key] : [])),
  };
}
