import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { registerDevice } from '../../devices/index.ts';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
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
let db: TestDatabase;
let test: TestKernel;

beforeAll(async () => {
  db = await createTestDatabase(inject('postgresUrl'));
  test = await openTestKernel(db.url);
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
  const install = (deviceId: string) =>
    test.kernel.execute(installAtPoint, pm, { ...point, deviceId, note: null }, 'test');
  await expect(install(foreign.id)).rejects.toBeInstanceOf(NotFound);
  await install(device.id);
  await expect(install(device.id)).rejects.toBeInstanceOf(Conflict);
  expect((await read()).points[0]).toMatchObject({ device: { sn: 'TEST-SN-001' }, flags: ['notShipped'] });

  const next = await propose('G6S-W');
  expect((await read()).points[0]).toMatchObject({ proposalId: next.id, device: { id: device.id } });
  const changed = await propose('G6-W');
  expect((await read()).points).toEqual([]);
  await save({ ...draft, proposalId: changed.id, model: 'G6' });
  expect((await read()).points[0]).toMatchObject({ device: null, flags: ['proposalChanged'] });
});
