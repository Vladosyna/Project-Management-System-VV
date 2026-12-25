// market_link row-level security (02-architecture §4, 04-testing §3) — MI-5: staff only; one open link per market; an
// update can only revoke.
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  inActorTransaction,
  marketLink,
  migrateUp,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
const hash = () => randomBytes(32).toString('hex');
let testDb: TestDatabase;
let database: Database;
const add = (actor: DbActor, more: Partial<typeof marketLink.$inferInsert> = {}) =>
  inActorTransaction(database.db, actor, (tx) =>
    tx.insert(marketLink).values({
      id: randomUUID(),
      clientId: clientA,
      countryCode: 'PT',
      tokenHash: hash(),
      expiresAt: new Date(Date.now() + 86_400_000),
      createdBy: staff.id,
      ...more,
    }),
  );
const seen = (actor: DbActor) =>
  inActorTransaction(database.db, actor, async (tx) => (await tx.select().from(marketLink)).length);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await inActorTransaction(database.db, staff, (tx) =>
    tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' }),
  );
  await add(staff);
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see it; clients and partners never see or write it', async () => {
  expect([await seen(staff), await seen(userOfA), await seen(partnerOfA)]).toEqual([1, 0, 0]);
  await expect(add(userOfA, { countryCode: 'ES' })).rejects.toThrow();
});

it('one open link per market; revoking frees it; scope, token and expiry never change', async () => {
  await expect(add(staff)).rejects.toThrow();
  const change = (set: Partial<typeof marketLink.$inferInsert>) =>
    inActorTransaction(database.db, staff, (tx) => tx.update(marketLink).set(set));
  await expect(change({ countryCode: 'ES' })).rejects.toThrow();
  await expect(change({ expiresAt: new Date('2030-01-01') })).rejects.toThrow();
  await expect(change({ emailDomains: ['other.test'] })).rejects.toThrow();
  await expect(change({ revokedAt: new Date() })).rejects.toThrow();
  await change({ revokedAt: new Date(), revokedBy: staff.id });
  await add(staff);
  await expect(inActorTransaction(database.db, staff, (tx) => tx.delete(marketLink))).rejects.toThrow();
});

it('0096 (D-99): lower-case domains only, at most ten; none means nobody', async () => {
  const link = (emailDomains: string[]) => add(staff, { countryCode: 'ES', emailDomains });
  for (const bad of [['A.test'], ['a@b.test'], ['test'], ['a.test b.test'], [''], Array(11).fill('a.test')])
    await expect(link(bad as string[]), String(bad)).rejects.toThrow();
  await link(['example.test', 'b.example.test']);
});
