// tickets.platform.linkTicket — E6 AC7, D-65 (2): a person links a ticket to a project, or to a country of a client as a
// whole. The first link sets the ticket's client; a ticket belongs to one client. Accepting an AI proposal runs this too.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { activeLinksOf, activeStores, insertLink, lockTicket, setTicketClient } from '../repository.ts';

export const linkTicket = defineCommand({
  name: 'tickets.platform.linkTicket',
  permission: ticketsPermissions.linkTicket,
  input: z.union([
    z.strictObject({ ticketId: z.uuid(), siteId: z.uuid() }),
    z.strictObject({ ticketId: z.uuid(), clientId: z.uuid(), countryCode: z.string().length(2) }),
  ]),
  describe: (i) =>
    `Link ticket ${i.ticketId} to ${'siteId' in i ? `project ${i.siteId}` : `${i.countryCode} of client ${i.clientId}`}`,
  handle: async (ctx, i) => {
    const ticket = await lockTicket(ctx.tx, i.ticketId);
    if (!ticket) throw new NotFound('ticket', i.ticketId);
    const stores = await activeStores(ctx.tx);
    const store =
      'siteId' in i
        ? stores.find((s) => s.id === i.siteId)
        : stores.find((s) => s.clientId === i.clientId && s.countryCode === i.countryCode);
    if (!store) {
      if ('siteId' in i) throw new NotFound('site', i.siteId);
      throw new NotFound('project of this client in', i.countryCode);
    }
    const { clientId, countryCode } = store;
    if (ticket.clientId !== null && ticket.clientId !== clientId)
      throw new RuleViolation('D-65 (2)', 'The ticket belongs to another client. Remove its links first.');
    const siteId = 'siteId' in i ? i.siteId : null;
    const links = await activeLinksOf(ctx.tx, ticket.id);
    if (links.some((l) => l.countryCode === countryCode && l.siteId === siteId))
      throw new Conflict('The ticket is already linked there');
    if (ticket.clientId === null) await setTicketClient(ctx.tx, ticket.id, clientId);
    const id = ctx.newId();
    const link = { id, ticketId: ticket.id, clientId, countryCode, siteId };
    await insertLink(ctx.tx, { ...link, createdBy: ctx.actor.id, createdAt: ctx.now });
    ctx.emit('tickets.platform.linked', { ticketId: ticket.id, linkId: id, siteId }, clientId);
    return {
      result: { id },
      audit: { objectType: 'platform_ticket', objectId: ticket.id, clientId, before: null, after: link },
    };
  },
});
