// R3, R10, R11 — evaluator. Reads only ./calibration.config.ts. Decides; never throws.
import { addDays } from '../../calendar/index.ts';
import { calibrationRule as rule } from './calibration.config.ts';

export interface CalibrationInput {
  readonly now: Date;
  readonly installedOn: string | null;
  readonly dpiaApproved: boolean;
  /** Any calibration of this store is done. */
  readonly everDone: boolean;
  /** The running calibration, if any. */
  readonly running: { readonly accessUntil: Date | null } | null;
}

export function calibrationAlerts(i: CalibrationInput) {
  const today = i.now.toISOString().slice(0, 10);
  const until = i.running?.accessUntil?.getTime();
  return {
    r3:
      !i.everDone &&
      i.installedOn !== null &&
      i.installedOn >= rule.installedFrom &&
      addDays(i.installedOn, rule.daysAfterInstallation) <= today,
    r10: i.running !== null && !i.dpiaApproved,
    /** Also once the access has ended: it has to be asked for again. */
    r11: until !== undefined && until - i.now.getTime() < rule.hoursLeft * 3_600_000,
  };
}
