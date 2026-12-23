// case-rules "Metrics": the week's figures come from the real commands and their audit records.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aClientActor, aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, ValidationFailed, type TestKernel } from '../../kernel/index.ts';
import { createClient } from '../../org/index.ts';
import * as cases from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const admin = aStaffActor({ roles: ['admin'] });
let now = new Date('2026-12-07T02:00:00Z'); // Monday 10:00 in Shanghai
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
const run = (cmd: unknown, input: Record<string, unknown>) =>
  t.kernel.execute<never, { id: string }>(cmd as never, pm, input, 'test');
const figures = (weekStart: string) => t.kernel.read(cases.teamFigures, pm, { weekStart });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(admin, createClient.permission);
  const input = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, admin, input, 'test'));
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', 'pm@example.com', 'staff')`,
    [pm.id],
  );
  t.grant(pm, ...Object.values(cases.casesPermissions));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('one week per team and for the cases; the week after does not repeat it', async () => {
  const { id: caseId } = await run(cases.openCase, {
    ...{ clientId, type: 'question', priority: 'P2', ownerId: pm.id, title: 'How is a gate counted?' },
    source: { kind: 'manual' },
  });
  const item = async (title: string) => (await run(cases.addWorkItem, { caseId, team: 'DEL', title })).id;
  const [first, second] = [await item('Ask for a photo'), await item('Check the gate')];
  await run(cases.setWorkItemEta, { workItemId: first, eta: '2026-12-08', reason: 'First date' });
  now = new Date('2026-12-08T02:00:00Z');
  await run(cases.setWorkItemEta, { workItemId: first, eta: '2026-12-10', reason: 'Photo is late' });
  await run(cases.setWorkItemEta, { workItemId: second, eta: '2026-12-09', reason: 'First date' });
  now = new Date('2026-12-09T02:00:00Z');
  for (const workItemId of [first, second])
    for (const status of ['accepted', 'in_progress', 'done'])
      await run(cases.setWorkItemStatus, { workItemId, status });
  for (const status of ['triaged', 'in_progress', 'fix_ready', 'verifying', 'resolved', 'in_progress'])
    await run(cases.setCaseStatus, { caseId, status });

  const f = await figures('2026-12-07');
  expect(f.teams.find((x) => x.team === 'DEL')).toEqual({
    ...{ team: 'DEL', added: 2, etaSet: 2, daysToEta: 0.5, etaLate: 0, slips: 1 },
    ...{ done: 2, donePromised: 2, onTime: 1 },
  });
  expect(f.teams.find((x) => x.team === 'ALG')).toMatchObject({ added: 0, daysToEta: null, done: 0 });
  expect(f.cases).toEqual({
    ...{ opened: 1, complete: 0, answered: 0, daysToAnswer: null, resolved: 1, reopened: 1 },
  });
  const next = await figures('2026-12-14');
  expect(next.teams.every((x) => x.added + x.done + x.slips + x.etaSet === 0)).toBe(true);
  expect(next.cases).toMatchObject({ opened: 0, resolved: 0, reopened: 0 });
});

it('a week starts on a Monday; a client never sees the figures', async () => {
  await expect(figures('2026-12-08')).rejects.toBeInstanceOf(ValidationFailed);
  const client = aClientActor(clientId);
  await expect(t.kernel.read(cases.teamFigures, client, { weekStart: '2026-12-07' })).rejects.toBeInstanceOf(
    Forbidden,
  );
});
