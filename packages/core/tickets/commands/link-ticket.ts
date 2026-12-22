// tickets.platform.linkTicket — E6 AC7, D-65 (2): a person links a ticket to a project, or to a country of a client as a
// whole. The first link sets the ticket's client; a ticket belongs to one client. Accepting an AI proposal runs this too.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { activeLinksOf, activeStores, insertLink, lockTicket, setTicketClient } from '../repository.ts';

export const linkTicket = defineCommand({
  name: 'tickets.platform.linkTicket',
  permission: ticketsPermissions.linkTicket,
  input: z
    .strictObject({
      ticketId: z.uuid(),
      siteId: z.uuid().optional(),
      clientId: z.uuid().optional(),
      countryCode: z.string().length(2).optional(),
    })
    .refine((i) => (i.siteId ? !i.clientId && !i.countryCode : i.clientId && i.countryCode), {
      message: 'give siteId, or clientId and countryCode for the whole country',
    }),
  describe: (i) => `Link ticket ${i.ticketId} to ${i.siteId ?? `${i.countryCode ?? ''} of a client`}`,
  handle: async (ctx, i) => {
    const ticket = await lockTicket(ctx.tx, i.ticketId);
    if (!ticket) throw new NotFound('ticket', i.ticketId);
    const stores = await activeStores(ctx.tx);
    const store = stores.find((x) =>
      i.siteId ? x.id === i.siteId : x.clientId === i.clientId && x.countryCode === i.countryCode,
    );
    if (!store) throw new NotFound('site', i.siteId ?? i.countryCode ?? '');
    const { clientId, countryCode } = store;
    if (ticket.clientId !== null && ticket.clientId !== clientId)
      throw new RuleViolation('D-65 (2)', 'The ticket belongs to another client. Remove its links first.');
    const siteId = i.siteId ?? null;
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
