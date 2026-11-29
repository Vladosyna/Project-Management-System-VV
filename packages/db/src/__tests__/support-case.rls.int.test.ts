// support_case / case_device / work_item / work_item_eta — RLS and integrity (E6, domain/case-rules.md): staff see all;
// a client reads only its own client-visible cases and their devices, never work items or ETA history; closing needs
// root cause, category and fix type; a client-visible case needs a client title; numbers come from the sequences.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  caseDevice,
  client,
  createDatabase,
  inActorTransaction,
  migrateUp,
  supportCase,
  workItem,
  workItemEta,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, clientB, open, shared, other, item] = [
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const aCase = (more: Partial<typeof supportCase.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  type: 'bug' as const,
  priority: 'P1' as const,
  ownerId: staff.id,
  title: 'Counts drop after update',
  sourceKind: 'manual' as const,
  createdBy: staff.id,
  ...more,
});
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);
const asClient = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, userOfA, work);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await asStaff(async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx
      .insert(supportCase)
      .values([
        aCase({ id: open }),
        aCase({ id: shared, visibility: 'client', clientTitle: 'Visitor counts lower than expected' }),
        aCase({ id: other, clientId: clientB, visibility: 'client', clientTitle: 'Other client' }),
      ]);
    await tx
      .insert(caseDevice)
      .values({ id: randomUUID(), clientId: clientA, caseId: shared, sn: 'SN0000001' });
    await tx.insert(workItem).values({
      id: item,
      clientId: clientA,
      caseId: shared,
      team: 'ALG',
      title: 'Replay two days',
      eta: '2026-12-05',
      createdBy: staff.id,
    });
    await tx
      .insert(workItemEta)
      .values({ id: randomUUID(), clientId: clientA, workItemId: item, eta: '2026-12-05', setBy: staff.id });
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('numbers cases and work items from their sequences', async () => {
  const rows = await asStaff((tx) => tx.select({ n: supportCase.number }).from(supportCase));
  expect(new Set(rows.map((r) => r.n)).size).toBe(3);
  const [wi] = await asStaff((tx) => tx.select({ n: workItem.number }).from(workItem));
  expect(wi?.n).toBeGreaterThan(0);
});

it('a client reads only its own client-visible cases and their devices, never work items or ETAs', async () => {
  const cases = await asClient((tx) => tx.select({ id: supportCase.id }).from(supportCase));
  expect(cases.map((c) => c.id)).toEqual([shared]);
  expect(await asClient((tx) => tx.select().from(caseDevice))).toHaveLength(1);
  expect(await asClient((tx) => tx.select().from(workItem))).toEqual([]);
  expect(await asClient((tx) => tx.select().from(workItemEta))).toEqual([]);
});

it('a client cannot write cases', async () => {
  await expect(asClient((tx) => tx.insert(supportCase).values(aCase()))).rejects.toThrow();
});

it('closing needs root cause, category and fix type; a client-visible case needs a client title', async () => {
  await expect(
    asStaff((tx) => tx.insert(supportCase).values(aCase({ status: 'closed', closedAt: new Date() }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(supportCase).values(aCase({ visibility: 'client' }))),
  ).rejects.toThrow();
  await asStaff((tx) =>
    tx.insert(supportCase).values(
      aCase({
        status: 'closed',
        closedAt: new Date(),
        rootCause: 'Threshold too high',
        category: 'algorithm',
        fixType: 'configuration',
      }),
    ),
  );
});

it('waiting needs whom it waits on; a rejected work item needs a reason', async () => {
  await expect(
    asStaff((tx) => tx.insert(supportCase).values(aCase({ status: 'waiting' }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) =>
      tx.insert(workItem).values({
        id: randomUUID(),
        clientId: clientA,
        caseId: open,
        team: 'FW',
        title: 'Check',
        status: 'rejected',
        createdBy: staff.id,
      }),
    ),
  ).rejects.toThrow();
});

it('a work item stays with its case’s client; an external ticket id is used once', async () => {
  await expect(
    asStaff((tx) =>
      tx.insert(workItem).values({
        id: randomUUID(),
        clientId: clientB,
        caseId: open,
        team: 'PLT',
        title: 'X',
        createdBy: staff.id,
      }),
    ),
  ).rejects.toThrow();
  await asStaff((tx) => tx.insert(supportCase).values(aCase({ externalRef: 'T-1' })));
  await expect(
    asStaff((tx) => tx.insert(supportCase).values(aCase({ externalRef: 'T-1' }))),
  ).rejects.toThrow();
});
