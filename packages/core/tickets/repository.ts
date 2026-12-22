// tickets repository — the only place in this module that touches tables.
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  platformTicket,
  platformTicketLink,
  platformTicketSync,
  site,
  sql,
  type Tx,
} from '@ocs/db';
import { systemActor } from '../kernel/index.ts';

export type TicketRow = typeof platformTicket.$inferSelect;
export type Center = TicketRow['center'];
/** What the ticket centre owns. client_id and the links are ours: no sync writes them (D-65). */
export type TicketFacts = Omit<TicketRow, 'id' | 'center' | 'clientId' | 'createdAt' | 'archivedAt'>;

export async function ticketsOf(tx: Tx, center: Center): Promise<TicketRow[]> {
  return tx.select().from(platformTicket).where(eq(platformTicket.center, center));
}

export async function insertTickets(tx: Tx, rows: (typeof platformTicket.$inferInsert)[]): Promise<void> {
  if (rows.length > 0) await tx.insert(platformTicket).values(rows);
}

export async function updateTicketFacts(tx: Tx, id: string, facts: TicketFacts): Promise<void> {
  await tx.update(platformTicket).set(facts).where(eq(platformTicket.id, id));
}

/** A good read clears the failure; a failure keeps the time of the last good read. */
export async function saveSyncState(
  tx: Tx,
  center: Center,
  state: Partial<Omit<typeof platformTicketSync.$inferInsert, 'center'>>,
): Promise<void> {
  await tx
    .insert(platformTicketSync)
    .values({ center, ...state })
    .onConflictDoUpdate({ target: platformTicketSync.center, set: state });
}

type LinkRow = typeof platformTicketLink.$inferSelect;
/** Automatic links are made by the system actor; every other active link was made or confirmed by a person. */
const SYSTEM_ID = systemActor('tickets').id;

export async function lockTicket(tx: Tx, id: string): Promise<TicketRow | undefined> {
  const live = and(eq(platformTicket.id, id), isNull(platformTicket.archivedAt));
  return (await tx.select().from(platformTicket).where(live).for('update'))[0];
}

export async function setTicketClient(tx: Tx, id: string, clientId: string | null): Promise<void> {
  await tx.update(platformTicket).set({ clientId }).where(eq(platformTicket.id, id));
}

export async function insertLink(tx: Tx, row: typeof platformTicketLink.$inferInsert): Promise<void> {
  await tx.insert(platformTicketLink).values(row);
}

export async function archiveLink(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(platformTicketLink).set({ archivedAt: at }).where(eq(platformTicketLink.id, id));
}

export async function findActiveLink(tx: Tx, id: string): Promise<LinkRow | undefined> {
  const live = and(eq(platformTicketLink.id, id), isNull(platformTicketLink.archivedAt));
  return (await tx.select().from(platformTicketLink).where(live))[0];
}

export async function activeLinksOf(tx: Tx, ticketId: string): Promise<LinkRow[]> {
  return tx
    .select()
    .from(platformTicketLink)
    .where(and(eq(platformTicketLink.ticketId, ticketId), isNull(platformTicketLink.archivedAt)));
}

export async function activeStores(tx: Tx) {
  return tx
    .select({
      id: site.id,
      clientId: site.clientId,
      countryCode: site.countryCode,
    })
    .from(site)
    .where(isNull(site.archivedAt));
}

export async function syncState(tx: Tx, center: Center) {
  return (await tx.select().from(platformTicketSync).where(eq(platformTicketSync.center, center)))[0];
}

export interface TicketLink {
  readonly id: string;
  readonly countryCode: string;
  readonly siteId: string | null;
  readonly projectId: string | null;
  readonly siteName: string | null;
  /** Made by OCS from an earlier link, not by a person. */
  readonly automatic: boolean;
  readonly linkedAt: string;
}

export async function listTickets(
  tx: Tx,
  q: {
    unlinked?: boolean | undefined;
    siteId?: string | undefined;
    done?: boolean | undefined;
    limit: number;
  },
): Promise<{ ticket: TicketRow; links: TicketLink[] }[]> {
  const tickets = await tx
    .select()
    .from(platformTicket)
    .where(
      and(
        isNull(platformTicket.archivedAt),
        q.unlinked ? isNull(platformTicket.clientId) : undefined,
        q.done ? undefined : sql`${platformTicket.status} NOT IN ('RESOLVED', 'CLOSED')`,
        q.siteId
          ? sql`EXISTS (SELECT 1 FROM platform_ticket_link l JOIN site s ON s.id = ${q.siteId}::uuid
              WHERE l.ticket_id = ${platformTicket.id} AND l.archived_at IS NULL AND (l.site_id = s.id
                OR (l.site_id IS NULL AND l.client_id = s.client_id AND l.country_code = s.country_code)))`
          : undefined,
      ),
    )
    .orderBy(desc(platformTicket.ticketCreatedAt), desc(platformTicket.id))
    .limit(q.limit);
  if (tickets.length === 0) return [];
  const links = await tx
    .select({ link: platformTicketLink, projectId: site.projectId, siteName: site.name })
    .from(platformTicketLink)
    .leftJoin(site, eq(site.id, platformTicketLink.siteId))
    .where(
      and(
        inArray(
          platformTicketLink.ticketId,
          tickets.map((x) => x.id),
        ),
        isNull(platformTicketLink.archivedAt),
      ),
    )
    .orderBy(platformTicketLink.createdAt);
  return tickets.map((ticket) => ({
    ticket,
    links: links
      .filter((l) => l.link.ticketId === ticket.id)
      .map(({ link, projectId, siteName }) => ({
        id: link.id,
        countryCode: link.countryCode,
        siteId: link.siteId,
        projectId,
        siteName,
        automatic: link.createdBy === SYSTEM_ID,
        linkedAt: link.createdAt.toISOString(),
      })),
  }));
}
