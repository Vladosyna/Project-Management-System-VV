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
  const { id: clientId } = await test.kernel.execute(
    createClient,
    pm,
    { shortCode: 'POINT', name: 'Points' },
    'test',
  );
  const createStore = (name: string) =>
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
  await expect(test.kernel.execute(saveInstallationPoint, sales, draft, 'test')).rejects.toBeInstanceOf(
    Forbidden,
  );
  await expect(test.kernel.read(installationPoints, sales, { siteId })).rejects.toBeInstanceOf(Forbidden);

  const point = await test.kernel.execute(saveInstallationPoint, pm, draft, 'test');
  expect(await test.kernel.read(installationPoints, pm, { siteId })).toEqual([point]);
  await expect(
    test.kernel.execute(saveInstallationPoint, pm, { ...draft, pointCode: 'p-01' }, 'test'),
  ).rejects.toBeInstanceOf(Conflict);
  await expect(
    test.kernel.execute(saveInstallationPoint, pm, { ...point, siteId: secondSite }, 'test'),
  ).rejects.toBeInstanceOf(NotFound);
  expect(await test.kernel.read(installationPoints, pm, { siteId: secondSite })).toEqual([]);

  const actual = await test.kernel.execute(
    saveInstallationPoint,
    pm,
    {
      ...point,
      actualSn: 'TEST-SN-001',
      actualIp: '192.0.2.12',
      actualPort: 'SW1/02',
    },
    'test',
  );
  expect(await test.kernel.read(installationPoints, pm, { siteId })).toEqual([
    {
      ...point,
      revision: actual.revision,
      actualSn: 'TEST-SN-001',
      actualIp: '192.0.2.12',
      actualPort: 'SW1/02',
    },
  ]);
  await expect(test.kernel.execute(saveInstallationPoint, pm, point, 'test')).rejects.toBeInstanceOf(
    Conflict,
  );
  await expect(
    test.kernel.execute(
      saveInstallationPoint,
      pm,
      { ...draft, pointCode: 'P-02', actualSn: 'test-sn-001' },
      'test',
    ),
  ).rejects.toBeInstanceOf(Conflict);
  const other = await test.kernel.execute(
    saveInstallationPoint,
    pm,
    { ...draft, siteId: secondSite },
    'test',
  );
  expect(await test.kernel.read(installationPoints, pm, { siteId: secondSite })).toEqual([other]);
});
