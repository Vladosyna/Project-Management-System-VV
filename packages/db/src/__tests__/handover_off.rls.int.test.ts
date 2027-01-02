// handover_off row-level security (02-architecture §4, 04-testing §3) — D-71: staff only; off once per market.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  handoverOff,
  inActorTransaction,
  migrateUp,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
const add = (actor: DbActor, more: Partial<typeof handoverOff.$inferInsert> = {}) =>
  inActorTransaction(database.db, actor, (tx) =>
    tx.insert(handoverOff).values({
      id: randomUUID(),
      clientId: clientA,
      countryCode: 'PT',
      reason: 'Running rollout',
      setBy: staff.id,
      ...more,
    }),
  );
const seen = (actor: DbActor) =>
  inActorTransaction(database.db, actor, async (tx) => (await tx.select().from(handoverOff)).length);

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
  await expect(add(userOfA, { countryCode: 'ES' })).rejects.toThrow();
});

it('one active row per market', async () => {
  await expect(add(staff)).rejects.toThrow();
  await add(staff, { archivedAt: new Date() });
  await add(staff, { countryCode: 'ES' });
});

it('D-105: once for the client in every country, beside its markets', async () => {
  await add(staff, { countryCode: null });
  await expect(add(staff, { countryCode: null })).rejects.toThrow();
  await add(staff, { countryCode: 'FR' });
});
