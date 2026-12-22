// tickets repository — the only place in this module that touches tables.
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  or,
  partner,
  platformTicket,
  platformTicketLink,
  platformTicketMessage,
  platformTicketSync,
  site,
  sql,
  type Tx,
} from '@ocs/db';
import { systemActor } from '../kernel/index.ts';
import type { PastLink, Store } from './rules/auto-link.ts';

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

/** Tickets that never had a link, an archived one included. */
export async function lockNeverLinked(tx: Tx, center: Center): Promise<TicketRow[]> {
  return tx
    .select()
    .from(platformTicket)
    .where(
      and(
        eq(platformTicket.center, center),
        isNull(platformTicket.clientId),
        isNull(platformTicket.archivedAt),
        sql`NOT EXISTS (SELECT 1 FROM platform_ticket_link l WHERE l.ticket_id = ${platformTicket.id})`,
      ),
    )
    .for('update');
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

/** What people linked before, the newest first: the history automatic links follow (D-65 (2)). */
export async function personLinks(tx: Tx, center: Center): Promise<PastLink[]> {
  return tx
    .select({
      linkId: platformTicketLink.id,
      clientId: platformTicketLink.clientId,
      countryCode: platformTicketLink.countryCode,
      siteId: platformTicketLink.siteId,
      accountName: platformTicket.accountName,
      storeCode: platformTicket.storeCode,
      deviceSn: platformTicket.deviceSn,
    })
    .from(platformTicketLink)
    .innerJoin(platformTicket, eq(platformTicket.id, platformTicketLink.ticketId))
    .leftJoin(site, eq(site.id, platformTicketLink.siteId))
    .where(
      and(
        eq(platformTicket.center, center),
        isNull(platformTicketLink.archivedAt),
        isNull(site.archivedAt),
        sql`${platformTicketLink.createdBy} <> ${SYSTEM_ID}`,
      ),
    )
    .orderBy(desc(platformTicketLink.createdAt));
}

export async function activeStores(tx: Tx): Promise<Store[]> {
  return tx
    .select({
      id: site.id,
      clientId: site.clientId,
      countryCode: site.countryCode,
      projectId: site.projectId,
      name: site.name,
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
    .select({ link: platformTicketLink, projectId: site.projectId })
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
      .map(({ link, projectId }) => ({
        id: link.id,
        countryCode: link.countryCode,
        siteId: link.siteId,
        projectId,
        automatic: link.createdBy === SYSTEM_ID,
        linkedAt: link.createdAt.toISOString(),
      })),
  }));
}

type MessageRow = typeof platformTicketMessage.$inferSelect;

/** Every installer's real name, former ones included: none may reach a client (CLAUDE.md rule 5). */
export async function installerNames(tx: Tx): Promise<string[]> {
  return (await tx.select({ name: partner.realName }).from(partner)).map((p) => p.name);
}

/** D-65 (3): false when the same words already wait or stand on the ticket (platform_ticket_message_once). */
export async function insertMessage(
  tx: Tx,
  row: typeof platformTicketMessage.$inferInsert,
): Promise<boolean> {
  const done = await tx
    .insert(platformTicketMessage)
    .values(row)
    .onConflictDoNothing()
    .returning({ id: platformTicketMessage.id });
  return done.length > 0;
}

/** The oldest comment that waits, or was taken before `lostBefore` and never finished; another worker's is skipped. */
export async function lockNextMessage(tx: Tx, lostBefore: Date) {
  const m = platformTicketMessage;
  const rows = await tx
    .select({ message: m, externalId: platformTicket.externalId })
    .from(m)
    .innerJoin(platformTicket, eq(platformTicket.id, m.ticketId))
    .where(
      and(
        isNull(m.archivedAt),
        or(eq(m.status, 'queued'), and(eq(m.status, 'sending'), sql`${m.attemptedAt} < ${lostBefore}`)),
      ),
    )
    .orderBy(asc(m.createdAt))
    .limit(1)
    .for('update', { of: m, skipLocked: true });
  return rows[0];
}

export async function lockMessage(tx: Tx, id: string): Promise<MessageRow | undefined> {
  const live = and(eq(platformTicketMessage.id, id), isNull(platformTicketMessage.archivedAt));
  return (await tx.select().from(platformTicketMessage).where(live).for('update'))[0];
}

export async function updateMessage(tx: Tx, id: string, set: Partial<MessageRow>): Promise<void> {
  await tx.update(platformTicketMessage).set(set).where(eq(platformTicketMessage.id, id));
}

export async function messagesOf(tx: Tx, ticketId: string): Promise<MessageRow[]> {
  return tx
    .select()
    .from(platformTicketMessage)
    .where(and(eq(platformTicketMessage.ticketId, ticketId), isNull(platformTicketMessage.archivedAt)))
    .orderBy(asc(platformTicketMessage.createdAt));
}
