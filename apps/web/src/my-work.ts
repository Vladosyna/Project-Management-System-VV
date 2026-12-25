// What waits for one person: the stores and cases that are theirs. Today and the number in the menu both count from it, so
// they never differ (visual audit of 25 Dec, step 4).
import type { CaseRow, ProgrammeTrackerRow, SiteSummary } from './api.ts';
import { isMyStore } from './my-stores.ts';
import { datePassed } from './project-views.ts';

export const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

export function myWork(
  userId: string,
  today: string,
  all: {
    readonly sites: readonly SiteSummary[];
    readonly tracker: readonly ProgrammeTrackerRow[];
    readonly cases: readonly CaseRow[];
  },
) {
  const stores = new Set(all.sites.filter((s) => isMyStore(s, userId)).map((s) => s.id));
  /** Not installed, and at risk, past its date or without one. */
  const projects = all.tracker.filter(
    (r) =>
      r.status === 'open' &&
      stores.has(r.siteId) &&
      !installed(r) &&
      (r.readinessAtRisk || datePassed(r, today) || r.plannedInstallationDate === null),
  );
  /** A case is mine, or the main PM's in a store where I am a PM beside (D-89). */
  const cases = all.cases.filter(
    (c) =>
      c.status !== 'closed' &&
      (c.ownerId === userId ||
        all.sites.some((s) => s.id === c.siteId && s.pmId === c.ownerId && stores.has(s.id))),
  );
  return { stores, projects, cases };
}
