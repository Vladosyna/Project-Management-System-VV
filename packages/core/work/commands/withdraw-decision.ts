// work.decision.withdraw — I12 (D-58): a request that is no longer needed, with a reason; by who asked, or a director. It
// stays on the list (never deleted). A person only.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { closeDecisionRequest, lockDecisionRequest } from '../repository.ts';

export const withdrawDecision = defineCommand({
  name: 'work.decision.withdraw',
  permission: workPermissions.withdrawDecision,
  input: z.object({ decisionId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Withdraw decision request ${i.decisionId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('work.decision.withdraw (a person, not an AI agent)');
    const d = await lockDecisionRequest(ctx.tx, i.decisionId);
    if (!d) throw new NotFound('decision_request', i.decisionId);
    if (d.status !== 'open') throw new Conflict(`this request is already ${d.status}`);
    if (d.askedBy !== ctx.actor.id && !ctx.actor.roles.includes('director'))
      throw new Forbidden('work.decision.withdraw (who asked, or a director)');
    const after = {
      status: 'withdrawn' as const,
      reason: i.reason,
      closedBy: ctx.actor.id,
      closedAt: ctx.now,
    };
    await closeDecisionRequest(ctx.tx, d.id, after);
    ctx.emit('work.decision.withdrawn', { decisionId: d.id }, d.clientId);
    return {
      result: { id: d.id },
      audit: {
        objectType: 'decision_request',
        objectId: d.id,
        clientId: d.clientId,
        before: { status: d.status },
        after,
      },
    };
  },
});
