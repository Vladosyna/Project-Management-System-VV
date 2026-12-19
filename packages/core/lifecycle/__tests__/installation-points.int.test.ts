import type { InstallationPointInput } from '@ocs/contracts';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Conflict, Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { installationPoints, saveInstallationPoint } from '../installation-points.ts';

const pm = aStaffActor({ roles: ['pm'] });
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
    installationPoints.permission,
    saveInstallationPoint.permission,
  );
});

afterAll(async () => {
  await test.close();
  await db.drop();
});

it('reloads planned and actual configuration, rejects stale writes and keeps sites isolated', async () => {
  const client = { shortCode: 'POINT', name: 'Points' };
  const { id: clientId } = await test.kernel.execute(createClient, pm, client, 'test');
  const location = {
    clientId,
    countryCode: 'JP',
    cityCode: 'TYO',
    cityName: 'Tokyo',
    standard: 'S' as const,
  };
  const createStore = (name: string) => test.kernel.execute(createSite, pm, { ...location, name }, 'test');
  const write = (input: InstallationPointInput, actor = pm) =>
    test.kernel.execute(saveInstallationPoint, actor, input, 'test');
  const read = (siteId: string, actor = pm) => test.kernel.read(installationPoints, actor, { siteId });
  const { id: siteId } = await createStore('North Store');
  const { id: secondSite } = await createStore('South Store');
  const draft = {
    siteId,
    id: null,
    revision: null,
    pointCode: 'P-01',
    model: 'G6S' as const,
    location: 'Main entrance',
    networkMode: 'static' as const,
    plannedIp: '192.0.2.11',
    plannedPort: 'SW1/01',
    notes: 'Use the side entrance for deliveries',
    actualSn: null,
    actualIp: null,
    actualPort: null,
  };
  await expect(write(draft, sales)).rejects.toBeInstanceOf(Forbidden);
  await expect(read(siteId, sales)).rejects.toBeInstanceOf(Forbidden);
  const point = await write(draft);
  expect(await read(siteId)).toEqual([point]);
  await expect(write({ ...draft, pointCode: 'p-01' })).rejects.toBeInstanceOf(Conflict);
  await expect(write({ ...point, siteId: secondSite })).rejects.toBeInstanceOf(NotFound);
  expect(await read(secondSite)).toEqual([]);

  const installed = { actualSn: 'TEST-SN-001', actualIp: '192.0.2.12', actualPort: 'SW1/02' };
  const actual = await write({ ...point, ...installed });
  expect(await read(siteId)).toEqual([{ ...point, ...installed, revision: actual.revision }]);
  await expect(write(point)).rejects.toBeInstanceOf(Conflict);
  await expect(write({ ...draft, pointCode: 'P-02', actualSn: 'test-sn-001' })).rejects.toBeInstanceOf(
    Conflict,
  );
  const other = await write({ ...draft, siteId: secondSite });
  expect(await read(secondSite)).toEqual([other]);
});
