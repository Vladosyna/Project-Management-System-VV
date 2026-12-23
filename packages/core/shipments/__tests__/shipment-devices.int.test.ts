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
import { setShipmentStores } from '../commands/set-stores.ts';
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
  t.grant(
    pm,
    confirmShipment.permission,
    importDeviceCodes.permission,
    setShipmentDevices.permission,
    setShipmentStores.permission,
  );
  t.grant(pm, shipmentList.permission);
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
const propose = (over: object = {}) => {
  awb += 1;
  const base = { carrier: 'DHL', awb: `AWB-${String(awb)}`, countryCode: 'ES', consignee: 'Store manager' };
  const input = { ...base, declared: { amount: '10.00', currency: 'EUR' }, items: [{ siteId }], ...over };
  return t.kernel.execute(proposeShipment, pm, input, 'test');
};
const set = (shipmentId: string, codes: string[], over: object = {}) =>
  t.kernel.execute(setShipmentDevices, pm, { shipmentId, siteId, codes, ...over }, 'test');
const confirm = (shipmentId: string) => t.kernel.execute(confirmShipment, pm, { shipmentId }, 'test');

it('confirms with a code of every device; an unknown one is linked when the list with it is loaded', async () => {
  const { id } = await propose();
  const row = async () => (await t.kernel.read(shipmentList, pm, {})).find((r) => r.id === id);
  await set(id, ['AAAA-0000-0000-0002']);
  expect(await set(id, ['AAAA-0000-0000-0001', 'SN:VV-0077', 'AAAA-0000-0000-0002'])).toEqual({
    devices: 3,
    notLinked: 1,
  });
  expect(await row()).toMatchObject({
    ...{ siteIds: [siteId], devices: 3, notLinked: 1, withoutMac: 2 },
  });
  expect(await confirm(id)).toEqual({
    id,
    devices: 3,
    notLinked: ['VV-0077'],
    withoutMac: expect.arrayContaining(['VV-0002', 'VV-0077']) as string[],
  });
  expect(await load([{ deviceId: 'AAAA-0000-0000-0077', sn: 'VV-0077', model: 'G6' }])).toMatchObject({
    linked: 1,
  });
  expect(await row()).toMatchObject({ notLinked: 0, withoutMac: 2 });
});

it('D-80: missing codes do not hold a shipment; they follow after the confirmation, its stores stay', async () => {
  const { id } = await propose({ items: [{ siteId }, { siteId: second }] });
  expect(await confirm(id)).toEqual({ id, devices: 0, notLinked: [], withoutMac: [] });
  expect(await set(id, ['VV-LATER-1'])).toEqual({ devices: 1, notLinked: 1 });
  expect((await t.kernel.read(shipmentList, pm, {})).find((r) => r.id === id)).toMatchObject({
    confirmed: true,
    devices: 1,
  });
  await expect(set(id, [])).rejects.toBeInstanceOf(Conflict);
  const { id: one } = await propose();
  await confirm(one);
  await expect(set(one, ['VV-LATER-2'], { siteId: second })).rejects.toBeInstanceOf(Conflict);
});

it('the declared value may be given with the confirmation, and is needed by then', async () => {
  const { id } = await propose({ declared: undefined });
  await expect(confirm(id)).rejects.toMatchObject({ code: 'validation_failed' });
  const declared = { amount: '12.00', currency: 'EUR' };
  await t.kernel.execute(confirmShipment, pm, { shipmentId: id, declared }, 'test');
  expect((await t.kernel.read(shipmentList, pm, {})).find((r) => r.id === id)?.declared).toEqual(declared);
});

it('refuses a store of another client, or a device already in a shipment, known or not', async () => {
  const { id } = await propose({ items: [{ siteId }, { siteId: second }] });
  await expect(set(id, ['AAAA-0000-0000-0001'], { siteId: elsewhere })).rejects.toMatchObject({
    code: 'not_found',
  });
  await load([{ deviceId: 'AAAA-0000-0000-0003', sn: 'VV-0003' }]);
  await set(id, ['AAAA-0000-0000-0003']);
  await expect(set(id, ['VV-0003'], { siteId: second })).rejects.toMatchObject({ code: 'validation_failed' });
  await set(id, ['AAAA-0000-0000-0003', 'VV-NEW-2']);
  await expect(set(id, ['vv-new-2'], { siteId: second })).rejects.toMatchObject({
    code: 'validation_failed',
  });
});

it('a store joins an open shipment with its codes and leaves it with an empty list, never the last one', async () => {
  const { id } = await propose({ items: [{ siteId }] });
  const stores = async () =>
    (await t.kernel.read(shipmentList, pm, {})).find((r) => r.id === id)?.siteIds.sort();
  await expect(set(id, [])).rejects.toBeInstanceOf(RuleViolation);
  await expect(set(id, [], { siteId: second })).rejects.toMatchObject({ code: 'not_found' });
  await set(id, ['VV-JOIN-1'], { siteId: second });
  expect(await stores()).toEqual([siteId, second].sort());
  await set(id, []);
  expect(await stores()).toEqual([second]);
  await confirm(id);
  await expect(set(id, ['VV-JOIN-2'])).rejects.toBeInstanceOf(Conflict);
});

it('D-81: one list of devices for all stores; a device keeps the store it was packed for', async () => {
  const { id } = await propose({ items: [{ siteId }, { siteId: second }] });
  const row = async () => (await t.kernel.read(shipmentList, pm, {})).find((r) => r.id === id);
  const setAll = (codes: string[]) =>
    t.kernel.execute(setShipmentDevices, pm, { shipmentId: id, codes }, 'test');
  const setStores = (siteIds: string[]) =>
    t.kernel.execute(setShipmentStores, pm, { shipmentId: id, siteIds }, 'test');
  await set(id, ['VV-ALL-1']);
  expect(await setAll(['VV-ALL-1', 'VV-ALL-2', 'VV-ALL-3'])).toEqual({ devices: 3, notLinked: 3 });
  const at = async () => new Map((await row())?.packing.map((p) => [p.code, p.at]));
  expect(await at()).toEqual(
    new Map([
      ['VV-ALL-1', 'CLIENTA-ES-MAD-001'],
      ['VV-ALL-2', null],
      ['VV-ALL-3', null],
    ]),
  );
  // The store stays when its only device leaves the list; a device of a store that leaves stays in the shipment.
  await setAll(['VV-ALL-2', 'VV-ALL-3']);
  expect((await row())?.siteIds.sort()).toEqual([siteId, second].sort());
  await set(id, ['VV-ALL-2']);
  await setStores([second]);
  expect(await row()).toMatchObject({ siteIds: [second], devices: 2 });
  expect((await at()).get('VV-ALL-2')).toBeNull();
  await expect(setStores([elsewhere])).rejects.toMatchObject({ code: 'not_found' });
  await confirm(id);
  await expect(setStores([siteId, second])).rejects.toBeInstanceOf(Conflict);
  await expect(setAll(['VV-ALL-2', 'VV-ALL-3', 'VV-ALL-4'])).resolves.toMatchObject({ devices: 3 });
  await expect(set((await propose()).id, ['VV-ALL-4'])).rejects.toMatchObject({ code: 'validation_failed' });
});
