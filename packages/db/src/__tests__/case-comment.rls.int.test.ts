// case_comment — RLS and integrity (D-53): staff see and write all; a client reads only `client` comments on its own
// client-visible cases and writes only as itself, only `client` comments, only on its own open client-visible cases;
// a staff comment is shown to the client only once published; clients cannot edit.
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  caseComment,
  client,
  createDatabase,
  inActorTransaction,
  migrateUp,
  supportCase,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, clientB, shared, internal, closed, otherShared] = [
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const aCase = (id: string, more: Partial<typeof supportCase.$inferInsert> = {}) => ({
  id,
  clientId: clientA,
  type: 'bug' as const,
  priority: 'P1' as const,
  ownerId: staff.id,
  title: 'Counts drop',
  visibility: 'client' as const,
  clientTitle: 'Visitor counts lower than expected',
  sourceKind: 'manual' as const,
  createdBy: staff.id,
  ...more,
});
const note = (caseId: string, more: Partial<typeof caseComment.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  caseId,
  authorId: staff.id,
  authorKind: 'staff' as const,
  teamLabel: 'delivery' as const,
  body: 'We are checking the gate line.',
  ...more,
});
const fromClient = (caseId: string, more: Partial<typeof caseComment.$inferInsert> = {}) =>
  note(caseId, { authorId: userOfA.id, authorKind: 'client', teamLabel: null, audience: 'client', ...more });
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);
const asClient = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, userOfA, work);
const now = new Date();

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await asStaff(async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx.insert(supportCase).values([
      aCase(shared),
      aCase(internal, { visibility: 'internal', clientTitle: null }),
      aCase(closed, {
        status: 'closed',
        closedAt: now,
        rootCause: 'Gate line',
        category: 'configuration',
        fixType: 'configuration',
      }),
      aCase(otherShared, { clientId: clientB }),
    ]);
    await tx
      .insert(caseComment)
      .values([
        note(shared),
        note(shared, { audience: 'client', publishedBy: staff.id, publishedAt: now, body: 'Fix planned.' }),
        note(internal, { audience: 'client', publishedBy: staff.id, publishedAt: now }),
        note(otherShared, { clientId: clientB, audience: 'client', publishedBy: staff.id, publishedAt: now }),
      ]);
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('a client reads only published comments on its own client-visible cases', async () => {
  const seen = await asClient((tx) => tx.select({ body: caseComment.body }).from(caseComment));
  expect(seen.map((c) => c.body)).toEqual(['Fix planned.']);
});

it('a client writes as itself on its own open client-visible case only', async () => {
  await asClient((tx) => tx.insert(caseComment).values(fromClient(shared, { body: 'Still low today.' })));
  for (const bad of [
    fromClient(internal),
    fromClient(closed),
    fromClient(shared, { authorId: randomUUID() }),
    note(shared, { audience: 'client', publishedBy: userOfA.id, publishedAt: now }),
  ])
    await expect(asClient((tx) => tx.insert(caseComment).values(bad))).rejects.toThrow();
  await expect(
    asClient((tx) => tx.insert(caseComment).values(fromClient(otherShared, { clientId: clientB }))),
  ).rejects.toThrow();
});

it('a client cannot edit; a staff comment needs a publisher to be shown', async () => {
  const edited = await asClient((tx) =>
    tx.update(caseComment).set({ body: 'changed' }).where(eq(caseComment.caseId, shared)).returning(),
  );
  expect(edited).toEqual([]);
  await expect(
    asStaff((tx) => tx.insert(caseComment).values(note(shared, { audience: 'client' }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(caseComment).values(note(shared, { teamLabel: null }))),
  ).rejects.toThrow();
});
