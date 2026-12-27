// R55 (SOP-DEL-04 §3 step 7) — evaluator. Reads only ./go-no-go-due.config.ts. Decides; never throws.
import { goNoGoDueRule as rule } from './go-no-go-due.config.ts';

export interface GoNoGoDueInput {
  /** 0 on the day, negative once it has passed (R4); null without a planned date. */
  readonly workingDaysToInstallation: number | null;
  readonly reached: readonly string[];
  /** R9 already asks for readiness. */
  readonly readinessAtRisk: boolean;
}

export function goNoGoDue(input: GoNoGoDueInput): boolean {
  const left = input.workingDaysToInstallation;
  if (left === null || left < 0 || left > rule.days) return false;
  if (input.readinessAtRisk || !input.reached.includes(rule.needs)) return false;
  return !rule.endsAt.some((step) => input.reached.includes(step));
}
