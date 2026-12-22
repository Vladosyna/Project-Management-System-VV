// Leaver alerts job — domain/rules.md R33 (P1, D-34 C8): something open is still owned by a person flagged as leaving.
// Hourly: one internal action per store for each Delivery Director, who moves the items to the successor; withdrawn
// once nothing is left or the flag is withdrawn. Idempotent through the ref.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { leaverItems, raiseAlert, resolveAlert } from '@ocs/core/work';

const count = (n: number, one: string, many = `${one}s`) =>
  n === 0 ? [] : [`${String(n)} ${n === 1 ? one : many}`];

export async function runLeaverAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('leaver-alerts');
  const { due, over, withoutStore } = await kernel.read(leaverItems, actor, {});
  const alerts = due.map((d) => {
    const what = [
      ...count(d.actions, 'action'),
      ...count(d.cases, 'case'),
      ...count(d.workItems, 'work item'),
    ].join(', ');
    return {
      siteId: d.siteId,
      ref: d.ref,
      ownerId: d.ownerId,
      level: 'P1' as const,
      title: `${d.leaver.slice(0, 100)} is leaving and still owns ${what} here — move them to the successor (R33)`,
    };
  });
  // The alert commands take at most 1000 entries per call.
  let raised = 0;
  let withdrawn = 0;
  for (let n = 0; n < alerts.length; n += 1000)
    raised += (await kernel.execute(raiseAlert, actor, { alerts: alerts.slice(n, n + 1000) }, 'system'))
      .created.length;
  for (let n = 0; n < over.length; n += 1000) {
    const input = { refs: over.slice(n, n + 1000), reason: 'Nothing open is left with the leaver' };
    withdrawn += (await kernel.execute(resolveAlert, actor, input, 'system')).withdrawn.length;
  }
  return { raised, withdrawn, withoutStore };
}
