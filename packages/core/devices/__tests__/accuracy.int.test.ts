// devices.accuracy* — I8 (D-58): tests per counting point, the client's threshold, the verdict. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createFakeClock, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { archiveTest, recordAccuracyTest, setAccuracyThreshold } from '../commands/accuracy.ts';
import { registerDevice } from '../commands/register-device.ts';
import { accuracy } from '../queries/accuracy.ts';

const pm = aStaffActor({ roles: ['pm'] });
const clock = createFakeClock(new Date('2026-12-22T09:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let siteId: string;
let other: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createSite.permission, registerDevice.permission);
  t.grant(pm, recordAccuracyTest.permission, archiveTest.permission, setAccuracyThreshold.permission);
  t.grant(pm, accuracy.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, pm, client, 'test'));
  const place = { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { ...place, name: 'Store 1' }, 'test'));
  ({ id: other } = await t.kernel.execute(createSite, pm, { ...place, name: 'Store 2' }, 'test'));
  await t.kernel.execute(registerDevice, pm, { siteId, sn: 'SN-0001', model: 'G6' }, 'test');
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const record = (over: object = {}) => {
  const window = { windowFrom: '2026-12-21T10:00:00Z', windowTo: '2026-12-21T11:00:00Z' };
  const test = { siteId, sn: 'sn-0001', metric: 'people_in', systemCount: 96, manualCount: 100 };
  return t.kernel.execute(recordAccuracyTest, pm, { ...test, ...window, ...over }, 'test');
};
const threshold = (minPercent: number) => {
  const input = { clientId, metric: 'people_in', minPercent, sourceRef: 'Contract, annex 2' };
  return t.kernel.execute(setAccuracyThreshold, pm, input, 'test');
};
const read = () => t.kernel.read(accuracy, pm, { siteId });

it('gives the percent; the client’s threshold gives the verdict, a new one replaces it', async () => {
  const { id, percent } = await record();
  expect(percent).toBe(96);
  expect((await read()).tests).toMatchObject([{ id, sn: 'SN-0001', percent: 96, verdict: null }]);
  await threshold(95);
  expect((await read()).tests[0]?.verdict).toBe('passed');
  await threshold(97.5);
  const now = await read();
  expect(now.tests[0]?.verdict).toBe('failed');
  expect(now.thresholds).toEqual([{ metric: 'people_in', minPercent: 97.5, sourceRef: 'Contract, annex 2' }]);
});

it('refuses a device of another store, a window ahead or turned round, an unknown case', async () => {
  await expect(record({ siteId: other })).rejects.toBeInstanceOf(NotFound);
  await expect(record({ caseId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  for (const over of [
    { windowTo: '2026-12-22T09:30:00Z' },
    { windowTo: '2026-12-21T10:00:00Z' },
    { manualCount: 0 },
  ])
    await expect(record(over)).rejects.toMatchObject({ code: 'validation_failed' });
});

it('a wrong test is archived with its reason, once; reading needs the permission', async () => {
  const { id } = await record({ systemCount: 10 });
  const archive = () => t.kernel.execute(archiveTest, pm, { testId: id, reason: 'Wrong window' }, 'test');
  await archive();
  await expect(archive()).rejects.toBeInstanceOf(NotFound);
  expect((await read()).tests).toHaveLength(1);
  const finance = aStaffActor({ roles: ['finance'] });
  await expect(t.kernel.read(accuracy, finance, { siteId })).rejects.toBeInstanceOf(Forbidden);
});
