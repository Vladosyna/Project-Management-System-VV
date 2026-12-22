// D-69 (4): is this the store's current installation plan, same reference and same items in any order? Used to drop
// repeated AI proposals.
import type { CommandContext } from '../kernel/index.ts';
import { proposalVersions } from './repository.ts';
import { planChanges, type PlanLine } from './rules/plan.ts';

export async function recordedPlan(
  tx: CommandContext['tx'],
  plan: { readonly siteId: string; readonly proposalRef: string; readonly items: readonly PlanLine[] },
): Promise<string | undefined> {
  const current = (await proposalVersions(tx, plan.siteId)).find((p) => p.archivedAt === null);
  if (current?.proposalRef !== plan.proposalRef) return undefined;
  return planChanges(current.items as PlanLine[], plan.items).length === 0 ? current.id : undefined;
}
