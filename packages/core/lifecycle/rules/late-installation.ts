// R4 — evaluator. Reads only ./late-installation.config.ts. Decides; never throws.
import { lateInstallationRule } from './late-installation.config.ts';

export interface LateInstallationInput {
  /** Working days from today to the planned installation date (0 on the day; negative once passed); null without one. */
  readonly workingDaysToInstallation: number | null;
  readonly reached: readonly string[];
  /** R9 already asks the PM to confirm readiness or move the date: one action for one store is enough. */
  readonly readinessAtRisk: boolean;
}

export function installationLate(i: LateInstallationInput): boolean {
  if (i.workingDaysToInstallation === null || i.readinessAtRisk) return false;
  if (i.reached.includes(lateInstallationRule.clearedBy)) return false;
  return i.workingDaysToInstallation <= -lateInstallationRule.workingDaysAfter;
}
