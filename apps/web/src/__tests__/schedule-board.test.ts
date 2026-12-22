import type { InstallationScheduleRow } from '@ocs/contracts';
import { boardLanes } from '@ocs/ui';
import { expect, it } from 'vitest';
import { marketRows, mondayOf } from '../schedule-board.ts';

const row = (siteId: string, countryCode: string, date: string | null, more: object = {}) =>
  ({
    siteId,
    countryCode,
    date,
    name: siteId,
    status: 'confirmed',
    installer: null,
    ...more,
  }) as InstallationScheduleRow;

it('starts on Monday', () => {
  expect(mondayOf('2026-12-22')).toBe('2026-12-21');
  expect(mondayOf('2026-12-21')).toBe('2026-12-21');
  expect(mondayOf('2027-01-03')).toBe('2026-12-28');
});

it('puts the stores of the four weeks on one line per market, with their state', () => {
  const rows = [
    row('a', 'PT', '2026-12-21', { installer: 'Partner A' }),
    row('b', 'PT', '2027-01-17', { status: 'blocked' }),
    row('c', 'ES', '2026-12-24'),
    row('late', 'ES', '2027-01-18'),
    row('none', 'ES', null, { status: 'unscheduled' }),
  ];
  const board = marketRows(rows, '2026-12-21', new Set(['b', 'c']));
  expect(board.map((m) => [m.country, m.installers, m.jobs.map((j) => [j.id, j.day, j.status])])).toEqual([
    ['ES', [], [['c', 3, 'atRisk']]],
    [
      'PT',
      ['Partner A'],
      [
        ['a', 0, 'confirmed'],
        ['b', 27, 'blocked'],
      ],
    ],
  ]);
});

it('puts stores whose bars would cover each other on separate lines', () => {
  const job = (name: string, day: number) => ({ id: name, name, note: '', day, tone: 'ok' as const });
  const lanes = boardLanes([job('b', 2), job('a', 0), job('c', 3), job('d', 9)]);
  expect(lanes.map((l) => [l.job.name, l.lane])).toEqual([
    ['a', 0],
    ['b', 1],
    ['c', 0],
    ['d', 0],
  ]);
});
