// R54 (SOP-DEL-04 §3 step 4) — evaluator. Reads only ./card-check.config.ts. Decides; never throws.
import { calendarOfCountry, workingDaysBetween } from '../../calendar/index.ts';
import { cardCheckRule as rule } from './card-check.config.ts';

export interface CardCheckInput {
  /** Active steps of the store with their dates (YYYY-MM-DD). */
  readonly steps: readonly { readonly step: string; readonly doneOn: string }[];
  readonly today: string;
  readonly countryCode: string;
}

/** The day the card came back, once its check is due and not recorded; null otherwise. */
export function cardCheckDue(input: CardCheckInput): string | null {
  if (input.steps.some((s) => rule.endsAt.some((end) => end === s.step))) return null;
  const received = input.steps.find((s) => s.step === rule.startedBy)?.doneOn;
  if (received === undefined || received > input.today) return null;
  const days = workingDaysBetween(received, input.today, calendarOfCountry(input.countryCode));
  return days >= rule.days ? received : null;
}
