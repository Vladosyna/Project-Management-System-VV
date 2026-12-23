// Stock check job — domain/rules.md R44 (D-59), P1: from 10 working days before a store's installation, what its plan
// needs and neither the store nor its installer has. One internal action for the project's PM, its title follows what is
// short; withdrawn once covered, installed or moved out of the window. The installer is never named.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { stockCheck } from '@ocs/core/lifecycle';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

export const stockRef = (siteId: string) => `R44:${siteId}`;
/** The alert commands take at most 1000 entries per call and 300 characters per title. */
const BATCH = 1000;
const TITLE = 300;

export async function runStockCheckJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('stock-check');
  const stores = await kernel.read(stockCheck, actor, {});
  const raise = stores
    .filter((s) => s.short.length > 0)
    .map((s) => ({
      siteId: s.siteId,
      ref: stockRef(s.siteId),
      level: 'P1' as const,
      title:
        `${s.projectId}: installation ${s.installationDate ?? ''}, short ${s.short.map((x) => `${String(x.short)} × ${x.itemCode}`).join(', ')} (R44)`.slice(
          0,
          TITLE,
        ),
    }));
  const clear = stores.filter((s) => s.short.length === 0).map((s) => stockRef(s.siteId));
  let raised = 0;
  let withdrawn = 0;
  for (let n = 0; n < raise.length; n += BATCH)
    raised += (await kernel.execute(raiseAlert, actor, { alerts: raise.slice(n, n + BATCH) }, 'system'))
      .created.length;
  for (let n = 0; n < clear.length; n += BATCH) {
    const refs = clear.slice(n, n + BATCH);
    const reason = 'Devices covered, installed, or more than 10 working days ahead';
    withdrawn += (await kernel.execute(resolveAlert, actor, { refs, reason }, 'system')).withdrawn.length;
  }
  return { raised, withdrawn };
}
