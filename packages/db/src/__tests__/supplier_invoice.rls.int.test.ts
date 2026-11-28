// supplier_invoice — RLS and integrity (E12 AC7, R25): internal only; one active invoice per installer and number;
// a payment request needs its OA reference; a dispute needs a note.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  inActorTransaction,
  installerJob,
  migrateUp,
  partner,
  site,
  supplierInvoice,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, siteA, partnerX, jobA] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
const invoice = (more: Partial<typeof supplierInvoice.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  siteId: siteA,
  jobId: jobA,
  partnerId: partnerX,
  reference: 'INV-1',
  invoiceDate: '2026-11-27',
  amount: '320.00',
  currency: 'PLN',
  eurAmount: '73.60',
  fxRate: '0.230000',
  fxDate: '2026-11-27',
  fxSource: 'manual' as const,
  proposedBy: staff.id,
  proposedVia: 'web' as const,
  ...more,
});
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);
const seen = (actor: DbActor) =>
  inActorTransaction(database.db, actor, async (tx) => (await tx.select().from(supplierInvoice)).length);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await asStaff(async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(site).values({
      id: siteA,
      clientId: clientA,
      projectId: 'CLIENTA-PL-WAW-001',
      countryCode: 'PL',
      cityCode: 'WAW',
      cityName: 'Warsaw',
      runningNo: 1,
      name: 'Store 001',
      standard: 'S',
    });
    await tx.insert(partner).values({ id: partnerX, realName: 'Partner X', countryCode: 'PL' });
    await tx.insert(installerJob).values({
      id: jobA,
      clientId: clientA,
      siteId: siteA,
      partnerId: partnerX,
      scope: 'partial',
      sensorCount: 4,
      createdBy: staff.id,
    });
    await tx.insert(supplierInvoice).values(invoice());
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see supplier invoices; clients and partners never do', async () => {
  expect([await seen(staff), await seen(userOfA), await seen(partnerOfA)]).toEqual([1, 0, 0]);
});

it('one active per installer and number; payment request needs its OA ref; a dispute needs a note', async () => {
  await expect(asStaff((tx) => tx.insert(supplierInvoice).values(invoice()))).rejects.toThrow();
  await expect(
    asStaff((tx) =>
      tx.insert(supplierInvoice).values(invoice({ reference: 'INV-2', status: 'payment_requested' })),
    ),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(supplierInvoice).values(invoice({ reference: 'INV-3', status: 'disputed' }))),
  ).rejects.toThrow();
  await asStaff((tx) =>
    tx
      .insert(supplierInvoice)
      .values(invoice({ reference: 'INV-4', status: 'payment_requested', paymentRef: 'OA-0002' })),
  );
});
