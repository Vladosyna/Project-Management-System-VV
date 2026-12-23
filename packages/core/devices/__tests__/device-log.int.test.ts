// devices.deviceRecord.* and devices.deviceLog.read — D-76: an engineer's entry with its photo, read back on the device's page.
// Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createFakeClock, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { storedCopy, storeFile } from '../../files/index.ts';
import { Forbidden, NotFound, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { recordAccuracyTest } from '../commands/accuracy.ts';
import { addDeviceRecord, takeBackDeviceRecord } from '../commands/device-record.ts';
import { registerDevice } from '../commands/register-device.ts';
import { deviceLog } from '../queries/device-log.ts';

const pm = aStaffActor({ roles: ['pm'] });
const engineer = aStaffActor({ roles: ['rnd'] });
const clock = createFakeClock(new Date('2026-12-22T09:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
let other: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createSite.permission, registerDevice.permission);
  t.grant(pm, storeFile.permission, recordAccuracyTest.permission);
  t.grant(engineer, addDeviceRecord.permission, takeBackDeviceRecord.permission, deviceLog.permission);
  t.grant(engineer, storeFile.permission, storedCopy.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, pm, client, 'test');
  const place = { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { ...place, name: 'Store 1' }, 'test'));
  ({ id: other } = await t.kernel.execute(createSite, pm, { ...place, name: 'Store 2' }, 'test'));
  await t.kernel.execute(registerDevice, pm, { siteId, sn: 'SN-0001', model: 'G6' }, 'test');
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const add = (over: object = {}) => {
  const entry = { siteId, sn: 'sn-0001', kind: 'calibration', happenedAt: '2026-12-21T10:00:00Z' };
  return t.kernel.execute(addDeviceRecord, engineer, { ...entry, note: 'Angle set to 30', ...over }, 'test');
};
const photo = (over: object = {}) => ({
  ...{ siteId, ownerType: 'device_record', sopFolder: '07', objectKey: `eu/${randomUUID()}` },
  ...{ sha256: 'a'.repeat(64), sizeBytes: 10, mimeType: 'image/jpeg', originalName: 'angle.jpg' },
  ...over,
});
const read = () => t.kernel.read(deviceLog, engineer, { siteId, sn: 'SN-0001' });

it('shows entries newest first with their photos, and the accuracy tests of the device', async () => {
  const { id: first } = await add();
  const { id: second } = await add({ kind: 'observation', happenedAt: '2026-12-22T08:00:00Z' });
  const { id: fileId } = await t.kernel.execute(storeFile, engineer, photo({ ownerId: first }), 'test');
  await t.kernel.execute(
    recordAccuracyTest,
    pm,
    {
      ...{ siteId, sn: 'SN-0001', metric: 'people_in', systemCount: 96, manualCount: 100 },
      ...{ windowFrom: '2026-12-21T10:00:00Z', windowTo: '2026-12-21T11:00:00Z' },
    },
    'test',
  );
  const log = await read();
  expect(log.records.map((r) => r.id)).toEqual([second, first]);
  expect(log.records[1]?.files).toEqual([{ id: fileId, name: 'angle.jpg', mimeType: 'image/jpeg' }]);
  expect(log.tests).toMatchObject([{ percent: 96, verdict: null }]);
  expect(await t.kernel.read(storedCopy, engineer, { fileId })).toMatchObject({ name: 'angle.jpg' });
  await t.kernel.execute(
    takeBackDeviceRecord,
    engineer,
    { recordId: second, reason: 'Wrong device' },
    'test',
  );
  expect((await read()).records.map((r) => r.id)).toEqual([first]);
});

it('refuses a device of another store and an entry dated ahead', async () => {
  await expect(add({ siteId: other })).rejects.toBeInstanceOf(NotFound);
  await expect(add({ happenedAt: '2026-12-22T09:30:00Z' })).rejects.toMatchObject({
    code: 'validation_failed',
  });
});

it('keeps an engineer to the files of device logs', async () => {
  const { id } = await add();
  const store = (actor: typeof pm, input: object) => t.kernel.execute(storeFile, actor, input, 'test');
  const drawing = photo({ ownerType: 'drawing', sopFolder: '02' });
  await expect(store(engineer, drawing)).rejects.toBeInstanceOf(Forbidden);
  const { id: fileId } = await store(pm, drawing);
  await expect(t.kernel.read(storedCopy, engineer, { fileId })).rejects.toBeInstanceOf(NotFound);
  await expect(store(engineer, photo({ ownerId: id, sopFolder: '01' }))).rejects.toBeInstanceOf(
    RuleViolation,
  );
  await expect(store(engineer, photo({ ownerId: id, siteId: other }))).rejects.toBeInstanceOf(NotFound);
  await expect(store(engineer, photo())).rejects.toBeInstanceOf(NotFound);
});
