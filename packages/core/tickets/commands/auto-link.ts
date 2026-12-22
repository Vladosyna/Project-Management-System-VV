// tickets.platform.autoLink — D-65 (2): after each read, tickets nobody linked yet follow what people linked before
// (rules/auto-link.ts). The first run does the same for the tickets already in OCS. A ticket that ever had a link is left
// to people. System only; one audit record per run that linked something, naming the earlier link each one follows.
import { z } from 'zod';
import { defineCommand } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { activeStores, insertLink, lockNeverLinked, personLinks, setTicketClient } from '../repository.ts';
import { decideAutoLink } from '../rules/auto-link.ts';

export const autoLink = defineCommand({
  name: 'tickets.platform.autoLink',
  permission: ticketsPermissions.autoLink,
  input: z.object({ center: z.enum(['eu']) }),
  describe: (i) => `Link new tickets of the ticket centre (${i.center}) as people linked them before`,
  handle: async (ctx, i) => {
    const waiting = await lockNeverLinked(ctx.tx, i.center);
    const past = waiting.length > 0 ? await personLinks(ctx.tx, i.center) : [];
    const stores = past.length > 0 ? await activeStores(ctx.tx) : [];
    const linked = [];
    for (const ticket of past.length > 0 ? waiting : []) {
      const { link } = decideAutoLink(ticket, past, stores);
      if (!link) continue;
      const { clientId, countryCode, siteId, basis, followed } = link;
      const id = ctx.newId();
      await setTicketClient(ctx.tx, ticket.id, clientId);
      const row = { id, ticketId: ticket.id, clientId, countryCode, siteId };
      await insertLink(ctx.tx, { ...row, createdBy: ctx.actor.id, createdAt: ctx.now });
      ctx.emit('tickets.platform.linked', { ticketId: ticket.id, linkId: id, siteId }, clientId);
      linked.push({ ticketId: ticket.id, linkId: id, clientId, siteId, basis, followed });
    }
    const result = { linked: linked.length };
    if (linked.length === 0) return { result, audit: null };
    return {
      result,
      audit: {
        objectType: 'platform_ticket_sync',
        objectId: i.center,
        clientId: null,
        before: null,
        after: { linked },
      },
    };
  },
});
