// shipments.codes.check — D-77: scanned labels matched with the factory list. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { importDeviceCodes } from '../commands/import-device-codes.ts';
import { checkCodes } from '../queries/check-codes.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, importDeviceCodes.permission, checkCodes.permission);
  await load([
    { deviceId: 'AAAA-0000-0000-0001', sn: 'VV-0001', model: 'G6', mac: 'aabb.cc00.0001' },
    { deviceId: 'AAAA-0000-0000-0002', sn: 'VV-0002', model: 'G6' },
  ]);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});
const load = (codes: object[]) =>
  t.kernel.execute(importDeviceCodes, pm, { codes, source: 'factory_list' }, 'test');

it('reads the serial number of a label; one not in the list is saved without a device ID', async () => {
  const codes = ['SN:vv-0001;M:G6', 'aaaa-0000-0000-0002', 'VV-0002', 'SN: NEW-1', 'BBBB-0000-0000-0001'];
  expect(await t.kernel.read(checkCodes, pm, { codes })).toMatchObject([
    { deviceId: 'AAAA-0000-0000-0001', sn: 'VV-0001', model: 'G6', mac: 'AA:BB:CC:00:00:01' },
    { deviceId: 'AAAA-0000-0000-0002', sn: 'VV-0002', mac: null },
    { sn: 'NEW-1', deviceId: null },
    { sn: null, deviceId: 'BBBB-0000-0000-0001' },
  ]);
});

it('adds a MAC the list did not have, and reports another or a broken one', async () => {
  const pair = { deviceId: 'AAAA-0000-0000-0002', sn: 'VV-0002' };
  expect(await load([{ ...pair, mac: 'AABBCC000002' }])).toMatchObject({ macsAdded: 1, conflicts: [] });
  expect((await load([{ ...pair, mac: 'AABBCC000003' }])).conflicts).toHaveLength(1);
  expect(
    (await load([{ deviceId: 'AAAA-0000-0000-0009', sn: 'VV-0009', mac: 'none' }])).conflicts,
  ).toHaveLength(1);
});
