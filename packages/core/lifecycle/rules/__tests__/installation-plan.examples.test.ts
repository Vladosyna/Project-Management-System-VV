// SOP-DEL-04 §1, E3 AC1/AC4 — examples (ocs-sop-rule §3).
import { describe, expect, it } from 'vitest';
import { RuleViolation } from '../../../kernel/index.ts';
import { checkInstallationPlan, checkStep } from '../installation-plan.ts';

describe('SOP-DEL-04 §1 installation date', () => {
  it.each([
    ['card complete → allowed', ['card_received', 'card_complete'], true],
    ['card only received → refused', ['card_received'], false],
    ['nothing yet → refused', [], false],
  ] as const)('%s', (_n, reached, ok) => {
    const run = () => {
      checkInstallationPlan({ reached, status: 'open' });
    };
    if (ok) expect(run).not.toThrow();
    else expect(run).toThrow(RuleViolation);
  });
});

describe('E3 AC1/AC4 steps', () => {
  const all = ['card_received', 'card_complete', 'readiness_confirmed', 'go_no_go', 'installed'];
  it.each([
    ['first step', 'card_received', [], 'S', null, null, true],
    ['card requested first (new project)', 'card_requested', [], 'S', null, null, true],
    ['card received after the request', 'card_received', ['card_requested'], 'S', null, null, true],
    ['request does not replace card received', 'card_complete', ['card_requested'], 'S', null, null, false],
    ['skips card complete', 'readiness_confirmed', ['card_received'], 'S', null, null, false],
    ['a gate is free-standing', 'g2', [], 'L', null, null, true],
    ['accepted with the form (S)', 'accepted', all, 'S', '08/Installation Acceptance Form.pdf', 'file', true],
    ['accepted by e-mail (L)', 'accepted', all, 'L', 'E-mail of 3 Dec', 'email', true],
    ['accepted, kind missing', 'accepted', all, 'S', 'E-mail of 3 Dec', null, false],
    ['readiness without proof', 'readiness_confirmed', all.slice(0, 2), 'S', null, null, false],
    ['readiness by a record', 'readiness_confirmed', all.slice(0, 2), 'S', 'Call of 3 Dec', 'record', true],
    ['accepted without evidence', 'accepted', all, 'L', null, null, false],
  ] as const)('%s', (_n, step, reached, standard, evidence, evidenceKind, ok) => {
    const run = () => {
      checkStep({ step, reached, standard, evidence, evidenceKind });
    };
    if (ok) expect(run).not.toThrow();
    else expect(run).toThrow(RuleViolation);
  });
});

it('a store on hold or closed gets no installation date (D-69 (3))', () => {
  for (const status of ['on_hold', 'closed'])
    expect(() => {
      checkInstallationPlan({ reached: ['card_received', 'card_complete'], status });
    }).toThrow(/on hold or closed/);
});
