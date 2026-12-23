// shipment / shipment_item — RLS and integrity (E14, D-34 N3): internal only; one active shipment per carrier and AWB;
// delivered needs a date; an SN is in one active item; items stay with the shipment's client.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  deviceCode,
  deviceMovement,
  inActorTransaction,
  migrateUp,
  shipment,
  shipmentItem,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, clientB, siteA, siteB, shipA] = [
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const ship = (more: Partial<typeof shipment.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  countryCode: 'PT',
  carrier: 'Carrier A',
  awb: 'AWB-1',
  consignee: 'Market contact',
  proposedBy: staff.id,
  proposedVia: 'web' as const,
  ...more,
});
const item = (more: Partial<typeof shipmentItem.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  shipmentId: shipA,
  siteId: siteA,
  sn: 'SN-1',
  model: 'G6',
  ...more,
});
const store = (id: string, clientId: string, code: string) => ({
  id,
  clientId,
  projectId: `${code}-PT-LIS-001`,
  countryCode: 'PT',
  cityCode: 'LIS',
  cityName: 'Lisbon',
  runningNo: 1,
  name: 'Store 001',
  standard: 'S' as const,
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
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx.insert(site).values([store(siteA, clientA, 'CLIENTA'), store(siteB, clientB, 'CLIENTB')]);
    await tx.insert(shipment).values(ship({ id: shipA }));
    await tx.insert(shipmentItem).values(item());
    // D-81 (0078): a device without a store yet, but never a row with neither.
    await tx.insert(shipmentItem).values(item({ siteId: null, sn: 'SN-SHARED' }));
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see shipments; a client does not', async () => {
  expect(await asStaff(async (tx) => (await tx.select().from(shipment)).length)).toBe(1);
  expect(
    await inActorTransaction(database.db, userOfA, async (tx) => (await tx.select().from(shipment)).length),
  ).toBe(0);
});

it('one active per AWB; delivered needs a date; one active item per SN; same client', async () => {
  await expect(asStaff((tx) => tx.insert(shipment).values(ship()))).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(shipment).values(ship({ awb: 'AWB-2', status: 'delivered' }))),
  ).rejects.toThrow();
  await expect(asStaff((tx) => tx.insert(shipmentItem).values(item({ sn: 'sn-1' })))).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(shipmentItem).values(item({ siteId: null, sn: null }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(shipmentItem).values(item({ sn: 'SN-2', siteId: siteB }))),
  ).rejects.toThrow();
  await asStaff((tx) =>
    tx.insert(shipment).values(ship({ awb: 'AWB-3', status: 'delivered', deliveredOn: '2026-11-27' })),
  );
});

it('a device ID maps to one SN, and each SN to one device ID (case-insensitive)', async () => {
  const code = (deviceId: string, sn: string) => ({
    deviceId,
    sn,
    source: 'manual' as const,
    createdBy: staff.id,
  });
  await asStaff((tx) => tx.insert(deviceCode).values(code('LBL-1', 'SN-100')));
  await expect(asStaff((tx) => tx.insert(deviceCode).values(code('lbl-1', 'SN-101')))).rejects.toThrow();
  await expect(asStaff((tx) => tx.insert(deviceCode).values(code('LBL-2', 'sn-100')))).rejects.toThrow();
});

it('a movement records where a device went and why; the purpose needs its place', async () => {
  const move = (more: Partial<typeof deviceMovement.$inferInsert>) => ({
    id: randomUUID(),
    sn: 'SN-100',
    purpose: 'warehouse_in' as const,
    recordedBy: staff.id,
    recordedVia: 'scan' as const,
    ...more,
  });
  await asStaff((tx) => tx.insert(deviceMovement).values(move({})));
  await asStaff((tx) =>
    tx.insert(deviceMovement).values(move({ purpose: 'shipment', clientId: clientA, shipmentId: shipA })),
  );
  await asStaff((tx) =>
    tx.insert(deviceMovement).values(move({ purpose: 'installation', clientId: clientA, siteId: siteA })),
  );
  await expect(
    asStaff((tx) => tx.insert(deviceMovement).values(move({ purpose: 'shipment' }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(deviceMovement).values(move({ purpose: 'installation', clientId: clientA }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) =>
      tx.insert(deviceMovement).values(move({ purpose: 'installation', clientId: clientB, siteId: siteA })),
    ),
  ).rejects.toThrow();
  expect(
    await inActorTransaction(
      database.db,
      userOfA,
      async (tx) => (await tx.select().from(deviceMovement)).length,
    ),
  ).toBe(0);
});
