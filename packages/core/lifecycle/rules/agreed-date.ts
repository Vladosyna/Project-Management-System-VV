// R8 (domain/rules.md §8, D-44 (4)) — evaluator. Reads only ./agreed-date.config.ts. Decides; never throws.
import { agreedDateRule } from './agreed-date.config.ts';

export interface AgreedDateInput {
  /** Working days from today to the planned installation date (0 on the day; negative once passed); null without one. */
  readonly workingDaysToInstallation: number | null;
  /** When the planned date was agreed with the market; null = not agreed. */
  readonly agreedOn: string | null;
  readonly reached: readonly string[];
}

export function dateNotAgreedAtD20(input: AgreedDateInput): boolean {
  if (input.workingDaysToInstallation === null || input.agreedOn !== null) return false;
  if (input.reached.includes(agreedDateRule.alertEndsAt)) return false;
  return input.workingDaysToInstallation <= agreedDateRule.days;
}
