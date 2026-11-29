// staff_dingtalk — RLS and integrity (E9 AC1): internal only; one live link per DingTalk account; ended, never deleted.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  createDatabase,
  eq,
  inActorTransaction,
  migrateUp,
  staffDingtalk,
  type Database,
  type DbActor,
} from '../index.ts';

const [one, two] = [randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const client: DbActor = { id: randomUUID(), kind: 'client', clientIds: [randomUUID()] };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);
const link = (more: Partial<typeof staffDingtalk.$inferInsert> = {}) => ({
  userId: one,
  dingtalkUserId: 'staff01',
  unionId: 'union01',
  linkedBy: staff.id,
  ...more,
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  for (const [id, n] of [
    [one, 1],
    [two, 2],
  ] as const)
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, $2, $3, 'staff')`,
      [id, `Person 0${String(n)}`, `person0${String(n)}@example.test`],
    );
  await asStaff((tx) => tx.insert(staffDingtalk).values(link()));
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see links; a client sees nothing and cannot write', async () => {
  expect(await asStaff(async (tx) => (await tx.select().from(staffDingtalk)).length)).toBe(1);
  expect(
    await inActorTransaction(
      database.db,
      client,
      async (tx) => (await tx.select().from(staffDingtalk)).length,
    ),
  ).toBe(0);
  await expect(
    inActorTransaction(database.db, client, (tx) =>
      tx.insert(staffDingtalk).values(link({ userId: two, dingtalkUserId: 'staff02', unionId: null })),
    ),
  ).rejects.toThrow();
});

it('one live link per DingTalk account and unionId; an ended link frees it', async () => {
  await expect(
    asStaff((tx) => tx.insert(staffDingtalk).values(link({ userId: two, unionId: 'union02' }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(staffDingtalk).values(link({ userId: two, dingtalkUserId: 'staff02' }))),
  ).rejects.toThrow();
  await asStaff((tx) =>
    tx.update(staffDingtalk).set({ unlinkedAt: new Date() }).where(eq(staffDingtalk.userId, one)),
  );
  await asStaff((tx) => tx.insert(staffDingtalk).values(link({ userId: two })));
  expect(await asStaff(async (tx) => (await tx.select().from(staffDingtalk)).length)).toBe(2);
});

it('rejects a malformed DingTalk id and refuses DELETE', async () => {
  await expect(
    asStaff((tx) =>
      tx.update(staffDingtalk).set({ dingtalkUserId: 'bad id' }).where(eq(staffDingtalk.userId, two)),
    ),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.delete(staffDingtalk).where(eq(staffDingtalk.userId, two))),
  ).rejects.toThrow();
});
