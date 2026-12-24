// cases.alerts.read — R17–R20 on real rows: what is due, for whom, and what is over. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import * as cases from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const dev = aStaffActor({ roles: ['rnd'] });
const system = systemActor('case-alerts');
const mailbox = systemActor('case-mail');
let now = new Date('2026-12-07T01:00:00Z'); // Monday 09:00 in Beijing
let testDb: TestDatabase;
let t: TestKernel;
let place: { clientId: string; siteId: string };
const run = async (cmd: unknown, input: Record<string, unknown>): Promise<{ id: string }> =>
  t.kernel.execute<never, { id: string }>(cmd as never, pm, input, 'test');
const read = async () => {
  const r = await t.kernel.read(cases.caseAlerts, system, {});
  return { ...r, rules: r.due.map((a) => [a.rule, a.ownerId === pm.id ? 'pm' : 'dev']) };
};
const open = (more: Record<string, unknown> = {}) =>
  run(cases.openCase, {
    ...place,
    type: 'question',
    priority: 'P0',
    ownerId: pm.id,
    title: 'Counts drop at night',
    clientTitle: 'Night counts',
    source: { kind: 'manual' },
    ...more,
  });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(pm, createClient.permission, createSite.permission);
  t.grant(pm, ...Object.values(cases.casesPermissions).filter((p) => p !== cases.caseAlerts.permission));
  t.grant(system, cases.caseAlerts.permission);
  t.grant(mailbox, cases.receiveMail.permission);
  const { id: clientId } = await run(createClient, { shortCode: 'CLIENTA', name: 'Client A' });
  const store = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Mall A', standard: 'S' };
  place = { clientId, siteId: (await run(createSite, { clientId, ...store })).id };
  for (const [id, email] of [
    [pm.id, 'pm@example.com'],
    [dev.id, 'dev@example.com'],
  ])
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
      [id, email],
    );
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('raises each rule for the person who has to act, and lists it as over once settled', async () => {
  const { id: caseId } = await open();
  await open({ siteId: undefined });
  expect(await read()).toMatchObject({ due: [], withoutStore: 1 });

  // R17: 5 working hours later. R20 needs a visible case.
  now = new Date('2026-12-07T06:00:00Z');
  expect((await read()).rules).toEqual([['R17', 'pm']]);
  await run(cases.setCaseStatus, { caseId, status: 'triaged' });
  expect((await read()).over).toContain(`R17:${caseId}`);

  // R20: open to the client, no update for two working days.
  await run(cases.setCaseVisibility, { caseId, visibility: 'client' });
  now = new Date('2026-12-09T06:00:00Z');
  const owed = (await read()).due[0];
  expect(owed).toMatchObject({ rule: 'R20', about: 'CS-0001 Counts drop at night' });
  const { id: commentId } = await run(cases.addCaseComment, { caseId, team: 'delivery', body: 'Checked' });
  expect((await read()).rules).toEqual([['R20', 'pm']]);
  await run(cases.publishCaseComment, { commentId });
  const told = await read();
  expect(told.due).toEqual([]);
  expect(told.over).toContain(owed?.ref);

  // R18: a work item of dev without an ETA; then R19, and on the second slip the case owner too.
  await run(cases.setCaseVisibility, { caseId, visibility: 'internal' });
  const item = await run(cases.addWorkItem, {
    caseId,
    team: 'DEL',
    title: 'Check the light',
    ownerId: dev.id,
  });
  now = new Date('2026-12-14T06:00:00Z');
  expect((await read()).rules).toEqual([['R18', 'dev']]);
  await run(cases.setWorkItemEta, { workItemId: item.id, eta: '2026-12-15', reason: 'First plan' });
  expect((await read()).due).toEqual([]);
  now = new Date('2026-12-16T06:00:00Z');
  expect((await read()).rules).toEqual([['R19', 'dev']]);
  await run(cases.setWorkItemEta, { workItemId: item.id, eta: '2026-12-17', reason: 'Waits for access' });
  const moved = await read();
  expect(moved.due).toEqual([]);
  expect(moved.over).toContain(`R19:${item.id}:2026-12-15`);
  now = new Date('2026-12-18T06:00:00Z');
  expect((await read()).rules).toEqual([
    ['R19', 'dev'],
    ['R19', 'pm'],
  ]);
  for (const status of ['accepted', 'in_progress', 'done'])
    await run(cases.setWorkItemStatus, { workItemId: item.id, status });
  expect((await read()).due).toEqual([]);
});

it('an item nobody owns counts from the day a team took it; only the system reads the alerts', async () => {
  const { id: caseId } = await open();
  await run(cases.setCaseStatus, { caseId, status: 'triaged' });
  const item = await run(cases.addWorkItem, { caseId, team: 'DEL', title: 'Send a spare' });
  now = new Date('2026-12-28T06:00:00Z');
  expect((await read()).due).toEqual([]);
  await run(cases.setWorkItemStatus, { workItemId: item.id, status: 'accepted' });
  now = new Date('2026-12-31T06:00:00Z');
  expect((await read()).due).toMatchObject([{ rule: 'R18', ref: `R18:${item.id}`, ownerId: pm.id }]);
  await expect(t.kernel.read(cases.caseAlerts, pm, {})).rejects.toBeInstanceOf(Forbidden);
});

it('R30: a letter of the client waits over 2 working days for our reply; the reply settles it', async () => {
  now = new Date('2027-01-11T09:00:00Z'); // Monday
  const { id: caseId } = await open({ priority: 'P2' });
  await run(cases.setCaseStatus, { caseId, status: 'triaged' });
  const { number } = await t.kernel.read(cases.caseDetail, pm, { caseId });
  const receive = (
    messageId: string,
    direction: 'in' | 'out',
    references: string[],
    fromAddress = 'person@client-a.example',
  ) => {
    const letter = {
      ...{ messageId, direction, references, subject: `[${number}] Counts`, body: 'A letter' },
      ...{ fromAddress, fromName: null, attachmentNames: [] },
      sentAt: now.toISOString(),
    };
    return t.kernel.execute(cases.receiveMail, mailbox, { letters: [letter] }, 'system');
  };
  const owed = async () => (await read()).due.filter((a) => a.rule === 'R30');
  await receive('<r30-1@x>', 'in', []);
  now = new Date('2027-01-13T09:00:00Z');
  expect(await owed()).toEqual([]);
  now = new Date('2027-01-14T09:00:00Z');
  const [late] = await owed();
  expect(late).toMatchObject({ rule: 'R30', ownerId: pm.id, level: 'P1' });
  await receive('<r30-2@x>', 'out', ['<r30-1@x>']);
  expect(await owed()).toEqual([]);
  expect((await read()).over).toContain(late?.ref);
  // An installer's letter is not the client's.
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES (gen_random_uuid(), 'P', 'crew@partner-a.example', 'partner')`,
  );
  await receive('<r30-3@x>', 'in', [], 'Crew@partner-a.example');
  now = new Date('2027-01-20T09:00:00Z');
  expect(await owed()).toEqual([]);
});
