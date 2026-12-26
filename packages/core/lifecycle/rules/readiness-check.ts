// R53 (SOP-DEL-04 §3 step 6) — evaluator. Reads only ./readiness-check.config.ts. Decides; never throws.
import { readinessCheckRule as rule } from './readiness-check.config.ts';

export interface ReadinessCheckInput {
  /** YYYY-MM-DD; null without a planned date. */
  readonly plannedInstallationDate: string | null;
  readonly today: string;
  readonly reached: readonly string[];
}

const DAY_MS = 86_400_000;

/** Which check is due now: 14 or 7 days before; the later one replaces the earlier. Null when none is. */
export function readinessCheckDue(input: ReadinessCheckInput): (typeof rule.days)[number] | null {
  if (input.plannedInstallationDate === null) return null;
  if (rule.endsAt.some((step) => input.reached.includes(step))) return null;
  const left = Math.round((Date.parse(input.plannedInstallationDate) - Date.parse(input.today)) / DAY_MS);
  if (left < 0) return null;
  return rule.days.findLast((days) => left <= days) ?? null;
}
