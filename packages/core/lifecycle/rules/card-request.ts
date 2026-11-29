// R7 (domain/rules.md R7, SOP-DEL-04) — evaluator. Reads only ./card-request.config.ts. Decides; never throws.
import { cardRequestRule } from './card-request.config.ts';

export interface CardRequestInput {
  /** Active steps of the site with their dates (YYYY-MM-DD). */
  readonly steps: readonly { readonly step: string; readonly doneOn: string }[];
  readonly now: Date;
}

const DAY_MS = 86_400_000;

export function cardMissingAfterRequest(input: CardRequestInput): boolean {
  if (input.steps.some((s) => s.step === cardRequestRule.clearedBy)) return false;
  const requested = input.steps.find((s) => s.step === cardRequestRule.startedBy);
  if (requested === undefined) return false;
  const today = Date.parse(input.now.toISOString().slice(0, 10));
  const days = Math.floor((today - Date.parse(requested.doneOn)) / DAY_MS);
  return days >= cardRequestRule.days;
}
