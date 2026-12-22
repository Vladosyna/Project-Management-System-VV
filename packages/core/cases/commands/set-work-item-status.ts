// cases.workItemStatus.set — case-rules "States": Open → Accepted → In progress → In review / test → Done, with the side
// states Needs info and Rejected (a reason is required). Only the steps below are allowed; Done and Rejected are final.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { lockWorkItem, updateWorkItem } from '../repository.ts';
import { ITEM_TARGETS, NEXT_ITEM_STATUS } from '../rules/case-states.config.ts';

export const setWorkItemStatus = defineCommand({
  name: 'cases.workItemStatus.set',
  permission: casesPermissions.setWorkItemStatus,
  input: z.object({
    workItemId: z.uuid(),
    status: z.enum(ITEM_TARGETS),
    reason: z.string().trim().min(3).max(500).optional(),
  }),
  describe: (i) => `Set work item ${i.workItemId} to ${i.status}`,
  handle: async (ctx, i) => {
    const w = await lockWorkItem(ctx.tx, i.workItemId);
    if (!w) throw new NotFound('work_item', i.workItemId);
    if (!NEXT_ITEM_STATUS[w.status].includes(i.status))
      throw new RuleViolation('case-rules States', `a ${w.status} work item cannot move to ${i.status}`);
    if (i.status === 'rejected' && !i.reason)
      throw new ValidationFailed([{ path: 'reason', message: 'why the work item is rejected' }]);
    const after = { status: i.status, rejectReason: i.status === 'rejected' ? (i.reason ?? null) : null };
    await updateWorkItem(ctx.tx, w.id, after);
    ctx.emit(
      'cases.workItem.statusChanged',
      { caseId: w.caseId, workItemId: w.id, to: i.status },
      w.clientId,
    );
    return {
      result: { id: w.id, status: i.status },
      audit: {
        objectType: 'work_item',
        objectId: w.id,
        clientId: w.clientId,
        before: { status: w.status },
        after,
      },
    };
  },
});
