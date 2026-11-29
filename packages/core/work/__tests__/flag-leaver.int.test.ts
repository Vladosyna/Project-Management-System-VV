// work.leaver.flag — D-34 C8: a director flags a staff member as leaving, with the leaving date, the successor and a
// handover note. One active flag per person; the successor may not be the leaver or another leaver; a person only.
// R26 (commercial gaps) then treats a site whose PM is a leaver as a site without an owner. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor, countRows, runAsOwner } from '@ocs/testing';
import { Conflict, Forbidden, NotFound, RuleViolation, systemActor } from '../../kernel/index.ts';
import { gaps as commercialGaps } from '../../commercial/index.ts';
import { flagLeaver } from '../commands/flag-leaver.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const pm = aStaffActor({ roles: ['pm'] });
const leaver = aStaffActor({ roles: ['pm'] });
const successor = aStaffActor({ roles: ['pm'] });
const job = systemActor('commercial-alerts');
let w: WorkWorld;
const flag = (input: Record<string, unknown>, actor = director) =>
  w.t.kernel.execute(flagLeaver, actor, input, 'test');
const r26 = async () =>
  (await w.t.kernel.read(commercialGaps, job, {})).sites.find((s) => s.siteId === w.siteId)?.r26;

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(director, flagLeaver.permission);
  w.t.grant(pm, flagLeaver.permission);
  w.t.grant(job, commercialGaps.permission);
  for (const a of [director, leaver, successor]) await w.account(a);
  await runAsOwner(w.testDb.url, `UPDATE site SET pm_id = $2 WHERE id = $1`, [w.siteId, leaver.id]);
});

afterAll(async () => {
  await w.close();
});

describe('work.leaver.flag — D-34 C8', () => {
  it('flags the leaver with date, successor and note; R26 then sees the site as without an owner', async () => {
    expect(await r26()).toBe(false);
    const note = 'Open stores handed over; see the weekly report.';
    await flag({ userId: leaver.id, leftOn: '2026-12-31', successorId: successor.id, handoverNote: note });
    expect(
      await countRows(
        w.testDb.url,
        'staff_leaver WHERE user_id = $1 AND successor_id = $2 AND withdrawn_at IS NULL',
        [leaver.id, successor.id],
      ),
    ).toBe(1);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [flagLeaver.name])).toBe(1);
    expect(await r26()).toBe(true);
    await expect(flag({ userId: leaver.id, leftOn: '2026-12-31' })).rejects.toBeInstanceOf(Conflict);
  });

  it('refuses the leaver as their own successor, a leaver as successor and an unknown person', async () => {
    await expect(
      flag({ userId: successor.id, leftOn: '2026-12-31', successorId: successor.id }),
    ).rejects.toBeInstanceOf(RuleViolation);
    await expect(
      flag({ userId: successor.id, leftOn: '2026-12-31', successorId: leaver.id }),
    ).rejects.toBeInstanceOf(RuleViolation);
    await expect(flag({ userId: randomUUID(), leftOn: '2026-12-31' })).rejects.toBeInstanceOf(NotFound);
  });

  it('a person only, and a director only', async () => {
    await expect(
      flag({ userId: successor.id, leftOn: '2026-12-31' }, { ...director, via: 'mcp:test-agent' }),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(
      w.t.kernel.execute(
        flagLeaver,
        aStaffActor({ roles: ['pm'] }),
        { userId: successor.id, leftOn: '2026-12-31' },
        'test',
      ),
    ).rejects.toBeInstanceOf(Forbidden);
  });
});
