// work.decision.open — I12 (D-58): a question somebody has to decide, e.g. "Go on without the PO?". It names at least two
// options, one active staff member who decides, and a due date; it may be about a client or one store. Internal.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { activeClientId, activeStaffAmong, findActiveSite, insertDecisionRequest } from '../repository.ts';

const option = z.string().trim().min(1).max(300);

export const openDecision = defineCommand({
  name: 'work.decision.open',
  permission: workPermissions.openDecision,
  input: z.object({
    question: z.string().trim().min(3).max(500),
    context: z.string().trim().min(1).max(4000).optional(),
    options: z.array(option).min(2).max(6),
    deciderId: z.uuid(),
    due: z.iso.date(),
    clientId: z.uuid().optional(),
    /** Its client is taken from the store. */
    siteId: z.uuid().optional(),
  }),
  describe: (i) => `Ask for a decision: ${i.question}`,
  handle: async (ctx, i) => {
    if (i.due < ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'due', message: 'today or later' }]);
    const options = [...new Set(i.options)];
    if (options.length < 2)
      throw new ValidationFailed([{ path: 'options', message: 'at least two different' }]);
    if (!(await activeStaffAmong(ctx.tx, [i.deciderId])).has(i.deciderId))
      throw new RuleViolation('D-58 I12', 'an active staff member decides');
    const store = i.siteId ? await findActiveSite(ctx.tx, i.siteId) : undefined;
    if (i.siteId && !store) throw new NotFound('site', i.siteId);
    if (i.clientId && store && store.clientId !== i.clientId)
      throw new ValidationFailed([{ path: 'siteId', message: 'a store of this client' }]);
    if (i.clientId && !store && !(await activeClientId(ctx.tx, i.clientId)))
      throw new NotFound('client', i.clientId);
    const row = {
      id: ctx.newId(),
      clientId: store?.clientId ?? i.clientId ?? null,
      siteId: store?.id ?? null,
      question: i.question,
      context: i.context ?? null,
      options,
      deciderId: i.deciderId,
      due: i.due,
      askedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertDecisionRequest(ctx.tx, row);
    ctx.emit(
      'work.decision.opened',
      { decisionId: row.id, deciderId: row.deciderId, due: row.due },
      row.clientId,
    );
    return {
      result: { id: row.id },
      audit: {
        objectType: 'decision_request',
        objectId: row.id,
        clientId: row.clientId,
        before: null,
        after: row,
      },
    };
  },
});
