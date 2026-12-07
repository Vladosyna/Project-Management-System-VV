// auth.agent_token — RLS and integrity (D-61, 0042): a staff member sees, creates and revokes only their own tokens;
// a client or partner creates none; the hash never reaches business code; at most 90 days; only revoked_at changes;
// no delete. The token check (role ocs_auth) finds a token by hash and records its use. Anonymised data only.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  agentToken,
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
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
const dbError = (re: RegExp) => ({ cause: { message: expect.stringMatching(re) as unknown } });
const DAY = 86_400_000;
const token = (userId: string, more: Partial<typeof agentToken.$inferInsert> = {}) => ({
  id: randomUUID(),
  userId,
  name: 'Script agent',
  tokenHash: randomUUID().replaceAll('-', '').padEnd(64, '0'),
  hint: 'ab12',
  expiresAt: new Date(Date.now() + 30 * DAY),
  ...more,
});
const visible = { id: agentToken.id, name: agentToken.name, revokedAt: agentToken.revokedAt };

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

it('a staff member creates and sees only their own tokens', async () => {
  const mine = token(me.id);
  await as(me, (tx) => tx.insert(agentToken).values(mine));
  await as(colleague, (tx) => tx.insert(agentToken).values(token(colleague.id)));
  expect(await as(me, (tx) => tx.select(visible).from(agentToken))).toEqual([
    { id: mine.id, name: 'Script agent', revokedAt: null },
  ]);
  // Not for someone else, and not for a client or partner.
  await expect(as(me, (tx) => tx.insert(agentToken).values(token(colleague.id)))).rejects.toMatchObject(
    dbError(/row-level security/),
  );
  await expect(
    as(clientUser, (tx) => tx.insert(agentToken).values(token(clientUser.id))),
  ).rejects.toMatchObject(dbError(/row-level security/));
});

it('business code never reads the hash; a token lives at most 90 days', async () => {
  await expect(as(me, (tx) => tx.select({ h: agentToken.tokenHash }).from(agentToken))).rejects.toMatchObject(
    dbError(/permission denied/),
  );
  await expect(
    as(me, (tx) =>
      tx.insert(agentToken).values(token(me.id, { expiresAt: new Date(Date.now() + 91 * DAY) })),
    ),
  ).rejects.toMatchObject(dbError(/check constraint/));
});

it('only revoked_at changes; nothing is deleted; a colleague cannot revoke my token', async () => {
  const t = token(me.id);
  await as(me, (tx) => tx.insert(agentToken).values(t));
  await expect(
    as(me, (tx) => tx.update(agentToken).set({ name: 'Other' }).where(eq(agentToken.id, t.id))),
  ).rejects.toMatchObject(dbError(/permission denied/));
  await expect(as(me, (tx) => tx.delete(agentToken).where(eq(agentToken.id, t.id)))).rejects.toMatchObject(
    dbError(/permission denied/),
  );
  const theirs = await as(colleague, (tx) =>
    tx
      .update(agentToken)
      .set({ revokedAt: new Date() })
      .where(eq(agentToken.id, t.id))
      .returning({ id: agentToken.id }),
  );
  expect(theirs).toEqual([]);
  const revoked = await as(me, (tx) =>
    tx
      .update(agentToken)
      .set({ revokedAt: new Date() })
      .where(eq(agentToken.id, t.id))
      .returning({ id: agentToken.id }),
  );
  expect(revoked).toHaveLength(1);
});

it('the token check (ocs_auth) finds a token by its hash and records its use, but cannot add one', async () => {
  const t = token(me.id);
  await as(me, (tx) => tx.insert(agentToken).values(t));
  const pool = new pg.Pool({ connectionString: testDb.url, options: '-c role=ocs_auth -c search_path=auth' });
  try {
    const found = await pool.query(
      `UPDATE agent_token SET last_used_at = now() WHERE token_hash = $1 AND revoked_at IS NULL
         AND expires_at > now() RETURNING user_id`,
      [t.tokenHash],
    );
    expect(found.rows).toEqual([{ user_id: me.id }]);
    await expect(
      pool.query(
        `INSERT INTO agent_token (id, user_id, name, token_hash, hint, expires_at)
         VALUES ($1, $2, 'x', $3, 'abcd', now() + interval '1 day')`,
        [randomUUID(), me.id, 'f'.repeat(64)],
      ),
    ).rejects.toThrow(/permission denied/);
  } finally {
    await pool.end();
  }
});
