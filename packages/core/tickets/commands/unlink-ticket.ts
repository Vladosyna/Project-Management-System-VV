// tickets.platform.unlinkTicket — D-65 (2): a wrong link, made by a person or automatically, is archived, never deleted.
// An archived link is no longer history, and a ticket it was removed from is not linked automatically again. Without a
// link left the ticket has no client, so it can go to the right one.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { activeLinksOf, archiveLink, findActiveLink, lockTicket, setTicketClient } from '../repository.ts';

export const unlinkTicket = defineCommand({
  name: 'tickets.platform.unlinkTicket',
  permission: ticketsPermissions.unlinkTicket,
  input: z.object({ linkId: z.uuid() }),
  describe: (i) => `Archive ticket link ${i.linkId}`,
  handle: async (ctx, i) => {
    const found = await findActiveLink(ctx.tx, i.linkId);
    if (found) await lockTicket(ctx.tx, found.ticketId);
    // Read again under the lock: someone else may have archived it.
    const link = found && (await findActiveLink(ctx.tx, i.linkId));
    if (!link) throw new NotFound('ticket link', i.linkId);
    await archiveLink(ctx.tx, link.id, ctx.now);
    if ((await activeLinksOf(ctx.tx, link.ticketId)).length === 0)
      await setTicketClient(ctx.tx, link.ticketId, null);
    ctx.emit('tickets.platform.unlinked', { ticketId: link.ticketId, linkId: link.id }, link.clientId);
    return {
      result: { id: link.id },
      audit: {
        objectType: 'platform_ticket',
        objectId: link.ticketId,
        clientId: link.clientId,
        before: { linkId: link.id, countryCode: link.countryCode, siteId: link.siteId },
        after: { linkId: link.id, archivedAt: ctx.now.toISOString() },
      },
    };
  },
});
