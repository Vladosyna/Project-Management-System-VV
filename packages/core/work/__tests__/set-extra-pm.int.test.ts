// work.site.setExtraPm — D-89: PMs beside the main one see what the main PM has to do; a leaver's place goes on.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { siteList } from '../../org/index.ts';
import { assignPm, createAction, flagLeaver, openActions, setExtraPm, transferOwner } from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const [main, beside, next] = [1, 2, 3].map(() => aStaffActor({ roles: ['pm'] })) as [
  ReturnType<typeof aStaffActor>,
  ReturnType<typeof aStaffActor>,
  ReturnType<typeof aStaffActor>,
];
let w: WorkWorld;
const set = (userId: string, on: boolean, actor = director, siteIds = [w.siteId]) =>
  w.t.kernel.execute(setExtraPm, actor, { siteIds, userId, on }, 'test');
const pms = async () => {
  const [s] = await w.t.kernel.read(siteList, director, {});
  return { main: s?.pmId, beside: s?.extraPmIds };
};
const assign = (pmId: string) => w.t.kernel.execute(assignPm, director, { siteId: w.siteId, pmId }, 'test');
const task = (userId: string, title: string) =>
  w.t.kernel.execute(
    createAction,
    director,
    { siteId: w.siteId, title, owner: { userId }, due: '2026-12-30', source: { kind: 'manual' } },
    'test',
  );
const mine = async (actor: typeof main) =>
  (await w.t.kernel.read(openActions, actor, { mine: true })).map((a) => a.title);

beforeAll(async () => {
  w = await openWorkWorld();
  for (const a of [director, main, beside, next]) {
    await w.account(a);
    w.t.grant(a, openActions.permission);
  }
  w.t.grant(director, setExtraPm.permission, assignPm.permission, siteList.permission);
  w.t.grant(director, createAction.permission, flagLeaver.permission, transferOwner.permission);
  await assign(main.id);
});
afterAll(async () => {
  await w.close();
});

it('adds a PM once, keeps the main one, and records it', async () => {
  expect(await set(beside.id, true)).toEqual({ changed: 1, skipped: 0 });
  expect(await set(beside.id, true)).toEqual({ changed: 0, skipped: 1 });
  expect(await set(main.id, true)).toEqual({ changed: 0, skipped: 1 });
  expect(await pms()).toEqual({ main: main.id, beside: [beside.id] });
  expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [setExtraPm.name])).toBe(3);
});

it('refuses other roles, an unknown store and an unknown person', async () => {
  await expect(set(next.id, true, main)).rejects.toBeInstanceOf(Forbidden);
  await expect(set(next.id, true, director, [w.siteId, randomUUID()])).rejects.toBeInstanceOf(NotFound);
  await expect(set(randomUUID(), true)).rejects.toBeInstanceOf(NotFound);
  expect((await pms()).beside).toEqual([beside.id]);
});

it("the main PM's work in the store is on the list of the PM beside, other people's is not", async () => {
  await task(main.id, 'Confirm the date');
  await task(next.id, 'Something else');
  await task(beside.id, 'My own');
  expect(await mine(beside)).toEqual(['Confirm the date', 'My own']);
  expect(await mine(main)).toEqual(['Confirm the date']);
});

it('a PM beside who becomes the main one is no longer beside', async () => {
  await assign(beside.id);
  expect(await pms()).toEqual({ main: beside.id, beside: [] });
  await assign(main.id);
  await set(beside.id, true);
});

it('when a PM beside leaves, the successor takes the place; a leaver cannot be added', async () => {
  const leaver = { userId: beside.id, leftOn: '2026-12-31', successorId: next.id };
  await w.t.kernel.execute(flagLeaver, director, leaver, 'test');
  await w.t.kernel.execute(transferOwner, director, { fromUserId: beside.id }, 'test');
  expect(await pms()).toEqual({ main: main.id, beside: [next.id] });
  await expect(set(beside.id, true)).rejects.toBeInstanceOf(RuleViolation);
  // Taking somebody off is always possible.
  expect(await set(next.id, false)).toEqual({ changed: 1, skipped: 0 });
});
