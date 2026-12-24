// Vlad, 9 Dec: a Lifecycle gate whose key is a commercial record (PO, DPIA, LPA) is passed by the confirmed record —
// the store's own, a batch PO linking it, or its country's approved DPIA (D-44, D-45, D-62) — not only by a typed step.
import { describe, expect, it } from 'vitest';
import { gateCoverage, lifecycleView } from '../../queries/lifecycle-view.ts';

const gates = [
  { key: 'po', name: 'PO', order: 1 },
  { key: 'dpia', name: 'DPIA', order: 2 },
  { key: 'site_readiness', name: 'Site readiness', order: 3 },
];
const view = (
  covered?: Record<string, string | null>,
  steps: { step: string; doneOn: string; note?: string | null }[] = [],
) =>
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

  it('R48: a step typed on the PO gate does not pass it without a PO, unless a director closed it', () => {
    const typed = (note: string | null) => view(undefined, [{ step: 'po', doneOn: '2026-10-15', note }])[0];
    expect(typed('seen in an e-mail')).toEqual(['po', 'current', null]);
    expect(typed('Closed without a confirmed PO. Reason: x')).toEqual(['po', 'passed', '2026-10-15']);
  });

  it('the recorded readiness passes the Site readiness gate: an installed store has no readiness to wait for', () => {
    const steps = ['readiness_confirmed', 'go_no_go', 'installed'].map((step, n) => ({
      step,
      doneOn: `2026-12-0${String(n + 1)}`,
    }));
    expect(view(undefined, steps)[2]).toEqual(['site_readiness', 'passed', '2026-12-01']);
    const typed = [...steps, { step: 'site_readiness', doneOn: '2026-11-30' }];
    expect(view(undefined, typed)[2]).toEqual(['site_readiness', 'passed', '2026-11-30']);
    expect(view(undefined, [{ step: 'card_complete', doneOn: '2026-12-01' }])[2]?.[1]).toBe('not_started');
  });
});
