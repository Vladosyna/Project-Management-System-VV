// notifications.dueToday.read — E9 AC1 (ETA due): open actions due on a day, grouped by linked staff owner; the system
// (notice worker) only. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { completeAction, createAction } from '../../work/index.ts';
import { linkDingtalk } from '../commands/link-dingtalk.ts';
import { dueToday } from '../queries/due-today.ts';

const pm = aStaffActor({ roles: ['pm'] });
const unlinked = aStaffActor({ roles: ['pm'] });
const admin = aStaffActor({ roles: ['admin'] });
const worker = systemActor('notices');
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const account = (a: Actor) =>
  runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
    [a.id, `${a.id}@example.com`],
  );
const act = async (owner: { userId: string }, title: string, due = '2026-12-03') =>
  (
    await t.kernel.execute(
      createAction,
      pm,
      { siteId, title, owner, due, source: { kind: 'manual' } },
      'test',
    )
  ).id;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission, createSite.permission);
  const owner = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 001', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, admin, { clientId: owner.id, ...place }, 'test'));
  await account(pm);
  await account(unlinked);
  t.grant(pm, createAction.permission, completeAction.permission);
  t.grant(admin, linkDingtalk.permission);
  t.grant(worker, dueToday.permission);
  await t.kernel.execute(
    linkDingtalk,
    admin,
    { action: 'link', userId: pm.id, dingtalkUserId: 'staff01' },
    'test',
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('notifications.dueToday.read — E9 AC1 (ETA due)', () => {
  it('groups the open actions due that day by linked owner, oldest first', async () => {
    const first = await act({ userId: pm.id }, 'Check the switch');
    const second = await act({ userId: pm.id }, 'Mount camera 2');
    await act({ userId: pm.id }, 'Next week', '2026-12-10');
    await act({ userId: unlinked.id }, 'No link');
    const done = await act({ userId: pm.id }, 'Already done');
    await t.kernel.execute(completeAction, pm, { actionId: done }, 'test');
    const digest = await t.kernel.read(dueToday, worker, { day: '2026-12-03' });
    expect(digest).toEqual([
      {
        dingtalkUserId: 'staff01',
        items: [
          { actionId: first, title: 'Check the switch', projectId: 'CLIENTA-ES-MAD-001' },
          { actionId: second, title: 'Mount camera 2', projectId: 'CLIENTA-ES-MAD-001' },
        ],
      },
    ]);
  });

  it('an empty day gives an empty digest', async () => {
    expect(await t.kernel.read(dueToday, worker, { day: '2026-12-25' })).toEqual([]);
  });

  it('only the notice worker reads it', async () => {
    await expect(t.kernel.read(dueToday, pm, { day: '2026-12-03' })).rejects.toBeInstanceOf(Forbidden);
  });
});
