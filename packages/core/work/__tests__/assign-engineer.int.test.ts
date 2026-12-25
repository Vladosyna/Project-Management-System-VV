// work.site.assignEngineer — D-98: the engineer of a store, one or many at once; a leaver's place goes to the successor.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { siteList } from '../../org/index.ts';
import { assignEngineer, flagLeaver, transferOwner } from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const first = aStaffActor({ roles: ['rnd'] });
const second = aStaffActor({ roles: ['rnd'] });
let w: WorkWorld;
const assign = (engineerId: string | null, more = {}, actor = director) =>
  w.t.kernel.execute(assignEngineer, actor, { siteIds: [w.siteId], engineerId, ...more }, 'test');
const engineer = async () => (await w.t.kernel.read(siteList, director, {}))[0]?.engineerId;

beforeAll(async () => {
  w = await openWorkWorld();
  for (const a of [director, first, second]) await w.account(a);
  w.t.grant(director, assignEngineer.permission, siteList.permission);
  w.t.grant(director, flagLeaver.permission, transferOwner.permission);
});
afterAll(async () => {
  await w.close();
});

it('names the engineer, leaves another one alone unless told to replace, and records it', async () => {
  expect(await assign(first.id)).toEqual({ assigned: 1, skipped: 0 });
  expect(await assign(second.id)).toEqual({ assigned: 0, skipped: 1 });
  expect(await engineer()).toBe(first.id);
  await assign(second.id, { replace: true });
  expect(await engineer()).toBe(second.id);
  await assign(null);
  expect(await engineer()).toBeNull();
  expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [assignEngineer.name])).toBe(4);
});

it('refuses other roles, an unknown store and an unknown person', async () => {
  await expect(assign(first.id, {}, first)).rejects.toBeInstanceOf(Forbidden);
  await expect(assign(first.id, { siteIds: [w.siteId, randomUUID()] })).rejects.toBeInstanceOf(NotFound);
  await expect(assign(randomUUID())).rejects.toBeInstanceOf(NotFound);
});

it('somebody who leaves is not named, and their stores go to the successor (D-34 C8)', async () => {
  await assign(first.id);
  const leaver = { userId: first.id, successorId: second.id, leftOn: '2027-01-31', handoverNote: 'Files' };
  await w.t.kernel.execute(flagLeaver, director, leaver, 'test');
  await w.t.kernel.execute(transferOwner, director, { fromUserId: first.id }, 'test');
  expect(await engineer()).toBe(second.id);
  await expect(assign(first.id, { replace: true })).rejects.toBeInstanceOf(RuleViolation);
});
