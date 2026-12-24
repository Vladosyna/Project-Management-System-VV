// ai_proposal — RLS and integrity (D-58, 0041): internal only; one proposal per dedupe key; a decision needs who and
// when; a rejection needs a reason; an accepted or edited one links to its result; only the decision columns change;
// no delete. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  aiProposal,
  client,
  createDatabase,
  eq,
  inActorTransaction,
  migrateUp,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const siteA = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
/** Drizzle wraps the database error; its own message is the cause's. */
const dbError = (re: RegExp) => ({ cause: { message: expect.stringMatching(re) as unknown } });
const proposal = (more: Partial<typeof aiProposal.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  siteId: siteA,
  targetCommand: 'work.action.create' as const,
  input: { title: 'Send the floor plan' },
  sourceKind: 'mail' as const,
  sourceRef: `<msg-${randomUUID()}@example.com>`,
  dedupeKey: randomUUID(),
  agent: 'mcp:kb-audit',
  proposedBy: staff.id,
  ...more,
});
const decided = { decidedBy: staff.id, decidedAt: new Date() };

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(site).values({
      id: siteA,
      clientId: clientA,
      projectId: 'CLIENTA-ES-MAD-001',
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      runningNo: 1,
      name: 'Site 001',
      standard: 'S',
    });
    await tx.insert(aiProposal).values(proposal());
  });
});

afterAll(async () => {
  await database.pool.end();
  await testDb.drop();
});

it('staff see proposals; a client and a partner see none and cannot write one', async () => {
  const count = (actor: DbActor) => as(actor, async (tx) => (await tx.select().from(aiProposal)).length);
  expect(await count(staff)).toBe(1);
  expect(await count(userOfA)).toBe(0);
  expect(await count(partnerOfA)).toBe(0);
  await expect(as(userOfA, (tx) => tx.insert(aiProposal).values(proposal()))).rejects.toMatchObject(
    dbError(/row-level security/),
  );
});

it('one proposal per dedupe key; the source is required', async () => {
  const p = proposal();
  await as(staff, (tx) => tx.insert(aiProposal).values(p));
  await expect(
    as(staff, (tx) => tx.insert(aiProposal).values({ ...proposal(), dedupeKey: p.dedupeKey })),
  ).rejects.toMatchObject(dbError(/ai_proposal_dedupe/));
  await expect(
    as(staff, (tx) => tx.insert(aiProposal).values(proposal({ sourceRef: '' }))),
  ).rejects.toMatchObject(dbError(/check constraint/));
});

it('a decision is consistent: who and when; a reason when rejected; a result when accepted or edited', async () => {
  const insert = (more: Partial<typeof aiProposal.$inferInsert>) =>
    as(staff, (tx) => tx.insert(aiProposal).values(proposal(more)));
  await expect(insert({ status: 'accepted', resultId: randomUUID() })).rejects.toMatchObject(
    dbError(/check constraint/),
  );
  await expect(insert({ status: 'rejected', ...decided })).rejects.toMatchObject(dbError(/check constraint/));
  await expect(insert({ status: 'accepted', ...decided })).rejects.toMatchObject(dbError(/check constraint/));
  await expect(insert({ rejectReason: 'Wrong store' })).rejects.toMatchObject(dbError(/check constraint/));
  await insert({ status: 'rejected', rejectReason: 'Wrong store', ...decided });
  await insert({ status: 'edited', resultId: randomUUID(), ...decided });
});

it('the app role records a decision, but cannot change the proposal or delete it', async () => {
  const p = proposal();
  await as(staff, (tx) => tx.insert(aiProposal).values(p));
  await expect(
    as(staff, (tx) =>
      tx
        .update(aiProposal)
        .set({ input: { title: 'changed' } })
        .where(eq(aiProposal.id, p.id)),
    ),
  ).rejects.toMatchObject(dbError(/permission denied/));
  await expect(as(staff, (tx) => tx.delete(aiProposal).where(eq(aiProposal.id, p.id)))).rejects.toMatchObject(
    dbError(/permission denied/),
  );
  await as(staff, (tx) =>
    tx
      .update(aiProposal)
      .set({ status: 'accepted', resultId: randomUUID(), ...decided })
      .where(eq(aiProposal.id, p.id)),
  );
});

it('0088: a submitted form is a source; an unknown kind of source is refused', async () => {
  await as(staff, (tx) => tx.insert(aiProposal).values(proposal({ sourceKind: 'form' })));
  await expect(
    as(staff, (tx) => tx.insert(aiProposal).values(proposal({ sourceKind: 'rumour' as 'form' }))),
  ).rejects.toMatchObject(dbError(/check constraint/));
});

it('0076: any command name is a target; text that is not one is refused', async () => {
  for (const targetCommand of ['devices.device.register', 'commercial.record.linkSites'])
    await as(staff, (tx) => tx.insert(aiProposal).values(proposal({ targetCommand })));
  for (const targetCommand of ['', 'org.site', 'org.site.create; drop', 'Org.site.create'])
    await expect(
      as(staff, (tx) => tx.insert(aiProposal).values(proposal({ targetCommand }))),
    ).rejects.toMatchObject(dbError(/ai_proposal_target_command_check/));
});

it('0077: a proposal may be about no client, still internal; one on a store names its client', async () => {
  const id = randomUUID();
  await as(staff, (tx) => tx.insert(aiProposal).values(proposal({ id, clientId: null, siteId: null })));
  for (const outsider of [userOfA, partnerOfA])
    expect(await as(outsider, (tx) => tx.select().from(aiProposal).where(eq(aiProposal.id, id)))).toEqual([]);
  await expect(
    as(staff, (tx) => tx.insert(aiProposal).values(proposal({ clientId: null }))),
  ).rejects.toMatchObject(dbError(/ai_proposal_store_has_client/));
});
