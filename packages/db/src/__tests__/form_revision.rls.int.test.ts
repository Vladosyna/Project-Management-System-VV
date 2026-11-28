// form_revision — RLS and integrity (MI-2, D-37): internal only; one row per request and revision number; frozen
// (the app role cannot update a revision).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  formRequest,
  formRevision,
  formTemplate,
  inActorTransaction,
  migrateUp,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, siteA, template, request] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const revision = (n: number) => ({
  id: randomUUID(),
  clientId: clientA,
  requestId: request,
  revision: n,
  answers: [{ key: 'store_contact', value: 'Store manager' }],
  submittedBy: staff.id,
  submittedVia: 'staff' as const,
});
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await asStaff(async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(site).values({
      id: siteA,
      clientId: clientA,
      projectId: 'CLIENTA-ES-MAD-001',
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      runningNo: 1,
      name: 'Store 001',
      standard: 'S',
    });
    await tx
      .insert(formTemplate)
      .values({ id: template, name: 'Market Input', version: 1, createdBy: staff.id });
    await tx
      .insert(formRequest)
      .values({ id: request, clientId: clientA, siteId: siteA, templateId: template, createdBy: staff.id });
    await tx.insert(formRevision).values(revision(1));
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see revisions; a client does not', async () => {
  expect(await asStaff(async (tx) => (await tx.select().from(formRevision)).length)).toBe(1);
  expect(
    await inActorTransaction(
      database.db,
      userOfA,
      async (tx) => (await tx.select().from(formRevision)).length,
    ),
  ).toBe(0);
});

it('one row per revision number, and a revision is frozen', async () => {
  await expect(asStaff((tx) => tx.insert(formRevision).values(revision(1)))).rejects.toThrow();
  await expect(asStaff((tx) => tx.update(formRevision).set({ answers: [] }))).rejects.toThrow();
  await asStaff((tx) => tx.insert(formRevision).values(revision(2)));
});
