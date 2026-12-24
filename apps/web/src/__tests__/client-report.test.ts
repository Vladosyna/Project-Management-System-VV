// D-54, visual audit of 23 Dec (items 1 and 2): one store of each kind, and what the client reads about it.
import { expect, it } from 'vitest';
import type { CaseRow, ProgrammeTrackerRow } from '../api.ts';
import { clientReport, clientTickets } from '../client-report.ts';

const store = (name: string, over: Partial<ProgrammeTrackerRow> = {}): ProgrammeTrackerRow => ({
  ...{ siteId: name, projectId: `CLIENTA-ES-MAD-${name}`, name, clientId: 'a', programmeId: null },
  ...{ countryCode: 'ES', cityName: 'Madrid', standard: 'S', stage: null, gates: [], status: 'open' },
  ...{ plannedInstallationDate: null, workingDaysToInstallation: null, readinessAtRisk: false },
  ...over,
});
const rows = [
  store('closed', { status: 'closed' }),
  store('held', { status: 'on_hold', plannedInstallationDate: '2027-01-05' }),
  store('passed', { plannedInstallationDate: '2026-12-20', readinessAtRisk: true }),
  store('today', { plannedInstallationDate: '2026-12-23', readinessAtRisk: true }),
  store('later', { plannedInstallationDate: '2027-03-01', countryCode: 'PT' }),
  store('none'),
  store('fresh', { stage: 'installed', stepDates: { installed: '2026-12-18' } }),
  store('old', { stage: 'accepted', stepDates: { installed: '2026-11-01' } }),
];
const names = (stores: readonly { name: string }[]) => stores.map((s) => s.name);

it('leaves closed stores out, counts stores on hold apart, and never shows a passed date as coming', () => {
  const r = clientReport(rows, '2026-12-23');
  expect(names(r.stores)).not.toContain('closed');
  expect(names(r.upcoming)).toEqual(['today']);
  expect(r.total).toMatchObject({ installed: 2, dated: 2, preparing: 2, onHold: 1, next: { name: 'today' } });
  expect(r.total.installed + r.total.dated + r.total.preparing + r.total.onHold).toBe(r.stores.length);
  expect(r.lastWeek).toBe(1);
  expect(r.countries.map((c) => c.code)).toEqual(['ES', 'PT']);
  expect(names(r.attention.passed)).toEqual(['passed']);
  expect(names(r.attention.atRisk)).toEqual(['today']);
  expect(names(r.attention.noDate)).toEqual(['none']);
  expect(r.stores.find((s) => s.name === 'passed')?.date).toBeNull();
});

it('a date sources disagree on is not printed as a date, until the store is installed (R49)', () => {
  const doubt = { dateToConfirm: true, plannedInstallationDate: '2027-01-05' };
  const r = clientReport(
    [store('doubt', { ...doubt, readinessAtRisk: true }), store('done', { ...doubt, stage: 'installed' })],
    '2026-12-23',
  );
  expect(r.stores.map((s) => [s.name, s.state, s.date])).toEqual([
    ['done', 'installed', null],
    ['doubt', 'toConfirm', null],
  ]);
  expect(names(r.toConfirm)).toEqual(['doubt']);
  expect(r.total).toMatchObject({ installed: 1, dated: 0, preparing: 1, next: undefined });
  expect([r.upcoming, r.attention.atRisk, r.attention.noDate]).toEqual([[], [], []]);
});

it('prints only tickets of this client that are visible and have a title written for the client', () => {
  const c = (number: string, over: object) =>
    ({
      number,
      clientCode: 'CLIENTA',
      visibility: 'client',
      status: 'new',
      siteId: 's1',
      clientTitle: 'T',
      ...over,
    }) as CaseRow;
  const cases = [
    c('1', {}),
    c('2', { clientTitle: null }),
    c('3', { visibility: 'internal' }),
    c('4', { clientCode: 'CLIENTB' }),
    c('5', { status: 'closed' }),
    c('6', { siteId: null }),
  ];
  const numbers = (list: readonly CaseRow[]) => list.map((x) => x.number);
  expect(numbers(clientTickets(cases, 'CLIENTA', null).shown)).toEqual(['1', '6']);
  expect(numbers(clientTickets(cases, 'CLIENTA', new Set(['s1'])).shown)).toEqual(['1']);
  expect(numbers(clientTickets(cases, 'CLIENTA', null).untitled)).toEqual(['2']);
});
