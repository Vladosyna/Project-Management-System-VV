// devices.accuracyTest.import, devices.accuracyPoint.setOut — D-108. Invented points and counts.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createFakeClock, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Conflict, Forbidden, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { importAccuracyTests, setPointOut } from '../commands/accuracy-sheet.ts';
import { setAccuracyThreshold } from '../commands/accuracy.ts';
import { registerDevice } from '../commands/register-device.ts';
import { accuracy } from '../queries/accuracy.ts';

const pm = aStaffActor({ roles: ['pm'] });
const clock = createFakeClock(new Date('2026-12-22T09:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let siteId: string;

const row = (place: string, systemCount: number, manualCount: number, over: object = {}) => {
  const window = { windowFrom: '2026-12-20T10:00:00Z', windowTo: '2026-12-20T10:10:00Z' };
  return { place, level: 'L2', metric: 'traffic', systemCount, manualCount, ...window, ...over };
};
const load = (tests: object[], actor = pm) =>
  t.kernel.execute(importAccuracyTests, actor, { siteId, source: 'Test sheet 20 Dec', tests }, 'test');
const read = () => t.kernel.read(accuracy, pm, { siteId });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  for (const op of [createClient, createSite, registerDevice, setAccuracyThreshold, accuracy])
    t.grant(pm, op.permission);
  t.grant(pm, importAccuracyTests.permission, setPointOut.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, pm, client, 'test'));
  const place = { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'L' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { ...place, name: 'Mall 1' }, 'test'));
  await t.kernel.execute(registerDevice, pm, { siteId, sn: 'SN-0001', model: 'G6' }, 'test');
  for (const [metric, minPercent] of [
    ['traffic', 95],
    ['gender', 90],
  ]) {
    const limit = { clientId, metric, minPercent, sourceRef: 'Contract, annex 2' };
    await t.kernel.execute(setAccuracyThreshold, pm, limit, 'test');
  }
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('records the sheet once; the same sheet again adds only what is new', async () => {
  const sheet = [row('Door 1', 20, 20, { sn: 'sn-0001' }), row('Door 2', 20, 19, { lowTraffic: true })];
  expect(await load(sheet)).toEqual({ recorded: 2, known: 0 });
  expect(await load([...sheet, row('Door 3', 41, 40)])).toEqual({ recorded: 1, known: 2 });
  const now = await read();
  expect(now.tests.find((x) => x.place === 'Door 1')?.sn).toBe('SN-0001');
  expect(now.totals).toMatchObject([
    { level: 'L2', metric: 'traffic', points: 3, systemCount: 81, manualCount: 79, verdict: 'passed' },
  ]);
  expect(now.retest).toEqual([{ place: 'Door 2', metric: 'traffic', percent: 94.7 }]);
});

it('gender and age need the counts per class, and are judged by them', async () => {
  const over = { level: 'LD', metric: 'gender' };
  await expect(load([row('Store 1', 99, 100, over)])).rejects.toMatchObject({ code: 'validation_failed' });
  const classes = [
    { name: 'male', system: 45, manual: 48 },
    { name: 'female', system: 54, manual: 52 },
  ];
  await load([row('Store 1', 99, 100, { ...over, classes })]);
  const gender = (await read()).tests.find((x) => x.metric === 'gender');
  expect(gender).toMatchObject({ percent: 97, verdict: 'passed', classes });
});

it('takes all or nothing: a device of another store or a window ahead stops the sheet', async () => {
  const before = (await read()).tests.length;
  for (const over of [{ sn: 'SN-OTHER' }, { windowTo: '2026-12-23T10:00:00Z' }])
    await expect(load([row('Door 8', 20, 20), row('Door 9', 20, 20, over)])).rejects.toMatchObject({
      code: 'validation_failed',
    });
  expect((await read()).tests).toHaveLength(before);
  await expect(load([row('Door 8', 20, 20)], aStaffActor())).rejects.toBeInstanceOf(Forbidden);
});

it('a point not in operation is named with its reason until it is back', async () => {
  const set = (reason: string | null) =>
    t.kernel.execute(setPointOut, pm, { siteId, place: 'Door 4', reason }, 'test');
  await expect(set(null)).rejects.toBeInstanceOf(Conflict);
  await set('Store closed');
  await set('Sensor taken down');
  expect((await read()).notInOperation).toMatchObject([{ place: 'Door 4', reason: 'Sensor taken down' }]);
  await set(null);
  expect((await read()).notInOperation).toEqual([]);
});

it('one more test of a point is summed with the one before, or takes its place', async () => {
  const on = (day: string, over: object = {}) => ({
    ...{ windowFrom: `2026-12-${day}T10:00:00Z`, windowTo: `2026-12-${day}T10:10:00Z`, ...over },
  });
  await load([row('Door 7', 8, 9, on('18')), row('Door 7', 11, 11, on('19', { adds: true }))]);
  const door = async () => (await read()).results.find((x) => x.name === 'Door 7');
  expect(await door()).toMatchObject({ systemCount: 19, manualCount: 20, percent: 95, attempts: 2 });
  await load([row('Door 7', 30, 30, on('21'))]);
  expect(await door()).toMatchObject({ systemCount: 30, manualCount: 30, attempts: 3 });
});
