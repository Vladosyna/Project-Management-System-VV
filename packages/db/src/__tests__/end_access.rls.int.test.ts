// 0072 (ADR-002 §5): business code sets archivedAt on a user, acting as staff, and no other column; a client or partner
// changes nothing, not even their own row. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  authUser,
  createDatabase,
  eq,
  inActorTransaction,
  migrateUp,
  type Database,
  type DbActor,
} from '../index.ts';

const me: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const colleague: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const clientUser: DbActor = { id: randomUUID(), kind: 'client', clientIds: [randomUUID()] };
let testDb: TestDatabase;
let database: Database;
const change = (actor: DbActor, id: string, set: Partial<typeof authUser.$inferInsert>) =>
  inActorTransaction(database.db, actor, (tx) =>
    tx.update(authUser).set(set).where(eq(authUser.id, id)).returning({ id: authUser.id }),
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  for (const [a, kind] of [
    [me, 'staff'],
    [colleague, 'staff'],
    [clientUser, 'client'],
  ] as const)
    await runAsOwner(testDb.url, `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, $2, $3, $4)`, [
      a.id,
      'Person',
      `${a.id}@example.com`,
      kind,
    ]);
});

afterAll(async () => {
  await database.pool.end();
  await testDb.drop();
});

it('staff archives a user and nothing else; a client user changes nothing', async () => {
  expect(await change(me, colleague.id, { archivedAt: new Date() })).toHaveLength(1);
  expect(await change(me, colleague.id, { archivedAt: null })).toHaveLength(1);
  expect(await change(clientUser, colleague.id, { archivedAt: new Date() })).toHaveLength(0);
  expect(await change(clientUser, clientUser.id, { archivedAt: new Date() })).toHaveLength(0);
  const denied = { cause: { message: expect.stringMatching(/permission denied/) as unknown } };
  await expect(change(me, colleague.id, { email: 'new@example.com' })).rejects.toMatchObject(denied);
  await expect(change(me, colleague.id, { kind: 'client' })).rejects.toMatchObject(denied);
});
