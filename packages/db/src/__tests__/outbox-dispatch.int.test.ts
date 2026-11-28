// Outbox dispatcher against a real PostgreSQL: handled events become done, failures retry with backoff and then go
// dead (never deleted), events without a handler or not yet due are left alone, and only the system actor dispatches.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  createDatabase,
  dispatchOutbox,
  eq,
  inActorTransaction,
  migrateUp,
  outbox,
  type Database,
  type DbActor,
} from '../index.ts';

const system: DbActor = { id: randomUUID(), kind: 'system', clientIds: [] };
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
let testDb: TestDatabase;
let database: Database;
const t0 = new Date('2026-11-29T08:00:00Z');

async function add(eventType: string, availableAt = t0) {
  const id = randomUUID();
  await inActorTransaction(database.db, system, (tx) =>
    tx.insert(outbox).values({ id, eventType, payload: { n: 1 }, createdAt: availableAt, availableAt }),
  );
  return id;
}
async function row(id: string) {
  const [r] = await inActorTransaction(database.db, system, (tx) =>
    tx.select().from(outbox).where(eq(outbox.id, id)),
  );
  return r;
}

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
});
afterAll(async () => {
  await database.close();
  await testDb.drop();
});

describe('outbox dispatcher', () => {
  it('runs handlers once, retries failures with backoff, then marks them dead', async () => {
    const ok = await add('test.ok');
    const bad = await add('test.bad');
    const other = await add('test.unhandled');
    const later = await add('test.ok', new Date(t0.getTime() + 3_600_000));
    const seen: string[] = [];
    const handlers = {
      'test.ok': (e: { id: string }) => {
        seen.push(e.id);
        return Promise.resolve();
      },
      'test.bad': () => Promise.reject(new Error('DingTalk errcode 88')),
    };
    const first = await dispatchOutbox(database.db, system, handlers, { now: () => t0, maxAttempts: 2 });
    expect(first).toEqual({ done: 1, retried: 1, dead: 0 });
    expect(seen).toEqual([ok]);
    expect(await row(ok)).toMatchObject({ status: 'done' });
    expect(await row(bad)).toMatchObject({
      status: 'pending',
      attempts: 1,
      lastError: 'DingTalk errcode 88',
    });
    expect(await row(other)).toMatchObject({ status: 'pending', attempts: 0 });
    expect(await row(later)).toMatchObject({ status: 'pending' });

    // Not due yet: backoff holds the failed event back.
    expect(await dispatchOutbox(database.db, system, handlers, { now: () => t0, maxAttempts: 2 })).toEqual({
      done: 0,
      retried: 0,
      dead: 0,
    });
    const after = new Date(t0.getTime() + 2 * 3_600_000);
    expect(await dispatchOutbox(database.db, system, handlers, { now: () => after, maxAttempts: 2 })).toEqual(
      {
        done: 1,
        retried: 0,
        dead: 1,
      },
    );
    expect(await row(bad)).toMatchObject({ status: 'dead', attempts: 2 });
    expect(seen).toEqual([ok, later]);
  });

  it('refuses any actor but the system', async () => {
    await expect(dispatchOutbox(database.db, staff, { 'test.ok': () => Promise.resolve() })).rejects.toThrow(
      'system',
    );
  });
});
