import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, grantOf, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { registerDevice } from '../commands/register-device.ts';
import { syncDevices } from '../commands/sync-devices.ts';
import { deviceGapsOfStores } from '../queries/device-gaps.ts';

const engineer = aStaffActor({ roles: ['rnd'] });
const sync = systemActor('device-platform');
let testDb: TestDatabase;
let t: TestKernel;
const ids: string[] = [];

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const setup = aStaffActor({ roles: ['director'] });
  t.grant(setup, createClient.permission, createSite.permission);
  t.grant(engineer, deviceGapsOfStores.permission, registerDevice.permission);
  t.grant(sync, syncDevices.permission);
  const a = await t.kernel.execute(createClient, setup, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Mall', standard: 'L' };
  for (const n of [0, 1, 2]) {
    const { id } = await t.kernel.execute(createSite, setup, { clientId: a.id, ...place }, 'test');
    ids.push(id);
    await t.kernel.execute(
      registerDevice,
      engineer,
      { siteId: id, sn: `SN-${String(n)}`, model: 'G6' },
      'test',
    );
    await runAsOwner(testDb.url, `UPDATE site SET platform_ref = $2 WHERE id = $1`, [
      id,
      `mall-${String(n)}`,
    ]);
    // Store 1 is in order: its only camera is online.
    const status = n === 1 ? 'online' : 'offline';
    const devices = [{ sn: `SN-${String(n)}`, model: 'G6', status, channels: [] }];
    await t.kernel.execute(syncDevices, sync, { siteId: id, devices }, 'system');
  }
  await runAsOwner(
    testDb.url,
    `UPDATE site SET status = 'on_hold', status_reason = 'Works', status_since = now() WHERE id = $1`,
    [ids[2]],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('devices.deviceGaps.read', () => {
  it('is for our staff only, never a client or a partner', async () => {
    const roles = grantOf(deviceGapsOfStores.permission)?.roles;
    expect(roles).toContain('rnd');
    expect(roles).not.toContain('client');
    expect(roles).not.toContain('partner');
    await expect(t.kernel.read(deviceGapsOfStores, aStaffActor(), {})).rejects.toBeInstanceOf(Forbidden);
  });

  it('lists open stores with a camera to check; not one in order, nor one on hold', async () => {
    const rows = await t.kernel.read(deviceGapsOfStores, engineer, {});
    expect(rows).toEqual([
      expect.objectContaining({ siteId: ids[0], cameras: 1, offline: 1, notInOcs: 0, notOnPlatform: 0 }),
    ]);
  });
});
