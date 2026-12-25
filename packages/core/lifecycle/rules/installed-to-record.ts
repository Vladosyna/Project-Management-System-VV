// R4, SOP-DEL-04 §1: cameras are linked to the store and its day has come, but nobody recorded the installation. OCS only
// asks for the record: the day and the proof come from a person (D-92), cameras may be linked before they are put up.
import { lateInstallationRule } from './late-installation.config.ts';

/** How many linked cameras show that the installation is still to be recorded; 0 = nothing to ask. */
export function camerasToRecord(i: {
  readonly cameras: { readonly linked: number; readonly up: number } | undefined;
  /** Null without a date: then only cameras the device list says are up count. */
  readonly workingDaysToInstallation: number | null;
  readonly reached: readonly string[];
}): number {
  // A store accepted without the installation step has nothing left to ask either.
  if (i.reached.includes(lateInstallationRule.clearedBy) || i.reached.includes('accepted')) return 0;
  if (i.workingDaysToInstallation === null) return i.cameras?.up ?? 0;
  return i.workingDaysToInstallation > 0 ? 0 : (i.cameras?.linked ?? 0);
}
