// tickets.message.finish — D-65 (3): the outcome of a comment. The worker reports sent, failed (the ticket centre
// refused it) or unclear (no clear answer). A person settles an unclear one after looking at the ticket: sent or failed.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { lockMessage, updateMessage } from '../repository.ts';

export const finishMessage = defineCommand({
  name: 'tickets.message.finish',
  permission: ticketsPermissions.finishMessage,
  input: z.object({
    messageId: z.uuid(),
    outcome: z.enum(['sent', 'failed', 'unclear']),
    error: z.string().trim().min(1).max(300).optional(),
  }),
  describe: (i) => `Record ticket comment ${i.messageId} as ${i.outcome}`,
  handle: async (ctx, i) => {
    const system = ctx.actor.kind === 'system';
    if (!system && ctx.actor.via !== undefined)
      throw new Forbidden('tickets.message.finish (a person, not an AI agent)');
    const m = await lockMessage(ctx.tx, i.messageId);
    if (!m) throw new NotFound('ticket comment', i.messageId);
    const from = system ? 'sending' : 'unclear';
    if (m.status !== from || (from === 'unclear' && i.outcome === 'unclear'))
      throw new RuleViolation('D-65 (3)', `A comment that is ${m.status} cannot become ${i.outcome} here.`);
    const set = { status: i.outcome, error: i.error ?? null, finishedAt: ctx.now };
    await updateMessage(ctx.tx, m.id, set);
    ctx.emit('tickets.message.finished', { messageId: m.id, outcome: i.outcome }, m.clientId);
    return {
      result: { id: m.id },
      audit: {
        objectType: 'platform_ticket',
        objectId: m.ticketId,
        clientId: m.clientId,
        before: { messageId: m.id, status: m.status },
        after: { messageId: m.id, status: i.outcome, error: set.error },
      },
    };
  },
});
