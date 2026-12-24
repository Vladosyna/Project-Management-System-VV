// What the step form offers: a base step a later one has passed is not offered any more (E3 AC1). A required step can never
// be passed, so this drops only the optional card steps of a store that went on without them (D-74).
import type { SiteLifecycle } from '../api.ts';

type Steps = Pick<SiteLifecycle, 'baseSteps' | 'optionalSteps'> & { steps: readonly { step: string }[] };

export function baseStepsLeft(data: Steps): { open: string[]; passedBy: string[]; next: string } {
  const done = new Set(data.steps.map((s) => s.step));
  const last = data.baseSteps.findLastIndex((k) => done.has(k));
  const not = data.baseSteps.filter((k) => !done.has(k));
  const open = not.filter((k) => data.baseSteps.indexOf(k) > last);
  return {
    open,
    passedBy: not.filter((k) => !open.includes(k)),
    next: open.find((k) => !data.optionalSteps.includes(k)) ?? '',
  };
}
