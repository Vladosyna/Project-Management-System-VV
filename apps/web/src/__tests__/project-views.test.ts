import { describe, expect, it } from 'vitest';
import type { ProgrammeTrackerRow } from '../api.ts';
import { gateSummary, inView, viewCounts, type ViewFacts } from '../project-views.ts';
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
  ...over,
});
const facts: ViewFacts = {
  today: '2026-12-22',
  pmOf: new Map([['1', 'p']]),
  hasPo: (id) => id === '1',
};

describe('project views', () => {
  it('counts stores with no date, no PM, no PO and installing within 14 days', () => {
    const rows = [
      row('1', { plannedInstallationDate: '2027-01-05', readinessAtRisk: true }),
      row('2', { plannedInstallationDate: '2027-01-06' }),
      row('3'),
    ];
    expect(Object.fromEntries(viewCounts(rows, facts).map((v) => [v.view, v.count]))).toEqual({
      all: 3,
      soon: 1,
      atRisk: 1,
      noDate: 1,
      noPm: 2,
      noPo: 2,
    });
  });

  it('an installed store waits for neither a date nor a PO', () => {
    const done = row('9', { stage: 'installed' });
    expect(inView(done, 'noDate', facts)).toBe(false);
    expect(inView(done, 'noPo', facts)).toBe(false);
  });

  it('leaves out views the person has no data for', () => {
    const views = viewCounts([], { ...facts, pmOf: undefined, hasPo: undefined }).map((v) => v.view);
    expect(views).toEqual(['all', 'soon', 'atRisk', 'noDate']);
  });

  it('sums up the gates in one line', () => {
    const gate = (name: string, status: 'passed' | 'current' | 'not_started') =>
      ({ key: name, name, status, doneOn: null }) as unknown as ProgrammeTrackerRow['gates'][number];
    expect(gateSummary([gate('Scope', 'passed'), gate('Layout', 'current')])).toEqual({
      passed: 1,
      total: 2,
      current: 'Layout',
    });
  });
});

it('a filter goes into the address and an empty one leaves it', () => {
  expect(withParams('?client=a&country=ES', { country: '', view: 'noPm' })).toEqual({
    client: 'a',
    view: 'noPm',
  });
});
