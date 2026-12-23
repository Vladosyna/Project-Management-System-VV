import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { planZone, registerDevice, syncDevices, withdrawZone } from '../../devices/index.ts';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  systemActor,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { saveProposal } from '../../quotations/index.ts';
import { importDeviceCodes } from '../../shipments/index.ts';
import { installationPoints, installAtPoint, saveInstallationPoint } from '../installation-points.ts';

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
    importDeviceCodes.permission,
    registerDevice.permission,
    planZone.permission,
    withdrawZone.permission,
    installationPoints.permission,
    saveInstallationPoint.permission,
    installAtPoint.permission,
  );
  test.grant(rnd, installationPoints.permission);
});

afterAll(async () => {
  await test.close();
  await db.drop();
});

const store = (name: string, clientId: string) =>
  test.kernel.execute(
    createSite,
    pm,
    {
      clientId,
      name,
      countryCode: 'JP',
      cityCode: 'TYO',
      cityName: 'Tokyo',
      standard: 'S',
    },
    'test',
  );

it('links registered devices to numbered proposals and carries a matching version forward', async () => {
  const client = (shortCode: string) =>
    test.kernel.execute(createClient, pm, { shortCode, name: shortCode }, 'test');
  const { id: clientId } = await client('POINT');
  const { id: foreignClient } = await client('OTHER');
  const { id: siteId } = await store('Test site', clientId);
  const { id: otherSite } = await store('Other site', clientId);
  const { id: foreignSite } = await store('Foreign site', foreignClient);
  const propose = (code: 'G6S-W' | 'G6-W', count = 2) =>
    test.kernel.execute(
      saveProposal,
      pm,
      { siteId, proposalRef: 'TEST-PROPOSAL', items: [{ code, count }] },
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
  const save = (point: typeof draft & { zoneId?: string } = draft, actor = pm) =>
    test.kernel.execute(saveInstallationPoint, actor, point, 'test');
  const read = (actor = pm, id = siteId) => test.kernel.read(installationPoints, actor, { siteId: id });
  const register = (siteId: string, sn: string) =>
    test.kernel.execute(registerDevice, pm, { siteId, sn, model: 'G6S' }, 'test');
  const device = await register(siteId, 'TEST-SN-001');
  const foreign = await register(foreignSite, 'TEST-SN-OTHER');
  await expect(read(sales)).rejects.toBeInstanceOf(Forbidden);
  await expect(save(draft, rnd)).rejects.toBeInstanceOf(Forbidden);
  await expect(save({ ...draft, model: 'Unknown' })).rejects.toBeInstanceOf(RuleViolation);
  // D-82: the point names a zone of its own project; the zone then stays.
  const zone = (id: string) =>
    test.kernel.execute(planZone, pm, { siteId: id, kind: 'area', name: 'Shop 1' }, 'test');
  const { id: zoneId } = await zone(siteId);
  const inZone = { ...draft, zoneId };
  await expect(save({ ...draft, zoneId: (await zone(otherSite)).id })).rejects.toBeInstanceOf(NotFound);
  const point = { ...inZone, ...(await save(inZone)) };
  expect((await read()).points[0]).toMatchObject({ zoneId });
  await expect(test.kernel.execute(withdrawZone, pm, { siteId, zoneId }, 'test')).rejects.toBeInstanceOf(
    Conflict,
  );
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
  const current = {
    id: point.id,
    proposalId: next.id,
    device: { id: device.id },
    online: true,
  };
  expect((await read()).points[0]).toMatchObject(current);
  const extra = { ...draft, proposalId: next.id, pointNo: 2 };
  const second = await save(extra);
  const secondDevice = await register(siteId, 'TEST-SN-002');
  await test.kernel.execute(
    installAtPoint,
    pm,
    { ...extra, ...second, deviceId: secondDevice.id, note: null },
    'test',
  );
  await expect(propose('G6S-W', 1)).rejects.toThrow(/D-67.*#2/);
  await expect(propose('G6-W')).rejects.toThrow(/D-67.*#1.*#2/);
  expect((await read()).proposal).toMatchObject({ id: next.id });
  expect((await read()).points).toMatchObject([current, { id: second.id, device: { id: secondDevice.id } }]);
});

it('rejects the wrong model and an SN already linked even when writes overlap', async () => {
  const { id: clientId } = await test.kernel.execute(
    createClient,
    pm,
    { shortCode: 'LINKS', name: 'Links' },
    'test',
  );
  const { id: siteId } = await store('Link store A', clientId);
  const { id: otherSite } = await store('Link store B', clientId);
  const makeProposal = (siteId: string) =>
    test.kernel.execute(
      saveProposal,
      pm,
      {
        siteId,
        proposalRef: 'TEST-LINKS',
        items: [{ code: 'G6S-W', count: 2 }],
      },
      'test',
    );
  const proposal = await makeProposal(siteId);
  const otherProposal = await makeProposal(otherSite);
  const makePoint = async (siteId: string, proposalId: string, pointNo: number) => {
    const saved = await test.kernel.execute(
      saveInstallationPoint,
      pm,
      {
        siteId,
        proposalId,
        id: null,
        revision: null,
        pointNo,
        model: 'G6S',
        location: null,
      },
      'test',
    );
    return { siteId, proposalId, ...saved };
  };
  const first = await makePoint(siteId, proposal.id, 1);
  const second = await makePoint(siteId, proposal.id, 2);
  const elsewhere = await makePoint(otherSite, otherProposal.id, 1);
  const register = (sn: string, model: string) =>
    test.kernel.execute(registerDevice, pm, { siteId, sn, model }, 'test');
  const wrong = await register('TEST-LINK-WRONG', 'G6');
  const matching = await register('TEST-LINK-MATCH', 'G6S');
  const link = (point: typeof first, deviceId: string) =>
    test.kernel.execute(installAtPoint, pm, { ...point, deviceId, note: null }, 'test');
  await expect(link(first, wrong.id)).rejects.toThrow(/model/i);
  const attempts = await Promise.allSettled([link(first, matching.id), link(second, matching.id)]);
  expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
  const rejected = attempts.find((attempt) => attempt.status === 'rejected');
  expect(rejected?.reason as unknown).toBeInstanceOf(RuleViolation);
  await expect(link(elsewhere, matching.id)).rejects.toThrow(/already installed/i);
  const { points } = await test.kernel.read(installationPoints, pm, { siteId });
  expect(points.filter((point) => point.device?.id === matching.id)).toHaveLength(1);
});

it('D-81: the code on a camera is enough to install it: it joins the device list of the store', async () => {
  const { id: clientId } = await test.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CODES', name: 'Client C' },
    'test',
  );
  const { id: siteId } = await store('Code store', clientId);
  const items = [{ code: 'G6S-W', count: 3 }];
  const { id: proposalId } = await test.kernel.execute(
    saveProposal,
    pm,
    { siteId, proposalRef: 'CODE-PROPOSAL', items },
    'test',
  );
  const codes = [
    { sn: 'CODE-SN-1', deviceId: 'AAAA-0000-0000-00C1', model: 'G6S', mac: 'AA:BB:CC:00:00:C1' },
    { sn: 'CODE-SN-2', deviceId: 'AAAA-0000-0000-00C2', model: 'G7' },
  ];
  await test.kernel.execute(importDeviceCodes, pm, { codes, source: 'factory_list' }, 'test');
  const at = { siteId, proposalId };
  const point = async (pointNo: number) => ({
    ...at,
    ...(await test.kernel.execute(
      saveInstallationPoint,
      pm,
      { ...at, id: null, revision: null, pointNo, model: 'G6S', location: null },
      'test',
    )),
  });
  const install = (target: object, code: string) =>
    test.kernel.execute(installAtPoint, pm, { ...target, deviceId: null, code, note: null }, 'test');
  const [one, two] = [await point(1), await point(2)];
  await install(one, 'aaaa-0000-0000-00c1');
  await expect(install(two, 'CODE-SN-1')).rejects.toBeInstanceOf(RuleViolation);
  await expect(install(two, 'CODE-SN-2')).rejects.toBeInstanceOf(RuleViolation);
  await expect(install(two, 'BBBB-0000-0000-0001')).rejects.toBeInstanceOf(ValidationFailed);
  await install(two, 'SN:NEW-CODE-3');
  const view = await test.kernel.read(installationPoints, pm, { siteId });
  expect(view.points.map((p) => [p.device?.sn, p.device?.model])).toEqual([
    ['CODE-SN-1', 'G6S'],
    ['NEW-CODE-3', 'G6S'],
  ]);
  // Refused codes left nothing behind.
  expect(view.devices.map((d) => d.sn).sort()).toEqual(['CODE-SN-1', 'NEW-CODE-3']);
});
