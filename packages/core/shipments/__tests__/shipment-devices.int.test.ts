// D-77: devices of a shipment by scanned code — matched with the factory list, set until the confirmation; no confirmation
// without serial numbers, a missing MAC only named. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Conflict, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { confirmShipment } from '../commands/confirm-shipment.ts';
import { importDeviceCodes } from '../commands/import-device-codes.ts';
import { proposeShipment } from '../commands/propose-shipment.ts';
import { setShipmentDevices } from '../commands/set-devices.ts';
import { checkCodes } from '../queries/check-codes.ts';
import { shipmentList } from '../queries/shipment-list.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
let second: string;
let elsewhere: string;
let awb = 0;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, proposeShipment.permission);
  t.grant(pm, confirmShipment.permission, importDeviceCodes.permission, setShipmentDevices.permission);
  t.grant(pm, checkCodes.permission, shipmentList.permission);
  const store = async (shortCode: string | null, clientId: string, name: string) => {
    if (shortCode)
      ({ id: clientId } = await t.kernel.execute(createClient, pm, { shortCode, name: shortCode }, 'test'));
    const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
    return { clientId, ...(await t.kernel.execute(createSite, pm, { clientId, name, ...place }, 'test')) };
  };
  const a = await store('CLIENTA', '', 'Store 1');
  siteId = a.id;
  second = (await store(null, a.clientId, 'Store 2')).id;
  elsewhere = (await store('CLIENTB', '', 'Store 3')).id;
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
const propose = (over: object = {}) => {
  awb += 1;
  const base = { carrier: 'DHL', awb: `AWB-${String(awb)}`, countryCode: 'ES', consignee: 'Store manager' };
  const input = { ...base, declared: { amount: '10.00', currency: 'EUR' }, items: [{ siteId }], ...over };
  return t.kernel.execute(proposeShipment, pm, input, 'test');
};
const set = (shipmentId: string, codes: string[], over: object = {}) =>
  t.kernel.execute(setShipmentDevices, pm, { shipmentId, siteId, codes, ...over }, 'test');
const confirm = (shipmentId: string) => t.kernel.execute(confirmShipment, pm, { shipmentId }, 'test');

it('reads a label, a serial number and an unknown code', async () => {
  const codes = ['SN:vv-0001;M:G6', 'box-0002', 'VV-0002', 'NEW-1'];
  expect(await t.kernel.read(checkCodes, pm, { codes })).toMatchObject([
    { sn: 'VV-0001', model: 'G6', mac: 'AA:BB:CC:00:00:01', known: true },
    { sn: 'VV-0002', mac: null, known: true },
    { sn: 'NEW-1', known: false },
  ]);
});

it('confirms only with serial numbers; a missing MAC is named', async () => {
  const { id } = await propose();
  await expect(confirm(id)).rejects.toBeInstanceOf(RuleViolation);
  await set(id, ['BOX-0002']);
  await expect(set(id, ['BOX-0001', 'NEW-1'])).rejects.toMatchObject({ code: 'validation_failed' });
  await set(id, ['BOX-0001', 'BOX-0002', 'NEW-1'], { unknownAreSerials: true });
  expect((await t.kernel.read(shipmentList, pm, {})).find((r) => r.id === id)).toMatchObject({
    packing: [{ siteId, sns: ['VV-0001', 'VV-0002', 'NEW-1'] }],
    withoutSn: 0,
    withoutMac: 2,
  });
  expect(await confirm(id)).toEqual({ id, withoutMac: ['VV-0002', 'NEW-1'] });
  await expect(set(id, ['BOX-0001'])).rejects.toBeInstanceOf(Conflict);
});

it('lets spares go without a serial number', async () => {
  const { id } = await propose({ purpose: 'spares' });
  expect(await confirm(id)).toEqual({ id, withoutMac: [] });
});

it('refuses a store of another client, a device twice, and a whole label as a serial number', async () => {
  const { id } = await propose({ items: [{ siteId }, { siteId: second }] });
  await expect(set(id, ['BOX-0001'], { siteId: elsewhere })).rejects.toMatchObject({ code: 'not_found' });
  await load([{ labelCode: 'BOX-0003', sn: 'VV-0003' }]);
  await set(id, ['BOX-0003']);
  await expect(set(id, ['VV-0003'], { siteId: second })).rejects.toMatchObject({ code: 'validation_failed' });
  await expect(set(id, ['https://example.com/x y'], { unknownAreSerials: true })).rejects.toMatchObject({
    code: 'validation_failed',
  });
});

it('adds a MAC the list did not have, and reports another or a broken one', async () => {
  const pair = { labelCode: 'BOX-0002', sn: 'VV-0002' };
  expect(await load([{ ...pair, mac: 'AABBCC000002' }])).toMatchObject({ macsAdded: 1, conflicts: [] });
  expect((await load([{ ...pair, mac: 'AABBCC000003' }])).conflicts).toHaveLength(1);
  expect((await load([{ labelCode: 'BOX-9', sn: 'VV-0009', mac: 'none' }])).conflicts).toHaveLength(1);
});
