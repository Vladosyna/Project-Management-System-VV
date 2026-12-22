// tickets.message.list — D-65 (3): the comments OCS sent to a ticket, oldest first, with who really wrote each one.
// Staff only (RLS).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { messagesOf } from '../repository.ts';

export const messageList = defineQuery({
  name: 'tickets.message.list',
  permission: ticketsPermissions.messageList,
  input: z.object({ ticketId: z.uuid() }),
  handle: async (ctx, i) =>
    (await messagesOf(ctx.tx, i.ticketId)).map((m) => ({
      id: m.id,
      body: m.body,
      status: m.status,
      error: m.error,
      writtenBy: m.writtenBy,
      createdAt: m.createdAt.toISOString(),
    })),
});
