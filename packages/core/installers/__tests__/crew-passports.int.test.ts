// D-101: the passport numbers of a crew go a week after the visit; its people stay.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { recordCrew } from '../commands/crew.ts';
import { erasePassports } from '../commands/erase-passports.ts';
import { siteCrews } from '../queries/crews.ts';

const pm = aStaffActor({ roles: ['pm'] });
const system = systemActor('crew-passports');
let now = new Date('2027-02-01T09:00:00Z');
let db: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  db = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(db.url, { clock: () => now });
  for (const use of [createClient, createSite, recordCrew, siteCrews]) t.grant(pm, use.permission);
  t.grant(system, erasePassports.permission);
});

afterAll(async () => {
  await t.close();
  await db.drop();
});

it('erases the number a week after the visit, follows a moved day, and is the system’s alone', async () => {
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { clientId, countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Store A' };
  const { id: siteId } = await t.kernel.execute(createSite, pm, { ...place, standard: 'S' as const }, 'test');
  const [company, jobId] = [randomUUID(), randomUUID()];
  await runAsOwner(
    db.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Installer Company 01', 'GB')`,
    [company],
  );
  await runAsOwner(
    db.url,
    `INSERT INTO installer_job (id, client_id, site_id, partner_id, scope, sensor_count, status, created_by)
     VALUES ($1, $2, $3, $4, 'full', 1, 'approved', $5)`,
    [jobId, clientId, siteId, company, pm.id],
  );
  const one = { firstName: 'Crew', lastName: 'One', phone: '+44 7000 000001', vehicle: null };
  const two = { ...one, lastName: 'Two', passport: null };
  await t.kernel.execute(
    recordCrew,
    pm,
    { jobId, members: [{ ...one, passport: 'TEST 0001' }, two] },
    'test',
  );
  const members = async () => (await t.kernel.read(siteCrews, pm, { siteId })).crews[0]?.members;
  const erase = async (on: string) => {
    now = new Date(`${on}T09:00:00Z`);
    return (await t.kernel.execute(erasePassports, system, {}, 'system')).lists;
  };
  const visit = (on: string) =>
    runAsOwner(db.url, `UPDATE installer_job SET scheduled_on = $1 WHERE id = $2`, [on, jobId]);

  await visit('2027-02-10');
  expect(await erase('2027-02-17')).toBe(0);
  await visit('2027-02-12');
  expect(await erase('2027-02-18')).toBe(0);
  expect(await members()).toMatchObject([{ passport: 'TEST 0001' }, two]);
  expect(await erase('2027-02-20')).toBe(1);
  expect(await members()).toEqual([one, { ...one, lastName: 'Two' }]);
  expect(await erase('2027-02-21')).toBe(0);
  await expect(t.kernel.execute(erasePassports, pm, {}, 'test')).rejects.toBeInstanceOf(Forbidden);
});
