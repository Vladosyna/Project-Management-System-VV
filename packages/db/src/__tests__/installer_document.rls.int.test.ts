// installer_document, installer_document_site, installer_document_line — RLS and integrity (D-66): internal only;
// a document covers stores of its own client; a line names one of the document's stores or none (common).
// Invented figures and names only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  inActorTransaction,
  installerDocument,
  installerDocumentLine,
  installerDocumentSite,
  migrateUp,
  partner,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, clientB, siteA1, siteA2, siteB, partnerX, quote, invoice] = Array.from(
  { length: 8 },
  (): string => randomUUID(),
) as [string, string, string, string, string, string, string, string];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const partnerOfA: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientA] };
let testDb: TestDatabase;
let database: Database;
let position = 0;

const store = (id: string, clientId: string, code: string, no: number) => ({
  id,
  clientId,
  projectId: `${code}-PT-LIS-00${String(no)}`,
  countryCode: 'PT',
  cityCode: 'LIS',
  cityName: 'Lisbon',
  runningNo: no,
  name: `Store 00${String(no)}`,
  standard: 'S' as const,
});
const doc = (
  id: string,
  kind: 'quote' | 'invoice',
  more: Partial<typeof installerDocument.$inferInsert> = {},
) => ({
  id,
  clientId: clientA,
  countryCode: 'PT',
  partnerId: partnerX,
  kind,
  reference: `${kind}-${id.slice(0, 8)}`,
  documentDate: '2026-12-01',
  amount: '300.00',
  currency: 'EUR',
  eurAmount: '300.00',
  fxRate: '1',
  fxDate: '2026-12-01',
  fxSource: 'manual' as const,
  status: kind === 'invoice' ? ('received' as const) : null,
  proposedBy: staff.id,
  proposedVia: 'web' as const,
  ...more,
});
const line = (more: Partial<typeof installerDocumentLine.$inferInsert> = {}) =>
  inActorTransaction(database.db, staff, (tx) =>
    tx.insert(installerDocumentLine).values({
      id: randomUUID(),
      documentId: quote,
      clientId: clientA,
      kind: 'unit',
      description: 'Sensor installation',
      quantity: '1',
      unitPrice: '100.00',
      amount: '100.00',
      position: (position += 1),
      ...more,
    }),
  );
const seen = (actor: DbActor) =>
  inActorTransaction(database.db, actor, async (tx) => [
    (await tx.select().from(installerDocument)).length,
    (await tx.select().from(installerDocumentSite)).length,
    (await tx.select().from(installerDocumentLine)).length,
  ]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await inActorTransaction(database.db, staff, async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    await tx
      .insert(site)
      .values([
        store(siteA1, clientA, 'CLIENTA', 1),
        store(siteA2, clientA, 'CLIENTA', 2),
        store(siteB, clientB, 'CLIENTB', 1),
      ]);
    await tx.insert(partner).values({ id: partnerX, realName: 'Partner X', countryCode: 'PT' });
    await tx
      .insert(installerDocument)
      .values([doc(quote, 'quote'), doc(invoice, 'invoice', { quoteId: quote })]);
    await tx.insert(installerDocumentSite).values([
      { documentId: quote, clientId: clientA, siteId: siteA1 },
      { documentId: quote, clientId: clientA, siteId: siteA2 },
    ]);
  });
  await line({ siteId: siteA1 });
  await line({ kind: 'travel', description: 'Trip Lisbon', amount: '50.00', unitPrice: '50.00' });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see documents, stores and lines; clients and partners never do', async () => {
  expect(await seen(staff)).toEqual([2, 2, 2]);
  expect(await seen(userOfA)).toEqual([0, 0, 0]);
  expect(await seen(partnerOfA)).toEqual([0, 0, 0]);
});

it('a client cannot write', async () => {
  await expect(
    inActorTransaction(database.db, userOfA, (tx) =>
      tx.insert(installerDocument).values(doc(randomUUID(), 'quote')),
    ),
  ).rejects.toThrow();
});

it("a document covers only its own client's stores; a line names one of them or none", async () => {
  await expect(
    inActorTransaction(database.db, staff, (tx) =>
      tx.insert(installerDocumentSite).values({ documentId: quote, clientId: clientA, siteId: siteB }),
    ),
  ).rejects.toThrow();
  await expect(line({ siteId: siteB })).rejects.toThrow();
  await expect(line({ siteId: randomUUID() })).rejects.toThrow();
});

it('only a deduction is negative; an invoice has a status, a quote none and settles nothing', async () => {
  await expect(line({ amount: '-10.00' })).rejects.toThrow();
  await expect(line({ kind: 'deduction', amount: '10.00' })).rejects.toThrow();
  await line({ kind: 'deduction', description: 'Late arrival', amount: '-10.00', unitPrice: '-10.00' });
  const insert = (row: typeof installerDocument.$inferInsert) =>
    inActorTransaction(database.db, staff, (tx) => tx.insert(installerDocument).values(row));
  await expect(insert(doc(randomUUID(), 'invoice', { status: null }))).rejects.toThrow();
  await expect(insert(doc(randomUUID(), 'quote', { status: 'received' }))).rejects.toThrow();
  await expect(insert(doc(randomUUID(), 'quote', { quoteId: quote }))).rejects.toThrow();
});
