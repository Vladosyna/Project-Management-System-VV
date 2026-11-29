// cases.workItemEta.set — E6 AC2 / case-rules "ETA": a work item's ETA changes only with a reason; every value is kept
// in the ETA history with who set it and when. Setting the same date again is refused (nothing changes). A done or
// rejected work item keeps its last ETA.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { lockWorkItem, setEta } from '../repository.ts';

export const setWorkItemEta = defineCommand({
  name: 'cases.workItemEta.set',
  permission: casesPermissions.setWorkItemEta,
  input: z.object({
    workItemId: z.uuid(),
    eta: z.iso.date(),
    reason: z.string().trim().min(3).max(500),
  }),
  describe: (i) => `Set the ETA of work item ${i.workItemId} to ${i.eta}`,
  handle: async (ctx, i) => {
    const w = await lockWorkItem(ctx.tx, i.workItemId);
    if (!w) throw new NotFound('work_item', i.workItemId);
    if (w.status === 'done' || w.status === 'rejected')
      throw new RuleViolation('case-rules ETA', 'the work item is finished');
    if (w.eta === i.eta) throw new RuleViolation('case-rules ETA', 'the ETA is already this date');
    await setEta(ctx.tx, w.id, {
      id: ctx.newId(),
      clientId: w.clientId,
      workItemId: w.id,
      eta: i.eta,
      reason: i.reason,
      setBy: ctx.actor.id,
      setAt: ctx.now,
    });
    ctx.emit(
      'cases.workItem.etaChanged',
      { caseId: w.caseId, workItemId: w.id, from: w.eta, to: i.eta },
      w.clientId,
    );
    return {
      result: { id: w.id, eta: i.eta },
      audit: {
        objectType: 'work_item',
        objectId: w.id,
        clientId: w.clientId,
        before: { eta: w.eta },
        after: { eta: i.eta, reason: i.reason },
      },
    };
  },
});
