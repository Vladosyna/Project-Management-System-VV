// lifecycle.installation.agree — R8 (domain/rules.md §8, D-44 (4)): a PM records that the planned installation date is
// agreed with the market (today, from the kernel clock). Without a planned date there is nothing to agree. A new
// planned date clears the agreement. The hourly read flags R8 at D−20 while the date is not agreed. Anonymised data.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  countRows,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { addWorkingDays } from '../../calendar/index.ts';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  systemActor,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { agreeInstallation } from '../commands/agree-installation.ts';
import { planInstallation } from '../commands/plan-installation.ts';
import { readinessGaps } from '../queries/readiness-gaps.ts';

const pm = aStaffActor({ roles: ['pm'] });
const sales = aStaffActor({ roles: ['sales'] });
const system = systemActor('readiness-alerts');
const clock = createFakeClock(new Date('2026-12-07T09:00:00Z')); // a Monday
const d20 = addWorkingDays('2026-12-07', 20, 'GB');
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
let unplanned: string;
const agreedToday = async (id: string) =>
  countRows(testDb.url, `site WHERE id = $1 AND installation_agreed_on = '2026-12-07'`, [id]);
const audited = async () => countRows(testDb.url, 'audit_event WHERE command = $1', [agreeInstallation.name]);
const r8 = async () => (await t.kernel.read(readinessGaps, system, {})).find((s) => s.siteId === siteId)?.r8;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createSite.permission, agreeInstallation.permission);
  t.grant(pm, planInstallation.permission);
  t.grant(system, readinessGaps.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { clientId: a.id, countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { ...place, name: 'Store 1' }, 'test'));
  ({ id: unplanned } = await t.kernel.execute(createSite, pm, { ...place, name: 'Store 2' }, 'test'));
  await runAsOwner(testDb.url, `UPDATE site SET planned_installation_date = $1 WHERE id = $2`, [d20, siteId]);
  await runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'card_complete', '2026-12-01', $4)`,
    [randomUUID(), a.id, siteId, pm.id],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('lifecycle.installation.agree — R8', () => {
  it('at D−20 an unagreed date is flagged; agreeing records today and clears the flag', async () => {
    expect(await r8()).toBe(true);
    expect(await t.kernel.execute(agreeInstallation, pm, { siteId }, 'test')).toEqual({
      agreedOn: '2026-12-07',
      date: d20,
    });
    expect(await agreedToday(siteId)).toBe(1);
    expect(await audited()).toBe(1);
    expect(await r8()).toBe(false);
  });

  it('a new planned date clears the agreement; the same date keeps it', async () => {
    await t.kernel.execute(planInstallation, pm, { siteId, date: d20 }, 'test');
    expect(await agreedToday(siteId)).toBe(1);
    await t.kernel.execute(
      planInstallation,
      pm,
      { siteId, date: addWorkingDays('2026-12-07', 19, 'GB') },
      'test',
    );
    expect(await agreedToday(siteId)).toBe(0);
    expect(await r8()).toBe(true);
  });

  it('refuses a store without a planned date, an unknown store and a role without the permission', async () => {
    await expect(
      t.kernel.execute(agreeInstallation, pm, { siteId: unplanned }, 'test'),
    ).rejects.toBeInstanceOf(RuleViolation);
    await expect(
      t.kernel.execute(agreeInstallation, pm, { siteId: randomUUID() }, 'test'),
    ).rejects.toBeInstanceOf(NotFound);
    await expect(t.kernel.execute(agreeInstallation, sales, { siteId }, 'test')).rejects.toBeInstanceOf(
      Forbidden,
    );
    expect(await audited()).toBe(1);
  });

  it('takes the date the market agreed (e.g. last week) as given, and refuses a date in the future (Vlad, review of PR 225)', async () => {
    await runAsOwner(testDb.url, `UPDATE site SET installation_agreed_on = NULL WHERE id = $1`, [siteId]);
    await expect(
      t.kernel.execute(agreeInstallation, pm, { siteId, agreedOn: '2026-12-08' }, 'test'),
    ).rejects.toBeInstanceOf(RuleViolation);
    expect(
      await t.kernel.execute(agreeInstallation, pm, { siteId, agreedOn: '2026-11-30' }, 'test'),
    ).toMatchObject({ agreedOn: '2026-11-30' });
    expect(
      await countRows(testDb.url, `site WHERE id = $1 AND installation_agreed_on = '2026-11-30'`, [siteId]),
    ).toBe(1);
  });

  it('once agreed, another agreed-on date is refused with what to do; none or the same date keeps the first (Vlad, review of PR 230)', async () => {
    await expect(
      t.kernel.execute(agreeInstallation, pm, { siteId, agreedOn: '2026-11-25' }, 'test'),
    ).rejects.toThrow(/already agreed on 2026-11-30/);
    expect(await t.kernel.execute(agreeInstallation, pm, { siteId }, 'test')).toMatchObject({
      agreedOn: '2026-11-30',
    });
    expect(
      await t.kernel.execute(agreeInstallation, pm, { siteId, agreedOn: '2026-11-30' }, 'test'),
    ).toMatchObject({ agreedOn: '2026-11-30' });
  });
});
