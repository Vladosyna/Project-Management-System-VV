// cases thread — D-53 (E6 AC3, AC8): staff and R&D write internal comments; a delivery person opens the case to the
// client (client title required) and publishes a reply under its team name, once. The client's own view and replies
// follow in the next slice.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aClientActor, aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient } from '../../org/index.ts';
import * as cases from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
const as = async (actor: typeof pm, cmd: unknown, input: Record<string, unknown>): Promise<{ id: string }> =>
  t.kernel.execute<never, { id: string }>(cmd as never, actor, input, 'test');
const open = async (clientId: string) =>
  (
    await as(pm, cases.openCase, {
      clientId,
      type: 'bug',
      priority: 'P1',
      ownerId: pm.id,
      title: 'Gate 3 undercounts after FW 3.2.1',
      source: { kind: 'mail' },
    })
  ).id;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission);
  ({ id: clientA } = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
    [pm.id, 'pm@example.com'],
  );
  t.grant(pm, ...Object.values(cases.casesPermissions));
  t.grant(rnd, cases.addCaseComment.permission, cases.caseThread.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('case thread — D-53', () => {
  it('R&D asks internally; delivery opens the case and publishes; the client sees only that and replies', async () => {
    const c = await open(clientA);
    const question = await as(rnd, cases.addCaseComment, {
      caseId: c,
      team: 'algorithms',
      body: 'Need 2 days of video.',
    });
    const reply = await as(pm, cases.addCaseComment, {
      caseId: c,
      team: 'algorithms',
      body: 'We found the cause; fix planned.',
    });
    await expect(as(pm, cases.publishCaseComment, { commentId: reply.id })).rejects.toBeInstanceOf(
      RuleViolation,
    );
    await expect(as(pm, cases.setCaseVisibility, { caseId: c, visibility: 'client' })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await as(pm, cases.setCaseVisibility, {
      caseId: c,
      visibility: 'client',
      clientTitle: 'Visitor counts lower than expected',
      committedClientDate: '2026-12-12',
    });
    await as(pm, cases.publishCaseComment, { commentId: reply.id });
    await expect(as(pm, cases.publishCaseComment, { commentId: reply.id })).rejects.toBeInstanceOf(
      RuleViolation,
    );

    const thread = await t.kernel.read(cases.caseThread, rnd, { caseId: c });
    expect(thread.map((m) => m.audience)).toEqual(['internal', 'client']);
    expect(thread[0]?.id).toBe(question.id);
  });

  it('only delivery publishes; a client cannot read the internal thread', async () => {
    const c = await open(clientA);
    const { id } = await as(rnd, cases.addCaseComment, {
      caseId: c,
      team: 'firmware',
      body: 'Build 3.2.2 fixes it.',
    });
    await expect(as(rnd, cases.publishCaseComment, { commentId: id })).rejects.toBeInstanceOf(Forbidden);
    const market = aClientActor(clientA, { roles: ['client'] });
    await expect(t.kernel.read(cases.caseThread, market, { caseId: c })).rejects.toBeInstanceOf(Forbidden);
  });
});
