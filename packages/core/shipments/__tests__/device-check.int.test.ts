// E4 AC3: the device check over real records — registry, platform sync and arrived shipments. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { registerDevice, syncDevices } from '../../devices/index.ts';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import {
  confirmArrival,
  confirmShipment,
  deviceCheck,
  proposeShipment,
  recordMovement,
  setShipmentDevices,
} from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const finance = aStaffActor({ roles: ['finance'] });
const system = systemActor('device-platform');
let testDb: TestDatabase;
let t: TestKernel;
let a: string;
let b: string;
const read = async () =>
  (await t.kernel.read(deviceCheck, pm, {})).stores.map((s) => [
    s.projectId,
    s.findings.map((f) => `${f.code} ${f.kind}`),
  ]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, registerDevice.permission);
  t.grant(pm, proposeShipment.permission, confirmShipment.permission, confirmArrival.permission);
  t.grant(pm, setShipmentDevices.permission, recordMovement.permission, deviceCheck.permission);
  t.grant(system, syncDevices.permission);
  const c = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Mall A', standard: 'S' };
  ({ id: a } = await t.kernel.execute(createSite, pm, { clientId: c.id, ...place }, 'test'));
  ({ id: b } = await t.kernel.execute(createSite, pm, { clientId: c.id, ...place, name: 'Mall B' }, 'test'));
  await runAsOwner(testDb.url, `UPDATE site SET platform_ref = 'mall-a' WHERE id = $1`, [a]);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const ship = async (awb: string, sn: string, purpose = 'installation') => {
  const { id } = await t.kernel.execute(
    proposeShipment,
    pm,
    {
      carrier: 'DHL',
      awb,
      countryCode: 'ES',
      consignee: 'Store manager',
      declared: { amount: '100.00', currency: 'EUR' },
      purpose,
      items: [{ siteId: a, sn }],
      sourceRef: 'Message 0001',
    },
    'test',
  );
  await t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test');
  return id;
};
const arrive = (shipmentId: string) =>
  t.kernel.execute(confirmArrival, pm, { shipmentId, deliveredOn: '2026-12-01' }, 'test');

it('is not for roles without the permission', async () => {
  await expect(t.kernel.read(deviceCheck, finance, {})).rejects.toBeInstanceOf(Forbidden);
});

it('compares the platform with the list, and forgets a closed store', async () => {
  await t.kernel.execute(registerDevice, pm, { siteId: a, sn: 'SN-1', model: 'G6' }, 'test');
  await t.kernel.execute(registerDevice, pm, { siteId: b, sn: 'SN-3', model: 'G6' }, 'test');
  expect(await read()).toEqual([]);
  const devices = [{ sn: 'SN-2', model: 'G6', status: 'online' }];
  await t.kernel.execute(syncDevices, system, { siteId: a, devices }, 'test');
  expect(await read()).toEqual([['CLIENTA-ES-MAD-001', ['SN-1 not_on_platform', 'SN-2 not_registered']]]);
  await runAsOwner(
    testDb.url,
    `UPDATE site SET status = 'closed', status_reason = 'Mall closed', status_since = '2026-12-01' WHERE id = $1`,
    [a],
  );
  expect(await read()).toEqual([]);
  await runAsOwner(
    testDb.url,
    `UPDATE site SET status = 'open', status_reason = NULL, status_since = NULL WHERE id = $1`,
    [a],
  );
});

it('a shipment counts once it arrived, spares never, and a returned device no longer', async () => {
  const both = [
    { sn: 'SN-1', model: 'G6', status: 'online' },
    { sn: 'SN-2', model: 'G6', status: 'online' },
  ];
  await t.kernel.execute(syncDevices, system, { siteId: a, devices: both }, 'test');
  await t.kernel.execute(registerDevice, pm, { siteId: a, sn: 'SN-2', model: 'G6' }, 'test');
  const lost = await ship('AWB1', 'SN-7');
  const elsewhere = await ship('AWB2', 'SN-3');
  await arrive(await ship('AWB3', 'SN-6', 'spares'));
  expect(await read()).toEqual([]);
  await arrive(lost);
  await arrive(elsewhere);
  expect(await read()).toEqual([
    ['CLIENTA-ES-MAD-001', ['SN-7 arrived_not_listed', 'SN-3 listed_elsewhere']],
  ]);
  await runAsOwner(
    testDb.url,
    `INSERT INTO device_code (label_code, sn, source, created_by) VALUES ('ID-7', 'SN-7', 'manual', $1)`,
    [pm.id],
  );
  await t.kernel.execute(
    recordMovement,
    pm,
    { code: 'SN-7', purpose: 'return', siteId: a, via: 'web' },
    'test',
  );
  expect(await read()).toEqual([['CLIENTA-ES-MAD-001', ['SN-3 listed_elsewhere']]]);
});

it('D-81: devices sent for several stores wait without a store until they are registered at one', async () => {
  const input = {
    ...{ carrier: 'DHL', awb: 'AWB9', countryCode: 'ES', consignee: 'Store manager' },
    ...{ declared: { amount: '100.00', currency: 'EUR' }, items: [{ siteId: a }, { siteId: b }] },
  };
  const { id } = await t.kernel.execute(proposeShipment, pm, input, 'test');
  await t.kernel.execute(setShipmentDevices, pm, { shipmentId: id, codes: ['SN-91', 'SN-92'] }, 'test');
  await t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test');
  const before = await read();
  await arrive(id);
  const waiting = async () => (await t.kernel.read(deviceCheck, pm, {})).waiting.map((x) => x.code);
  expect([await read(), await waiting()]).toEqual([before, ['SN-91', 'SN-92']]);
  await t.kernel.execute(registerDevice, pm, { siteId: b, sn: 'SN-91', model: 'G6' }, 'test');
  expect([await read(), await waiting()]).toEqual([before, ['SN-92']]);
});
