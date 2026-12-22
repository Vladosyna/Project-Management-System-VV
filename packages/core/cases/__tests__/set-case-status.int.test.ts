// cases status and close — case-rules "States" and "Closing" (E6 AC5): only the allowed steps; waiting names whom it
// waits on; a resolved case reopens; closing needs root cause, category, fix type and finished work items.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  grantOf,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient } from '../../org/index.ts';
import * as cases from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
const run = async (cmd: unknown, input: Record<string, unknown>): Promise<{ id: string }> =>
  t.kernel.execute<never, { id: string }>(cmd as never, pm, input, 'test');
const open = async () =>
  (
    await run(cases.openCase, {
      clientId,
      type: 'question',
      priority: 'P2',
      ownerId: pm.id,
      title: 'How is a gate counted?',
      source: { kind: 'manual' },
    })
  ).id;
const step = (caseId: string, status: string, more: Record<string, unknown> = {}) =>
  run(cases.setCaseStatus, { caseId, status, ...more });
const close = {
  rootCause: 'Gate line drawn on the wrong side',
  category: 'configuration',
  fixType: 'configuration',
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission);
  ({ id: clientId } = await t.kernel.execute(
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
  const perms = Object.values(cases.casesPermissions);
  t.grant(pm, ...perms);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('cases states — case-rules States, E6 AC5', () => {
  it('every command and query is named after its permission key, and someone holds it', () => {
    for (const [, def] of Object.entries(cases).filter(
      ([, v]) => typeof v === 'object' && 'permission' in v,
    )) {
      const d = def as { name: string; permission: Parameters<typeof grantOf>[0] };
      expect(d.name).toBe(d.permission);
      expect(grantOf(d.permission)?.roles.length).toBeGreaterThan(0);
    }
  });

  it('walks the allowed steps to closed; a resolved case reopens', async () => {
    const c = await open();
    await expect(step(c, 'fix_ready')).rejects.toBeInstanceOf(RuleViolation);
    await expect(step(c, 'waiting')).rejects.toBeInstanceOf(ValidationFailed);
    expect((await t.kernel.read(cases.caseDetail, pm, { caseId: c })).nextStatuses).toEqual([
      'triaged',
      'waiting',
    ]);
    await step(c, 'waiting', { waitingOn: 'client' });
    for (const s of [
      'in_progress',
      'fix_ready',
      'verifying',
      'resolved',
      'in_progress',
      'fix_ready',
      'verifying',
      'resolved',
    ])
      await step(c, s);
    await expect(run(cases.closeCase, { caseId: c, ...close, fixType: 'magic' })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await run(cases.closeCase, { caseId: c, ...close });
    expect((await t.kernel.read(cases.caseDetail, pm, { caseId: c })).status).toBe('closed');
    await expect(step(c, 'in_progress')).rejects.toBeInstanceOf(RuleViolation);
  });

  it('closes only when resolved and every work item is finished; rejecting needs a reason', async () => {
    const c = await open();
    await expect(run(cases.closeCase, { caseId: c, ...close })).rejects.toBeInstanceOf(RuleViolation);
    const { id } = await run(cases.addWorkItem, { caseId: c, team: 'DEL', title: 'Ask for a photo' });
    for (const s of ['triaged', 'in_progress', 'fix_ready', 'verifying', 'resolved']) await step(c, s);
    await expect(run(cases.closeCase, { caseId: c, ...close })).rejects.toThrow(/1 work item/);
    await expect(run(cases.setWorkItemStatus, { workItemId: id, status: 'done' })).rejects.toBeInstanceOf(
      RuleViolation,
    );
    await expect(run(cases.setWorkItemStatus, { workItemId: id, status: 'rejected' })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await run(cases.setWorkItemStatus, { workItemId: id, status: 'rejected', reason: 'photo not needed' });
    await run(cases.closeCase, { caseId: c, ...close });
  });
});
