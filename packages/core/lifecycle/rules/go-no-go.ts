// R36 — evaluator. Reads only ./go-no-go.config.ts; refuses with RuleViolation.
import { RuleViolation } from '../../kernel/index.ts';
import { goNoGoRule as rule } from './go-no-go.config.ts';

/** A go/no-go written down after the installation day records the past; nothing is left to hold back. */
export const goNoGoIsPast = (plannedInstallationDate: string | null, today: string) =>
  plannedInstallationDate !== null && plannedInstallationDate < today;

/** What the step's note says when it is recorded with open items; null when nothing is open. */
export function checkGoNoGo(input: {
  readonly open: readonly string[];
  readonly reason: string | null;
  readonly roles: readonly string[];
  readonly isAgent: boolean;
}): string | null {
  if (input.open.length === 0) return null;
  const items = input.open.join(', ');
  if (input.reason === null)
    throw new RuleViolation(rule.cite, `Readiness items still open: ${items}. Settle them, or give a reason`);
  if (input.isAgent || !input.roles.some((r) => (rule.overrideRoles as readonly string[]).includes(r)))
    throw new RuleViolation(
      rule.cite,
      `Readiness items still open: ${items}. Only a PM or a director may record the go/no-go all the same`,
    );
  return `Recorded with open readiness items: ${items}. Reason: ${input.reason}`;
}
