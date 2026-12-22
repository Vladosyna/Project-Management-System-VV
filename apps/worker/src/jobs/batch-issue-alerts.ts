// Known bad batches — domain/rules.md R47 (I9, D-58), P1: devices of a store whose SN starts like a batch with a known
// problem. One internal action per store for its PM, retitled when the devices change, withdrawn when none is left.
import { batchIssues } from '@ocs/core/devices';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

export const batchRef = (siteId: string) => `R47:${siteId}`;
const TITLE = 300;
const NAMED = 5;

export async function runBatchIssueAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('batch-issue-alerts');
  const stores = await kernel.read(batchIssues, actor, {});
  const alerts = stores
    .filter((s) => s.sns.length > 0)
    .map((s) => {
      const sns = [...s.sns].sort();
      const named = sns.slice(0, NAMED).join(', ') + (sns.length > NAMED ? ', …' : '');
      const title = `${s.projectId}: ${String(sns.length)} device(s) from a batch with a known problem, ${named} — ${s.summaries.join('; ')} (R47)`;
      return {
        siteId: s.siteId,
        ref: batchRef(s.siteId),
        level: 'P1' as const,
        title: title.slice(0, TITLE),
      };
    });
  const refs = stores.filter((s) => s.sns.length === 0).map((s) => batchRef(s.siteId));
  const raised =
    alerts.length > 0 ? (await kernel.execute(raiseAlert, actor, { alerts }, 'system')).created.length : 0;
  const reason = 'No device of the batch is left here, or the problem is solved';
  const withdrawn =
    refs.length > 0
      ? (await kernel.execute(resolveAlert, actor, { refs, reason }, 'system')).withdrawn.length
      : 0;
  return { raised, withdrawn };
}
