// R57 (SOP-DEL-03 §3): the letter a PM sends to the store before the installation.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { createTemplate, marketInputV2, openRequest, saveAnswers } from '../../forms/index.ts';
import { Forbidden, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { visitNotice } from '../queries/visit-notice.ts';

const pm = aStaffActor({ roles: ['pm'] });
const sales = aStaffActor({ roles: ['sales'] });
let db: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  db = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(db.url);
  for (const use of [createClient, createSite, createTemplate, openRequest, saveAnswers, visitNotice])
    t.grant(pm, use.permission);
});

afterAll(async () => {
  await t.close();
  await db.drop();
});

it('says when and where, leaves the people to the PM and names no installer', async () => {
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { clientId, countryCode: 'GB', cityCode: 'LON', cityName: 'London' };
  const { id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    { ...place, name: 'Store A', standard: 'S' as const },
    'test',
  );
  const read = () => t.kernel.read(visitNotice, pm, { siteId });
  await expect(read()).rejects.toBeInstanceOf(RuleViolation);

  await runAsOwner(db.url, `UPDATE site SET planned_installation_date = '2027-02-10' WHERE id = $1`, [
    siteId,
  ]);
  const schedule = `INSERT INTO installation_schedule (site_id, client_id, revision, status, date, local_time, installer)
    VALUES ($1, $2, $3, 'confirmed', '2027-02-10', '07:30', 'Partner A')`;
  await runAsOwner(db.url, schedule, [siteId, clientId, randomUUID()]);
  expect((await read()).text).toContain('Where: Store A, London\n');

  const { id: templateId } = await t.kernel.execute(createTemplate, pm, marketInputV2, 'test');
  const { id: requestId } = await t.kernel.execute(openRequest, pm, { siteId, templateId }, 'test');
  await t.kernel.execute(
    saveAnswers,
    pm,
    { requestId, answers: [{ field: 'street', value: '1 Example Street' }] },
    'test',
  );
  const letter = await read();
  expect(letter.subject).toBe('Installation visit on Wednesday, 10 February 2027: Store A');
  expect(letter.text).toContain('When: Wednesday, 10 February 2027, from 07:30 local time\n');
  expect(letter.text).toContain('Where: Store A, 1 Example Street, London\n');
  expect(letter.text).toContain('Who: [first and last name');
  expect(JSON.stringify(letter)).not.toContain('Partner');
  await expect(t.kernel.read(visitNotice, sales, { siteId })).rejects.toBeInstanceOf(Forbidden);

  // Another planned day: the hour belonged to the old one.
  await runAsOwner(db.url, `UPDATE site SET planned_installation_date = '2027-02-11' WHERE id = $1`, [
    siteId,
  ]);
  expect((await read()).text).toContain('When: Thursday, 11 February 2027\n');

  const step = `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2027-02-11', $4)`;
  await runAsOwner(db.url, step, [randomUUID(), clientId, siteId, pm.id]);
  await expect(read()).rejects.toBeInstanceOf(RuleViolation);
});
