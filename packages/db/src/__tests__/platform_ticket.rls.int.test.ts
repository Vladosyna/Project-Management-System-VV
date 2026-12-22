// platform_ticket, platform_ticket_link, platform_ticket_sync — RLS and integrity (D-65): internal only; a ticket
// links to several projects or to a whole country of one client, each once while active.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  eq,
  inActorTransaction,
  migrateUp,
  platformTicket,
  platformTicketLink,
  platformTicketMessage,
  platformTicketSync,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, clientB, siteA, siteB, ticket] = [
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
const link = (actor: DbActor, more: Partial<typeof platformTicketLink.$inferInsert> = {}) =>
  inActorTransaction(database.db, actor, (tx) =>
    tx.insert(platformTicketLink).values({
      id: randomUUID(),
      ticketId: ticket,
      clientId: clientA,
      countryCode: 'ES',
      createdBy: staff.id,
      ...more,
    }),
  );
const message = (actor: DbActor, more: Partial<typeof platformTicketMessage.$inferInsert> = {}) =>
  inActorTransaction(database.db, actor, (tx) =>
    tx.insert(platformTicketMessage).values({
      id: randomUUID(),
      ticketId: ticket,
      clientId: clientA,
      body: 'The device is online again',
      status: 'queued',
      writtenBy: staff.id,
      ...more,
    }),
  );
const seen = (actor: DbActor) =>
  inActorTransaction(database.db, actor, async (tx) => [
    (await tx.select().from(platformTicket)).length,
    (await tx.select().from(platformTicketLink)).length,
    (await tx.select().from(platformTicketSync)).length,
    (await tx.select().from(platformTicketMessage)).length,
  ]);
const store = (id: string, clientId: string, code: string) => ({
  id,
  clientId,
  projectId: `${code}-ES-MAD-001`,
  countryCode: 'ES',
  cityCode: 'MAD',
  cityName: 'Madrid',
  runningNo: 1,
  name: 'Store 001',
  standard: 'S' as const,
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await inActorTransaction(database.db, staff, async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx.insert(site).values([store(siteA, clientA, 'CLIENTA'), store(siteB, clientB, 'CLIENTB')]);
    await tx.insert(platformTicket).values({
      id: ticket,
      center: 'eu',
      externalId: '1',
      clientId: clientA,
      title: 'Counts lower than expected',
      status: 'ASSIGNED',
      ticketCreatedAt: new Date(),
    });
    await tx.insert(platformTicketSync).values({ center: 'eu', lastOkAt: new Date() });
  });
  await link(staff);
  await link(staff, { siteId: siteA });
  await message(staff);
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see tickets, links and sync state; clients and partners never do', async () => {
  expect(await seen(staff)).toEqual([1, 2, 1, 1]);
  expect(await seen(userOfA)).toEqual([0, 0, 0, 0]);
  expect(await seen(partnerOfA)).toEqual([0, 0, 0, 0]);
});

it('a client cannot write', async () => {
  await expect(link(userOfA, { countryCode: 'DE' })).rejects.toThrow();
  await expect(message(userOfA, { body: 'Other words' })).rejects.toThrow();
});

it('the same words stand on a ticket once, unless the first try failed', async () => {
  await expect(message(staff)).rejects.toThrow();
  await message(staff, { body: 'Refused', status: 'failed' });
  await message(staff, { body: 'Refused' });
});

it('a country or project is linked once while active, and never a project of another client', async () => {
  await expect(link(staff)).rejects.toThrow();
  await expect(link(staff, { siteId: siteA })).rejects.toThrow();
  await expect(link(staff, { siteId: siteB })).rejects.toThrow();
  await link(staff, { archivedAt: new Date() });
  await link(staff, { countryCode: 'DE' });
});

it("a link always carries the ticket's own client", async () => {
  await expect(link(staff, { clientId: clientB, countryCode: 'FR' })).rejects.toThrow();
  await expect(link(staff, { clientId: clientB, siteId: siteB, countryCode: 'FR' })).rejects.toThrow();
});

it('a ticket moves to another client only after its links are archived', async () => {
  const move = () =>
    inActorTransaction(database.db, staff, (tx) =>
      tx.update(platformTicket).set({ clientId: clientB }).where(eq(platformTicket.id, ticket)),
    );
  await expect(move()).rejects.toThrow();
  await inActorTransaction(database.db, staff, (tx) =>
    tx
      .update(platformTicketLink)
      .set({ archivedAt: new Date() })
      .where(eq(platformTicketLink.ticketId, ticket)),
  );
  await move();
  await link(staff, { clientId: clientB, siteId: siteB });
});
