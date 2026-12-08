// site_pricing (D-63, 0043) — internal only; one active row per store; no DELETE. client_quote_config carries the time
// standard with the D-40 / D-42 defaults.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import { sql } from 'drizzle-orm';
import {
  client,
  clientQuoteConfig,
  createDatabase,
  inActorTransaction,
  migrateUp,
  site,
  sitePricing,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const siteA = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const pricing = (more: Partial<typeof sitePricing.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  siteId: siteA,
  basis: 'actual' as const,
  hours: '14.5',
  reason: 'Installed hours per the installer report',
  createdBy: staff.id,
  ...more,
});
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(site).values({
      id: siteA,
      clientId: clientA,
      projectId: 'CLIENTA-ES-MAD-001',
      name: 'Mall A',
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      runningNo: 1,
      standard: 'S',
    });
  });
});
afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff keep one active store pricing; a client user sees none', async () => {
  await as(staff, (tx) => tx.insert(sitePricing).values(pricing()));
  await expect(as(staff, (tx) => tx.insert(sitePricing).values(pricing()))).rejects.toThrow();
  const seen = await as(userOfA, (tx) => tx.select().from(sitePricing));
  expect(seen).toEqual([]);
  await expect(as(staff, (tx) => tx.execute(sql`DELETE FROM site_pricing`))).rejects.toThrow();
});

it('a client quote config gets the D-40 / D-42 time standard by default', async () => {
  const id = randomUUID();
  await as(staff, (tx) =>
    tx.insert(clientQuoteConfig).values({
      id,
      clientId: clientA,
      countryCode: 'ES',
      currency: 'EUR',
      hourlyRate: '160.00',
      taxMode: 'reverse_charge',
      seller: {},
      buyer: {},
      bank: {},
      terms: [],
      numberPrefix: 'QA',
      createdBy: staff.id,
    }),
  );
  const [row] = await as(staff, (tx) => tx.select().from(clientQuoteConfig));
  expect(row).toMatchObject({
    hoursPerSensorPartial: '1.0',
    hoursPerSensorFull: '2.0',
    hoursPerStore: '2.0',
  });
  expect(row?.countedModels).toContain('G6');
});
