// SOP-DEL-04 §1, E3 AC1/AC4 — examples (ocs-sop-rule §3).
import { describe, expect, it } from 'vitest';
import { RuleViolation } from '../../../kernel/index.ts';
import { checkInstallationPlan, checkStep, missingBefore } from '../installation-plan.ts';

describe('SOP-DEL-04 §1 installation date', () => {
  it.each([
    ['card complete → allowed', ['card_received', 'card_complete'], true],
    ['card only received → refused', ['card_received'], false],
    ['nothing yet → refused', [], false],
  ] as const)('%s', (_n, reached, ok) => {
    const run = () => {
      checkInstallationPlan({ reached, status: 'open', handoverOff: false });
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
      checkStep({ step, reached, standard, evidence, evidenceKind, handoverOff: false });
    };
    if (ok) expect(run).not.toThrow();
    else expect(run).toThrow(RuleViolation);
  });
});

it('a store on hold or closed gets no installation date (D-69 (3))', () => {
  for (const status of ['on_hold', 'closed'])
    expect(() => {
      checkInstallationPlan({ reached: ['card_received', 'card_complete'], status, handoverOff: false });
    }).toThrow(/on hold or closed/);
});

it('where the handover is off the site card holds nothing; the later steps still go in order (D-74)', () => {
  const run = (step: string, reached: readonly string[]) => () => {
    checkStep({ step, reached, standard: 'S', evidence: 'E-mail', evidenceKind: 'email', handoverOff: true });
  };
  expect(run('readiness_confirmed', [])).not.toThrow();
  expect(run('installed', ['readiness_confirmed'])).toThrow(/go_no_go/);
  expect(missingBefore('installed', [], true)).toEqual(['readiness_confirmed', 'go_no_go']);
  expect(() => {
    checkInstallationPlan({ reached: [], status: 'open', handoverOff: true });
  }).not.toThrow();
});
