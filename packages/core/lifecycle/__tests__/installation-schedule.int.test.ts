import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Conflict, Forbidden, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { saveInstallationSchedule } from '../commands/save-installation-schedule.ts';
import { installationSchedules } from '../queries/installation-schedules.ts';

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
    installationSchedules.permission,
    saveInstallationSchedule.permission,
  );
});

afterAll(async () => {
  await t.close();
  await db.drop();
});

it('persists and updates an existing site schedule, with the lifecycle gate for confirmation', async () => {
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
  const { revision } = await t.kernel.execute(saveInstallationSchedule, pm, draft, 'test');
  expect(await t.kernel.read(installationSchedules, pm, {})).toMatchObject([{ ...draft, revision }]);
  await expect(t.kernel.execute(saveInstallationSchedule, pm, draft, 'test')).rejects.toBeInstanceOf(
    Conflict,
  );
  const confirmation = { ...draft, revision, status: 'confirmed' as const, source: 'Market A confirmation' };
  await expect(t.kernel.execute(saveInstallationSchedule, pm, confirmation, 'test')).rejects.toBeInstanceOf(
    RuleViolation,
  );
  await runAsOwner(
    db.url,
    "INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'card_complete', '2026-12-01', $4)",
    [randomUUID(), clientId, siteId, pm.id],
  );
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
      nextStep: 'Access pending',
    },
    'test',
  );
  expect(await t.kernel.read(installationSchedules, pm, {})).toMatchObject([
    { status: 'blocked', date: draft.date },
  ]);
});
