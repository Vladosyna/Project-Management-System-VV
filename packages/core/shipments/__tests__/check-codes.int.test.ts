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
    { labelCode: 'BOX-0001', sn: 'VV-0001', model: 'G6', mac: 'aabb.cc00.0001' },
    { labelCode: 'BOX-0002', sn: 'VV-0002', model: 'G6' },
  ]);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});
const load = (codes: object[]) =>
  t.kernel.execute(importDeviceCodes, pm, { codes, source: 'factory_list' }, 'test');

it('reads a label, a serial number and an unknown code', async () => {
  const codes = ['SN:vv-0001;M:G6', 'box-0002', 'VV-0002', 'NEW-1'];
  expect(await t.kernel.read(checkCodes, pm, { codes })).toMatchObject([
    { sn: 'VV-0001', model: 'G6', mac: 'AA:BB:CC:00:00:01', known: true },
    { sn: 'VV-0002', mac: null, known: true },
    { sn: 'NEW-1', known: false },
  ]);
});

it('adds a MAC the list did not have, and reports another or a broken one', async () => {
  const pair = { labelCode: 'BOX-0002', sn: 'VV-0002' };
  expect(await load([{ ...pair, mac: 'AABBCC000002' }])).toMatchObject({ macsAdded: 1, conflicts: [] });
  expect((await load([{ ...pair, mac: 'AABBCC000003' }])).conflicts).toHaveLength(1);
  expect((await load([{ labelCode: 'BOX-9', sn: 'VV-0009', mac: 'none' }])).conflicts).toHaveLength(1);
});

it('takes a list where the QR code is the serial number itself, once', async () => {
  const own = [{ labelCode: 'VV-0100', sn: 'VV-0100', model: 'G6' }];
  expect(await load(own)).toMatchObject({ added: 1, conflicts: [] });
  expect(await load(own)).toMatchObject({ added: 0, unchanged: 1, conflicts: [] });
  expect(await t.kernel.read(checkCodes, pm, { codes: ['vv-0100'] })).toMatchObject([{ known: true }]);
});
