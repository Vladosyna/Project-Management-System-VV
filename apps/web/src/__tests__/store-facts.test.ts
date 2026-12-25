import { expect, it } from 'vitest';
import { dateBlockers, installationDay, type StoreFacts } from '../store-facts.ts';

const life = (over: object) =>
  ({
    steps: [],
    plannedInstallationDate: '2027-01-12',
    installationAgreedOn: '2026-12-01',
    readinessAtRisk: false,
    ...over,
  }) as unknown as StoreFacts['life'];
const kinds = (f: StoreFacts) => dateBlockers(f).map((b) => b.kind);

it('names what stands between the store and its installation date', () => {
  const actions = [
    { id: 'a', title: 'Late', due: '2026-12-01', overdue: true },
    { id: 'b', title: 'Later', due: '2027-03-01', overdue: false },
  ] as unknown as NonNullable<StoreFacts['actions']>;
  const cases = [
    { id: 'c', number: 'CS-1', title: 't', priority: 'P1' },
    { id: 'd', number: 'CS-2', title: 't', priority: 'P3' },
  ] as unknown as NonNullable<StoreFacts['cases']>;
  const f = { life: life({ installationAgreedOn: null, readinessAtRisk: true }), actions, cases };
  expect(kinds(f)).toEqual(['action', 'atRisk', 'notAgreed', 'case']);
  expect(kinds({ life: life({ plannedInstallationDate: null }) })).toEqual(['noDate']);
});

it('says nothing when all is agreed, when the store is installed, or when the role sees no lifecycle', () => {
  expect(kinds({ life: life({}) })).toEqual([]);
  expect(kinds({ life: life({ installationAgreedOn: null, steps: [{ step: 'installed' }] }) })).toEqual([]);
  expect(kinds({})).toEqual([]);
});

it('an installed store shows the day it happened, and the plan only when it was another day (audit of 25 Dec)', () => {
  const at = (over: object) =>
    installationDay({ stage: null, steps: [], plannedInstallationDate: '2027-01-12', ...over });
  const step = {
    ...{ step: 'installed', doneOn: '2026-12-02', evidence: null, evidenceKind: null, note: null },
  };
  const installed = { stage: 'installed', steps: [step] };
  expect(at({})).toEqual({ installed: false, on: '2027-01-12', planned: null });
  expect(at(installed)).toEqual({ installed: true, on: '2026-12-02', planned: '2027-01-12' });
  expect(at({ ...installed, plannedInstallationDate: '2026-12-02' }).planned).toBeNull();
  expect(at({ ...installed, plannedInstallationDate: null })).toMatchObject({
    on: '2026-12-02',
    planned: null,
  });
});
