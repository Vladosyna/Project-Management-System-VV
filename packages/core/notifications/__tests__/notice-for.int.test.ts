// notifications.noticeFor.read — E9 AC1: a work notice only for a linked staff owner of an open action; the system
// (notice worker) only. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { completeAction, createAction } from '../../work/index.ts';
import { linkDingtalk } from '../commands/link-dingtalk.ts';
import { noticeFor } from '../queries/notice-for.ts';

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
const act = async (owner: { userId: string }) =>
  (
    await t.kernel.execute(
      createAction,
      pm,
      { siteId, title: 'Check the switch', owner, due: '2026-12-03', source: { kind: 'manual' } },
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
  t.grant(worker, noticeFor.permission);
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

describe('notifications.noticeFor.read — E9 AC1', () => {
  it('gives the linked owner, the title, due date and project of an open action', async () => {
    const id = await act({ userId: pm.id });
    expect(await t.kernel.read(noticeFor, worker, { actionId: id })).toMatchObject({
      dingtalkUserId: 'staff01',
      kind: 'action',
      title: 'Check the switch',
      due: '2026-12-03',
      siteId,
    });
  });

  it('nothing for an owner without a link, a done action or an unknown one', async () => {
    expect(
      await t.kernel.read(noticeFor, worker, { actionId: await act({ userId: unlinked.id }) }),
    ).toBeNull();
    const done = await act({ userId: pm.id });
    await t.kernel.execute(completeAction, pm, { actionId: done }, 'test');
    expect(await t.kernel.read(noticeFor, worker, { actionId: done })).toBeNull();
    expect(await t.kernel.read(noticeFor, worker, { actionId: randomUUID() })).toBeNull();
  });

  it('only the notice worker reads it', async () => {
    await expect(t.kernel.read(noticeFor, pm, { actionId: randomUUID() })).rejects.toBeInstanceOf(Forbidden);
  });
});
