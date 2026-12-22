// org.site.setStatus — D-69 (3): on hold and closed need a reason; every change is audited; nothing is deleted.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient } from '../commands/create-client.ts';
import { createSite } from '../commands/create-site.ts';
import { setSiteStatus } from '../commands/set-site-status.ts';
import { siteList } from '../queries/site-list.ts';

const director = aStaffActor({ roles: ['director'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const set = (input: Record<string, unknown>, actor = director) =>
  t.kernel.execute(setSiteStatus, actor, { siteId, ...input }, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    director,
    createClient.permission,
    createSite.permission,
    setSiteStatus.permission,
    siteList.permission,
  );
  const owner = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTC', name: 'Client C' },
    'test',
  );
  const place = { countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', name: 'Site 001', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, director, { clientId: owner.id, ...place }, 'test'));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('org.site.setStatus', () => {
  it('refuses an actor without the permission, a missing reason and an unknown store', async () => {
    await expect(set({ status: 'closed', reason: 'x' }, aStaffActor())).rejects.toBeInstanceOf(Forbidden);
    await expect(set({ status: 'on_hold' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(set({ status: 'closed', reason: '  ' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(set({ siteId: randomUUID(), status: 'closed', reason: 'x' })).rejects.toBeInstanceOf(
      NotFound,
    );
  });

  it('puts a store on hold with its reason, keeps it in the list, and opens it again', async () => {
    await set({ status: 'on_hold', reason: 'Client moved the opening' });
    const [row] = await t.kernel.read(siteList, director, {});
    expect(row).toMatchObject({ status: 'on_hold', statusReason: 'Client moved the opening' });
    await expect(set({ status: 'on_hold', reason: 'Client moved the opening' })).rejects.toBeInstanceOf(
      Conflict,
    );
    expect(await set({ status: 'open', reason: 'ignored' })).toMatchObject({
      status: 'open',
      statusReason: null,
    });
    expect(
      await countRows(
        testDb.url,
        `audit_event WHERE command = 'org.site.setStatus' AND object_id = $1 AND after->>'statusReason' = 'Client moved the opening'`,
        [siteId],
      ),
    ).toBe(1);
    expect(await countRows(testDb.url, `outbox WHERE event_type = 'org.site.statusChanged'`)).toBe(2);
  });
});
