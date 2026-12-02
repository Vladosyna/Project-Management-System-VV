// form_answer_proposal — RLS and integrity (D-56 (2), MI-3): internal only. An undecided proposal has no decider; a
// rejection needs a reason; an accepted proposal always links to its answer. The app role records the decision but cannot
// change the proposed value, and cannot delete: rejected proposals stay as history.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  eq,
  formAnswer,
  formAnswerProposal,
  formField,
  formRequest,
  formTemplate,
  inActorTransaction,
  migrateUp,
  site,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientA, siteA, template, field, request] = [
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
  randomUUID(),
];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const userOfA: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientA] };
const proposal = (more: Partial<typeof formAnswerProposal.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  requestId: request,
  fieldId: field,
  value: 'Store manager',
  sourceMessage: '<msg-1@example.com>',
  agent: 'mcp:mail-agent',
  proposedBy: staff.id,
  ...more,
});
let testDb: TestDatabase;
let database: Database;
let open: string;
type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const asStaff = <T>(work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, staff, work);
const decided = { decidedBy: staff.id, decidedAt: new Date() };

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await asStaff(async (tx) => {
    await tx.insert(client).values({ id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(site).values({
      id: siteA,
      clientId: clientA,
      projectId: 'CLIENTA-ES-MAD-001',
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      runningNo: 1,
      name: 'Store 001',
      standard: 'S',
    });
    await tx
      .insert(formTemplate)
      .values({ id: template, name: 'Market Input', version: 1, createdBy: staff.id });
    await tx.insert(formField).values({
      id: field,
      templateId: template,
      key: 'store_contact',
      section: 'A1',
      sortOrder: 1,
      labelEn: 'Store contact',
      labelZh: '门店联系人',
      type: 'text',
      requirement: 'required',
      answeredBy: 'market',
    });
    await tx
      .insert(formRequest)
      .values({ id: request, clientId: clientA, siteId: siteA, templateId: template, createdBy: staff.id });
    const p = proposal();
    open = p.id;
    await tx.insert(formAnswerProposal).values(p);
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('staff see proposals; a client does not', async () => {
  expect(await asStaff(async (tx) => (await tx.select().from(formAnswerProposal)).length)).toBe(1);
  expect(
    await inActorTransaction(
      database.db,
      userOfA,
      async (tx) => (await tx.select().from(formAnswerProposal)).length,
    ),
  ).toBe(0);
});

it('a decision needs who and when; a rejection needs a reason; an accepted one always links to its answer', async () => {
  await expect(
    asStaff((tx) => tx.insert(formAnswerProposal).values(proposal({ decision: 'accepted' }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(formAnswerProposal).values(proposal({ decision: 'rejected', ...decided }))),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) =>
      tx.insert(formAnswerProposal).values(proposal({ rejectReason: 'Wrong store', ...decided })),
    ),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.insert(formAnswerProposal).values(proposal({ answerId: randomUUID() }))),
  ).rejects.toThrow();
  await asStaff((tx) =>
    tx
      .insert(formAnswerProposal)
      .values(proposal({ decision: 'rejected', rejectReason: 'Wrong store', ...decided })),
  );
  // Accepted without its answer is refused (review of PR 257); with it, it is stored.
  await expect(
    asStaff((tx) => tx.insert(formAnswerProposal).values(proposal({ decision: 'accepted', ...decided }))),
  ).rejects.toThrow();
  await asStaff(async (tx) => {
    const answerId = randomUUID();
    await tx.insert(formAnswer).values({
      id: answerId,
      clientId: clientA,
      requestId: request,
      fieldId: field,
      value: 'Store manager',
      answeredBy: staff.id,
      answeredVia: 'staff',
    });
    await tx.insert(formAnswerProposal).values(proposal({ decision: 'accepted', answerId, ...decided }));
  });
});

it('the app role records a decision, but cannot change the value or delete a proposal', async () => {
  await asStaff((tx) =>
    tx
      .update(formAnswerProposal)
      .set({ decision: 'rejected', rejectReason: 'Another store', ...decided })
      .where(eq(formAnswerProposal.id, open)),
  );
  await expect(
    asStaff((tx) =>
      tx.update(formAnswerProposal).set({ value: 'Changed' }).where(eq(formAnswerProposal.id, open)),
    ),
  ).rejects.toThrow();
  await expect(
    asStaff((tx) => tx.delete(formAnswerProposal).where(eq(formAnswerProposal.id, open))),
  ).rejects.toThrow();
});
