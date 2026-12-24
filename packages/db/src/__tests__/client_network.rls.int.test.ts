// network_endpoint and client_network — RLS and integrity (I10): internal only; the plain HTTP upload ports are never kept;
// a line is replaced, not changed or deleted. Documentation addresses only (RFC 5737).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  clientNetwork,
  createDatabase,
  inActorTransaction,
  migrateUp,
  networkEndpoint,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
const line = (actor: DbActor, more: Partial<typeof networkEndpoint.$inferInsert> = {}) =>
  as(actor, (tx) =>
    tx.insert(networkEndpoint).values({
      ...{ id: randomUUID(), platform: 'store', region: 'Region 1', purpose: 'data', ports: [443] },
      ...{ hosts: ['data.example.com'], ip: '192.0.2.10', recordedBy: staff.id },
      ...more,
    }),
  );
const choose = (actor: DbActor) =>
  as(actor, (tx) =>
    tx.insert(clientNetwork).values({
      ...{ id: randomUUID(), clientId: clientA, countryCode: 'ES' },
      ...{ platform: 'store', region: 'Region 1', setBy: staff.id },
    }),
  );
const seen = (actor: DbActor) =>
  as(actor, async (tx) => [
    (await tx.select().from(networkEndpoint)).length,
    (await tx.select().from(clientNetwork)).length,
  ]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, (tx) => tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' }));
  await line(staff);
  await choose(staff);
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see and write; a client and a partner do neither', async () => {
  expect(await seen(staff)).toEqual([1, 1]);
  for (const outsider of [userOfA, partnerOfA]) {
    expect(await seen(outsider)).toEqual([0, 0]);
    await expect(line(outsider, { ip: '192.0.2.11' })).rejects.toThrow();
    await expect(choose(outsider)).rejects.toThrow();
  }
});

it('refuses the plain HTTP upload ports, impossible ports and a second line for the same address', async () => {
  for (const ports of [[443, 60808], [60806], [60807], [0], [70000], []])
    await expect(line(staff, { ip: '192.0.2.12', ports })).rejects.toThrow();
  await expect(line(staff, { region: 'REGION 1' })).rejects.toThrow();
  await expect(choose(staff)).rejects.toThrow();
});

it('a line only ends: another one then takes its place, and nothing is changed or deleted', async () => {
  await expect(as(staff, (tx) => tx.update(networkEndpoint).set({ ports: [80] }))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(networkEndpoint))).rejects.toThrow();
  await as(staff, (tx) => tx.update(networkEndpoint).set({ archivedAt: new Date() }));
  await line(staff, { ports: [443, 1883] });
  expect(await seen(staff)).toEqual([2, 1]);
});
