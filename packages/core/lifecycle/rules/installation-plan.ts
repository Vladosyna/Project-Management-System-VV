// SOP-DEL-04 §1, E3 AC1/AC4 — evaluators. Read only ./installation-plan.config.ts; refuse with RuleViolation.
import { RuleViolation } from '../../kernel/index.ts';
import { installationPlanRule as rule } from './installation-plan.config.ts';

export type BaseStep = (typeof rule.baseSteps)[number];
export type EvidenceKind = (typeof rule.evidenceKinds)[number];
export const isBaseStep = (step: string): step is BaseStep =>
  (rule.baseSteps as readonly string[]).includes(step);

/** An installation date only for an open store (D-69 (3)), once its site card is complete. */
export function checkInstallationPlan(input: { reached: readonly string[]; status: string }): void {
  if (input.status !== 'open')
    throw new RuleViolation('D-69 (3)', 'This store is on hold or closed; open it again first');
  if (!input.reached.includes(rule.requiredStep)) {
    throw new RuleViolation(rule.cite, 'No completed Site Information Card, no installation date');
  }
}

/** The required base steps before this one that are not recorded yet, in order. Empty for a gate. */
export function missingBefore(step: string, reached: readonly string[]): BaseStep[] {
  if (!isBaseStep(step)) return [];
  const optional: readonly string[] = rule.optionalSteps;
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
}): void {
  if (!isBaseStep(input.step)) return;
  const before = missingBefore(input.step, input.reached).at(-1);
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
