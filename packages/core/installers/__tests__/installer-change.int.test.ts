// I2 (D-58) — work an installer bills outside its approved quote. Invented names and figures.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { archiveChange, decideChange, recordChange } from '../commands/installer-change.ts';
import { siteChanges } from '../queries/site-changes.ts';

const pm = aStaffActor({ roles: ['pm'] });
const director = aStaffActor({ roles: ['director'] });
const partnerId = randomUUID();
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, recordChange.permission);
  t.grant(pm, archiveChange.permission, siteChanges.permission);
  t.grant(director, decideChange.permission, siteChanges.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', name: 'Store 1', standard: 'S' },
    'test',
  ));
  await runAsOwner(
    testDb.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Installer Company 01', 'PT')`,
    [partnerId],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const record = (more: Record<string, unknown> = {}, actor = pm) =>
  t.kernel.execute(
    recordChange,
    actor,
    {
      siteId,
      partnerId,
      kind: 'extra_day',
      description: 'One more day on site',
      amount: '200.00',
      currency: 'EUR',
      fxDate: '2026-12-01',
      reason: 'The store opened late',
      ...more,
    },
    'test',
  );
const decide = (changeId: string, more: Record<string, unknown>, actor = director) =>
  t.kernel.execute(decideChange, actor, { changeId, decisionRef: 'Message 0002', ...more }, 'test');

it('a PM records a change, a director says who pays; the cost adds up per payer in EUR', async () => {
  const first = await record();
  const second = await record({ kind: 'cancellation', amount: '100.00', currency: 'GBP', fxRate: '1.2' });
  expect(second.eurAmount).toBe('120.00');
  await decide(first.id, { decision: 'approved', payer: 'client' });
  await decide(second.id, { decision: 'approved', payer: 'vionvision' });
  const { changes, approvedEur } = await t.kernel.read(siteChanges, pm, { siteId });
  expect(changes).toHaveLength(2);
  expect(approvedEur).toEqual({ vionvision: '120.00', client: '200.00', installer: '0.00' });
  // Decided once: neither again, nor taken back.
  await expect(decide(first.id, { decision: 'refused' })).rejects.toBeInstanceOf(Conflict);
  await expect(
    t.kernel.execute(archiveChange, pm, { changeId: first.id, reason: 'Wrong store' }, 'test'),
  ).rejects.toBeInstanceOf(Conflict);
});

it('approving needs the payer; a PM and an AI agent do not decide', async () => {
  const { id } = await record();
  await expect(decide(id, { decision: 'approved' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(decide(id, { decision: 'refused' }, pm)).rejects.toBeInstanceOf(Forbidden);
  const agent = { ...director, via: 'mcp:test-agent' };
  await expect(decide(id, { decision: 'refused' }, agent)).rejects.toBeInstanceOf(Forbidden);
  await decide(id, { decision: 'refused' });
  const { changes } = await t.kernel.read(siteChanges, director, { siteId });
  expect(changes.find((c) => c.id === id)).toMatchObject({ status: 'refused', payer: null });
});

it('an AI agent names its source; an open change is taken back with a reason', async () => {
  const agent = { ...pm, via: 'mcp:test-agent' };
  await expect(record({}, agent)).rejects.toBeInstanceOf(ValidationFailed);
  const { id } = await record({ sourceRef: 'Message 0003' }, agent);
  await t.kernel.execute(archiveChange, pm, { changeId: id, reason: 'Recorded twice' }, 'test');
  const { changes } = await t.kernel.read(siteChanges, pm, { siteId });
  expect(changes.map((c) => c.id)).not.toContain(id);
  await expect(decide(id, { decision: 'refused' })).rejects.toBeInstanceOf(NotFound);
});

it('refuses no amount, a missing rate and an unknown installer', async () => {
  await expect(record({ amount: '0' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(record({ currency: 'GBP' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(record({ partnerId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
});
