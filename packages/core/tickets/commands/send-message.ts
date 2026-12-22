// tickets.message.send — D-65 (3): a person's comment on a platform ticket. The client reads it, so the person confirms
// that after the preview; an AI agent never sends (CLAUDE.md rule 4). It is stored first and sent once by the worker.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { insertMessage, installerNames, lockTicket } from '../repository.ts';
import { unsafeText } from '../rules/client-safe-text.ts';

export const sendMessage = defineCommand({
  name: 'tickets.message.send',
  permission: ticketsPermissions.sendMessage,
  input: z.object({
    ticketId: z.uuid(),
    body: z.string().trim().min(1).max(2000),
    /** The person saw the preview that says the client will read this. */
    clientWillRead: z.literal(true),
  }),
  describe: (i) => `Send a comment to ticket ${i.ticketId}; the client will read it`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('tickets.message.send (a person, not an AI agent)');
    const ticket = await lockTicket(ctx.tx, i.ticketId);
    if (!ticket) throw new NotFound('ticket', i.ticketId);
    if (ticket.clientId === null)
      throw new RuleViolation('D-65 (2)', 'Link the ticket to its client first, then comment on it.');
    const unsafe = unsafeText(i.body, await installerNames(ctx.tx));
    if (unsafe.length > 0)
      throw new RuleViolation('D-65 (3)', `The client reads this comment. Remove: ${unsafe.join(', ')}.`);
    const row = {
      id: ctx.newId(),
      ticketId: ticket.id,
      clientId: ticket.clientId,
      body: i.body,
      status: 'queued' as const,
      writtenBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    if (!(await insertMessage(ctx.tx, row))) throw new Conflict('This comment is already on the ticket');
    ctx.emit('tickets.message.queued', { messageId: row.id, ticketId: ticket.id }, row.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'platform_ticket',
        objectId: ticket.id,
        clientId: row.clientId,
        before: null,
        after: { messageId: row.id, body: row.body, status: row.status },
      },
    };
  },
});
