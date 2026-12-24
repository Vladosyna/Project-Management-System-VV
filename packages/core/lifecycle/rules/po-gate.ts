// R48 — evaluator. Reads only ./po-gate.config.ts; refuses with RuleViolation.
import { RuleViolation } from '../../kernel/index.ts';
import { poGateRule as rule } from './po-gate.config.ts';

export const isPoGate = (key: string) => (rule.gateKeys as readonly string[]).includes(key);

/** Whether a step typed on a gate may pass it: on the PO gate only one a director closed with a reason. */
export const typedStepCounts = (step: string, note: string | null | undefined) =>
  !isPoGate(step) || (note ?? '').startsWith(rule.notePrefix);

/** What the step's note says when the PO gate is closed without a PO; null when the PO is confirmed. */
export function checkPoGate(input: {
  readonly poConfirmed: boolean;
  readonly reason: string | null;
  readonly roles: readonly string[];
  readonly isAgent: boolean;
}): string | null {
  if (input.poConfirmed) return null;
  if (input.isAgent || !input.roles.some((r) => (rule.overrideRoles as readonly string[]).includes(r)))
    throw new RuleViolation(
      rule.cite,
      'No confirmed client PO covers this store. Record and confirm the PO; only a director may close the gate without it',
    );
  if (input.reason === null)
    throw new RuleViolation(
      rule.cite,
      'No confirmed client PO covers this store. Confirm it, or give a reason',
    );
  return `${rule.notePrefix}${input.reason}`;
}
