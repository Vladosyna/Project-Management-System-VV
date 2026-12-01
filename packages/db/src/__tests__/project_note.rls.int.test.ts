// project_note, project_note_version and feed_client_hide — RLS and integrity (D-57, 0040). Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  eq,
  feedClientHide,
  inActorTransaction,
  migrateUp,
  projectNote,
  projectNoteVersion,
  site,
  sql,
  type Database,
  type DbActor,
} from '../index.ts';

const clientA = randomUUID();
const clientB = randomUUID();
const siteA = randomUUID();
const siteB = randomUUID();
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const userOfB: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientB] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
const siteOf = (id: string, clientId: string, projectId: string) => ({
  id,
  clientId,
  projectId,
  countryCode: 'ES',
  cityCode: 'MAD',
  cityName: 'Madrid',
  runningNo: 1,
  name: 'Site 001',
  standard: 'S' as const,
});
const noteOf = (clientId: string, siteId: string, body: string, visibility: 'internal' | 'client') => ({
  id: randomUUID(),
  clientId,
  siteId,
  body,
  visibility,
  createdBy: staff.id,
  updatedBy: staff.id,
});
const sharedNote = noteOf(clientA, siteA, 'Store opens 10:00; deliveries before 09:00', 'client');
const internalNote = noteOf(clientA, siteA, 'Landlord slow on ceiling access', 'internal');
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
/** Drizzle wraps the database error; its own message is the cause's. */
const dbError = (re: RegExp) => ({ cause: { message: expect.stringMatching(re) as unknown } });
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx
      .insert(site)
      .values([siteOf(siteA, clientA, 'CLIENTA-ES-MAD-001'), siteOf(siteB, clientB, 'CLIENTB-ES-MAD-001')]);
    await tx.insert(projectNote).values([sharedNote, internalNote]);
    await tx.insert(projectNoteVersion).values({
      id: randomUUID(),
      clientId: clientA,
      noteId: internalNote.id,
      body: internalNote.body,
      visibility: 'internal',
      editedBy: staff.id,
    });
    await tx.insert(feedClientHide).values({
      id: randomUUID(),
      clientId: clientA,
      siteId: siteA,
      itemKind: 'step',
      itemId: randomUUID(),
      hiddenBy: staff.id,
    });
  });
});

afterAll(async () => {
  await database.pool.end();
  await testDb.drop();
});

describe('project notes (D-57 (2))', () => {
  it('staff see every note; a client sees only its notes marked for the client; others see none', async () => {
    const bodies = (actor: DbActor) =>
      as(actor, async (tx) => (await tx.select().from(projectNote)).map((n) => n.body).sort());
    expect(await bodies(staff)).toEqual([internalNote.body, sharedNote.body].sort());
    expect(await bodies(userOfA)).toEqual([sharedNote.body]);
    expect(await bodies(userOfB)).toEqual([]);
    expect(await bodies(partnerOfA)).toEqual([]);
  });

  it('the history is staff only and append only', async () => {
    expect(await as(userOfA, async (tx) => tx.select().from(projectNoteVersion))).toEqual([]);
    await expect(
      as(staff, (tx) => tx.update(projectNoteVersion).set({ body: 'rewritten' })),
    ).rejects.toMatchObject(dbError(/permission denied/));
    await expect(
      as(staff, (tx) => tx.delete(projectNote).where(eq(projectNote.id, internalNote.id))),
    ).rejects.toMatchObject(dbError(/permission denied/));
  });

  it('a client cannot write a note, and a note must belong to a store of its client', async () => {
    await expect(
      as(userOfA, (tx) => tx.insert(projectNote).values(noteOf(clientA, siteA, 'from a client', 'client'))),
    ).rejects.toMatchObject(dbError(/row-level security/));
    await expect(
      as(staff, (tx) => tx.insert(projectNote).values(noteOf(clientA, siteB, 'wrong store', 'internal'))),
    ).rejects.toMatchObject(dbError(/foreign key/));
  });
});

describe('feed items hidden from the client (D-57 (3))', () => {
  it("a client reads its own active hides, never another client's, and never writes one", async () => {
    expect(await as(userOfA, async (tx) => (await tx.select().from(feedClientHide)).length)).toBe(1);
    expect(await as(userOfB, async (tx) => (await tx.select().from(feedClientHide)).length)).toBe(0);
    await expect(
      as(userOfA, (tx) =>
        tx.insert(feedClientHide).values({
          id: randomUUID(),
          clientId: clientA,
          siteId: siteA,
          itemKind: 'step',
          itemId: randomUUID(),
          hiddenBy: userOfA.id,
        }),
      ),
    ).rejects.toMatchObject(dbError(/row-level security/));
  });

  it('one active hide per item; lifting only sets who and when; a lifted hide stays', async () => {
    const itemId = randomUUID();
    const hide = { clientId: clientA, siteId: siteA, itemKind: 'visit', itemId, hiddenBy: staff.id };
    await as(staff, (tx) => tx.insert(feedClientHide).values({ id: randomUUID(), ...hide }));
    await expect(
      as(staff, (tx) => tx.insert(feedClientHide).values({ id: randomUUID(), ...hide })),
    ).rejects.toMatchObject(dbError(/feed_client_hide_active/));
    await expect(
      as(staff, (tx) =>
        tx.update(feedClientHide).set({ itemKind: 'comment' }).where(eq(feedClientHide.itemId, itemId)),
      ),
    ).rejects.toMatchObject(dbError(/permission denied/));
    await expect(
      as(staff, (tx) =>
        tx.update(feedClientHide).set({ liftedAt: new Date() }).where(eq(feedClientHide.itemId, itemId)),
      ),
    ).rejects.toMatchObject(dbError(/check constraint/));
    await as(staff, (tx) =>
      tx
        .update(feedClientHide)
        .set({ liftedAt: new Date(), liftedBy: staff.id })
        .where(eq(feedClientHide.itemId, itemId)),
    );
    expect(await as(userOfA, async (tx) => (await tx.select().from(feedClientHide)).length)).toBe(1);
    const all = await as(staff, (tx) => tx.execute(sql`SELECT count(*)::int AS n FROM feed_client_hide`));
    expect(all.rows[0]).toEqual({ n: 2 });
  });
});
