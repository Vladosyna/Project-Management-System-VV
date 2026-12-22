// work.owner.transfer — D-34 C8: one audited step moves everything a flagged leaver owns to the successor: their open
// actions (open or in progress), the active sites where they are the PM, their cases that are not closed and their
// work items not done or rejected (E13 AC3, review of #226). Done, cancelled, closed and archived items stay as they were. Only for a flagged leaver, never to a leaver; a person only. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor, countRows, runAsOwner } from '@ocs/testing';
import { Forbidden, RuleViolation, systemActor } from '../../kernel/index.ts';
import { flagLeaver } from '../commands/flag-leaver.ts';
import { transferOwner } from '../commands/transfer-owner.ts';
import { leaverItems } from '../queries/leaver-items.ts';
import { withdrawLeaver } from '../commands/withdraw-leaver.ts';
import { leavers } from '../queries/leavers.ts';
import { raiseAlert } from '../commands/raise-alert.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const leaver = aStaffActor({ roles: ['pm'] });
const successor = aStaffActor({ roles: ['pm'] });
const stayer = aStaffActor({ roles: ['pm'] });
const system = systemActor('leaver-alerts');
let w: WorkWorld;
const transfer = (input: Record<string, unknown>, actor = director) =>
  w.t.kernel.execute(transferOwner, actor, input, 'test');
const owned = (table: string, column: string, who: string, more = '') =>
  countRows(w.testDb.url, `${table} WHERE ${column} = $1 ${more}`, [who]);
const addAction = (owner: string, status: string) =>
  runAsOwner(
    w.testDb.url,
    `INSERT INTO action (id, client_id, site_id, title, owner_id, due, status, source_kind, created_by, done_at) VALUES ($1, $2, $3, 'Chase the PO', $4, '2026-12-20', $5, 'manual', $4, CASE WHEN $5 = 'done' THEN now() END)`,
    [randomUUID(), w.clientId, w.siteId, owner, status],
  );
/** A case (and, with `item`, one work item on it) owned by `owner`; status as given. */
const addCase = async (owner: string, status: string, item?: string, archived = false) => {
  const id = randomUUID();
  await runAsOwner(
    w.testDb.url,
    `INSERT INTO support_case (id, client_id, site_id, type, priority, owner_id, status, title, source_kind, created_by, archived_at)
     VALUES ($1, $2, $3, 'network', 'P1', $4, $5, 'Sensors offline', 'manual', $4, CASE WHEN $6 THEN now() END)`,
    [id, w.clientId, w.siteId, owner, status, archived],
  );
  if (item)
    await runAsOwner(
      w.testDb.url,
      `INSERT INTO work_item (id, client_id, case_id, team, title, owner_id, status, created_by) VALUES ($1, $2, $3, 'FW', 'Check firmware', $4, $5, $4)`,
      [randomUUID(), w.clientId, id, owner, item],
    );
};

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(
    director,
    flagLeaver.permission,
    transferOwner.permission,
    leavers.permission,
    withdrawLeaver.permission,
  );
  w.t.grant(system, leaverItems.permission, raiseAlert.permission);
  for (const a of [director, leaver, successor, stayer]) await w.account(a);
  await runAsOwner(w.testDb.url, `UPDATE site SET pm_id = $2 WHERE id = $1`, [w.siteId, leaver.id]);
  for (const status of ['open', 'in_progress', 'done', 'cancelled']) await addAction(leaver.id, status);
  await addAction(stayer.id, 'open');
  await addCase(leaver.id, 'in_progress', 'open');
  await addCase(leaver.id, 'resolved', 'done');
  await addCase(leaver.id, 'new', undefined, true);
  await w.t.kernel.execute(
    flagLeaver,
    director,
    { userId: leaver.id, leftOn: '2026-12-31', successorId: successor.id, handoverNote: 'Handover done.' },
    'test',
  );
});

afterAll(async () => {
  await w.close();
});

