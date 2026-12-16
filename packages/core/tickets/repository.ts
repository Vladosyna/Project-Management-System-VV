// tickets repository — the only place in this module that touches tables.
import { eq, platformTicket, platformTicketSync, type Tx } from '@ocs/db';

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
