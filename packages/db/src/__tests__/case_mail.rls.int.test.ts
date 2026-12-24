// case_mail — RLS and integrity (E7, D-08): internal only. A message is kept once by its Message-ID; it is linked to a case
// of its client, or dismissed by a person with a reason. The app role decides where it belongs, but cannot change what was
// written, and cannot delete it.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  caseMail,
  client,
  createDatabase,
  eq,
  inActorTransaction,
  migrateUp,
  supportCase,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, clientB, caseA] = [randomUUID(), randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const system: DbActor = { id: randomUUID(), kind: 'system', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
type Row = typeof caseMail.$inferInsert;
const mail = (messageId: string, more: Partial<Row> = {}): Row => ({
  ...{ id: randomUUID(), messageId, threadId: messageId, direction: 'in' as const },
  ...{ fromAddress: 'person@client-a.example', subject: 'No data since Monday', body: 'Hello' },
  sentAt: new Date('2026-12-02T08:00:00Z'),
  ...more,
});
const linked = { state: 'linked' as const, clientId: clientA, caseId: caseA, decidedAt: new Date() };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
const add = (actor: DbActor, row: Row) => as(actor, (tx) => tx.insert(caseMail).values(row));
const seen = (actor: DbActor) => as(actor, async (tx) => (await tx.select().from(caseMail)).length);
const set = (messageId: string, values: Partial<Row>) =>
  as(staff, (tx) => tx.update(caseMail).set(values).where(eq(caseMail.messageId, messageId)));

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx.insert(supportCase).values({
      ...{ id: caseA, clientId: clientA, type: 'data', priority: 'P1', ownerId: staff.id },
      // Shared with the client: the letters behind it still are not.
      ...{ title: 'No data', clientTitle: 'No data', visibility: 'client', sourceKind: 'mail' },
      createdBy: staff.id,
    });
  });
  await add(system, mail('<one@example>'));
  await add(system, mail('<two@example>', linked));
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff and the mail job see letters; a client and a partner neither see nor write them', async () => {
  expect([await seen(staff), await seen(system)]).toEqual([2, 2]);
  for (const outsider of [userOfA, partnerOfA]) {
    expect(await seen(outsider)).toBe(0);
    await expect(add(outsider, mail(`<${outsider.kind}@example>`))).rejects.toThrow();
  }
});

it('a letter is kept once, and is linked only to a case of its own client', async () => {
  await expect(add(system, mail('<one@example>'))).rejects.toThrow();
  await expect(add(system, mail('<x@example>', { ...linked, clientId: clientB }))).rejects.toThrow();
  await expect(add(system, mail('<x@example>', { ...linked, caseId: null }))).rejects.toThrow();
  await expect(
    add(system, mail('<x@example>', { state: 'linked', decidedAt: new Date() })),
  ).rejects.toThrow();
});

it('dismissing needs a person and a reason; what was written stays and nothing is deleted', async () => {
  const dismissed = { state: 'dismissed' as const, decidedAt: new Date(), dismissReason: 'Newsletter' };
  await expect(set('<one@example>', dismissed)).rejects.toThrow();
  await expect(
    set('<one@example>', { ...dismissed, decidedBy: staff.id, dismissReason: ' ' }),
  ).rejects.toThrow();
  await set('<one@example>', { ...dismissed, decidedBy: staff.id });
  await expect(set('<two@example>', { body: 'Changed' })).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(caseMail))).rejects.toThrow();
  expect(await seen(staff)).toBe(2);
});
