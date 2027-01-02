// org.client.setArchived — D-106: a client leaves the lists with its stores and comes back with them; nothing is deleted.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createAction, openActions } from '../../work/index.ts';
import { createClient } from '../commands/create-client.ts';
import { createSite } from '../commands/create-site.ts';
import { setClientArchived } from '../commands/set-client-archived.ts';
import { setSiteStatus } from '../commands/set-site-status.ts';
import { clientList } from '../queries/client-list.ts';
import { siteList } from '../queries/site-list.ts';

const director = aStaffActor({ roles: ['director'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let sites: string[];
const set = (archived: boolean, extra: Record<string, unknown> = {}, actor = director) =>
  t.kernel.execute(setClientArchived, actor, { clientId, archived, reason: 'Test client', ...extra }, 'test');
const clients = async (archived?: boolean) =>
  (await t.kernel.read(clientList, director, archived ? { archived } : {})).map((c) => c.shortCode);
const stores = async () => (await t.kernel.read(siteList, director, {})).map((s) => s.id).sort();
const tasks = async () => (await t.kernel.read(openActions, director, {})).length;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  for (const op of [createClient, createSite, setClientArchived, setSiteStatus, clientList, siteList])
    t.grant(director, op.permission);
  t.grant(director, createAction.permission, openActions.permission);
  const add = (shortCode: string, name: string) =>
    t.kernel.execute(createClient, director, { shortCode, name }, 'test');
  ({ id: clientId } = await add('CLIENTA', 'Client A'));
  await add('CLIENTB', 'Client B');
  sites = [];
  for (const name of ['Site 001', 'Site 002', 'Site 003']) {
    const place = { countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', name, standard: 'S' };
    sites.push((await t.kernel.execute(createSite, director, { clientId, ...place }, 'test')).id);
  }
  // One store was archived before: it stays in the archive when the client comes back.
  await runAsOwner(testDb.url, `UPDATE site SET archived_at = '2026-01-01' WHERE id = $1`, [sites.pop()]);
  await t.kernel.execute(
    createAction,
    director,
    {
      siteId: sites[0],
      title: 'Call the store',
      due: '2030-01-01',
      owner: { userId: director.id },
      source: { kind: 'meeting', ref: 'Call of 1 Jan' },
    },
    'test',
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('org.client.setArchived', () => {
  it('refuses without the permission, without a reason, for an AI agent, an unknown client and an open store', async () => {
    await expect(set(true, {}, aStaffActor())).rejects.toBeInstanceOf(Forbidden);
    await expect(set(true, { reason: ' ' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(set(true, {}, { ...director, via: 'mcp' })).rejects.toBeInstanceOf(Forbidden);
    await expect(set(true, { clientId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
    await expect(set(true)).rejects.toThrow('CLIENTA-PT-LIS-001');
    await expect(set(false)).rejects.toBeInstanceOf(Conflict);
  });

  it('takes the client and its stores out of the lists and brings the same ones back', async () => {
    for (const [i, siteId] of sites.entries())
      await t.kernel.execute(
        setSiteStatus,
        director,
        { siteId, status: i === 0 ? 'closed' : 'on_hold', reason: 'Test' },
        'test',
      );
    expect(await tasks()).toBe(1);
    expect(await set(true)).toMatchObject({ archived: true, stores: 2 });
    expect([await clients(), await clients(true), await stores(), await tasks()]).toEqual([
      ['CLIENTB'],
      ['CLIENTA'],
      [],
      0,
    ]);
    await expect(set(true)).rejects.toBeInstanceOf(Conflict);
    expect(await set(false)).toMatchObject({ archived: false, stores: 2 });
    expect([await clients(), await clients(true), await stores(), await tasks()]).toEqual([
      ['CLIENTA', 'CLIENTB'],
      [],
      [...sites].sort(),
      1,
    ]);
    expect(
      await countRows(
        testDb.url,
        `audit_event WHERE command = 'org.client.setArchived' AND after->>'reason' = 'Test client'`,
      ),
    ).toBe(2);
  });

  it('does not bring a store back whose mall another store has now', async () => {
    await runAsOwner(testDb.url, `UPDATE site SET platform_ref = 'mall-1' WHERE id = $1`, [sites[0]]);
    await set(true);
    const other = await t.kernel.execute(createClient, director, { shortCode: 'CLIENTC', name: 'C' }, 'test');
    const place = {
      countryCode: 'PT',
      cityCode: 'OPO',
      cityName: 'Porto',
      name: 'Site 009',
      standard: 'S',
    };
    const { id } = await t.kernel.execute(createSite, director, { clientId: other.id, ...place }, 'test');
    await runAsOwner(testDb.url, `UPDATE site SET platform_ref = 'mall-1' WHERE id = $1`, [id]);
    await expect(set(false)).rejects.toThrow('CLIENTA-PT-LIS-001');
  });
});
