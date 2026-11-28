// staff_leaver — RLS and integrity (D-34 C8, R33): internal only; one flag per person; the successor is someone else.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  createDatabase,
  inActorTransaction,
  migrateUp,
  staffLeaver,
  type Database,
  type DbActor,
} from '../index.ts';

const [leaver, successor] = [randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const client: DbActor = { id: randomUUID(), kind: 'client', clientIds: [randomUUID()] };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);
const flag = (more: Partial<typeof staffLeaver.$inferInsert> = {}) => ({
  userId: leaver,
  leftOn: '2026-12-31',
  successorId: successor,
  flaggedBy: staff.id,
  ...more,
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  for (const [id, n] of [
    [leaver, 1],
    [successor, 2],
  ] as const)
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, $2, $3, 'staff')`,
      [id, `Person 0${String(n)}`, `person0${String(n)}@example.test`],
    );
  await asStaff((tx) => tx.insert(staffLeaver).values(flag()));
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see leaver flags; a client does not and cannot write', async () => {
  expect(await asStaff(async (tx) => (await tx.select().from(staffLeaver)).length)).toBe(1);
  expect(
    await inActorTransaction(database.db, client, async (tx) => (await tx.select().from(staffLeaver)).length),
  ).toBe(0);
  await expect(
    inActorTransaction(database.db, client, (tx) =>
      tx.insert(staffLeaver).values(flag({ userId: successor })),
    ),
  ).rejects.toThrow();
});

it('one flag per person; the successor is someone else', async () => {
  await expect(asStaff((tx) => tx.insert(staffLeaver).values(flag()))).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(staffLeaver).values(flag({ userId: successor, successorId: successor }))),
  ).rejects.toThrow();
});
