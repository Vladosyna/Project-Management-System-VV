// The sensors of each store's current design: its active proposal (D-43), counted as in the time standard (D-42: CBox
// not counted). For R12 in installers, which compares them with the installer job (read through this public API).
import { proposalsOfSites } from '../repository.ts';
import { planChanges, quotedDevices, type PlanLine } from '../rules/plan.ts';
import { sensorsOf } from '../rules/quotation.ts';

/** Stores without an active proposal are left out. */
export async function designSensors(
  tx: Parameters<typeof proposalsOfSites>[0],
  siteIds: readonly string[],
): Promise<Map<string, number>> {
  if (siteIds.length === 0) return new Map();
  const proposals = await proposalsOfSites(tx, siteIds);
  return new Map(proposals.map((p) => [p.siteId, sensorsOf(quotedDevices(p.items as PlanLine[]))]));
}

/** E12 AC2 (installers): the lines of the store's active plan, as item and count; empty without one. */
export async function plannedLines(tx: Parameters<typeof proposalsOfSites>[0], siteId: string) {
  const [plan] = await proposalsOfSites(tx, [siteId]);
  return planChanges([], (plan?.items ?? []) as PlanLine[]).map((l) => ({ item: l.item, count: l.to }));
}
