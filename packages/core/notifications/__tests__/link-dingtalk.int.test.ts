// notifications.dingtalk.link — E9 AC1: staff only; one live link per DingTalk account; re-link replaces, unlink ends
// (never deleted); audited. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { linkDingtalk } from '../commands/link-dingtalk.ts';
import { dingtalkLinks } from '../queries/dingtalk-links.ts';

const admin = aStaffActor({ roles: ['admin'] });
const other = aStaffActor();
const [staff1, staff2, clientUser] = [randomUUID(), randomUUID(), randomUUID()];
const audited = async () => countRows(testDb.url, 'audit_event WHERE command = $1', [linkDingtalk.name]);
let testDb: TestDatabase;
let t: TestKernel;
const run = (input: unknown, actor = admin) => t.kernel.execute(linkDingtalk, actor, input, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, linkDingtalk.permission, dingtalkLinks.permission);
  for (const [id, n, kind] of [
    [staff1, 1, 'staff'],
    [staff2, 2, 'staff'],
    [clientUser, 3, 'client'],
  ] as const)
    await runAsOwner(testDb.url, `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, $2, $3, $4)`, [
      id,
      `Person 0${String(n)}`,
      `person0${String(n)}@example.test`,
      kind,
    ]);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('notifications.dingtalk.link — E9 AC1', () => {
  it('refuses an actor without the permission and bad input, recording nothing', async () => {
    await expect(
      run({ action: 'link', userId: staff1, dingtalkUserId: 'staff01' }, other),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(run({ action: 'link', userId: staff1, dingtalkUserId: 'a b' })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await expect(run({ action: 'link', userId: staff1 })).rejects.toBeInstanceOf(ValidationFailed);
    expect(await audited()).toBe(0);
  });

  it('links staff only; unknown users are not found', async () => {
    await expect(run({ action: 'link', userId: clientUser, dingtalkUserId: 'c01' })).rejects.toBeInstanceOf(
      RuleViolation,
    );
    await expect(run({ action: 'link', userId: randomUUID(), dingtalkUserId: 'x01' })).rejects.toBeInstanceOf(
      NotFound,
    );
    await run({ action: 'link', userId: staff1, dingtalkUserId: 'staff01', unionId: 'union01' });
    const links = await t.kernel.read(dingtalkLinks, admin, {});
    expect(links.map((l) => [l.name, l.dingtalkUserId])).toEqual([
      ['Person 01', 'staff01'],
      ['Person 02', null],
    ]);
    expect(await audited()).toBe(1);
  });

  it('one live link per DingTalk account; re-link replaces; unlink ends and frees the account', async () => {
    await expect(run({ action: 'link', userId: staff2, dingtalkUserId: 'staff01' })).rejects.toBeInstanceOf(
      Conflict,
    );
    await run({ action: 'link', userId: staff1, dingtalkUserId: 'staff01b' });
    await run({ action: 'unlink', userId: staff1 });
    await expect(run({ action: 'unlink', userId: staff1 })).rejects.toBeInstanceOf(NotFound);
    await run({ action: 'link', userId: staff2, dingtalkUserId: 'staff01b' });
    expect(await countRows(testDb.url, 'staff_dingtalk')).toBe(2);
    const links = await t.kernel.read(dingtalkLinks, admin, {});
    expect(links.map((l) => l.dingtalkUserId)).toEqual([null, 'staff01b']);
  });
});
