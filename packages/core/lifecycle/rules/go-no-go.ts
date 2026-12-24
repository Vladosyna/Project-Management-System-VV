// R36 — evaluator. Reads only ./go-no-go.config.ts; refuses with RuleViolation.
import { RuleViolation } from '../../kernel/index.ts';
import { goNoGoRule as rule } from './go-no-go.config.ts';

/** A go/no-go written down after the installation day records the past; nothing is left to hold back. */
export const goNoGoIsPast = (plannedInstallationDate: string | null, today: string) =>
  plannedInstallationDate !== null && plannedInstallationDate < today;

/** D-90: an AI agent writes the go/no-go down together with "installed" only for the past, and with the proof. */
export function checkPastGoNoGo(input: {
  readonly earlier: readonly string[];
  readonly doneOn: string;
  readonly today: string;
  readonly evidence: string | null;
  readonly isAgent: boolean;
}): void {
  if (!input.isAgent || !input.earlier.includes(rule.step)) return;
  if (input.doneOn > input.today)
    throw new RuleViolation(rule.pastCite, 'The installation day is not over: the go/no-go comes first');
  if (input.evidence === null)
    throw new RuleViolation(
      rule.pastCite,
      'Say what shows that the store is installed: e-mail, photo or record',
    );
}

/** What the step's note says when it is recorded with open items; null when nothing is open. */
export function checkGoNoGo(input: {
  readonly open: readonly string[];
  readonly reason: string | null;
  readonly roles: readonly string[];
  readonly isAgent: boolean;
}): string | null {
  if (input.open.length === 0) return null;
  const items = input.open.join(', ');
  // An agent that goes step by step through a store already installed learns the one call that is open to it.
  if (input.isAgent)
    throw new RuleViolation(
      rule.cite,
      `Readiness items still open: ${items}. Only a PM or a director may record the go/no-go all the same. If the cameras are already up, record the step "installed" instead, in one call with withEarlier: true, the day of installation and the evidence (${rule.pastCite})`,
    );
  if (input.reason === null)
    throw new RuleViolation(rule.cite, `Readiness items still open: ${items}. Settle them, or give a reason`);
  if (!input.roles.some((r) => (rule.overrideRoles as readonly string[]).includes(r)))
    throw new RuleViolation(
      rule.cite,
      `Readiness items still open: ${items}. Only a PM or a director may record the go/no-go all the same`,
    );
  return `Recorded with open readiness items: ${items}. Reason: ${input.reason}`;
}
