// devices.mallMatch.read — what the daily mall match works on (Vlad, 24 Dec): stores not linked yet (not closed, not
// archived) and the linked ones with their mall. The system may then link a store itself.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, grantOf, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite, setDeviceAlerts } from '../../org/index.ts';
import { mallMatch } from '../queries/mall-match.ts';

const job = systemActor('mall-match');
let testDb: TestDatabase;
let t: TestKernel;
const ids: string[] = [];

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const setup = aStaffActor({ roles: ['director'] });
  t.grant(setup, createClient.permission, createSite.permission);
  t.grant(job, mallMatch.permission, setDeviceAlerts.permission);
  const a = await t.kernel.execute(createClient, setup, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'L' };
  for (const name of ['Linked', 'Open', 'Closed', 'Archived']) {
    ids.push((await t.kernel.execute(createSite, setup, { clientId: a.id, ...place, name }, 'test')).id);
  }
  const set = (sql: string, id: string | undefined) => runAsOwner(testDb.url, sql, [id]);
  await set(`UPDATE site SET platform_ref = 'mall-a' WHERE id = $1`, ids[0]);
  await set(
    `UPDATE site SET status = 'closed', status_reason = 'test', status_since = now() WHERE id = $1`,
    ids[2],
  );
  await set(`UPDATE site SET archived_at = now() WHERE id = $1`, ids[3]);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('devices.mallMatch.read', () => {
  it('is for the system role only; the system may link a store', async () => {
    expect(grantOf(mallMatch.permission)?.roles).toEqual(['system']);
    expect(grantOf(setDeviceAlerts.permission)?.roles).toContain('system');
    await expect(t.kernel.read(mallMatch, aStaffActor(), {})).rejects.toBeInstanceOf(Forbidden);
  });

  it('lists open stores not linked yet and the linked ones', async () => {
    const r = await t.kernel.read(mallMatch, job, {});
    expect(r.unlinked.map((s) => [s.siteId, s.name])).toEqual([[ids[1], 'Open']]);
    expect(r.linked).toMatchObject([{ siteId: ids[0], platformRef: 'mall-a' }]);
  });

  it('the system links a store, alerts off', async () => {
    const input = { siteId: ids[1] ?? '', platformRef: 'mall-b', alertsEnabled: false };
    await t.kernel.execute(setDeviceAlerts, job, input, 'system');
    const r = await t.kernel.read(mallMatch, job, {});
    expect(r.unlinked).toEqual([]);
  });
});
