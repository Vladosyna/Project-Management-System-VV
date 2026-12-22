// work.site.assignPm — Vlad (22 Dec): the director names a store's PM; only active staff who stay; audited.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { assignPm } from '../commands/assign-pm.ts';
import { assignPmBulk } from '../commands/assign-pm-bulk.ts';
import { flagLeaver } from '../commands/flag-leaver.ts';
import { createSite } from '../../org/index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const pm = aStaffActor({ roles: ['pm'] });
const archived = aStaffActor({ roles: ['pm'] });
const leaver = aStaffActor({ roles: ['pm'] });
let w: WorkWorld;
const assign = (pmId: string | null, actor = director, siteId = w.siteId) =>
  w.t.kernel.execute(assignPm, actor, { siteId, pmId }, 'test');
const isPm = (id: string) => countRows(w.testDb.url, 'site WHERE id = $1 AND pm_id = $2', [w.siteId, id]);

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(
    director,
    assignPm.permission,
    assignPmBulk.permission,
    createSite.permission,
    flagLeaver.permission,
  );
  for (const a of [director, pm, leaver]) await w.account(a);
  await w.account(archived, true);
});
afterAll(async () => {
  await w.close();
});

describe('work.site.assignPm', () => {
  it('sets and clears the PM, with an audit event each time', async () => {
    await assign(pm.id);
    expect(await isPm(pm.id)).toBe(1);
    await assign(null);
    expect(await isPm(pm.id)).toBe(0);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [assignPm.name])).toBe(2);
  });

  it('refuses a role without the grant', async () => {
    await expect(assign(pm.id, pm)).rejects.toBeInstanceOf(Forbidden);
  });

  it('refuses an unknown store, an unknown person and an archived account', async () => {
    await expect(assign(pm.id, director, randomUUID())).rejects.toBeInstanceOf(NotFound);
    await expect(assign(randomUUID())).rejects.toBeInstanceOf(NotFound);
    await expect(assign(archived.id)).rejects.toBeInstanceOf(NotFound);
  });

  it('refuses a person flagged as leaving (D-34 C8)', async () => {
    await w.t.kernel.execute(flagLeaver, director, { userId: leaver.id, leftOn: '2026-12-31' }, 'test');
    await expect(assign(leaver.id)).rejects.toBeInstanceOf(RuleViolation);
  });
});

describe('work.site.assignPmBulk', () => {
  const bulk = (siteIds: string[], pmId: string, replace = false, actor = director) =>
    w.t.kernel.execute(assignPmBulk, actor, { siteIds, pmId, replace }, 'test');

  it('fills stores without a PM, keeps the others unless told to replace, in one audit event', async () => {
    const place = {
      countryCode: 'ES',
      cityCode: 'BCN',
      cityName: 'Barcelona',
      name: 'Site 002',
      standard: 'S',
    };
    const { id: second } = await w.t.kernel.execute(
      createSite,
      director,
      { clientId: w.clientId, ...place },
      'test',
    );
    await assign(director.id);
    const both = [w.siteId, second];
    expect(await bulk(both, pm.id)).toEqual({ assigned: 1, skipped: 1 });
    expect(await isPm(director.id)).toBe(1);
    expect(await bulk(both, pm.id, true)).toEqual({ assigned: 1, skipped: 1 });
    expect(await countRows(w.testDb.url, 'site WHERE pm_id = $1', [pm.id])).toBe(2);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [assignPmBulk.name])).toBe(2);
  });

  it('changes nothing when one store is unknown, and refuses other roles and people who may not be PM', async () => {
    await assign(null);
    await expect(bulk([w.siteId, randomUUID()], pm.id)).rejects.toBeInstanceOf(NotFound);
    await expect(bulk([w.siteId], archived.id)).rejects.toBeInstanceOf(NotFound);
    await expect(bulk([w.siteId], leaver.id)).rejects.toBeInstanceOf(RuleViolation);
    await expect(bulk([w.siteId], pm.id, false, pm)).rejects.toBeInstanceOf(Forbidden);
    expect(await countRows(w.testDb.url, 'site WHERE id = $1 AND pm_id IS NULL', [w.siteId])).toBe(1);
  });
});
