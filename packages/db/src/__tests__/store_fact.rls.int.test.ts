// store_fact — RLS and integrity (D-85): internal only. A settled statement has its value, who, when and why. The app role
// settles a statement but cannot change what the source said, and cannot delete it.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  eq,
  inActorTransaction,
  migrateUp,
  site,
  storeFact,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, siteA] = [randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
const fact = (more: Partial<typeof storeFact.$inferInsert> = {}) => ({
  ...{ id: randomUUID(), clientId: clientA, siteId: siteA, fact: 'sensor_count' as const, value: '5' },
  ...{ sourceKind: 'file' as const, sourceRef: 'Layout v3', statedOn: '2026-12-02' },
  ...{ recordedBy: staff.id, recordedVia: 'web' as const },
  ...more,
});
const settled = { settledValue: '5', settledBy: staff.id, settledAt: new Date(), settleReason: 'Counted' };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
const add = (actor: DbActor, more: Parameters<typeof fact>[0]) =>
  as(actor, (tx) => tx.insert(storeFact).values(fact(more)));
const seen = (actor: DbActor) => as(actor, async (tx) => (await tx.select().from(storeFact)).length);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  const place = {
    countryCode: 'ES',
    cityCode: 'MAD',
    cityName: 'Madrid',
    runningNo: 1,
    standard: 'S' as const,
  };
  await as(staff, async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx
      .insert(site)
      .values({ id: siteA, clientId: clientA, projectId: 'CLIENTA-ES-MAD-001', name: 'Store 001', ...place });
  });
  await add(staff, {});
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see and write statements; a client and a partner do neither', async () => {
  expect(await seen(staff)).toBe(1);
  for (const outsider of [userOfA, partnerOfA]) {
    expect(await seen(outsider)).toBe(0);
    await expect(add(outsider, { value: '6' })).rejects.toThrow();
  }
});

it('a statement names its source, belongs to a store of its client, and is kept once while open', async () => {
  await expect(add(staff, { sourceRef: ' ' })).rejects.toThrow();
  await expect(add(staff, { clientId: randomUUID() })).rejects.toThrow();
  await expect(add(staff, {})).rejects.toThrow();
});

it('settling needs the value, who, when and why; nothing else changes and nothing is deleted', async () => {
  const set = (values: Partial<typeof storeFact.$inferInsert>) =>
    as(staff, (tx) => tx.update(storeFact).set(values).where(eq(storeFact.siteId, siteA)));
  await expect(set({ settledValue: '5' })).rejects.toThrow();
  await expect(set({ usedValue: '4' })).rejects.toThrow();
  await expect(set({ value: '7' })).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(storeFact))).rejects.toThrow();
  await set({ ...settled, usedValue: '4' });
  // Settled, the same source may be recorded again.
  await add(staff, {});
  expect(await seen(staff)).toBe(2);
});

it('0101: the types of the sensors are another statement, and only of a number of sensors', async () => {
  const sensors = [{ type: 'G6-W', count: 9 }];
  const nine = { value: '9', sourceRef: 'Layout v4' };
  await add(staff, nine);
  await add(staff, { ...nine, sensors });
  await expect(add(staff, { ...nine, sensors })).rejects.toThrow();
  await expect(add(staff, { fact: 'installation_date', value: '2027-02-01', sensors })).rejects.toThrow();
});
