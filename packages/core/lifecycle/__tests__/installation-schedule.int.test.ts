import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Conflict, Forbidden, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { planInstallation } from '../commands/plan-installation.ts';
import { saveInstallationSchedule } from '../commands/save-installation-schedule.ts';
import { installationSchedules } from '../queries/installation-schedules.ts';
import { siteLifecycle } from '../queries/site-lifecycle.ts';

const pm = aStaffActor({ roles: ['pm'] });
const sales = aStaffActor({ roles: ['sales'] });
let db: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  db = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(db.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    planInstallation.permission,
    installationSchedules.permission,
    saveInstallationSchedule.permission,
  );
});

afterAll(async () => {
  await t.close();
  await db.drop();
});

it('keeps a date planned in Lifecycle when the PM edits a tentative schedule', async () => {
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const { id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    {
      clientId,
      countryCode: 'GB',
      cityCode: 'LON',
      cityName: 'London',
      name: 'Store A',
      standard: 'S',
    },
    'test',
  );
  const draft = {
    siteId,
    revision: null,
    status: 'tentative' as const,
    date: '2027-01-12',
    localTime: '09:00',
    owner: 'Person A',
    installer: 'Partner A',
    nextStep: null,
    source: null,
  };
  await expect(t.kernel.execute(saveInstallationSchedule, sales, draft, 'test')).rejects.toBeInstanceOf(
    Forbidden,
  );
  await expect(t.kernel.execute(saveInstallationSchedule, pm, draft, 'test')).rejects.toBeInstanceOf(
    RuleViolation,
  );
  await runAsOwner(
    db.url,
    "INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'card_complete', '2026-12-01', $4)",
    [randomUUID(), clientId, siteId, pm.id],
  );
  await t.kernel.execute(planInstallation, pm, { siteId, date: draft.date }, 'test');
  const [planned] = await t.kernel.read(installationSchedules, pm, {});
  expect(planned).toMatchObject({ status: 'tentative', date: draft.date });
  if (!planned) throw new Error('Expected the Lifecycle date in the schedule');
  const { revision } = await t.kernel.execute(
    saveInstallationSchedule,
    pm,
    { ...planned, owner: 'Person B' },
    'test',
  );
  expect(await t.kernel.read(siteLifecycle, pm, { siteId })).toMatchObject({
    plannedInstallationDate: draft.date,
    installationAgreedOn: null,
  });
  expect(await t.kernel.read(installationSchedules, pm, {})).toMatchObject([
    { status: 'tentative', date: draft.date, owner: 'Person B', revision },
  ]);
  await expect(t.kernel.execute(saveInstallationSchedule, pm, draft, 'test')).rejects.toBeInstanceOf(
    Conflict,
  );
  const confirmation = { ...draft, revision, status: 'confirmed' as const, source: 'Market A confirmation' };
  const confirmed = await t.kernel.execute(saveInstallationSchedule, pm, confirmation, 'test');
  expect(await t.kernel.read(installationSchedules, pm, {})).toMatchObject([
    { ...confirmation, revision: confirmed.revision },
  ]);
  await t.kernel.execute(
    saveInstallationSchedule,
    pm,
    {
      ...draft,
      revision: confirmed.revision,
      status: 'blocked',
      date: null,
      localTime: null,
      nextStep: 'Access pending',
    },
    'test',
  );
  expect(await t.kernel.read(installationSchedules, pm, {})).toMatchObject([
    { status: 'blocked', date: draft.date },
  ]);
  expect(await t.kernel.read(siteLifecycle, pm, { siteId })).toMatchObject({
    plannedInstallationDate: null,
    installationAgreedOn: null,
  });
  // Installed on another day than planned, or never planned at all: the real day comes with the row (audit, 26 Dec).
  await runAsOwner(
    db.url,
    "INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2026-12-03', $4)",
    [randomUUID(), clientId, siteId, pm.id],
  );
  const store = { clientId, countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S' as const };
  const { id: other } = await t.kernel.execute(createSite, pm, { ...store, name: 'Store B' }, 'test');
  await t.kernel.execute(createSite, pm, { ...store, name: 'Store C' }, 'test');
  await runAsOwner(
    db.url,
    "INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2026-12-04', $4)",
    [randomUUID(), clientId, other, pm.id],
  );
  expect(await t.kernel.read(installationSchedules, pm, {})).toMatchObject([
    { siteId, date: draft.date, installedOn: '2026-12-03' },
    { siteId: other, date: null, installedOn: '2026-12-04' },
  ]);
});
