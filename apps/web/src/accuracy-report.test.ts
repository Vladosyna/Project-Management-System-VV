// D-108 — invented points and counts.
import { expect, it } from 'vitest';
import { accuracyReport } from './accuracy-report.ts';
import type { SiteAccuracy } from './api.ts';

type Result = SiteAccuracy['results'][number];
const result = (name: string, percent: number, over: Partial<Result> = {}): Result => ({
  ...{ name, sn: 'SN-SECRET', level: 'L2', metric: 'traffic', lowTraffic: false, classes: null },
  ...{ windows: [{ from: '2026-12-19T16:00:00Z', to: '2026-12-19T16:30:00Z' }], attempts: 1 },
  ...{ systemCount: percent, manualCount: 100, percent, verdict: 'passed', ...over },
});
const total = (level: Result['level'], metric: Result['metric'], minPercent: number | null = 95) => ({
  ...{ level, metric, points: 2, systemCount: 198, manualCount: 200, percent: 99 },
  ...{ minPercent, verdict: 'passed' as const },
});
const data = (over: Partial<SiteAccuracy>): SiteAccuracy => ({
  ...{
    clientId: 'c',
    thresholds: [],
    tests: [],
    results: [],
    totals: [],
    retest: [],
    notInOperation: [],
    ...over,
  },
});

it('lists the result of each point by level, in the clock of the store, nothing internal', () => {
  const gender = {
    ...{ level: 'LD' as const, metric: 'gender' as const },
    classes: [
      { name: 'female', system: 54, manual: 52 },
      { name: 'male', system: 45, manual: 48 },
    ],
  };
  const r = accuracyReport(
    data({
      results: [
        result('Shop 1', 97, gender),
        result('Door 10', 99),
        result('Door 2', 99, {
          lowTraffic: true,
          windows: [
            { from: '2026-12-18T09:00:00Z', to: '2026-12-18T09:10:00Z' },
            { from: '2026-12-19T09:00:00Z', to: '2026-12-19T09:10:00Z' },
          ],
        }),
      ],
      totals: [total('LD', 'gender', 90), total('L2', 'traffic')],
      notInOperation: [{ id: 'o', place: 'Door 3', reason: 'Store closed' }],
    }),
    'ES',
  );
  expect(r.groups.map((g) => [g.level, g.metric, g.rows.map((x) => x.name)])).toEqual([
    ['L2', 'traffic', ['Door 2', 'Door 10']],
    ['LD', 'gender', ['Shop 1']],
  ]);
  expect(r.groups[0]?.rows[1]?.windows).toEqual([{ day: '2026-12-19', time: '17:00–17:30' }]);
  expect(r.groups[0]?.rows[0]?.windows).toHaveLength(2);
  expect(r.groups[1]?.classes).toEqual(['male', 'female']);
  expect(r.groups[1]?.total.classes[0]).toEqual({ system: 45, manual: 48 });
  expect(r).toMatchObject({
    from: '2026-12-18',
    to: '2026-12-19',
    tested: 3,
    low: true,
    summed: true,
    reached: true,
  });
  expect(r.out).toEqual([{ place: 'Door 3', reason: 'Store closed' }]);
  expect(r.missing).toEqual([]);
  expect(JSON.stringify(r)).not.toContain('SECRET');
});

it('does not say the accuracy is reached while a point is below it or nothing was agreed', () => {
  const retest = [{ place: 'Door 1', metric: 'traffic' as const, percent: 80 }];
  const below = data({ results: [result('Door 1', 80)], totals: [total('L2', 'traffic')], retest });
  expect(accuracyReport(below, 'ES')).toMatchObject({ reached: false, missing: ['retest'] });
  const open = data({
    results: [result('Door 1', 99, { level: null })],
    totals: [total(null, 'traffic', null)],
  });
  expect(accuracyReport(open, 'ES')).toMatchObject({ reached: false, missing: ['noThreshold', 'noLevel'] });
  expect(accuracyReport(data({}), 'ES')).toMatchObject({ reached: false, missing: ['noTests'] });
});
