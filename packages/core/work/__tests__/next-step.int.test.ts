// work.action.setNextStep — D-69 (2): one chosen action per store; it can be chosen when it is created or later.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { Conflict, Forbidden, NotFound } from '../../kernel/index.ts';
import { completeAction } from '../commands/complete-action.ts';
import { createAction } from '../commands/create-action.ts';
import { setNextStep } from '../commands/set-next-step.ts';
import { openActions } from '../queries/open-actions.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
let w: WorkWorld;
const create = (title: string, nextStep?: boolean) =>
  w.t.kernel.execute(
    createAction,
    pm,
    {
      siteId: w.siteId,
      title,
      owner: { name: 'Client IT' },
      due: '2027-01-15',
      source: { kind: 'manual' },
      ...(nextStep ? { nextStep } : {}),
    },
    'test',
  );
const choose = (actionId: string, actor = pm) => w.t.kernel.execute(setNextStep, actor, { actionId }, 'test');
const chosen = async () =>
  (await w.t.kernel.read(openActions, pm, { siteId: w.siteId })).filter((a) => a.nextStep).map((a) => a.id);

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(
    pm,
    createAction.permission,
    setNextStep.permission,
    completeAction.permission,
    openActions.permission,
  );
});
afterAll(async () => {
  await w.close();
});

describe('work.action.setNextStep', () => {
  it('keeps one next step per store, whether chosen at creation or later', async () => {
    const first = await create('Order the ladder', true);
    expect(await chosen()).toEqual([first.id]);
    const second = await create('Confirm the switch port');
    expect(await chosen()).toEqual([first.id]);
    await choose(second.id);
    expect(await chosen()).toEqual([second.id]);
    const third = await create('Book the crew', true);
    expect(await chosen()).toEqual([third.id]);
    expect(
      await countRows(
        w.testDb.url,
        `audit_event WHERE command = 'work.action.setNextStep' AND after->>'nextStep' = $1`,
        [second.id],
      ),
    ).toBe(1);
    await expect(choose(third.id)).rejects.toBeInstanceOf(Conflict);
  });

  it('refuses a done or unknown action and an actor without the permission', async () => {
    const done = await create('Send the layout', true);
    await w.t.kernel.execute(completeAction, pm, { actionId: done.id }, 'test');
    expect(await chosen()).toEqual([]);
    await expect(choose(done.id)).rejects.toBeInstanceOf(Conflict);
    await expect(choose(randomUUID())).rejects.toBeInstanceOf(NotFound);
    const sales = aStaffActor({ roles: ['sales'] });
    w.t.grant(sales, createAction.permission);
    const input = { siteId: w.siteId, title: 'Call', owner: { name: 'Client IT' }, due: '2027-01-15' };
    await expect(
      w.t.kernel.execute(
        createAction,
        sales,
        { ...input, source: { kind: 'manual' }, nextStep: true },
        'test',
      ),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(choose(done.id, aStaffActor())).rejects.toBeInstanceOf(Forbidden);
  });
});
