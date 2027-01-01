// R56 (SOP-DEL-03 §5.1) — evaluator. Reads only ./visit-record.config.ts. Decides; never throws.
import { calendarOfCountry, workingDaysBetween } from '../../calendar/index.ts';
import { visitRecordRule as rule } from './visit-record.config.ts';

export interface VisitRecordInput {
  /** Active steps of the store with their dates (YYYY-MM-DD). */
  readonly steps: readonly { readonly step: string; readonly doneOn: string }[];
  /** The store has a record of an installation visit. */
  readonly recorded: boolean;
  readonly today: string;
  readonly countryCode: string;
}

/** The day of the installation whose visit record is missing; null otherwise. */
export function visitRecordMissing(input: VisitRecordInput): string | null {
  const installed = input.steps.find((s) => s.step === rule.startedBy)?.doneOn;
  if (installed === undefined || input.recorded) return null;
  if (installed < rule.installedFrom || installed > input.today) return null;
  const days = workingDaysBetween(installed, input.today, calendarOfCountry(input.countryCode));
  return days >= rule.workingDaysAfter ? installed : null;
}
