// MI-3 (D-56 (2)): a person's decision on an AI agent's suggested answer — accepting needs nothing more, rejecting
// needs a reason (the API refuses a rejection without one too). Anonymised data only.
import { describe, expect, it } from 'vitest';
import { decisionInput } from '../market-input.ts';

describe('decisionInput (MI-3)', () => {
  it('accepting sends the decision only, whatever is typed in the reason', () => {
    expect(decisionInput('accepted', '')).toEqual({ decision: 'accepted' });
    expect(decisionInput('accepted', 'looks right')).toEqual({ decision: 'accepted' });
  });
  it('rejecting sends the trimmed reason, and nothing without one', () => {
    expect(decisionInput('rejected', '  Not the store contact ')).toEqual({
      decision: 'rejected',
      reason: 'Not the store contact',
    });
    expect(decisionInput('rejected', '   ')).toBeUndefined();
  });
});
