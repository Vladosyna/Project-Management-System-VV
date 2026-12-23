// D-77: the platform's shipped devices are read for a person who may load the factory list; nothing is saved.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, type TestKernel } from '@ocs/core/kernel';
import { checkCodes } from '@ocs/core/shipments';
import { fakePlatformStorage } from '../../../worker/src/index.ts';
import { daysBetween, platformDevices } from '../platform-devices.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
const device = (n: number) => ({
  sn: `SN-${String(n)}`,
  deviceId: `AAAA-0000-0000-000${String(n)}`,
  model: null,
  mac: null,
});
const range = { from: '2026-12-01', to: '2026-12-02' };
let testDb: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, checkCodes.permission);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('GET /api/device-codes/platform', () => {
  it('gives the devices of every day asked for, and saves nothing', async () => {
    const storage = fakePlatformStorage({
      '2026-12-01': [device(1)],
      '2026-12-02': [device(2)],
      '2026-12-03': [device(3)],
    });
    const r = await platformDevices(t.kernel, storage, pm, range);
    expect(r).toEqual({ status: 200, body: { devices: [device(1), device(2)] } });
    expect(await countRows(testDb.url, 'device_code')).toBe(0);
    storage.fail = true;
    expect((await platformDevices(t.kernel, storage, pm, range)).status).toBe(502);
  });

  it('is refused without the right, before the platform is asked', async () => {
    const storage = {
      shippedOn: () => {
        throw new Error('must not be asked');
      },
    };
    await expect(platformDevices(t.kernel, storage, rnd, range)).rejects.toBeInstanceOf(Forbidden);
  });

  it('says when it is not connected or the days are wrong', async () => {
    expect((await platformDevices(t.kernel, undefined, pm, range)).status).toBe(503);
    const wrong = { from: '2026-12-01', to: undefined };
    expect((await platformDevices(t.kernel, fakePlatformStorage({}), pm, wrong)).status).toBe(400);
    expect(daysBetween('2026-12-01', '2026-12-31')).toHaveLength(31);
    expect(daysBetween('2026-12-01', '2027-01-01')).toBeNull();
    expect(daysBetween('2026-12-02', '2026-12-01')).toBeNull();
  });
});
