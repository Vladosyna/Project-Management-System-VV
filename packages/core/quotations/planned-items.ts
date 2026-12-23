// D-59, D-60: what each store's active installation plan needs, per catalogue code (a plan older than D-60: per model).
import { proposalsOfSites } from './repository.ts';
import { plannedCounts } from './rules/plan.ts';

export async function plannedItems(
  tx: Parameters<typeof proposalsOfSites>[0],
  siteIds: readonly string[],
): Promise<Map<string, Map<string, number>>> {
  if (siteIds.length === 0) return new Map();
  return new Map((await proposalsOfSites(tx, siteIds)).map((p) => [p.siteId, plannedCounts(p.items)]));
}
