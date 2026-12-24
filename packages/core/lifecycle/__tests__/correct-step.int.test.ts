// D-92: a wrong date or proof of a recorded step is put right with a reason; the old record stays.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  grantOf,
  NotFound,
  openTestKernel,
  RuleViolation,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { correctStep } from '../commands/correct-step.ts';
import { recordStep } from '../commands/record-step.ts';
import { siteLifecycle } from '../queries/site-lifecycle.ts';

const pm = aStaffActor({ roles: ['pm'] });
let now = new Date('2026-12-02T09:00:00Z');
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const right = {
  ...{ step: 'installed', doneOn: '2026-11-25', evidenceKind: 'email' },
  ...{ evidence: 'Letter of the market, 25 Nov', reason: 'The day of the letter was typed' },
};
const correct = (more: object = {}, actor = pm) =>
  t.kernel.execute(correctStep, actor, { siteId, ...right, ...more }, 'test');
const installed = async () =>
  (await t.kernel.read(siteLifecycle, pm, { siteId })).steps.find((s) => s.step === 'installed');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(pm, createClient.permission, createSite.permission, recordStep.permission);
  t.grant(pm, correctStep.permission, siteLifecycle.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { clientId, ...place }, 'test'));
  const first = { step: 'installed', doneOn: '2026-12-02', evidence: 'Email', evidenceKind: 'email' };
  await t.kernel.execute(recordStep, pm, { siteId, ...first, withEarlier: true }, 'test');
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('refuses a day ahead, a step not recorded, no reason, no change, and an AI agent', async () => {
  await expect(correct({ doneOn: '2026-12-03' })).rejects.toBeInstanceOf(RuleViolation);
  await expect(correct({ step: 'accepted' })).rejects.toBeInstanceOf(NotFound);
  await expect(correct({ reason: ' ' })).rejects.toThrow();
  await expect(correct({ doneOn: '2026-12-02', evidence: 'Email' })).rejects.toBeInstanceOf(Conflict);
  await expect(correct({}, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
});

it('puts the date and the proof right, says what it was, and keeps the old record', async () => {
  const before = await installed();
  now = new Date('2026-12-24T09:00:00Z');
  await correct();
  const after = await installed();
  expect(after).toMatchObject({ doneOn: '2026-11-25', evidence: right.evidence });
  expect(after?.note).toBe('Corrected, was: 2026-12-02, Email. Reason: The day of the letter was typed');
  // Still a step of the week it was recorded in.
  expect(after?.createdAt).toEqual(before?.createdAt);
  expect(await countRows(testDb.url, "site_step WHERE step = 'installed'")).toBe(2);
});

it('is for a director and a PM only', () => {
  expect(grantOf(correctStep.permission)?.roles).toEqual(['director', 'pm']);
});
