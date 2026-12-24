// wiki_article, wiki_article_version, wiki_picture — RLS and integrity (D-96): internal only; a version is never changed, nothing is deleted.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  createDatabase,
  inActorTransaction,
  migrateUp,
  wikiArticle,
  wikiArticleVersion,
  wikiPicture,
  type Database,
  type DbActor,
} from '../index.ts';

const actor = (kind: DbActor['kind']): DbActor => ({ id: randomUUID(), kind, clientIds: [] });
const staff = actor('staff');
const id = randomUUID();
let testDb: TestDatabase;
let database: Database;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const as = <T>(who: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, who, work);
const version = (n: number, more: Partial<typeof wikiArticleVersion.$inferInsert> = {}) => ({
  ...{ articleId: id, version: n, title: 'Mounting', section: 'installation' as const, body: 'Text' },
  ...{ savedBy: staff.id, savedAt: new Date(), ...more },
});
const picture = () => ({
  ...{ id: randomUUID(), name: 'beam.png', objectKey: `wiki/${randomUUID()}`, sha256: 'a'.repeat(64) },
  ...{ sizeBytes: 3, mimeType: 'image/png' as const, addedBy: staff.id, addedAt: new Date() },
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(wikiArticle).values({ id, title: 'Mounting', version: 1 });
    await tx.insert(wikiArticleVersion).values(version(1));
    await tx.insert(wikiPicture).values(picture());
  });
});
afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('a client, a partner and a market neither see nor write it', async () => {
  for (const who of (['client', 'partner', 'market'] as const).map(actor)) {
    expect(await as(who, (tx) => tx.select().from(wikiArticle))).toEqual([]);
    expect(await as(who, (tx) => tx.select().from(wikiArticleVersion))).toEqual([]);
    expect(await as(who, (tx) => tx.select().from(wikiPicture))).toEqual([]);
    await expect(as(who, (tx) => tx.insert(wikiPicture).values(picture()))).rejects.toThrow();
    const row = { id: randomUUID(), title: 'Other', version: 1 };
    await expect(as(who, (tx) => tx.insert(wikiArticle).values(row))).rejects.toThrow();
    await expect(
      as(who, (tx) => tx.insert(wikiArticleVersion).values(version(2, { summary: 'New' }))),
    ).rejects.toThrow();
  }
});

it('one title, whatever the case; a later version says what changed; no change of a version, no delete', async () => {
  const twin = { id: randomUUID(), title: 'MOUNTING', version: 1 };
  await expect(as(staff, (tx) => tx.insert(wikiArticle).values(twin))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.insert(wikiArticleVersion).values(version(2)))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.update(wikiArticleVersion).set({ body: 'x' }))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(wikiArticleVersion))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(wikiArticle))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.update(wikiPicture).set({ name: 'x' }))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(wikiPicture))).rejects.toThrow();
});
