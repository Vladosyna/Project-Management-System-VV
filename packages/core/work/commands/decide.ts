// work.decision.decide — I12 (D-58): the person the question was put to answers it, with one of the options or another
// answer, and the reason. Decided once: a new question is a new request. A person only, never an AI agent.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { closeDecisionRequest, lockDecisionRequest } from '../repository.ts';

export const decide = defineCommand({
  name: 'work.decision.decide',
  permission: workPermissions.decide,
  input: z.object({
    decisionId: z.uuid(),
    answer: z.string().trim().min(1).max(500),
    reason: z.string().trim().min(3).max(2000),
  }),
  describe: (i) => `Decide ${i.decisionId}: ${i.answer}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('work.decision.decide (a person, not an AI agent)');
    const d = await lockDecisionRequest(ctx.tx, i.decisionId);
    if (!d) throw new NotFound('decision_request', i.decisionId);
    if (d.status !== 'open') throw new Conflict(`this request is already ${d.status}`);
    if (d.deciderId !== ctx.actor.id)
      throw new Forbidden('work.decision.decide (only the person it was put to)');
    const after = {
      status: 'decided' as const,
      answer: i.answer,
      reason: i.reason,
      closedBy: ctx.actor.id,
      closedAt: ctx.now,
    };
    await closeDecisionRequest(ctx.tx, d.id, after);
    ctx.emit('work.decision.decided', { decisionId: d.id, askedBy: d.askedBy, answer: i.answer }, d.clientId);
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
