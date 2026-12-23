// R22, Change-management SOP Part 1: a change to live devices. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import * as devices from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const dev = aStaffActor({ roles: ['rnd'] });
let testDb: TestDatabase;
let t: TestKernel;
const stores: string[] = [];

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => new Date('2027-03-10T10:00:00Z') });
  const { planLiveChange, giveChangeNotice, executeLiveChange } = devices;
  const { confirmLiveChange, withdrawLiveChange, liveChanges } = devices;
  t.grant(pm, createClient.permission, createSite.permission, giveChangeNotice.permission);
  t.grant(pm, withdrawLiveChange.permission, liveChanges.permission);
  t.grant(dev, planLiveChange.permission, executeLiveChange.permission, confirmLiveChange.permission);
  for (const u of [pm, dev])
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person 01', $2, 'staff')`,
      [u.id, `${u.id}@example.com`],
    );
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  for (const name of ['Store 1', 'Store 2']) {
    const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' as const };
    stores.push((await t.kernel.execute(createSite, pm, { clientId, name, ...place }, 'test')).id);
  }
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const plan = (siteIds = stores, ownerId = dev.id) =>
  t.kernel.execute(
    devices.planLiveChange,
    dev,
    {
      siteIds,
      ownerId,
      kind: 'firmware',
      description: 'Firmware 2: the MAC stays the same after a restart',
      plannedOn: '2027-03-11',
      signOffRef: 'Test report 0001',
      rollbackPlan: 'Back to firmware 1; it failed when the device is offline after 10 minutes',
    },
    'test',
  );
const execute = (changeIds: string[], executedOn = '2027-03-10') =>
  t.kernel.execute(devices.executeLiveChange, dev, { changeIds, executedOn }, 'test');
const notice = (changeIds: string[], on = '2027-03-09') =>
  t.kernel.execute(
    devices.giveChangeNotice,
    pm,
    { changeIds, kind: 'approval', on, ref: 'Message 0001' },
    'test',
  );
const confirm = (changeIds: string[]) =>
  t.kernel.execute(
    devices.confirmLiveChange,
    dev,
    { changeIds, outcome: 'succeeded', ref: 'Platform log, all devices online' },
    'test',
  );

it('several stores together; not made without the notice, nor before it (R22)', async () => {
  const { groupId, changeIds } = await plan();
  expect(changeIds).toHaveLength(2);
  await expect(execute(changeIds)).rejects.toBeInstanceOf(RuleViolation);
  await notice(changeIds.slice(0, 1));
  // One store of the two is still without a notice: none is recorded.
  await expect(execute(changeIds)).rejects.toBeInstanceOf(RuleViolation);
  await notice(changeIds);
  await expect(execute(changeIds, '2027-03-08')).rejects.toBeInstanceOf(RuleViolation);
  await expect(confirm(changeIds)).rejects.toBeInstanceOf(RuleViolation);
  await execute(changeIds);
  await expect(notice(changeIds)).rejects.toBeInstanceOf(ValidationFailed);
  expect(await t.kernel.read(devices.liveChanges, pm, { siteId: stores[0] })).toMatchObject([
    { groupId, next: 'confirm', noticeKind: 'approval', owner: 'Person 01' },
  ]);
  await confirm(changeIds);
  await expect(confirm(changeIds)).rejects.toBeInstanceOf(ValidationFailed);
  expect((await t.kernel.read(devices.liveChanges, pm, {})).map((c) => c.next)).toEqual(['none', 'none']);
});

it('a plan can be withdrawn; unknown stores and owners, a future notice and R&D recording one are refused', async () => {
  await expect(plan([randomUUID()])).rejects.toBeInstanceOf(NotFound);
  await expect(plan(stores, randomUUID())).rejects.toBeInstanceOf(NotFound);
  const { changeIds } = await plan(stores.slice(0, 1));
  await expect(notice(changeIds, '2027-03-11')).rejects.toBeInstanceOf(ValidationFailed);
  const input = { changeIds, kind: 'notice' as const, on: '2027-03-09', ref: 'Message 0002' };
  await expect(t.kernel.execute(devices.giveChangeNotice, dev, input, 'test')).rejects.toBeInstanceOf(
    Forbidden,
  );
  const reason = 'Not needed any more';
  await t.kernel.execute(devices.withdrawLiveChange, pm, { changeIds, reason }, 'test');
  await expect(notice(changeIds)).rejects.toBeInstanceOf(NotFound);
});
