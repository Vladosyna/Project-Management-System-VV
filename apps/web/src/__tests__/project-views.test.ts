import { describe, expect, it } from 'vitest';
import type { ProgrammeTrackerRow } from '../api.ts';
import {
  gateMarks,
  inView,
  quotedWithoutDate,
  storeCounts,
  viewCounts,
  type ViewFacts,
} from '../project-views.ts';
import { countryName, dayLabel } from '../dates.ts';
import { withParams } from '../use-address.ts';

const row = (siteId: string, over: Partial<ProgrammeTrackerRow> = {}): ProgrammeTrackerRow => ({
  siteId,
  projectId: `CLIENTA-ES-MAD-${siteId}`,
  name: `Site ${siteId}`,
  clientId: 'c',
  programmeId: null,
  countryCode: 'ES',
  cityName: 'Madrid',
  standard: 'S',
  stage: null,
  gates: [],
  plannedInstallationDate: null,
  workingDaysToInstallation: null,
  readinessAtRisk: false,
  status: 'open',
  ...over,
});
const facts: ViewFacts = {
  today: '2026-12-22',
  pmOf: new Map([['1', 'p']]),
  hasStep: (id) => id === 'CLIENTA-ES-MAD-2',
  hasPo: (id) => id === '1',
  toCalibrate: (id) => id === '5',
  camerasToCheck: (id) => id === '3' || id === '4',
};

describe('project views', () => {
  it('counts stores with no date, no PM, no PO and installing within 14 days', () => {
    const rows = [
      row('1', { plannedInstallationDate: '2027-01-05', readinessAtRisk: true }),
      row('2', { plannedInstallationDate: '2027-01-06' }),
      row('3'),
      row('4', { status: 'on_hold' }),
    ];
    expect(Object.fromEntries(viewCounts(rows, facts).map((v) => [v.view, v.count]))).toEqual({
      toInstall: 3,
      all: 3,
      soon: 1,
      atRisk: 1,
      noDate: 1,
      noPm: 2,
      noStep: 2,
      noPo: 2,
      paused: 1,
      cameras: 1,
    });
  });

  it('counts every store in work once, and a date that is gone apart', () => {
    const rows = [
      row('1', { plannedInstallationDate: '2026-12-21' }),
      row('2', { plannedInstallationDate: '2026-12-22' }),
      row('3'),
      row('4', { stage: 'installed', plannedInstallationDate: '2026-12-01' }),
      row('5', { stage: 'accepted' }),
      row('6', { status: 'closed', plannedInstallationDate: '2026-12-01' }),
    ];
    const n = storeCounts(rows, facts.today);
    expect(n).toEqual({ all: 5, installed: 2, passed: 1, undated: 1, dated: 1 });
    expect(rows.filter((r) => inView(r, 'passed', facts)).map((r) => r.siteId)).toEqual(['1']);
    expect(rows.filter((r) => inView(r, 'noDate', facts))).toHaveLength(n.undated);
  });

  it('an installed store waits for neither a date nor a PO', () => {
    const done = row('9', { stage: 'installed' });
    expect(inView(done, 'noDate', facts)).toBe(false);
    expect(inView(done, 'noPo', facts)).toBe(false);
    expect(inView({ ...done, siteId: '5' }, 'calibration', facts)).toBe(true);
  });

  it('an empty view is left out, but for the first, All and the one that is open', () => {
    const rows = [row('1', { stage: 'installed' })];
    const views = (open?: 'noDate') => viewCounts(rows, facts, open).map((v) => v.view);
    expect(views()).toEqual(['toInstall', 'installed', 'all']);
    expect(views('noDate')).toContain('noDate');
  });

  it('leaves out views the person has no data for', () => {
    const rows = [row('1', { plannedInstallationDate: '2026-12-23', readinessAtRisk: true }), row('2')];
    const views = viewCounts(rows, {
      ...facts,
      pmOf: undefined,
      hasStep: undefined,
      hasPo: undefined,
      toCalibrate: undefined,
      camerasToCheck: undefined,
    }).map((v) => v.view);
    expect(views).toEqual(['toInstall', 'soon', 'atRisk', 'noDate', 'all']);
  });

  it('shows gates as passed, current and to do; the current one at risk when readiness is late', () => {
    const gate = (name: string, status: 'passed' | 'current' | 'not_started') =>
      ({ key: name, name, status, doneOn: null }) as unknown as ProgrammeTrackerRow['gates'][number];
    const gates = [gate('Scope', 'passed'), gate('Layout', 'current'), gate('Live', 'not_started')];
    expect(gateMarks(gates, false).map((g) => g.state)).toEqual(['done', 'current', 'todo']);
    expect(gateMarks(gates, true).map((g) => g.state)).toEqual(['done', 'risk', 'todo']);
  });
});

it('a filter goes into the address and an empty one leaves it', () => {
  expect(withParams('?client=a&country=ES', { country: '', view: 'noPm' })).toEqual({
    client: 'a',
    view: 'noPm',
  });
});

it('a near date has a weekday and no year; a far one names the year', () => {
  const today = new Date('2026-12-22T10:00:00Z');
  expect(dayLabel('2027-01-12', 'en', today)).toBe('Tue 12 Jan');
  expect(dayLabel('2027-09-14', 'en', today)).toBe('Tue 14 Sept 2027');
  expect(countryName('ES', 'en')).toBe('Spain');
});

it('names the stores that are quoted or ordered and have no installation date', () => {
  const money = (siteId: string, quoteCount: number, poCount: number) => ({ siteId, quoteCount, poCount });
  const rows = [
    row('1'),
    row('2'),
    row('3', { plannedInstallationDate: '2027-01-12' }),
    row('4', { status: 'on_hold' }),
    row('5'),
  ];
  const quoted = quotedWithoutDate(rows, [
    money('1', 1, 0),
    money('2', 1, 1),
    money('3', 1, 1),
    money('4', 1, 1),
    money('5', 0, 0),
  ]);
  expect([...quoted]).toEqual([
    ['1', false],
    ['2', true],
  ]);
});
