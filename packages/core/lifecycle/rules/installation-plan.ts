// SOP-DEL-04 §1, E3 AC1/AC4 — evaluators. Read only ./installation-plan.config.ts; refuse with RuleViolation.
import { RuleViolation } from '../../kernel/index.ts';
import { installationPlanRule as rule } from './installation-plan.config.ts';

export type BaseStep = (typeof rule.baseSteps)[number];
export type EvidenceKind = (typeof rule.evidenceKinds)[number];
export const isBaseStep = (step: string): step is BaseStep =>
  (rule.baseSteps as readonly string[]).includes(step);

/** The step a person means: a gate that says the same as a base step is that step (gatePassedByStep). */
export const stepOf = (key: string): string => rule.gatePassedByStep[key] ?? key;

interface Recorded {
  readonly step: string;
  readonly evidence: string | null;
  readonly evidenceKind: string | null;
}
/**
 * Steps recorded on such a gate before it was one and the same: they count as the base step when they carry the
 * client's proof (SOP-DEL-04 §3 step 6, D-70), and for nothing without it.
 */
export function asBaseSteps<R extends Recorded>(rows: readonly R[]): R[] {
  return rows.flatMap((row) => {
    const step = stepOf(row.step);
    if (step === row.step) return [row];
    if (rows.some((other) => other.step === step)) return [];
    return row.evidence !== null && row.evidenceKind !== null ? [{ ...row, step }] : [];
  });
}

/** The base steps no later step needs; D-74: the site card is one of them where the handover is off. */
export const optionalSteps = (handoverOff: boolean): readonly BaseStep[] =>
  handoverOff ? rule.optionalWithoutHandover : rule.optionalSteps;

/** An installation date only for an open store (D-69 (3)), once its site card is complete, if it needs one (D-74). */
export function checkInstallationPlan(input: {
  reached: readonly string[];
  status: string;
  handoverOff: boolean;
}): void {
  if (input.status !== 'open')
    throw new RuleViolation('D-69 (3)', 'This store is on hold or closed; open it again first');
  if (optionalSteps(input.handoverOff).includes(rule.requiredStep)) return;
  if (!input.reached.includes(rule.requiredStep)) {
    throw new RuleViolation(rule.cite, 'No completed Site Information Card, no installation date');
  }
}

/** The required base steps before this one that are not recorded yet, in order. Empty for a gate. */
export function missingBefore(step: string, reached: readonly string[], handoverOff: boolean): BaseStep[] {
  if (!isBaseStep(step)) return [];
  const optional = optionalSteps(handoverOff);
  return rule.baseSteps
    .slice(0, rule.baseSteps.indexOf(step))
    .filter((s) => !optional.includes(s) && !reached.includes(s));
}

/** A base step needs the required one before it (optional steps are never needed); a step the client confirms needs its proof (D-70). */
export function checkStep(input: {
  step: string;
  reached: readonly string[];
  standard: 'L' | 'S';
  evidence: string | null;
  evidenceKind: EvidenceKind | null;
  handoverOff: boolean;
}): void {
  if (!isBaseStep(input.step)) return;
  const before = missingBefore(input.step, input.reached, input.handoverOff).at(-1);
  if (before !== undefined) {
    throw new RuleViolation('E3 AC1', `"${input.step}" needs "${before}" first`);
  }
  if (!(rule.confirmedByClient as readonly string[]).includes(input.step)) return;
  if (input.evidence === null || input.evidenceKind === null) {
    const proof =
      input.step === 'accepted'
        ? `acceptance needs the ${rule.acceptanceEvidence[input.standard]} or the client's written acceptance`
        : "readiness needs the client's written confirmation";
    throw new RuleViolation('SOP-DEL-04 §3, D-70', `${proof}: its kind and where it is`);
  }
}
