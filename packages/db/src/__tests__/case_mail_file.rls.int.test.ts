// case_mail_file — RLS and integrity (D-95): internal only, like the letter; one file per place of the letter; what came is
// never changed and never deleted.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  caseMail,
  caseMailFile,
  createDatabase,
  inActorTransaction,
  migrateUp,
  type Database,
  type DbActor,
} from '../index.ts';

const actor = (kind: DbActor['kind']): DbActor => ({ id: randomUUID(), kind, clientIds: [] });
const [staff, system] = [actor('staff'), actor('system')];
const mailId = randomUUID();
const hex = (c: string) => c.repeat(64);
type Row = typeof caseMailFile.$inferInsert;
const file = (position: number, more: Partial<Row> = {}): Row => ({
  ...{ id: randomUUID(), mailId, position, sha256: hex('a'), sizeBytes: 5, mimeType: 'image/png' },
  objectKey: `mail/${hex('b')}/${String(position)}-${hex('a')}`,
  ...more,
});
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(who: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, who, work);
const add = (who: DbActor, row: Row) => as(who, (tx) => tx.insert(caseMailFile).values(row));
const seen = (who: DbActor) => as(who, async (tx) => (await tx.select().from(caseMailFile)).length);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(system, (tx) =>
    tx.insert(caseMail).values({
      ...{ id: mailId, messageId: '<one@example>', threadId: '<one@example>', direction: 'in' },
      ...{ fromAddress: 'person@client-a.example', subject: 'A photo', body: '', sentAt: new Date() },
      attachmentNames: ['a.png', 'b.png'],
    }),
  );
  await add(system, file(0));
});
afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff and the mail job see files; a client and a partner neither see nor write them', async () => {
  expect([await seen(staff), await seen(system)]).toEqual([1, 1]);
  for (const kind of ['client', 'partner'] as const) {
    expect(await seen(actor(kind))).toBe(0);
    await expect(add(actor(kind), file(1))).rejects.toThrow();
  }
});

it('one file per place, only under the key of a letter; no change and no delete', async () => {
  await expect(add(system, file(0, { objectKey: `mail/${hex('c')}/0-${hex('a')}` }))).rejects.toThrow();
  await expect(add(system, file(1, { objectKey: 'sites/x/y' }))).rejects.toThrow();
  await expect(add(system, file(1, { mailId: randomUUID() }))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.update(caseMailFile).set({ sizeBytes: 6 }))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(caseMailFile))).rejects.toThrow();
  expect(await seen(staff)).toBe(1);
});