describe('work.owner.transfer — D-34 C8', () => {
  it('refuses a person who is not flagged as leaving, and a leaver as the new owner', async () => {
    await expect(transfer({ fromUserId: stayer.id })).rejects.toBeInstanceOf(RuleViolation);
    await expect(transfer({ fromUserId: stayer.id, toUserId: leaver.id })).rejects.toBeInstanceOf(
      RuleViolation,
    );
  });

  it('R33: what the leaver still owns, per store, for each director; over once it is moved', async () => {
    await runAsOwner(
      w.testDb.url,
      `INSERT INTO auth.user_role (id, user_id, role, granted_by) VALUES ($1, $2, 'director', $2)`,
      [randomUUID(), director.id],
    );
    const { due, over } = await w.t.kernel.read(leaverItems, system, {});
    expect(due).toMatchObject([
      { siteId: w.siteId, ownerId: director.id, leaverId: leaver.id, actions: 2, cases: 2, workItems: 1 },
    ]);
    expect(over).toEqual([]);
    const alerts = due.map((d) => ({
      siteId: d.siteId,
      ref: d.ref,
      ownerId: d.ownerId,
      level: 'P1',
      title: 'R33',
    }));
    await w.t.kernel.execute(raiseAlert, system, { alerts }, 'system');
  });

  it('moves the open actions and the PM sites to the successor in one audit event; closed items stay', async () => {
    const owns = async () =>
      (await w.t.kernel.read(leavers, director, {})).map((l) => [l.userId, l.successorId, l.owns]);
    expect(await owns()).toEqual([
      [leaver.id, successor.id, { actions: 2, sites: 1, cases: 2, workItems: 1 }],
    ]);
    expect(await transfer({ fromUserId: leaver.id })).toEqual({
      toUserId: successor.id,
      actions: 2,
      sites: 1,
      cases: 2,
      workItems: 1,
    });
    expect(await owns()).toEqual([
      [leaver.id, successor.id, { actions: 0, sites: 0, cases: 0, workItems: 0 }],
    ]);
    expect(await owned('support_case', 'owner_id', successor.id)).toBe(2);
    expect(await owned('support_case', 'owner_id', leaver.id, 'AND archived_at IS NOT NULL')).toBe(1);
    expect(await owned('work_item', 'owner_id', successor.id, `AND status = 'open'`)).toBe(1);
    expect(await owned('work_item', 'owner_id', leaver.id, `AND status = 'done'`)).toBe(1);
    expect(await owned('action', 'owner_id', successor.id, `AND status IN ('open', 'in_progress')`)).toBe(2);
    expect(await owned('action', 'owner_id', leaver.id, `AND status IN ('done', 'cancelled')`)).toBe(2);
    expect(await owned('action', 'owner_id', stayer.id)).toBe(1);
    expect(await owned('site', 'pm_id', successor.id)).toBe(1);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [transferOwner.name])).toBe(1);
  });

  it('R33: after the transfer nothing is due and the alert is over', async () => {
    expect(await w.t.kernel.read(leaverItems, system, {})).toMatchObject({
      due: [],
      over: [`R33:${leaver.id}:${w.siteId}:${director.id}`],
    });
    await expect(w.t.kernel.read(leaverItems, director, {})).rejects.toBeInstanceOf(Forbidden);
  });

  it('a flag is withdrawn, not deleted, and can be set again; a person only', async () => {
    const withdraw = (actor = director) =>
      w.t.kernel.execute(withdrawLeaver, actor, { userId: leaver.id }, 'test');
    await expect(withdraw({ ...director, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
    await withdraw();
    expect(await w.t.kernel.read(leavers, director, {})).toEqual([]);
    expect(await countRows(w.testDb.url, 'staff_leaver WHERE user_id = $1', [leaver.id])).toBe(1);
    await w.t.kernel.execute(
      flagLeaver,
      director,
      { userId: leaver.id, leftOn: '2027-01-31', successorId: stayer.id },
      'test',
    );
    expect(await w.t.kernel.read(leavers, director, {})).toMatchObject([
      { leftOn: '2027-01-31', successorId: stayer.id, handoverNote: null },
    ]);
  });

  it('a person only', async () => {
    await expect(
      transfer({ fromUserId: leaver.id }, { ...director, via: 'mcp:test-agent' }),
    ).rejects.toBeInstanceOf(Forbidden);
  });
});
