// tickets.platform.list — E6 AC7, D-65: the ticket centre's tickets in OCS with their links, newest first, and when the
// centre was last read, so old data is never shown as current. A ticket without a link names the clients its identifiers
// point to. Staff only (RLS).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { activeStores, listTickets, personLinks, syncState } from '../repository.ts';
import { decideAutoLink } from '../rules/auto-link.ts';

const LIMIT = 300;

export const ticketList = defineQuery({
  name: 'tickets.platform.list',
  permission: ticketsPermissions.ticketList,
  input: z.object({
    /** Only tickets no one linked yet. */
    unlinked: z.boolean().optional(),
    /** Only tickets of this project, the ones linked to its country as a whole included. */
    siteId: z.uuid().optional(),
    /** Resolved and closed tickets too. */
    done: z.boolean().optional(),
  }),
  handle: async (ctx, i) => {
    const rows = await listTickets(ctx.tx, { ...i, limit: LIMIT + 1 });
    const sync = await syncState(ctx.tx, 'eu');
    const waiting = rows.some((r) => r.links.length === 0);
    const past = waiting ? await personLinks(ctx.tx, 'eu') : [];
    const stores = past.length > 0 ? await activeStores(ctx.tx) : [];
    return {
      sync: {
        lastOkAt: sync?.lastOkAt?.toISOString() ?? null,
        failedAt: sync?.failedAt?.toISOString() ?? null,
        error: sync?.error ?? null,
      },
      /** More tickets match than are listed. */
      more: rows.length > LIMIT,
      tickets: rows.slice(0, LIMIT).map(({ ticket: r, links }) => {
        const found = links.length === 0 ? decideAutoLink(r, past, stores) : null;
        return {
          id: r.id,
          number: r.externalId,
          title: r.title,
          description: r.description,
          category: r.category,
          priority: r.priority,
          status: r.status,
          accountName: r.accountName,
          storeName: r.storeName,
          storeCode: r.storeCode,
          deviceSn: r.deviceSn,
          handlerName: r.handlerName,
          deadline: r.deadline?.toISOString() ?? null,
          createdAt: r.ticketCreatedAt.toISOString(),
          clientId: r.clientId,
          candidateClientIds: found ? (found.link ? [found.link.clientId] : found.candidateClientIds) : [],
          links,
        };
      }),
    };
  },
});
