// file_copy — RLS and integrity (D-97): internal only; a copy is never marked removed without the hash that was read back;
// no delete.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  fileCopy,
  inActorTransaction,
  migrateUp,
  storedFile,
  type Database,
  type DbActor,
} from '../index.ts';

const clientId = randomUUID();
const fileId = randomUUID();
const actor = (kind: DbActor['kind'], clientIds: string[] = []): DbActor => ({
  id: randomUUID(),
  kind,
  clientIds,
});
const [staff, system] = [actor('staff'), actor('system')];
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(who: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, who, work);
const seen = (who: DbActor) => as(who, async (tx) => (await tx.select().from(fileCopy)).length);
const set = (more: Partial<typeof fileCopy.$inferInsert>) =>
  as(system, (tx) => tx.update(fileCopy).set(more));

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values({ id: clientId, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(storedFile).values({
      ...{ id: fileId, clientId, ownerType: 'other', sopFolder: '02', objectKey: 'k', sizeBytes: 1 },
      ...{ sha256: 'a'.repeat(64), mimeType: 'image/png', originalName: 'a.png' },
      ...{ uploadedBy: staff.id, uploadedVia: 'web' },
    });
  });
  await as(system, (tx) => tx.insert(fileCopy).values({ fileId, clientId }));
});
afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('OCS and staff see it; the file’s own client and a partner do not', async () => {
  expect([await seen(staff), await seen(system)]).toEqual([1, 1]);
  for (const kind of ['client', 'partner'] as const) {
    const outside = actor(kind, [clientId]);
    expect(await seen(outside)).toBe(0);
    await expect(
      as(outside, (tx) => tx.insert(fileCopy).values({ fileId: randomUUID(), clientId })),
    ).rejects.toThrow();
  }
});

it('a removed copy carries its proof, a check its result; nothing is deleted', async () => {
  await expect(set({ removedAt: new Date() })).rejects.toThrow();
  await expect(set({ checkedAt: new Date() })).rejects.toThrow();
  await set({
    removedAt: new Date(),
    removedSha256: 'a'.repeat(64),
    checkedAt: new Date(),
    checkState: 'same',
  });
  await expect(as(staff, (tx) => tx.delete(fileCopy))).rejects.toThrow();
});
