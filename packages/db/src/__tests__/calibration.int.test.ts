// calibration, client and site (0095, D-98) — RLS and integrity: internal only; one running calibration per store and per
// part of a large site; a done one names who and the result; "more to come" only with a done part. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  calibration,
  client,
  createDatabase,
  inActorTransaction,
  migrateUp,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, mall] = [randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
const add = (more: Partial<typeof calibration.$inferInsert> = {}, actor = staff) =>
  as(actor, (tx) =>
    tx.insert(calibration).values({
      ...{ id: randomUUID(), clientId: clientA, siteId: mall, requestedOn: '2027-02-01' },
      ...{ requestRef: 'Message 0001', requestedBy: staff.id },
      ...more,
    }),
  );
const done = { doneOn: '2027-02-02', doneBy: staff.id, result: 'Counts match' };

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(site).values({
      ...{ id: mall, clientId: clientA, projectId: 'CLIENTA-ES-MAD-001', countryCode: 'ES', cityCode: 'MAD' },
      ...{ cityName: 'Madrid', runningNo: 1, name: 'Mall 1', standard: 'L' as const },
    });
  });
});
afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('one runs per store and per part; a done one needs who and the result, not the access hours', async () => {
  await add();
  await expect(add()).rejects.toThrow();
  await add({ part: 'Shop 01' });
  await expect(add({ part: ' shop 01 ' })).rejects.toThrow();
  await add({ part: 'Shop 02', ...done, moreToCome: true });
  for (const wrong of [
    { part: 'Shop 03', ...done, result: ' ' },
    { part: 'Shop 03', ...done, doneBy: null },
    { part: 'Shop 03', moreToCome: true },
    { ...done, moreToCome: true },
    { part: ' ' },
  ])
    await expect(add(wrong)).rejects.toThrow();
});

it('no client asks for an approval until it is set, and nobody outside sees or writes a calibration', async () => {
  const [row] = await as(staff, (tx) => tx.select().from(client));
  expect(row?.calibrationApproval).toBe(false);
  for (const outsider of [userOfA, partnerOfA]) {
    expect(await as(outsider, (tx) => tx.select().from(calibration))).toEqual([]);
    await expect(add({ part: 'Shop 04' }, outsider)).rejects.toThrow();
  }
});

it('the platform’s word on a store is one of three, or nothing (0102)', async () => {
  const say = (platformStatus: string) =>
    as(staff, (tx) =>
      tx.execute(sql`UPDATE site SET platform_status = ${platformStatus} WHERE id = ${mall}`),
    );
  await say('pending');
  await expect(say('soon')).rejects.toThrow();
});
