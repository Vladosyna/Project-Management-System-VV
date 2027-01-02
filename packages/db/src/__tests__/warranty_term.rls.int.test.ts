// warranty_term row-level security (02-architecture §4, 04-testing §3) — D-107: staff only; one active row per scope.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  inActorTransaction,
  migrateUp,
  warrantyTerm,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
const add = (actor: DbActor, more: Partial<typeof warrantyTerm.$inferInsert> = {}) =>
  inActorTransaction(database.db, actor, (tx) =>
    tx.insert(warrantyTerm).values({
      id: randomUUID(),
      clientId: clientA,
      countryCode: null,
      months: 24,
      startsAt: 'accepted',
      reference: 'Contract §9',
      setBy: staff.id,
      ...more,
    }),
  );
const seen = (actor: DbActor) =>
  inActorTransaction(database.db, actor, async (tx) => (await tx.select().from(warrantyTerm)).length);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await inActorTransaction(database.db, staff, (tx) =>
    tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' }),
  );
  await add(staff);
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see it; clients and partners never see or write it', async () => {
  expect([await seen(staff), await seen(userOfA), await seen(partnerOfA)]).toEqual([1, 0, 0]);
  for (const actor of [userOfA, partnerOfA])
    await expect(add(actor, { countryCode: 'ES' })).rejects.toThrow();
});

it('one active row for the client and one per country, within 1 to 240 months', async () => {
  await expect(add(staff)).rejects.toThrow();
  await add(staff, { countryCode: 'PT' });
  await expect(add(staff, { countryCode: 'PT' })).rejects.toThrow();
  await add(staff, { countryCode: 'PT', archivedAt: new Date() });
  await expect(add(staff, { countryCode: 'ES', months: 0 })).rejects.toThrow();
});
