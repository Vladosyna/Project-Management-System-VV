// Vlad, 9 Dec: a Lifecycle gate whose key is a commercial record (PO, DPIA, LPA) is passed by the confirmed record —
// the store's own, a batch PO linking it, or its country's approved DPIA (D-44, D-45, D-62) — not only by a typed step.
import { describe, expect, it } from 'vitest';
import { gateCoverage, lifecycleView } from '../../queries/lifecycle-view.ts';

const gates = [
  { key: 'po', name: 'PO', order: 1 },
  { key: 'dpia', name: 'DPIA', order: 2 },
  { key: 'site_readiness', name: 'Site readiness', order: 3 },
];
const view = (covered?: Record<string, string | null>, steps: { step: string; doneOn: string }[] = []) =>
  lifecycleView({
    steps,
    gates,
    plannedInstallationDate: null,
    countryCode: 'PT',
    now: new Date('2026-12-09T10:00:00Z'),
    ...(covered ? { covered } : {}),
  }).gates.map((g) => [g.key, g.status, g.doneOn]);

describe('commercial records pass Lifecycle gates', () => {
  it('a confirmed PO and an approved country DPIA pass their gates; the next gate becomes current', () => {
    expect(view(gateCoverage({ po: '2026-11-01', dpia: '2026-12-01', lpa: null }))).toEqual([
      ['po', 'passed', '2026-11-01'],
      ['dpia', 'passed', '2026-12-01'],
      ['site_readiness', 'current', null],
    ]);
  });

  it('without records nothing changes: the first gate is current', () => {
    expect(view(gateCoverage(undefined))).toEqual([
      ['po', 'current', null],
      ['dpia', 'not_started', null],
      ['site_readiness', 'not_started', null],
    ]);
  });

  it('a step recorded by hand keeps its own date', () => {
    expect(
      view(gateCoverage({ po: '2026-11-01', dpia: null, lpa: null }), [
        { step: 'po', doneOn: '2026-10-15' },
      ])[0],
    ).toEqual(['po', 'passed', '2026-10-15']);
  });
});
