import { boardLanes } from '@ocs/ui';
import { expect, it } from 'vitest';
import type { ScheduledStore } from '../api.ts';
import { marketRows, mondayOf } from '../schedule-board.ts';

const row = (siteId: string, countryCode: string, date: string | null, more: object = {}) =>
  ({
    siteId,
    countryCode,
    date,
    name: siteId,
    status: 'confirmed',
    installer: null,
    installedOn: null,
    ...more,
  }) as ScheduledStore;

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

it('a job on a public holiday of its market says so; the same day elsewhere does not', () => {
  const rows = [row('a', 'PT', '2026-12-25'), row('b', 'JP', '2026-12-25')];
  const board = marketRows(rows, '2026-12-21', new Set(['a']), [{ date: '2026-12-25', countryCode: 'PT' }]);
  expect(board.map((m) => [m.country, m.holidays, m.jobs[0]?.status, m.jobs[0]?.tone])).toEqual([
    ['JP', [], 'confirmed', 'ok'],
    ['PT', [4], 'holiday', 'breach'],
  ]);
});

it('an installed store stands on its real day, whatever its plan and the holidays say', () => {
  const rows = [
    row('moved', 'PT', '2026-12-31', { status: 'tentative', installedOn: '2026-12-25' }),
    row('unplanned', 'PT', null, { status: 'unscheduled', installedOn: '2026-12-22' }),
    row('before', 'PT', '2026-12-31', { installedOn: '2026-12-03' }),
  ];
  const board = marketRows(rows, '2026-12-21', new Set(['moved']), [
    { date: '2026-12-25', countryCode: 'PT' },
  ]);
  expect(board[0]?.jobs.map((j) => [j.id, j.day, j.status, j.tone])).toEqual([
    ['moved', 4, 'installed', 'ok'],
    ['unplanned', 1, 'installed', 'ok'],
  ]);
});

it('puts stores whose bars would cover each other on separate lines', () => {
  const job = (name: string, day: number) => ({ id: name, name, note: '', day, tone: 'ok' as const });
  const lanes = boardLanes([job('b', 2), job('a', 0), job('c', 4), job('d', 9)], 10);
  // The name of the last one stands before its day: nothing runs off the board.
  expect(lanes.map((l) => [l.job.name, l.lane, l.from, l.before])).toEqual([
    ['a', 0, 0, false],
    ['b', 1, 2, false],
    ['c', 0, 4, false],
    ['d', 1, 6, true],
  ]);
});
