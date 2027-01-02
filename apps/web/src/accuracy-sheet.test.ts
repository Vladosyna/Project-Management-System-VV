// D-108 — invented points and counts.
import { expect, it } from 'vitest';
import {
  hasSeveral,
  readAccuracySheet,
  sheetDay,
  sheetTime,
  sumTests,
  type SheetTest,
} from './accuracy-sheet.ts';

const sheet = (...lines: string[][]) => lines.map((l) => l.join('\t')).join('\n');
const HEAD = [
  '序号',
  '门店',
  '点位',
  '点位等级',
  '日期',
  '开始时间',
  '结束时间',
  '系统人次',
  '人工人次',
  '准确率',
];

it('reads the engineers’ sheet: the clock of the store, low traffic marked, sums below the table left alone', () => {
  const r = readAccuracySheet(
    sheet(
      [...HEAD, '是否通过', '备注'],
      ['1', 'Mall 1', 'Door 1', 'L1', '2026-12-19 00:00:00', '17:00:00', '17:30:00', '101', '100', '99%'],
      ['2', 'Mall 1', 'Shop 7', 'L2', '2026/12/19', '9:05', '9:40', '12', '12', '100%', '通过', 'Quiet'],
      ['', '', '', '', '', '', '', '113', '112'],
    ),
    'ES',
  );
  expect(r).toMatchObject({ refused: [], stores: ['Mall 1'], unknown: [], problem: null });
  const window = { windowFrom: '2026-12-19T16:00:00.000Z', windowTo: '2026-12-19T16:30:00.000Z' };
  expect(r.tests).toEqual([
    { place: 'Door 1', level: 'L1', metric: 'traffic', systemCount: 101, manualCount: 100, ...window },
    expect.objectContaining({ place: 'Shop 7', lowTraffic: true, note: 'Quiet' }),
  ]);
});

it('one line with passages, gender and age gives three tests', () => {
  const head = [
    'Counting point',
    'Level',
    'Date',
    'Window',
    'System',
    'Manual',
    'Male system',
    'Male manual',
  ];
  const more = ['Female system', 'Female manual', '19–35 system', '19–35 manual', '56+ system', '56+ manual'];
  const values = ['Shop 1', 'LD', '19.12.2026', '17:00 – 18:00', '61', '60', '20', '22', '40', '38'];
  const r = readAccuracySheet(sheet([...head, ...more], [...values, '50', '49', '10', '11']), 'ES');
  expect(r.tests.map((x) => [x.metric, x.systemCount, x.manualCount])).toEqual([
    ['traffic', 61, 60],
    ['gender', 60, 60],
    ['age', 60, 60],
  ]);
  expect(r.tests[1]?.classes).toEqual([
    { name: 'male', system: 20, manual: 22 },
    { name: 'female', system: 40, manual: 38 },
  ]);
});

it('names what it cannot read', () => {
  const ok = ['1', '', 'Door 1', 'L1', '2026-12-19', '17:00', '17:30', '101', '100'];
  const but = (n: number, value: string) => ok.map((v, i) => (i === n ? value : v));
  const r = readAccuracySheet(
    sheet([...HEAD, 'Weather'], but(2, ''), but(3, 'L9'), but(5, '18:00'), but(8, '0'), but(7, '1o1')),
    'ES',
  );
  expect(r.refused.map((x) => [x.line, x.problem])).toEqual([
    [2, 'place'],
    [3, 'level'],
    [4, 'time'],
    [5, 'count'],
    [6, 'count'],
  ]);
  expect(r).toMatchObject({ tests: [], unknown: ['Weather'] });
  expect(readAccuracySheet('a\tb\n1\t2', 'ES').problem).toBe('columns');
  expect(readAccuracySheet('', 'ES').problem).toBe('empty');
});

it('dates are day first unless the year leads; hours with am and pm', () => {
  expect([sheetDay('5/12/2026'), sheetDay('2026-1-5'), sheetDay('soon')]).toEqual([
    '2026-12-05',
    '2026-01-05',
    undefined,
  ]);
  expect([sheetTime('5:00 PM'), sheetTime('12:10 am'), sheetTime('25:00')]).toEqual([
    '17:00',
    '00:10',
    undefined,
  ]);
});

it('sums the tests of a point in the order of time, alone or with the ones recorded before', () => {
  const at = (place: string, hour: string): SheetTest => ({
    ...{ place, metric: 'traffic', systemCount: 10, manualCount: 10 },
    ...{ windowFrom: `2026-12-19T${hour}:00:00Z`, windowTo: `2026-12-19T${hour}:10:00Z` },
  });
  const tests = [at('Door 1', '12'), at('Door 2', '11'), at('door 1', '10')];
  expect([hasSeveral(tests), hasSeveral(tests.slice(1))]).toEqual([true, false]);
  const adds = (how: 'last' | 'these' | 'all') =>
    sumTests(tests, how).map((x) => `${String(x.place)} ${x.adds ? '+' : ''}`.trim());
  expect(adds('last')).toEqual(['door 1', 'Door 2', 'Door 1']);
  expect(adds('these')).toEqual(['door 1', 'Door 2', 'Door 1 +']);
  expect(adds('all')).toEqual(['door 1 +', 'Door 2 +', 'Door 1 +']);
});
