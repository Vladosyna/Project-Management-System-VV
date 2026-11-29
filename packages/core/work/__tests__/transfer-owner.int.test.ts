// work.owner.transfer — D-34 C8: one audited step moves everything a flagged leaver owns to the successor: their open
// actions (open or in progress) and the active sites where they are the PM. Done, cancelled and archived items stay as
// they were. Only for a flagged leaver, never to a leaver; a person only. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor, countRows, runAsOwner } from '@ocs/testing';
import { Forbidden, RuleViolation } from '../../kernel/index.ts';
import { flagLeaver } from '../commands/flag-leaver.ts';
import { transferOwner } from '../commands/transfer-owner.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const leaver = aStaffActor({ roles: ['pm'] });
const successor = aStaffActor({ roles: ['pm'] });
const stayer = aStaffActor({ roles: ['pm'] });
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

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(director, flagLeaver.permission, transferOwner.permission);
  for (const a of [director, leaver, successor, stayer]) await w.account(a);
  await runAsOwner(w.testDb.url, `UPDATE site SET pm_id = $2 WHERE id = $1`, [w.siteId, leaver.id]);
  for (const status of ['open', 'in_progress', 'done', 'cancelled']) await addAction(leaver.id, status);
  await addAction(stayer.id, 'open');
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

  it('moves the open actions and the PM sites to the successor in one audit event; closed items stay', async () => {
    expect(await transfer({ fromUserId: leaver.id })).toEqual({
      toUserId: successor.id,
      actions: 2,
      sites: 1,
    });
    expect(await owned('action', 'owner_id', successor.id, `AND status IN ('open', 'in_progress')`)).toBe(2);
    expect(await owned('action', 'owner_id', leaver.id, `AND status IN ('done', 'cancelled')`)).toBe(2);
    expect(await owned('action', 'owner_id', stayer.id)).toBe(1);
    expect(await owned('site', 'pm_id', successor.id)).toBe(1);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [transferOwner.name])).toBe(1);
  });

  it('a person only', async () => {
    await expect(
      transfer({ fromUserId: leaver.id }, { ...director, via: 'mcp:test-agent' }),
    ).rejects.toBeInstanceOf(Forbidden);
  });
});
