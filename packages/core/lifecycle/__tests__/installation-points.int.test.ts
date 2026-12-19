import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { registerDevice, syncDevices } from '../../devices/index.ts';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  systemActor,
  RuleViolation,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { saveProposal } from '../../quotations/index.ts';
import {
  archiveInstallationPoint,
  installationPoints,
  installAtPoint,
  saveInstallationPoint,
} from '../installation-points.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
const sales = aStaffActor({ roles: ['sales'] });
const sync = systemActor('device-platform');
const clock = createFakeClock(new Date('2027-01-20T10:00:00Z'));
let db: TestDatabase;
let test: TestKernel;

beforeAll(async () => {
  db = await createTestDatabase(inject('postgresUrl'));
  test = await openTestKernel(db.url, { clock: clock.now });
  test.grant(sync, syncDevices.permission);
  test.grant(
    pm,
    createClient.permission,
    createSite.permission,
    saveProposal.permission,
    registerDevice.permission,
    installationPoints.permission,
    saveInstallationPoint.permission,
    archiveInstallationPoint.permission,
    installAtPoint.permission,
  );
  test.grant(rnd, installationPoints.permission);
});

afterAll(async () => {
  await test.close();
  await db.drop();
});

it('links registered devices to numbered proposals and carries a matching version forward', async () => {
  const client = (shortCode: string) =>
    test.kernel.execute(createClient, pm, { shortCode, name: shortCode }, 'test');
  const { id: clientId } = await client('POINT');
  const { id: foreignClient } = await client('OTHER');
  const store = (name: string, owner: string) =>
    test.kernel.execute(
      createSite,
      pm,
      { clientId: owner, name, countryCode: 'JP', cityCode: 'TYO', cityName: 'Tokyo', standard: 'S' },
      'test',
    );
  const { id: siteId } = await store('Test site', clientId);
  const { id: otherSite } = await store('Other site', clientId);
  const { id: foreignSite } = await store('Foreign site', foreignClient);
  const propose = (code: 'G6S-W' | 'G6-W') =>
    test.kernel.execute(
      saveProposal,
      pm,
      { siteId, proposalRef: 'TEST-PROPOSAL', items: [{ code, count: 1 }] },
      'test',
    );
  const proposal = await propose('G6S-W');
  const draft = {
    siteId,
    proposalId: proposal.id,
    id: null,
    revision: null,
    pointNo: 1,
    model: 'G6S',
    location: 'Entrance',
  };
  const save = (point = draft, actor = pm) =>
    test.kernel.execute(saveInstallationPoint, actor, point, 'test');
  const read = (actor = pm, id = siteId) => test.kernel.read(installationPoints, actor, { siteId: id });
  const register = (siteId: string, sn: string) =>
    test.kernel.execute(registerDevice, pm, { siteId, sn, model: 'G6S' }, 'test');
  const device = await register(siteId, 'TEST-SN-001');
  const foreign = await register(foreignSite, 'TEST-SN-OTHER');
  await expect(read(sales)).rejects.toBeInstanceOf(Forbidden);
  await expect(save(draft, rnd)).rejects.toBeInstanceOf(Forbidden);
  await expect(save({ ...draft, model: 'Unknown' })).rejects.toBeInstanceOf(RuleViolation);
  const point = { ...draft, ...(await save()) };
  expect((await read(rnd)).devices).toEqual([]);
  expect((await read(pm, otherSite)).points).toEqual([]);
  expect((await read()).points[0]).toMatchObject({ device: null, shipped: false, online: false });
  await runAsOwner(db.url, `UPDATE site SET platform_ref = id::text WHERE id IN ($1, $2)`, [
    siteId,
    otherSite,
  ]);
  await runAsOwner(
    db.url,
    `
    WITH saved AS (
      INSERT INTO shipment (id, client_id, country_code, carrier, awb, consignee, proposed_by, proposed_via)
      VALUES (gen_random_uuid(), $1, 'JP', 'Test', 'TEST-AWB', 'Test consignee', $2, 'web')
      RETURNING id
    ), item AS (
      INSERT INTO shipment_item (id, client_id, shipment_id, site_id, sn, model)
      SELECT gen_random_uuid(), $1, id, $3, 'TEST-SN-001', 'G6S' FROM saved
    )
    INSERT INTO device_movement (id, sn, purpose, client_id, shipment_id, recorded_by, recorded_via, recorded_at)
    SELECT gen_random_uuid(), 'TEST-SN-001', 'shipment', $1, id, $2, 'web', '2027-01-19' FROM saved
  `,
    [clientId, pm.id, siteId],
  );
  expect((await read()).points[0]).toMatchObject({ device: null, shipped: true, online: false });
  const install = (deviceId: string) =>
    test.kernel.execute(installAtPoint, pm, { ...point, deviceId, note: null }, 'test');
  await expect(install(foreign.id)).rejects.toBeInstanceOf(NotFound);
  await install(device.id);
  await expect(install(device.id)).rejects.toBeInstanceOf(Conflict);
  expect((await read()).points[0]).toMatchObject({
    device: { sn: 'TEST-SN-001' },
    shipped: true,
    online: false,
    flags: [],
  });
  const snapshot = [{ sn: 'TEST-SN-001', model: 'G6S', ip: '192.0.2.11', status: 'online' }];
  const platform = (siteId: string, devices = snapshot) =>
    test.kernel.execute(syncDevices, sync, { siteId, devices }, 'system');
  await platform(siteId);
  expect((await read()).points[0]).toMatchObject({ device: { ip: '192.0.2.11' }, online: true });
  clock.advance({ minutes: 1 });
  await platform(otherSite);
  expect((await read()).points[0]).toMatchObject({ online: false, flags: ['otherSite'] });
  clock.advance({ minutes: 1 });
  await platform(siteId);
  expect((await read()).points[0]).toMatchObject({ online: true, flags: [] });

  const next = await propose('G6S-W');
  expect((await read()).points[0]).toMatchObject({ proposalId: next.id, device: { id: device.id } });
  const changed = await propose('G6-W');
  expect((await read()).points).toEqual([]);
  await save({ ...draft, proposalId: changed.id, model: 'G6' });
  expect((await read()).points[0]).toMatchObject({ device: null, flags: ['proposalChanged'] });
});
