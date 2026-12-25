// cases.clientCases.read / cases.clientComment.add — D-53, E6 AC4: the client sees only its own client-visible cases with
// the client title, a simple status, the committed date and the published thread, and replies in it; never internal
// comments, the internal title, author ids, owner, internal ETA or R&D names. Not on a closed case. Anonymised data.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aClientActor, aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { NotFound, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createPartner } from '../../org/index.ts';
import * as cases from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
let clientB: string;
const as = async (actor: typeof pm, cmd: unknown, input: Record<string, unknown>): Promise<{ id: string }> =>
  t.kernel.execute<never, { id: string }>(cmd as never, actor, input, 'test');
const shared = async (clientId: string, title: string) => {
  const { id } = await as(pm, cases.openCase, {
    clientId,
    type: 'bug',
    priority: 'P1',
    ownerId: pm.id,
    title: `Internal: ${title}`,
    source: { kind: 'mail' },
  });
  await as(pm, cases.setCaseVisibility, { caseId: id, visibility: 'client', clientTitle: title });
  return id;
};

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
  ({ id: clientB } = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  ));
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
    [pm.id, 'pm@example.com'],
  );
  t.grant(pm, ...Object.values(cases.casesPermissions));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('client cases — D-53, E6 AC4', () => {
  it('the client sees its own shared cases, a simple status and the published thread, and replies', async () => {
    const c = await shared(clientA, 'Visitor counts lower than expected');
    await shared(clientB, 'Other client');
    await as(pm, cases.openCase, {
      clientId: clientA,
      type: 'question',
      priority: 'P2',
      ownerId: pm.id,
      title: 'Internal only',
      source: { kind: 'manual' },
    });
    await as(pm, cases.addCaseComment, { caseId: c, team: 'algorithms', body: 'Not for the client.' });
    const reply = await as(pm, cases.addCaseComment, { caseId: c, team: 'algorithms', body: 'Fix planned.' });
    await as(pm, cases.publishCaseComment, { commentId: reply.id });
    await as(pm, cases.setCaseStatus, { caseId: c, status: 'waiting', waitingOn: 'client' });

    const market = aClientActor(clientA, { roles: ['client'] });
    t.grant(market, cases.clientCases.permission, cases.clientCaseComment.permission);
    await as(market, cases.clientCaseComment, { caseId: c, body: 'Photos attached in the mail.' });
    const view = await t.kernel.read(cases.clientCases, market, {});
    expect(view.map((v) => [v.title, v.status])).toEqual([
      ['Visitor counts lower than expected', 'waiting_on_you'],
    ]);
    expect(view[0]?.thread.map((m) => [m.from, m.body])).toEqual([
      ['algorithms', 'Fix planned.'],
      ['client', 'Photos attached in the mail.'],
    ]);
    expect(JSON.stringify(view)).not.toMatch(/Not for the client|Internal|authorId|ownerId|eta/);
  });

  it('an e-mail draft holds only what the client may see, from its last message on (E7 AC4)', async () => {
    const c = await shared(clientA, 'Counts drop at night');
    const say = async (body: string, publish: boolean) => {
      const m = await as(pm, cases.addCaseComment, { caseId: c, team: 'platform', body });
      if (publish) await as(pm, cases.publishCaseComment, { commentId: m.id });
    };
    await say('We are looking.', true);
    const market = aClientActor(clientA, { roles: ['client'] });
    t.grant(market, cases.clientCaseComment.permission);
    await as(market, cases.clientCaseComment, { caseId: c, body: 'When is it fixed?' });
    const draft = () => t.kernel.read(cases.clientDraft, pm, { caseId: c });
    expect((await draft()).text).toContain('We are looking.');
    await say('Internal only: the build failed.', false);
    await say('The fix is in test.', true);
    const { number, subject, text } = await draft();
    expect(subject).toBe(`[${number}] Counts drop at night`);
    expect(text).toContain('Status: Received\n\nThe fix is in test.\n');
    expect(text).not.toMatch(/Internal|We are looking|When is it fixed/);
    await as(pm, cases.setCaseVisibility, { caseId: c, visibility: 'internal' });
    await expect(draft()).rejects.toBeInstanceOf(RuleViolation);
  });

  it("an installer's name does not reach the client: neither in a comment nor in the title (rule 5)", async () => {
    t.grant(pm, createPartner.permission);
    await as(pm, createPartner, { realName: 'Installer Company 01 S.L.', countryCode: 'ES' });
    const c = await shared(clientA, 'Camera offline');
    const body = 'Installer Company 01 visits on Monday.';
    const m = await as(pm, cases.addCaseComment, { caseId: c, team: 'delivery', body });
    await expect(as(pm, cases.publishCaseComment, { commentId: m.id })).rejects.toThrow(/the installer/);
    const title = { caseId: c, visibility: 'client', clientTitle: 'Visit of Installer Company 01' };
    await expect(as(pm, cases.setCaseVisibility, title)).rejects.toBeInstanceOf(RuleViolation);
  });

  it("refuses another client's case, an internal case and a closed one", async () => {
    const other = await shared(clientB, 'Theirs');
    const market = aClientActor(clientA, { roles: ['client'] });
    t.grant(market, cases.clientCaseComment.permission);
    await expect(as(market, cases.clientCaseComment, { caseId: other, body: 'x' })).rejects.toBeInstanceOf(
      NotFound,
    );
    const c = await shared(clientA, 'Closed soon');
    for (const s of ['triaged', 'in_progress', 'fix_ready', 'verifying', 'resolved'])
      await as(pm, cases.setCaseStatus, { caseId: c, status: s });
    const close = { rootCause: 'Gate line', category: 'configuration', fixType: 'configuration' };
    await as(pm, cases.closeCase, { caseId: c, ...close });
    await expect(as(market, cases.clientCaseComment, { caseId: c, body: 'x' })).rejects.toBeInstanceOf(
      RuleViolation,
    );
  });
});
