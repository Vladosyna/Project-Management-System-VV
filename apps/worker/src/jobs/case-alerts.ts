// Case alerts job — domain/rules.md R17 (not triaged), R18 (no ETA), R19 (ETA passed; from the second slip the case owner
// too), R20 (client update overdue) and R30 (a letter of the client waits for our reply), case-rules.md. Hourly: raises an
// internal action for the person who has to act and withdraws it once it is settled. Staff only; the client is told nothing (rule 4). Idempotent through the ref.
import { type CaseAlert, caseAlerts } from '@ocs/core/cases';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

const TITLE: Record<CaseAlert['rule'], string> = {
  R17: 'not triaged in time — set priority, facts and owner, then move it to Triaged',
  R18: 'no ETA 2 working days after it was taken — set one',
  R19: 'ETA passed — finish it, or set a new ETA with the reason',
  R20: 'the client is owed an update — publish one on the case',
  R30: 'a letter of the client has waited over 2 working days — reply from your own mailbox',
};
const titleOf = (a: CaseAlert) =>
  `${a.about.slice(0, 180)}: ${TITLE[a.rule]}${a.eta ? `, was ${a.eta}` : ''} (${a.rule})`;

export async function runCaseAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('case-alerts');
  const { due, over, withoutStore } = await kernel.read(caseAlerts, actor, {});
  const alerts = due.map((a) => ({
    siteId: a.siteId,
    ref: a.ref,
    ownerId: a.ownerId,
    level: a.level,
    title: titleOf(a),
  }));
  // The alert commands take at most 1000 entries per call.
  let raised = 0;
  let withdrawn = 0;
  for (let n = 0; n < alerts.length; n += 1000)
    raised += (await kernel.execute(raiseAlert, actor, { alerts: alerts.slice(n, n + 1000) }, 'system'))
      .created.length;
  for (let n = 0; n < over.length; n += 1000) {
    const input = { refs: over.slice(n, n + 1000), reason: 'Settled on the case' };
    withdrawn += (await kernel.execute(resolveAlert, actor, input, 'system')).withdrawn.length;
  }
  return { raised, withdrawn, withoutStore };
}
