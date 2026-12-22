// tickets.message.claim — D-65 (3), system only: the worker takes the oldest waiting comment before it calls the ticket
// centre. A comment taken earlier without an outcome (the worker stopped in between) becomes unclear, never waiting
// again: a person checks the ticket, so the client does not get the same words twice.
import { z } from 'zod';
import { defineCommand } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { lockNextMessage, updateMessage } from '../repository.ts';

/** Longer than one call to the ticket centre can take. */
const LOST_AFTER_MS = 10 * 60_000;

interface Claimed {
  readonly id: string;
  readonly externalId: string;
  readonly body: string;
  /** Interrupted earlier: now unclear, not to be sent. */
  readonly lost: boolean;
}

export const claimMessage = defineCommand({
  name: 'tickets.message.claim',
  permission: ticketsPermissions.claimMessage,
  input: z.object({}),
  describe: () => 'Take the next ticket comment to send',
  handle: async (ctx) => {
    const next = await lockNextMessage(ctx.tx, new Date(ctx.now.getTime() - LOST_AFTER_MS));
    if (!next) return { result: { message: null as Claimed | null }, audit: null };
    const { message: m, externalId } = next;
    const lost = m.status === 'sending';
    const set = lost
      ? { status: 'unclear' as const, error: 'the send was interrupted', finishedAt: ctx.now }
      : { status: 'sending' as const, attemptedAt: ctx.now };
    await updateMessage(ctx.tx, m.id, set);
    return {
      result: { message: { id: m.id, externalId, body: m.body, lost } },
      audit: {
        objectType: 'platform_ticket',
        objectId: m.ticketId,
        clientId: m.clientId,
        before: { messageId: m.id, status: m.status },
        after: { messageId: m.id, status: set.status },
      },
    };
  },
});
