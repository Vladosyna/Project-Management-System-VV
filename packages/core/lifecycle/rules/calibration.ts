// R3, R10, R11, R50 — evaluator. Reads only ./calibration.config.ts. Decides; never throws.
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
  const r3 =
    !i.everDone &&
    i.installedOn !== null &&
    i.installedOn >= rule.installedFrom &&
    addDays(i.installedOn, rule.daysAfterInstallation) <= today;
  return {
    r3,
    /** From the day the store may be calibrated until it is, whenever it was installed; R3 takes over. */
    r50: !r3 && !i.everDone && i.installedOn !== null && i.dpiaApproved,
    r10: i.running !== null && !i.dpiaApproved,
    /** Also once the access has ended: it has to be asked for again. */
    r11: until !== undefined && until - i.now.getTime() < rule.hoursLeft * 3_600_000,
  };
}

/** The day the store was installed; a store accepted without that step stands installed since then. */
export function installedDay(steps: readonly { readonly step: string; readonly doneOn: string }[]) {
  const on = (step: string) => steps.find((s) => s.step === step)?.doneOn;
  return on('installed') ?? on('accepted') ?? null;
}

/** What a store waits for before it is calibrated. */
export function calibrationState(i: {
  readonly now: Date;
  readonly dpiaApproved: boolean;
  readonly running: { readonly accessFrom: Date | null; readonly accessUntil: Date | null } | null;
}) {
  if (!i.dpiaApproved) return 'waiting_dpia' as const;
  if (!i.running) return 'to_request' as const;
  if (!i.running.accessFrom || !i.running.accessUntil) return 'requested' as const;
  if (i.running.accessFrom > i.now) return 'access_planned' as const;
  return i.running.accessUntil > i.now ? ('access_open' as const) : ('access_ended' as const);
}
