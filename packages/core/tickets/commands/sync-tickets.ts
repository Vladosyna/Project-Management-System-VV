// tickets.platform.syncTickets — E6 AC7 (D-65): one complete read of the ticket centre becomes OCS tickets. Runs as
// the system actor from the worker; the adapter never writes tables (ocs-integration §3).
// - A ticket matches on centre + ticket id: new ones are added, changed ones updated. The same read twice changes
//   nothing more.
// - The link to a client and its projects is set by a person and never touched here.
// - A ticket missing from the read is kept (SOP-DEL-02 "never delete").
// - Unknown keys, contact details among them, are refused, not dropped silently: they must not reach OCS.
import { z } from 'zod';
import { defineCommand } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import {
  insertTickets,
  saveSyncState,
  ticketsOf,
  updateTicketFacts,
  type TicketFacts,
} from '../repository.ts';

const text = (max: number) => z.string().max(max).nullable();
const at = z.coerce.date().nullable();

const Ticket = z.strictObject({
  externalId: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(500),
  description: text(20_000),
  category: text(100),
  priority: text(20),
  status: z.string().trim().min(1).max(50),
  platformName: text(200),
  accountName: text(200),
  storeRef: text(100),
  storeName: text(300),
  storeCode: text(100),
  deviceSn: text(200),
  handlerName: text(200),
  reopenCount: z.int().min(0),
  deadline: at,
  ticketCreatedAt: z.coerce.date(),
  ticketResolvedAt: at,
  ticketClosedAt: at,
}) satisfies z.ZodType<TicketFacts>;

const same = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

export const syncTickets = defineCommand({
  name: 'tickets.platform.syncTickets',
  permission: ticketsPermissions.syncTickets,
  input: z.object({
    center: z.enum(['eu']),
    tickets: z
      .array(Ticket)
      .max(20_000)
      .refine((ts) => new Set(ts.map((x) => x.externalId)).size === ts.length, 'a ticket id appears twice'),
  }),
  describe: (i) => `Read ${String(i.tickets.length)} tickets from the ticket centre (${i.center})`,
  handle: async (ctx, i) => {
    const known = new Map((await ticketsOf(ctx.tx, i.center)).map((row) => [row.externalId, row]));
    const added = i.tickets.filter((x) => !known.has(x.externalId));
    await insertTickets(
      ctx.tx,
      added.map((x) => ({ ...x, id: ctx.newId(), center: i.center, createdAt: ctx.now })),
    );
    const changed: string[] = [];
    for (const x of i.tickets) {
      const was = known.get(x.externalId);
      if (!was || (Object.keys(x) as (keyof TicketFacts)[]).every((k) => same(was[k], x[k]))) continue;
      await updateTicketFacts(ctx.tx, was.id, x);
      changed.push(x.externalId);
    }
    await saveSyncState(ctx.tx, i.center, { lastOkAt: ctx.now, failedAt: null, error: null });

    const result = { added: added.map((x) => x.externalId), changed };
    // A read that found nothing new leaves no audit record (Vlad, 16 Dec: no 288 empty entries a day).
    if (added.length === 0 && changed.length === 0) return { result, audit: null };
    return {
      result,
      audit: {
        objectType: 'platform_ticket_sync',
        objectId: i.center,
        clientId: null,
        before: null,
        after: result,
      },
    };
  },
});
